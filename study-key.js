/* ============================================================
   study-key.js — 「오늘의 놀이 열쇠」 + ⏱️ 놀이 시간 타이머
   ------------------------------------------------------------
   공부 미션(수학 5문제 또는 1스테이지·1단원 / 영단어 1세트)을
   끝내면 그날 하루 동안 게임 오락실(games.html)이 열린다.

   ⏱️ 2026-12-05 추가 — 일정 시간마다 퀘스트 재돌입
   · 열쇠를 열면 놀이 시간(기본 15분, settings/playMinutes)이 시작된다.
   · 시간을 다 쓰면 게임 위에 '⏰ 놀이 시간 끝!' 잠금 화면이 뜨고,
     퀘스트 3문제를 더 풀거나 엄마·아빠 PIN을 넣으면 다시 15분 열린다.
   · 엄마·아빠(부모 모드)에게는 타이머가 걸리지 않는다.

   · 저장: localStorage  lim:studyKey:YYYY-MM-DD:{kid} = '1'
                         lim:studyCount:YYYY-MM-DD:{kid} = 숫자
                         lim:play:YYYY-MM-DD:{kid} = {end,minutes,locked,src}
                         lim:playQuest:YYYY-MM-DD:{kid} = '0'~'3'
                         lim:playMinutes = '15'  (settings/playMinutes 캐시)
   · 공유: Firebase RTDB  family-lim-7660/studyKey/YYYY-MM-DD/{kid}
           = { done:true, src:'math5'|'stage'|'vocab'|'mom', at }
           family-lim-7660/settings/playMinutes = 15 | 0(무제한)

   다른 기기에서 공부했어도 열리도록 games.html이 Firebase를 읽는다.
   인터넷이 없으면 이 기기에 저장된 것만으로도 열린다.

   게임 페이지에 타이머를 붙이려면 한 줄만:
     <script src="./study-key.js" data-play="1"></script>
   (data-chip="0" → 남은 시간 알약 숨김, data-gate="0" → 미션 전 잠금 화면 숨김,
    data-lock="0" → 시간 끝 잠금 화면 숨김)
   ============================================================ */
(function () {
  'use strict';
  if (window.StudyKey) return;

  var ROOT = 'https://pokemon-quest-lim-default-rtdb.asia-southeast1.firebasedatabase.app/family-lim-7660/studyKey';
  var SETTINGS = 'https://pokemon-quest-lim-default-rtdb.asia-southeast1.firebasedatabase.app/family-lim-7660/settings';
  var NEED = 5;                 /* 문제 5개를 맞히면 열쇠 */
  var PLAY_DEFAULT = 15;        /* 놀이 시간 기본값(분) */
  var QUEST_NEED = 3;           /* 잠긴 뒤 다시 열리는 데 필요한 문제 수 */
  var PIN_DEFAULT = '1212';     /* Firebase settings/pin 을 못 읽었을 때만 */
  var KIDS = {
    yunjin:   { name: '윤진', emoji: '🦊', math: 'math-middle.html',    mathName: '중학 수학', vocab: 'vocab.html' },
    hyungwon: { name: '형원', emoji: '🐥', math: 'math-elementary.html', mathName: '초등 수학', vocab: null }
  };

  /* 이 스크립트 태그가 스스로를 알아본다 (data-play 등) */
  var scriptEl = document.currentScript;
  function attr(n) { try { return scriptEl ? scriptEl.getAttribute(n) : null; } catch (e) { return null; } }
  var AUTO_PLAY = attr('data-play') === '1';
  var SHOW_CHIP = attr('data-chip') !== '0';
  var SHOW_GATE = attr('data-gate') !== '0';
  var SHOW_LOCK = attr('data-lock') !== '0';

  /* 테스트용: ?playmin=0.05 (분, 소수 가능) / ?playoff=1 */
  var Q = null;
  try { Q = new URLSearchParams(location.search || ''); } catch (e) { Q = null; }
  var PMIN_OVERRIDE = null;
  function qp(k) { try { return Q ? Q.get(k) : null; } catch (e) { return null; } }
  (function () {
    if (qp('playoff') === '1') { PMIN_OVERRIDE = 0; return; }
    var v = qp('playmin');
    if (v === null) return;
    var n = parseFloat(v);
    if (isFinite(n) && n >= 0) PMIN_OVERRIDE = n;
  })();

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { try { window.localStorage.removeItem(k); } catch (e) {} }
  function kDone(kid) { return 'lim:studyKey:' + today() + ':' + kid; }
  function kCount(kid) { return 'lim:studyCount:' + today() + ':' + kid; }
  function kPlay(kid) { return 'lim:play:' + today() + ':' + kid; }
  function kQuest(kid) { return 'lim:playQuest:' + today() + ':' + kid; }

  function isDone(kid) { return lsGet(kDone(kid)) === '1'; }
  function count(kid) { var n = Number(lsGet(kCount(kid)) || 0); return isFinite(n) ? n : 0; }
  function need() { return NEED; }

  /* 오래된 날짜 기록 정리 (14일 지난 키 삭제) */
  function prune() {
    try {
      var keep = [];
      for (var i = 0; i < 15; i++) {
        var d = new Date(); d.setDate(d.getDate() - i);
        keep.push(d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()));
      }
      var del = [];
      for (var j = 0; j < window.localStorage.length; j++) {
        var k = window.localStorage.key(j);
        if (!k || (k.indexOf('lim:study') !== 0 && k.indexOf('lim:play:') !== 0 && k.indexOf('lim:playQuest:') !== 0)) continue;
        var m = k.match(/(\d{4}-\d{2}-\d{2})/);
        if (m && keep.indexOf(m[1]) < 0) del.push(k);
      }
      del.forEach(function (k) { window.localStorage.removeItem(k); });
    } catch (e) {}
  }

  var pushing = {};
  function pushRemote(kid, src) {
    if (pushing[kid]) return;
    pushing[kid] = true;
    var url = ROOT + '/' + today() + '/' + kid + '.json';
    try {
      fetch(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ done: true, src: src || 'study', at: Date.now() })
      }).catch(function () {}).then(function () { pushing[kid] = false; },
        function () { pushing[kid] = false; });
    } catch (e) { pushing[kid] = false; }
  }

  function markDone(kid, src, silent) {
    if (!KIDS[kid]) return false;
    var first = !isDone(kid);
    var wasLocked = isPlayLocked(kid);
    lsSet(kDone(kid), '1');
    if (count(kid) < NEED) lsSet(kCount(kid), String(NEED));
    pushRemote(kid, src);
    if (wasLocked) {
      /* 시간이 끝나 잠긴 상태에서 1세트·1단원을 끝냈어요 → 다시 열어 줌 */
      grantPlay(kid, 'quest');
      celebratePlay(kid);
    } else if (first && !silent) {
      celebrate(kid);
    }
    try {
      window.dispatchEvent(new CustomEvent('studykey:done', { detail: { kid: kid, src: src } }));
    } catch (e) {}
    return first;
  }

  function addCorrect(kid) {
    if (!KIDS[kid]) return;
    /* 놀이 시간이 끝나 잠겨 있으면 이 정답은 '퀘스트'로 쌓인다 */
    if (isPlayLocked(kid)) { questCorrect(kid); return; }
    if (isDone(kid)) return;
    var n = count(kid) + 1;
    lsSet(kCount(kid), String(n));
    if (n >= NEED) { markDone(kid, 'math' + n); return; }
    if (n === 3 || n === 4) {
      toast(KIDS[kid].emoji + ' ' + (NEED - n) + '문제만 더 맞히면 오늘 놀이 열쇠! 🔑');
    }
  }

  function stageClear(kid) { markDone(kid, 'stage'); }

  /* 다른 기기에서 이미 열었는지 확인 → 이 기기에도 저장 */
  function sync(kid) {
    if (!KIDS[kid]) return Promise.resolve(false);
    if (isDone(kid)) return Promise.resolve(true);
    return fetch(ROOT + '/' + today() + '/' + kid + '.json', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (v) {
        if (v && v.done) { lsSet(kDone(kid), '1'); return true; }
        return false;
      })
      .catch(function () { return false; });
  }

  /* ============================================================
     ⏱️ 놀이 시간 타이머
     ============================================================ */

  /* 설정값 — 0 이면 '무제한' */
  function playMinutes() {
    if (PMIN_OVERRIDE !== null) return PMIN_OVERRIDE;
    var v = lsGet('lim:playMinutes');
    if (v === null || v === undefined || v === '') return PLAY_DEFAULT;
    var n = Number(v);
    if (!isFinite(n) || n < 0) return PLAY_DEFAULT;
    return n;
  }
  function pushPlayMinutes(n) {
    try {
      fetch(SETTINGS + '/playMinutes.json', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(n)
      }).catch(function () {});
    } catch (e) {}
  }
  function setPlayMinutes(n) {
    n = Math.max(0, Math.round(Number(n)));
    if (!isFinite(n)) n = PLAY_DEFAULT;
    lsSet('lim:playMinutes', String(n));
    pushPlayMinutes(n);
    try {
      window.dispatchEvent(new CustomEvent('studykey:playminutes', { detail: { minutes: n } }));
    } catch (e) {}
    return n;
  }
  var cfgPulled = false;
  function pullPlayMinutes() {
    if (cfgPulled) return Promise.resolve(playMinutes());
    cfgPulled = true;
    return fetch(SETTINGS + '/playMinutes.json', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (v) {
        if (v === null || v === undefined || v === '') return playMinutes();
        var n = Number(v);
        if (!isFinite(n) || n < 0) return playMinutes();
        lsSet('lim:playMinutes', String(n));
        try {
          window.dispatchEvent(new CustomEvent('studykey:playminutes', { detail: { minutes: n } }));
        } catch (e) {}
        return n;
      })
      .catch(function () { return playMinutes(); });
  }

  /* 놀이 기록 */
  function readPlay(kid) {
    var raw = lsGet(kPlay(kid));
    if (!raw) return null;
    try {
      var o = JSON.parse(raw);
      if (o && typeof o.end === 'number') return o;
    } catch (e) {}
    return null;
  }
  function writePlay(kid, o) { lsSet(kPlay(kid), JSON.stringify(o)); }
  function questCount(kid) { var n = Number(lsGet(kQuest(kid)) || 0); return isFinite(n) && n > 0 ? n : 0; }
  function setQuestCount(kid, n) { lsSet(kQuest(kid), String(Math.max(0, Math.round(n)))); }

  function playRest(kid) {
    var s = readPlay(kid);
    if (!s) return null;
    return Math.max(0, Math.round((s.end - Date.now()) / 1000));
  }
  function isPlayLocked(kid) {
    if (!KIDS[kid]) return false;
    if (playMinutes() === 0) return false;
    var s = readPlay(kid);
    if (!s) return false;
    return s.locked === true || s.end <= Date.now();
  }
  function playState(kid) {
    if (!KIDS[kid]) return null;
    var min = playMinutes();
    if (min === 0) return { unlimited: true, minutes: 0, rest: 0, locked: false, quest: 0, questNeed: QUEST_NEED };
    var s = readPlay(kid);
    var rest = s ? Math.max(0, Math.round((s.end - Date.now()) / 1000)) : 0;
    return {
      unlimited: false, minutes: min, rest: rest, started: !!s,
      locked: !!(s && (s.locked || rest <= 0)),
      quest: questCount(kid), questNeed: QUEST_NEED
    };
  }
  function grantPlay(kid, src) {
    if (!KIDS[kid]) return null;
    var min = playMinutes();
    if (min === 0) return null;
    var s = { end: Date.now() + Math.round(min * 60000), minutes: min, locked: false, src: src || 'study', at: Date.now() };
    writePlay(kid, s);
    setQuestCount(kid, 0);
    try {
      window.dispatchEvent(new CustomEvent('studykey:play', { detail: { kid: kid, minutes: min, src: s.src } }));
    } catch (e) {}
    return s;
  }
  function ensurePlay(kid) {
    if (!KIDS[kid] || playMinutes() === 0) return null;
    var s = readPlay(kid);
    return s || grantPlay(kid, 'study');
  }
  function lockPlay(kid) {
    var s = readPlay(kid);
    if (!s) return null;
    s.locked = true;
    writePlay(kid, s);
    return s;
  }
  function questCorrect(kid) {
    var n = questCount(kid) + 1;
    if (n >= QUEST_NEED) {
      grantPlay(kid, 'quest');
      celebratePlay(kid);
      return;
    }
    setQuestCount(kid, n);
    if (PT.ov && PT.mode === 'lock' && PT.ov.dataset.kid === kid) updateOv(kid, 'lock');
    toast('✏️ 퀘스트 ' + n + ' / ' + QUEST_NEED + ' — ' + (QUEST_NEED - n) + '문제만 더 맞히면 놀이 시간이 다시 열려요!');
  }

  /* ---------- 지금 놀고 있는 아이 (게임 오락실에서 고른 이름) ---------- */
  function currentKid() {
    var w = lsGet('lim:gamesWho');
    return KIDS[w] ? w : null;
  }
  function isParentSession() {
    var w = lsGet('lim:gamesWho');
    if (w !== 'mom' && w !== 'dad') return false;
    var until = Number(lsGet('lim:parentUntil') || 0);
    return Date.now() < until;
  }

  /* ---------------- 화면 알림 ---------------- */
  function injectCss() {
    if (document.getElementById('skCss')) return;
    var st = document.createElement('style');
    st.id = 'skCss';
    st.textContent =
      '.sk-toast{position:fixed;left:50%;bottom:calc(20px + env(safe-area-inset-bottom));transform:translate(-50%,16px);' +
      'background:#2C2338;color:#fff;font-weight:800;font-size:13.5px;line-height:1.4;padding:11px 16px;border-radius:14px;' +
      'box-shadow:0 14px 30px rgba(0,0,0,.3);opacity:0;pointer-events:none;transition:.22s;z-index:2147483010;max-width:90vw;text-align:center}' +
      '.sk-toast.on{opacity:1;transform:translate(-50%,0)}' +
      '.sk-key{position:fixed;left:50%;bottom:calc(16px + env(safe-area-inset-bottom));transform:translate(-50%,26px);' +
      'width:min(94vw,430px);background:linear-gradient(160deg,#FFFBF0,#FFE9B8 70%,#FFD166);border-radius:20px;' +
      'box-shadow:0 18px 42px rgba(120,70,0,.32),0 0 0 2px #fff inset;padding:15px 15px 13px;z-index:2147483011;' +
      'opacity:0;pointer-events:none;transition:.28s cubic-bezier(.2,1.4,.4,1);text-align:center}' +
      '.sk-key.on{opacity:1;pointer-events:auto;transform:translate(-50%,0)}' +
      '.sk-key .kk{font-size:26px;line-height:1}' +
      '.sk-key .kt{font-size:16px;font-weight:900;color:#6B4700;margin-top:3px;letter-spacing:-.02em}' +
      '.sk-key .kd{font-size:13px;font-weight:800;color:#7A5600;margin-top:2px;line-height:1.4}' +
      '.sk-key .krow{display:flex;gap:7px;margin-top:10px}' +
      '.sk-key .krow a{flex:1;text-decoration:none;background:linear-gradient(180deg,#FFB020,#F08A00);color:#fff;' +
      'font-weight:900;font-size:14px;padding:11px;border-radius:13px;box-shadow:0 3px 0 #C06E00}' +
      '.sk-key .krow button{flex:0 0 auto;padding:11px 13px;border-radius:13px;background:#fff;color:#7A5600;' +
      'font-weight:900;font-size:13px;box-shadow:0 0 0 1.5px #E8D8B0 inset}' +
      '.sk-key .x{position:absolute;top:7px;right:9px;background:none;color:#A98A3A;font-size:15px;padding:4px}' +
      /* ── 남은 시간 알약 ── */
      '.skp-chip{position:fixed;left:50%;top:calc(6px + env(safe-area-inset-top));transform:translateX(-50%);' +
      'z-index:2147483000;display:none;align-items:center;gap:4px;padding:4px 11px 5px;border-radius:99px;' +
      'background:rgba(34,26,56,.74);color:#fff;font-size:11.5px;font-weight:900;letter-spacing:-.02em;' +
      'pointer-events:none;box-shadow:0 4px 12px rgba(0,0,0,.18);font-variant-numeric:tabular-nums;white-space:nowrap;' +
      'font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic",system-ui,sans-serif}' +
      '.skp-chip.on{display:flex}' +
      '.skp-chip b{font-size:12.5px;letter-spacing:0}' +
      '.skp-chip span{font-size:10px;font-weight:800;opacity:.72}' +
      '.skp-chip.warn{background:rgba(214,60,60,.92);animation:skpPulse 1.1s ease-in-out infinite}' +
      '@keyframes skpPulse{0%,100%{transform:translateX(-50%) scale(1)}50%{transform:translateX(-50%) scale(1.07)}}' +
      /* ── 잠금 화면 (반투명 아님 · 꽉 찬 화면) ── */
      '.skp-ov{position:fixed;inset:0;z-index:2147483005;display:flex;align-items:center;justify-content:center;padding:18px;' +
      'background:#20182F;background-image:radial-gradient(700px 420px at 50% -10%, #3D2B66 0%, rgba(61,43,102,0) 65%),' +
      'radial-gradient(560px 380px at 100% 110%, #4A2570 0%, rgba(74,37,112,0) 60%);color:#fff;overflow:auto;' +
      '-webkit-overflow-scrolling:touch;' +
      'font-family:-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic",system-ui,sans-serif}' +
      '.skp-card{width:100%;max-width:372px;margin:auto;text-align:center;background:#fff;color:#221A38;border-radius:26px;' +
      'padding:24px 20px 17px;box-shadow:0 24px 60px rgba(0,0,0,.42);animation:skpPop .24s cubic-bezier(.2,1.5,.4,1)}' +
      '@keyframes skpPop{from{transform:scale(.93);opacity:0}to{transform:scale(1);opacity:1}}' +
      '.skp-emo{font-size:52px;line-height:1;animation:skpBob 2.4s ease-in-out infinite}' +
      '@keyframes skpBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}' +
      '.skp-card h2{margin:10px 0 0;font-size:21px;font-weight:900;letter-spacing:-.045em;line-height:1.3}' +
      '.skp-msg{margin:7px 0 0;font-size:14px;font-weight:800;color:#5A5170;line-height:1.5}' +
      '.skp-msg b{color:#D9480F}' +
      '.skp-bar{position:relative;height:12px;border-radius:99px;background:#F1EDF8;margin:16px 0 6px;overflow:hidden;' +
      'box-shadow:0 0 0 1.5px #E7E0F8 inset}' +
      '.skp-bar i{display:block;height:100%;width:0;border-radius:99px;background:linear-gradient(90deg,#FFC13B,#F59E0B);' +
      'transition:width .4s ease}' +
      '.skp-cnt{font-size:12.5px;font-weight:900;color:#8A6A1A;font-variant-numeric:tabular-nums}' +
      '.skp-acts{display:flex;flex-direction:column;gap:8px;margin-top:16px}' +
      '.skp-acts a,.skp-acts button{display:block;width:100%;text-decoration:none;padding:14px 12px;border-radius:16px;' +
      'font-size:14.5px;font-weight:900;letter-spacing:-.02em;border:0;font-family:inherit;cursor:pointer;-webkit-appearance:none}' +
      '.skp-go{background:linear-gradient(180deg,#FFB020,#F08A00);color:#fff;box-shadow:0 4px 0 #C06E00}' +
      '.skp-soft{background:#F3F0FF;color:#4B2FD1;box-shadow:0 0 0 1.6px #E3DBFF inset}' +
      '.skp-pin{background:#fff;color:#8B6A20;box-shadow:0 0 0 1.6px #EBDDB8 inset;font-size:13.5px}' +
      '.skp-pinform{display:flex;gap:7px;margin-top:9px}' +
      '.skp-pinform[hidden]{display:none}' +
      '.skp-pinform input{flex:1;min-width:0;padding:12px;border-radius:14px;border:0;background:#FBF9FF;' +
      'box-shadow:0 0 0 2px #E7E0F8 inset;font-size:20px;font-weight:900;letter-spacing:8px;text-align:center;' +
      'color:#2C2338;font-family:inherit}' +
      '.skp-pinform input:focus{outline:none;box-shadow:0 0 0 2.4px #B9A4FF inset}' +
      '.skp-pinform button{width:84px;flex:0 0 auto;border-radius:14px;border:0;background:#2C2338;color:#fff;' +
      'font-weight:900;font-size:14px;font-family:inherit;cursor:pointer}' +
      '.skp-pinmsg{min-height:16px;margin-top:6px;font-size:12px;font-weight:900;color:#D63C3C}' +
      '.skp-note{margin-top:10px;font-size:11.5px;font-weight:800;color:#A39BB8;line-height:1.45}';
    document.head.appendChild(st);
  }

  function toast(msg) {
    injectCss();
    var el = document.getElementById('skToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'skToast'; el.className = 'sk-toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.remove('on'); }, 2600);
  }

  /* 열쇠 획득 축하 카드 (하루 한 번, 그 아이 기기에서) */
  function celebrate(kid) {
    var seenKey = 'lim:studyKeySeen:' + today() + ':' + kid;
    if (lsGet(seenKey) === '1') return;
    lsSet(seenKey, '1');
    var box = keyCard(kid,
      '🔑🎉',
      KIDS[kid].emoji + ' ' + KIDS[kid].name + ', 오늘의 놀이 열쇠 완성!',
      '공부 미션을 해냈어요. 이제 게임 오락실의 모든 게임을<br>' +
      (playMinutes() > 0 ? minLabel(playMinutes()) + '씩 나눠서 ' : '') + '마음껏 즐길 수 있어요!',
      '🎮 게임 오락실 열러 가기', '나중에');
    if (box) tone();
  }

  /* 퀘스트로 놀이 시간이 다시 열렸을 때 */
  function celebratePlay(kid) {
    var min = playMinutes();
    keyCard(kid,
      '⏱️🎉',
      KIDS[kid].emoji + ' ' + KIDS[kid].name + ', 다시 ' + minLabel(min) + ' 열렸어요!',
      '퀘스트 ' + QUEST_NEED + '문제를 해냈어요.<br>이제 ' + minLabel(min) + ' 더 놀 수 있어요!',
      '🎮 놀이하러 가기', '계속 공부하기');
    tone();
  }

  function keyCard(kid, bigEmoji, title, desc, goLabel, laterLabel) {
    if (!document.body) return null;
    injectCss();
    var old = document.getElementById('skKey');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var box = document.createElement('div');
    box.id = 'skKey'; box.className = 'sk-key';
    box.innerHTML =
      '<button class="x" type="button" aria-label="닫기">✕</button>' +
      '<div class="kk">' + bigEmoji + '</div>' +
      '<div class="kt">' + title + '</div>' +
      '<div class="kd">' + desc + '</div>' +
      '<div class="krow"><a href="https://seyeonac4-cell.github.io/pokemon-quest/games.html" target="_blank" rel="noopener">' + goLabel + '</a><button type="button">' + laterLabel + '</button></div>';
    document.body.appendChild(box);
    setTimeout(function () { box.classList.add('on'); }, 30);
    var close = function () { box.classList.remove('on'); setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 300); };
    box.querySelector('.x').addEventListener('click', close);
    box.querySelector('.krow button').addEventListener('click', close);
    return box;
  }

  function tone(seq) {
    var C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    var a;
    try { a = new C(); } catch (e) { return; }
    (seq || [784, 988, 1175, 1568]).forEach(function (f, i) {
      var o = a.createOscillator(), g = a.createGain();
      o.type = 'sine'; o.frequency.value = f;
      var t0 = a.currentTime + i * 0.08;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(0.09, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.2);
      o.connect(g); g.connect(a.destination); o.start(t0); o.stop(t0 + 0.24);
    });
    setTimeout(function () { try { a.close(); } catch (e) {} }, 900);
  }
  function lockTone() {
    try { tone([660, 523, 392]); } catch (e) {}
  }

  /* ---------------- 타이머 화면 ---------------- */
  function fmt(sec) {
    sec = Math.max(0, Math.round(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }
  function minLabel(min) {
    if (min >= 1) return Math.round(min) + '분';
    return Math.max(1, Math.round(min * 60)) + '초';
  }

  var PT = { kid: null, on: false, chip: null, ov: null, mode: null, iv: 0, hiddenAt: 0 };

  function hideChip() {
    if (PT.chip) PT.chip.classList.remove('on', 'warn');
  }
  function showChip(rest) {
    if (!SHOW_CHIP) return;
    injectCss();
    if (!PT.chip || !(PT.chip instanceof Node) || !PT.chip.parentNode) {
      var el = document.getElementById('skpChip');
      if (!el) {
        el = document.createElement('div');
        el.id = 'skpChip';
        document.body.appendChild(el);
      }
      el.className = 'skp-chip';
      PT.chip = el;
    }
    PT.chip.classList.add('on');
    PT.chip.classList.toggle('warn', rest <= 60);
    PT.chip.innerHTML = '⏱️ <b>' + fmt(rest) + '</b><span>남음</span>';
  }
  function closeOv() {
    if (PT.ov && PT.ov.parentNode) PT.ov.parentNode.removeChild(PT.ov);
    PT.ov = null; PT.mode = null;
  }

  function renderOv(kid, mode) {
    if (!document.body) return;
    if (mode === 'gate' && !SHOW_GATE) { closeOv(); return; }
    if (mode === 'lock' && !SHOW_LOCK) { closeOv(); return; }
    injectCss();
    if (PT.ov && PT.mode === mode && PT.ov.dataset.kid === kid) { updateOv(kid, mode); return; }
    closeOv();
    var min = playMinutes();
    var k = KIDS[kid];
    var emo, ttl, msg;
    if (mode === 'lock') {
      emo = '⏰';
      ttl = minLabel(min) + ' 놀이 시간이 끝났어요!';
      msg = '퀘스트 <b>' + QUEST_NEED + '문제</b>를 더 풀면<br>다시 <b>' + minLabel(min) + '</b> 열려요!';
    } else {
      emo = '🔑';
      ttl = '오늘의 공부 미션을 먼저!';
      msg = '수학 <b>' + NEED + '문제</b>를 맞히거나 <b>1세트</b>를 끝내면<br>놀이 시간 <b>' + minLabel(min) + '</b>이 열려요.';
    }
    var ov = document.createElement('div');
    ov.className = 'skp-ov'; ov.id = 'skpOv';
    ov.dataset.kid = kid; ov.dataset.mode = mode;
    ov.innerHTML =
      '<div class="skp-card">' +
        '<div class="skp-emo">' + emo + '</div>' +
        '<h2>' + ttl + '</h2>' +
        '<p class="skp-msg">' + msg + '</p>' +
        '<div class="skp-bar"><i></i></div>' +
        '<div class="skp-cnt"></div>' +
        '<div class="skp-acts">' +
          '<a class="skp-go" href="' + k.math + '">🧮 ' + k.mathName + ' 풀러 가기</a>' +
          (k.vocab ? '<a class="skp-soft" href="' + k.vocab + '">📖 영단어 1세트</a>' : '') +
          '<button class="skp-pin" type="button" id="skpPin">👩 엄마 PIN으로 ' + minLabel(min) + ' 더 열기</button>' +
        '</div>' +
        '<div class="skp-pinform" id="skpPinForm" hidden>' +
          '<input id="skpPinIn" type="tel" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="••••" aria-label="가족 PIN">' +
          '<button type="button" id="skpPinOk">열기</button>' +
        '</div>' +
        '<div class="skp-pinmsg" id="skpPinMsg"></div>' +
        '<div class="skp-note">엄마·아빠는 게임 오락실에서 PIN으로 부모 모드로 들어가면 시간 제한이 없어요.</div>' +
      '</div>';
    document.body.appendChild(ov);
    PT.ov = ov; PT.mode = mode;
    wireOv(kid);
    updateOv(kid, mode);
  }

  function updateOv(kid, mode) {
    var ov = PT.ov; if (!ov) return;
    var needN = mode === 'lock' ? QUEST_NEED : NEED;
    var got = mode === 'lock' ? questCount(kid) : Math.min(count(kid), NEED);
    var bar = ov.querySelector('.skp-bar i');
    var cnt = ov.querySelector('.skp-cnt');
    if (bar) bar.style.width = Math.min(100, Math.round(got / needN * 100)) + '%';
    if (cnt) {
      cnt.textContent = mode === 'lock'
        ? '퀘스트 ' + got + ' / ' + needN + '문제'
        : '오늘 ' + got + ' / ' + needN + '문제';
    }
  }

  function verifyPin(v) {
    var cached = lsGet('lim:familyPin');
    if (v === (/^\d{4}$/.test(cached || '') ? cached : PIN_DEFAULT)) return Promise.resolve(true);
    return fetch(SETTINGS + '/pin.json', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (p) {
        if (typeof p === 'string' && /^\d{4}$/.test(p)) {
          lsSet('lim:familyPin', p);
          return p === v;
        }
        return v === PIN_DEFAULT;
      })
      .catch(function () { return v === PIN_DEFAULT; });
  }

  function tryPin(kid) {
    var ov = PT.ov; if (!ov) return;
    var inp = ov.querySelector('#skpPinIn');
    var msg = ov.querySelector('#skpPinMsg');
    var v = ((inp && inp.value) || '').replace(/\D/g, '');
    if (v.length !== 4) { if (msg) msg.textContent = 'PIN 4자리를 넣어 주세요'; if (inp) inp.focus(); return; }
    if (msg) msg.textContent = '';
    verifyPin(v).then(function (ok) {
      if (!ok) {
        if (msg) msg.textContent = 'PIN이 맞지 않아요. 다시 해볼까요?';
        if (inp) { inp.value = ''; inp.focus(); }
        return;
      }
      if (!isDone(kid)) markDone(kid, 'mom', true);
      if (isPlayLocked(kid) || !readPlay(kid)) grantPlay(kid, 'mom');
      closeOv();
      toast('🔓 엄마가 ' + minLabel(playMinutes()) + ' 더 열어 줬어요!');
      tickPlay();
    });
  }

  function wireOv(kid) {
    var ov = PT.ov; if (!ov) return;
    var pinBtn = ov.querySelector('#skpPin');
    if (pinBtn) pinBtn.addEventListener('click', function () {
      var f = ov.querySelector('#skpPinForm');
      if (!f) return;
      f.hidden = !f.hidden;
      if (!f.hidden) {
        var i = ov.querySelector('#skpPinIn');
        if (i) i.focus();
        /* 가족 PIN을 미리 받아 둔다 (게임 오락실을 거치지 않았을 수 있어요) */
        fetch(SETTINGS + '/pin.json', { cache: 'no-store' })
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (p) { if (typeof p === 'string' && /^\d{4}$/.test(p)) lsSet('lim:familyPin', p); })
          .catch(function () {});
      }
    });
    var ok = ov.querySelector('#skpPinOk');
    if (ok) ok.addEventListener('click', function () { tryPin(kid); });
    var inp = ov.querySelector('#skpPinIn');
    if (inp) {
      inp.addEventListener('input', function () {
        inp.value = (inp.value || '').replace(/\D/g, '').slice(0, 4);
        var m = ov.querySelector('#skpPinMsg'); if (m) m.textContent = '';
      });
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); tryPin(kid); } });
    }
  }

  function tickPlay() {
    if (!PT.on) return;
    var kid = currentKid();
    PT.kid = kid;
    if (!kid || isParentSession()) { hideChip(); closeOv(); return; }
    var min = playMinutes();
    if (min === 0) { hideChip(); closeOv(); return; }
    if (!isDone(kid)) { hideChip(); renderOv(kid, 'gate'); return; }
    var s = readPlay(kid);
    if (!s) s = grantPlay(kid, 'study');
    if (!s) { hideChip(); closeOv(); return; }
    var rest = Math.round((s.end - Date.now()) / 1000);
    if (s.locked || rest <= 0) {
      if (!s.locked) { s.locked = true; writePlay(kid, s); lockTone(); }
      hideChip();
      renderOv(kid, 'lock');
      return;
    }
    closeOv();
    showChip(rest);
  }

  function onVis() {
    if (document.hidden) { PT.hiddenAt = Date.now(); return; }
    var away = PT.hiddenAt ? Date.now() - PT.hiddenAt : 0;
    PT.hiddenAt = 0;
    var kid = currentKid();
    if (kid && away > 1200) {
      /* 화면을 내려 둔 동안은 놀이 시간이 흐르지 않게 */
      var s = readPlay(kid);
      if (s && !s.locked && s.end > Date.now()) { s.end += away; writePlay(kid, s); }
    }
    tickPlay();
  }

  /* 게임 페이지에서 타이머를 켠다 */
  function playGuard() {
    if (!document.body) {
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', playGuard);
      else setTimeout(playGuard, 60);
      return;
    }
    if (PT.on) return;
    PT.on = true;
    PT.kid = currentKid();
    var kid = PT.kid;
    if (kid && !isParentSession() && isDone(kid) && playMinutes() > 0 && !readPlay(kid)) grantPlay(kid, 'study');
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pageshow', tickPlay);
    window.addEventListener('focus', tickPlay);
    window.addEventListener('storage', function (e) {
      if (!e || !e.key || e.key.indexOf('lim:play') === 0 || e.key === 'lim:gamesWho' || e.key.indexOf('lim:studyKey') === 0) tickPlay();
    });
    PT.iv = setInterval(tickPlay, 1000);
    tickPlay();
    pullPlayMinutes().then(function () { tickPlay(); });
  }

  window.StudyKey = {
    KIDS: KIDS, NEED: NEED, QUEST_NEED: QUEST_NEED, today: today,
    isDone: isDone, count: count, need: need,
    addCorrect: addCorrect, stageClear: stageClear, markDone: markDone,
    sync: sync, toast: toast, celebrate: celebrate, prune: prune,
    /* ⏱️ 놀이 타이머 */
    playMinutes: playMinutes, setPlayMinutes: setPlayMinutes, pullPlayMinutes: pullPlayMinutes,
    playState: playState, playRest: playRest, ensurePlay: ensurePlay, grantPlay: grantPlay,
    isPlayLocked: isPlayLocked, lockPlay: lockPlay, questCount: questCount,
    questNeed: function () { return QUEST_NEED; },
    currentKid: currentKid, fmt: fmt, minLabel: minLabel,
    tick: tickPlay, guard: playGuard
  };
  try { prune(); } catch (e) {}

  if (AUTO_PLAY) playGuard();
})();
