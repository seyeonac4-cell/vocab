/* 📚 영단어 전용 서비스 워커
 * 범위(scope): /vocab/  — 2026-12-13 독립 앱 배포
 *
 * 원칙
 *  - 앱 껍데기(HTML·데이터·스크립트·아이콘)만 담아 둔다.
 *  - 온라인이면 항상 네트워크에서 새 파일을 받고(Network-First), 오프라인일 때만
 *    마지막으로 본 화면을 보여 준다. 그래서 앱을 고쳐도 폰이 옛 화면에 묶이지 않는다.
 *  - 같은 출처(seyeonac4-cell.github.io)의 다른 경로(/pokemon-quest/ 등)는 절대 가로채지 않는다.
 */
const CACHE_NAME = 'vocab-shell-v2';   /* v2: 2026-12-21 DAY 21~25 추가 · 7일 만료(D-day) · ❌ 틀린 단어 영구 모음 */

const SHELL_FILES = [
  './',
  './index.html',
  './manifest.json',
  './study-key.js',
  './weakness-tracker.js',
  './pwa-install.js',
  './vocab-data.json',
  './assets/vocab/vocab-icon-192.png',
  './assets/vocab/vocab-icon-512.png',
  './assets/vocab/vocab-icon-512-maskable.png'
];

const BASE = new URL('./', self.location).pathname;
const SHELL_URLS = SHELL_FILES.map(function (p) { return new URL(p, self.location).href; });
const SHELL_PATHS = {};
SHELL_URLS.forEach(function (u) { SHELL_PATHS[new URL(u).pathname] = u; });

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return Promise.all(SHELL_URLS.map(function (url) {
        return cache.add(new Request(url, { cache: 'reload' })).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (names) {
      return Promise.all(names.map(function (n) {
        if (n !== CACHE_NAME && n.indexOf('vocab-shell-') === 0) return caches.delete(n);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf(BASE) !== 0) return;

  const isDoc = req.mode === 'navigate' || req.destination === 'document';
  const canon = SHELL_PATHS[url.pathname];
  if (isDoc) { event.respondWith(networkFirst(req, SHELL_PATHS[BASE] || SHELL_URLS[1])); return; }
  if (!canon) return;
  event.respondWith(networkFirst(req, canon));
});

function networkFirst(req, canonUrl) {
  return caches.open(CACHE_NAME).then(function (cache) {
    return fetch(req).then(function (res) {
      if (res && res.ok) {
        const copy = res.clone();
        cache.put(canonUrl, copy).catch(function () {});
      }
      return res;
    }).catch(function () {
      return cache.match(canonUrl, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        return cache.match(req, { ignoreSearch: true }).then(function (hit2) {
          if (hit2) return hit2;
          return offlineResponse(req);
        });
      });
    });
  });
}

function offlineResponse(req) {
  const isDoc = req.mode === 'navigate' || req.destination === 'document';
  if (isDoc) {
    return new Response(
      '<!doctype html><html lang="ko"><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>오프라인 · 영단어</title><body style="margin:0;display:grid;place-items:center;min-height:100vh;' +
      'font-family:system-ui,\'Apple SD Gothic Neo\',\'Malgun Gothic\',sans-serif;background:#F4FEF9;color:#202A32;text-align:center">' +
      '<div><div style="font-size:44px">📚</div><p style="font-size:18px;font-weight:800;margin:12px 0 6px">인터넷이 없어요</p>' +
      '<p style="font-size:14px;color:#4B5860;margin:0;line-height:1.6">영단어는 처음 한 번만 열면<br>' +
      '와이파이 없이도 열려요. 와이파이나 데이터를 켜고 다시 열어 주세요.</p></div></body></html>',
      { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    );
  }
  return new Response('offline', { status: 504, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
