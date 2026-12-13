/* ============================================================
   weakness-tracker.js — 약점 개념 역추적 · 기초 3문제 다지기
   design: study  (DESIGN.md 3장 B. Clean Study Sheet)

   쓰는 앱: math.html · math-elementary.html · math-middle.html · vocab.html
   저장: localStorage 'weakness.v1' (이 기기에만) — 기존 앱의 진행 데이터는 건드리지 않는다.
   Firebase는 쓰지 않는다(새 경로를 만들면 가족 계정 규칙을 바꿔야 하므로).

   API
     Weakness.record(app, kid, conceptId, ok, info)      문제 1개 정답/오답
     Weakness.evidence(app, kid, conceptId, key, info)   사진 오답처럼 '틀린 기록'만 있을 때(중복 방지 key)
     Weakness.register(def)                              새 단원(단어장 등) 개념 등록
     Weakness.summary({apps, kid, limit, only})          약점 목록(정렬됨)
     Weakness.trace(conceptId)                           선행 개념 사슬 + 기초 3문제 묶음
     Weakness.panel(el, opts)                            인라인 '약점 TOP 3' 패널
     Weakness.inlineHint(el, opts)                        한 문제 틀린 직후 작은 카드
     Weakness.openDrill(conceptId, {app, kid, onDone})    기초 3문제 미니 퀘스트
     Weakness.openPanel(opts)                            패널을 시트로 띄우기
     Weakness.classify(text)                             단원 이름 → 개념 id
   ============================================================ */
(function (global) {
  'use strict';

  var LS_KEY = 'weakness.v1';
  var MAX_RECENT = 3;

  var KID = {
    yunjin:   { name: '윤진', icon: '👧' },
    hyungwon: { name: '형원', icon: '🧒' }
  };
  var APP_NAME = {
    'math': '수학 오답노트',
    'math-elementary': '초등 수학 탐험',
    'math-middle': '중학 수학 탐험',
    'vocab': '영단어'
  };

  /* ============================================================
     1. 개념 사전
     · drill 이 있는 개념 = 기초 다지기 3문제를 낼 수 있는 개념(바닥 개념)
     · drill 이 없는 개념 = 교과 단원. prereq 를 따라 내려가면 바닥 개념에 닿는다.
     ============================================================ */
  function D(q, opts, ans, why) { return { q: q, opts: opts, ans: ans, why: why }; }

  var CATALOG = {
    /* ---------- 바닥 개념 (기초 3문제) ---------- */
    'count-basic': {
      label: '수 세기(1부터 20까지)', band: '초1', prereq: null,
      why: '수를 셀 때는 하나씩 늘어나고, 더 큰 수는 뒤에 오는 수예요.',
      drill: [
        D('8과 5 중 더 큰 수는?', ['8', '5', '3', '13'], 0,
          '수를 셀 때 뒤에 오는 수가 더 커요. 8은 5보다 뒤에 있어요.'),
        D('5보다 1 큰 수는?', ['6', '4', '5', '7'], 0,
          '5에서 하나 더 가면 6이에요.'),
        D('7 다음에 오는 수는?', ['8', '6', '9', '7'], 0,
          '수를 셀 때 7 다음은 8이에요.')
      ]
    },
    'num-place': {
      label: '숫자의 자리(일·십·백)', band: '초1~2', prereq: null,
      why: '같은 숫자라도 어느 자리에 있느냐에 따라 1, 10, 100이 돼요. 자리를 바꿔 쓰면 답이 9나 90만큼 달라져요.',
      drill: [
        D('347에서 4는 어느 자리 숫자일까요?', ['십의 자리', '백의 자리', '일의 자리', '천의 자리'], 0,
          '347 = 300 + 40 + 7이에요. 4는 십의 자리예요.'),
        D('50 + 3 은?', ['53', '35', '80', '503'], 0,
          '50은 십의 자리 5, 3은 일의 자리 3 → 53이에요.'),
        D('208에서 십의 자리 숫자는?', ['0', '2', '8', '20'], 0,
          '208 = 200 + 0 + 8이에요. 십의 자리에는 아무것도 없어서 0이에요.')
      ]
    },
    'add-make10': {
      label: '10이 되는 짝과 한 자리 덧셈', band: '초1~2', prereq: null,
      why: '8+2, 7+3처럼 10이 되는 짝을 바로 떠올리면 받아올림이 쉬워져요.',
      drill: [
        D('8 + 2 = ?', ['10', '11', '9', '12'], 0,
          '8에 2를 더하면 꽉 차서 10이에요.'),
        D('7 + 3 = ?', ['10', '9', '11', '13'], 0,
          '7에 3을 더하면 10이에요. 10의 짝이에요.'),
        D('9 + 3 = ?', ['12', '11', '13', '10'], 0,
          '9 + 1 = 10으로 먼저 채우고, 남은 2를 더하면 12예요.')
      ]
    },
    'sub-borrow10': {
      label: '10에서 빼기·20 이내 뺄셈', band: '초1~2', prereq: null,
      why: '13 − 5처럼 일의 자리에서 못 빼면 10을 하나 풀어서 빼요.',
      drill: [
        D('10 − 6 = ?', ['4', '5', '6', '3'], 0,
          '10에서 6을 빼면 4가 남아요.'),
        D('13 − 5 = ?', ['8', '7', '9', '6'], 0,
          '13을 10과 3으로 나눠요. 10 − 5 = 5, 5 + 3 = 8이에요.'),
        D('15 − 8 = ?', ['7', '8', '6', '9'], 0,
          '10 − 8 = 2, 2 + 5 = 7이에요.')
      ]
    },
    'mul-group': {
      label: '곱셈의 뜻(몇 개씩 몇 묶음)', band: '초2~3', prereq: null,
      why: '곱셈은 같은 수를 여러 번 더한 거예요. "몇 개씩 몇 묶음"으로 보면 구구단이 저절로 보여요.',
      drill: [
        D('3개씩 4묶음은 모두 몇 개일까요?', ['12개', '7개', '9개', '34개'], 0,
          '3 + 3 + 3 + 3 = 12예요. 3 × 4 = 12예요.'),
        D('2 × 5는 "2개씩 몇 묶음"일까요?', ['5묶음', '2묶음', '10묶음', '7묶음'], 0,
          '2개씩 5묶음 모으면 2 × 5 = 10이에요.'),
        D('4개씩 6묶음은?', ['24개', '10개', '18개', '46개'], 0,
          '4 + 4 + 4 + 4 + 4 + 4 = 24, 4 × 6 = 24예요.')
      ]
    },
    'div-share': {
      label: '똑같이 나누기(나눗셈의 뜻)', band: '초2~3', prereq: null,
      why: '나눗셈은 똑같이 나누는 것이에요. 곱셈을 거꾸로 하면 나눗셈이 돼요.',
      drill: [
        D('사탕 12개를 3명에게 똑같이 나누면 한 명에 몇 개?', ['4개', '3개', '6개', '9개'], 0,
          '3 × 4 = 12이니까 12 ÷ 3 = 4예요.'),
        D('12 ÷ 3 = 4일 때, 3 × 4 는?', ['12', '7', '9', '15'], 0,
          '나눗셈을 곱셈으로 되돌리면 3 × 4 = 12예요.'),
        D('18개를 6개씩 묶으면 몇 묶음?', ['3묶음', '2묶음', '6묶음', '12묶음'], 0,
          '6 × 3 = 18이니까 3묶음이에요.')
      ]
    },
    'frac-meaning': {
      label: '분수의 뜻(전체를 똑같이 나누기)', band: '초3~중1', prereq: null,
      why: '분수는 전체를 똑같이 나눈 조각을 세는 방법이에요. 분모는 나눈 수, 분자는 센 조각 수예요.',
      drill: [
        D('피자 1판을 4조각으로 똑같이 나눴어요. 한 조각은 전체의 몇 분의 몇?', ['1/4', '1/3', '4/1', '2/4'], 0,
          '4조각으로 나누고 1조각이니까 1/4이에요.'),
        D('3/5에서 5는 무엇을 나타낼까요?', ['전체를 똑같이 나눈 수', '색칠한 조각 수', '남은 조각 수', '분자의 합'], 0,
          '분모 5는 전체를 5조각으로 나눴다는 뜻이에요.'),
        D('1/2과 크기가 같은 분수는?', ['2/4', '1/3', '2/3', '3/4'], 0,
          '전체를 4조각으로 나누면 1/2은 2조각이에요. 2/4 = 1/2이에요.')
      ]
    },
    'shape-basic': {
      label: '도형의 기본(변·꼭짓점·직각)', band: '초2~3', prereq: null,
      why: '도형은 변의 수와 꼭짓점, 각을 세면 이름을 알 수 있어요.',
      drill: [
        D('삼각형의 변은 몇 개일까요?', ['3개', '4개', '2개', '5개'], 0,
          '삼각형은 곧은 변이 3개예요.'),
        D('정사각형의 네 각은 모두 몇 도일까요?', ['90°', '180°', '60°', '45°'], 0,
          '정사각형의 네 각은 모두 직각, 90°예요.'),
        D('직사각형과 정사각형의 다른 점은?', ['네 변의 길이가 모두 같은지', '각이 모두 90°인지', '변의 수가 다른지', '둘레가 같은지'], 0,
          '둘 다 각은 90°예요. 정사각형만 네 변의 길이가 모두 같아요.')
      ]
    },
    'angle-basic': {
      label: '각도(직각·평각·삼각형 내각)', band: '초3~중1', prereq: null,
      why: '직각 90°, 평각 180°를 기준으로 생각하면 각 문제가 쉬워져요.',
      drill: [
        D('직각은 몇 도일까요?', ['90°', '180°', '45°', '60°'], 0,
          '종이 모서리처럼 똑바로 꺾인 각이 직각, 90°예요.'),
        D('한 직선 위에 펼쳐진 평각은 몇 도일까요?', ['180°', '90°', '360°', '270°'], 0,
          '곧은 선 하나가 만드는 각은 평각, 180°예요.'),
        D('삼각형 세 각의 합은?', ['180°', '90°', '360°', '270°'], 0,
          '어떤 삼각형이든 세 각을 더하면 180°예요.')
      ]
    },
    'int-negative': {
      label: '수직선과 음수', band: '중1', prereq: null,
      why: '음수는 0보다 작은 수예요. 수직선에서 오른쪽이 더 크고, 왼쪽이 더 작아요.',
      drill: [
        D('0보다 3 작은 수는?', ['−3', '3', '0', '−2'], 0,
          '0에서 왼쪽으로 3칸 가면 −3이에요.'),
        D('−3 + 5 = ?', ['2', '−8', '8', '−2'], 0,
          '수직선에서 −3부터 오른쪽으로 5칸 가면 2예요.'),
        D('(−2) × (−3) = ?', ['6', '−6', '5', '−5'], 0,
          '음수 × 음수는 양수예요. 2 × 3 = 6이에요.')
      ]
    },
    'eq-balance': {
      label: '등식의 성질(양변에 같은 것)', band: '중1', prereq: null,
      why: '등식은 양쪽이 같다는 뜻이에요. 양변에 같은 수를 더하거나 빼도 계속 같아요.',
      drill: [
        D('x + 3 = 10 에서 x는?', ['7', '13', '3', '10'], 0,
          '양변에서 3을 빼면 x = 10 − 3 = 7이에요.'),
        D('2x = 8 에서 x는?', ['4', '16', '6', '2'], 0,
          '양변을 2로 나누면 x = 8 ÷ 2 = 4예요.'),
        D('양변에서 3을 빼도 등식이 되는 까닭은?', ['양변에 같은 수를 빼도 같기 때문', '3이 0이 되기 때문', 'x만 남기 위해서', '곱셈이라서'], 0,
          '양변에 똑같이 3을 빼면 두 값은 여전히 같아요.')
      ]
    },
    'mean-share': {
      label: '평균 = 합 ÷ 개수', band: '초5~중1', prereq: null,
      why: '평균은 모두 더한 값을 개수로 똑같이 나눈 것이에요.',
      drill: [
        D('2, 4, 6의 합은?', ['12', '10', '6', '14'], 0,
          '2 + 4 + 6 = 12예요.'),
        D('2, 4, 6의 평균은?', ['4', '3', '5', '12'], 0,
          '(2 + 4 + 6) ÷ 3 = 12 ÷ 3 = 4예요.'),
        D('평균이 5인 세 수의 합은?', ['15', '5', '10', '20'], 0,
          '평균 × 개수 = 합이에요. 5 × 3 = 15예요.')
      ]
    },
    'power-meaning': {
      label: '거듭제곱의 뜻', band: '중2~3', prereq: null,
      why: '2³은 2를 3번 곱한다는 뜻이에요. 2 × 3 = 6이 아니라 2 × 2 × 2 = 8이에요.',
      drill: [
        D('2³은 무엇을 뜻할까요?', ['2를 3번 곱하기', '2를 3번 더하기', '2 × 3', '3을 2번 곱하기'], 0,
          '위에 붙은 3은 2를 몇 번 곱하는지를 나타내요.'),
        D('2³ = ?', ['8', '6', '9', '12'], 0,
          '2 × 2 × 2 = 8이에요.'),
        D('x² × x³ = ?', ['x⁵', 'x⁶', 'x⁹', '5x'], 0,
          '같은 문자를 곱하면 지수를 더해요. 2 + 3 = 5예요.')
      ]
    },
    'ratio-basic': {
      label: '비와 비율', band: '초6~중2', prereq: null,
      why: '비는 두 수를 견주는 것이고, 비율은 기준이 1일 때의 크기예요. 백분율은 100을 기준으로 해요.',
      drill: [
        D('3 : 5를 분수로 나타내면?', ['3/5', '5/3', '3/8', '5/8'], 0,
          '3 : 5는 3을 5로 나눈 것과 같아서 3/5이에요.'),
        D('사과 2개, 배 6개일 때 사과 : 배를 가장 간단한 비로 나타내면?', ['1 : 3', '2 : 6', '3 : 1', '1 : 6'], 0,
          '둘 다 2로 나누면 1 : 3이에요.'),
        D('50명 중 10명이 안경을 썼어요. 비율은?', ['20%', '10%', '25%', '5%'], 0,
          '10 ÷ 50 = 0.2, 100을 곱하면 20%예요.')
      ]
    },
    'phonics-vowel': {
      label: '모음 팀 소리(ea·oa·ai)', band: '영어 기초', prereq: null,
      why: 'ea, oa, ai처럼 모음 두 개가 붙으면 한 소리로 나는 경우가 많아요. 소리로 읽으면 철자가 기억나요.',
      drill: [
        D('team에서 ea는 어떻게 소리 날까요?', ['이- (길게)', '에', '아이', '어'], 0,
          'team은 /tiːm/이에요. ea가 길게 "이-"로 나요.'),
        D('boat에서 oa는 어떻게 소리 날까요?', ['오우', '오', '아', '우'], 0,
          'boat은 /boʊt/이에요. oa가 "오우"로 나요.'),
        D('rain에서 ai는 어떻게 소리 날까요?', ['에이', '아이', '이', '에'], 0,
          'rain은 /reɪn/이에요. ai가 "에이"로 나요.')
      ]
    },
    'vocab-base': {
      label: '기초 뜻 단어(자주 쓰는 말)', band: '영어 기초', prereq: null,
      why: '뜻을 한국어로 바로 떠올리는 연습이 먼저예요. 짧은 단어부터 소리 내어 읽어요.',
      drill: [
        D('"apple"의 뜻은?', ['사과', '바나나', '포도', '복숭아'], 0,
          'apple은 사과예요.'),
        D('"happy"의 뜻은?', ['행복한', '슬픈', '화난', '졸린'], 0,
          'happy는 행복한이에요.'),
        D('"run"의 뜻은?', ['달리다', '앉다', '자다', '먹다'], 0,
          'run은 달리다예요.')
      ]
    },
    'clock-basic': {
      label: '시계 읽기(긴 바늘·짧은 바늘)', band: '초1~2', prereq: null,
      why: '긴 바늘은 분, 짧은 바늘은 시를 알려 줘요. 긴 바늘이 숫자 1칸 움직이면 5분이에요.',
      drill: [
        D('시계의 긴 바늘이 3을 가리키면 몇 분일까요?', ['15분', '3분', '30분', '20분'], 0,
          '숫자 1칸이 5분이에요. 3 × 5 = 15분이에요.'),
        D('4시 30분에 긴 바늘은 어디를 가리킬까요?', ['6', '3', '12', '9'], 0,
          '30분은 긴 바늘이 6을 가리킬 때예요.'),
        D('짧은 바늘이 7과 8 사이에 있고 긴 바늘이 12를 가리키면 몇 시일까요?', ['7시', '8시', '6시', '12시'], 0,
          '긴 바늘이 12면 정각이고, 짧은 바늘은 지난 시인 7을 가리켜요.')
      ]
    },
    'measure-basic': {
      label: '단위 바꾸기(1m·1L·1kg)', band: '초3~5', prereq: null,
      why: '1m = 100cm, 1L = 1000mL, 1kg = 1000g — 세 가지만 확실히 외워 두면 단위 문제가 풀려요.',
      drill: [
        D('1m는 몇 cm일까요?', ['100cm', '10cm', '1000cm', '60cm'], 0,
          '1m = 100cm예요.'),
        D('1L는 몇 mL일까요?', ['1000mL', '100mL', '10mL', '500mL'], 0,
          '1L = 1000mL예요.'),
        D('1kg은 몇 g일까요?', ['1000g', '100g', '10g', '500g'], 0,
          '1kg = 1000g이에요.')
      ]
    },
    'pattern-basic': {
      label: '규칙 찾기(몇씩 커지는 수)', band: '초1~3', prereq: null,
      why: '앞 수에서 얼마씩 커지는지 찾으면 다음 수를 맞힐 수 있어요.',
      drill: [
        D('2, 4, 6, 8, … 다음 수는?', ['10', '9', '12', '11'], 0,
          '2씩 커져요. 8 + 2 = 10이에요.'),
        D('3, 6, 9, 12, … 다음 수는?', ['15', '14', '18', '13'], 0,
          '3씩 커져요. 12 + 3 = 15예요.'),
        D('10, 20, 30, 40, … 다음 수는?', ['50', '45', '60', '41'], 0,
          '10씩 커져요. 40 + 10 = 50이에요.')
      ]
    },
    'divisibility': {
      label: '2·3·5의 배수 판별', band: '중1', prereq: null,
      why: '2의 배수는 짝수, 5의 배수는 일의 자리가 0이나 5, 3의 배수는 각 자리 숫자의 합이 3의 배수예요.',
      drill: [
        D('다음 중 3의 배수는?', ['51', '52', '53', '55'], 0,
          '5 + 1 = 6이고 6은 3의 배수라서 51도 3의 배수예요.'),
        D('5의 배수는 일의 자리가 어떻게 될까요?', ['0 또는 5', '항상 0', '항상 5', '항상 짝수'], 0,
          '5, 10, 15, 20 … 일의 자리가 0이나 5예요.'),
        D('짝수는 모두 2의 배수일까요?', ['네, 2로 나누어떨어져요', '아니요, 짝수는 2의 배수가 아니에요', '홀수만 2의 배수예요', '0만 2의 배수예요'], 0,
          '짝수는 2로 나누어떨어지는 수라서 모두 2의 배수예요.')
      ]
    },
    'distribute': {
      label: '분배법칙', band: '중2~3', prereq: null,
      why: '괄호 앞의 수를 괄호 안 숫자 하나하나에 곱해 주는 것이 분배법칙이에요.',
      drill: [
        D('3 × (2 + 4) = 3 × 2 + 3 × ? 에서 ?는?', ['4', '2', '6', '3'], 0,
          '3을 2와 4에 하나씩 곱해요. 그래서 ?는 4예요.'),
        D('2(x + 3)을 펼치면?', ['2x + 6', '2x + 3', 'x + 6', '2x + 5'], 0,
          '2를 x와 3에 각각 곱하면 2x + 6이에요.'),
        D('(x + 2)(x + 3) = x² + ?x + 6 에서 ?는?', ['5', '6', '1', '2'], 0,
          '가운데 항의 계수는 두 수의 합이에요. 2 + 3 = 5예요.')
      ]
    },

    /* ---------- 초등 단원 (교과 단원 → 바닥 개념) ---------- */
    'count-compare': {
      label: '수 세기와 크기 비교', band: '초1', prereq: 'count-basic',
      why: '수 순서가 헷갈리면 크기 비교도 흔들려요. 1부터 차례대로 세어 보면 바로 잡혀요.'
    },
    'make-ten': {
      label: '가르기와 모으기', band: '초1', prereq: 'add-make10',
      why: '10의 짝(8+2, 7+3)을 모르면 10 만들기와 받아올림이 같이 막혀요.'
    },
    'add-basic': {
      label: '한 자리 덧셈', band: '초1', prereq: 'add-make10',
      why: '한 자리 덧셈은 10의 짝과 이어 세기로 풀어요. 손가락으로 하나씩 세어도 좋아요.'
    },
    'sub-basic': {
      label: '한 자리 뺄셈', band: '초1', prereq: 'sub-borrow10',
      why: '한 자리 뺄셈은 거꾸로 세는 거예요. 10에서 빼는 연습이 먼저예요.'
    },
    'place-value': {
      label: '두 자리 수와 자리값', band: '초1~2', prereq: 'num-place',
      why: '십의 자리와 일의 자리를 바꿔 읽으면 답이 9나 90만큼 달라져요.'
    },
    'clock-read': {
      label: '시계 보기', band: '초1~2', prereq: 'clock-basic',
      why: '긴 바늘 1칸이 5분이라는 것만 잡히면 시계 읽기가 쉬워져요.'
    },
    'add-carry': {
      label: '받아올림 두 자리 덧셈', band: '초1~2', prereq: 'add-make10',
      why: '일의 자리 합이 10을 넘으면 십의 자리로 1을 올려요. 10의 짝이 약하면 여기서 자주 막혀요.'
    },
    'add-carry3': {
      label: '받아올림 세 자리 덧셈', band: '초2~3', prereq: 'add-carry',
      why: '백의 자리까지 올림이 이어져요. 자리마다 올림한 1을 적어 두면 놓치지 않아요.'
    },
    'sub-borrow': {
      label: '받아내림 두 자리 뺄셈', band: '초1~2', prereq: 'sub-borrow10',
      why: '일의 자리에서 못 빼면 십의 자리에서 10을 풀어 빌려 와요. 빌려 온 10을 잊으면 답이 9만큼 작아져요.'
    },
    'sub-borrow3': {
      label: '받아내림 세 자리 뺄셈', band: '초2~3', prereq: 'sub-borrow',
      why: '십의 자리에서 또 빌려야 하는 경우가 많아요. 한 자리씩 확인하며 내려오면 틀리지 않아요.'
    },
    'column-blank': {
      label: '세로셈(자리 맞춰 쓰기)', band: '초1~3', prereq: 'num-place',
      why: '세로셈은 일·십·백 자리를 위아래로 맞추는 게 먼저예요. 자리가 어긋나면 답도 어긋나요.'
    },
    'gugudan': {
      label: '구구단', band: '초2~3', prereq: 'mul-group',
      why: '구구단은 "몇 개씩 몇 묶음"이에요. 묶음으로 보면 외우지 않아도 답이 나와요.'
    },
    'divide': {
      label: '나눗셈', band: '초3', prereq: 'div-share',
      why: '나눗셈은 곱셈을 거꾸로 한 거예요. "몇 × 몇 = 전체"를 먼저 떠올려요.'
    },
    'mul2': {
      label: '두 자리 × 한 자리 곱셈', band: '초3', prereq: 'gugudan',
      why: '십의 자리와 일의 자리를 나눠 곱한 뒤 더해요. 구구단이 느리면 여기서 시간이 걸려요.'
    },
    'mul2x2': {
      label: '두 자리 × 두 자리 곱셈', band: '초4', prereq: 'gugudan',
      why: '두 번 곱해서 자리를 맞춰 더해요. 구구단과 자리값이 함께 필요해요.'
    },
    'clock': {
      label: '시계 읽기·시간 계산', band: '초1~3', prereq: 'clock-basic',
      why: '긴 바늘 1칸이 5분이에요. 분이 60을 넘으면 시가 하나 늘어나요.'
    },
    'money': {
      label: '돈 계산', band: '초2~3', prereq: 'num-place',
      why: '1,000원·100원은 자리값이에요. 같은 단위끼리 자리를 맞춰 더해요.'
    },
    'length': {
      label: '길이(m·cm)', band: '초3', prereq: 'measure-basic',
      why: '1m = 100cm를 알면 m를 cm로 바꿔 계산할 수 있어요.'
    },
    'volume-unit': {
      label: '들이·무게(L·mL·kg·g)', band: '초3~5', prereq: 'measure-basic',
      why: '1L = 1000mL, 1kg = 1000g이에요. 단위를 하나로 맞춘 뒤 계산해요.'
    },
    'perimeter': {
      label: '둘레', band: '초3~5', prereq: 'add-make10',
      why: '둘레는 (가로 + 세로) × 2예요. 가로와 세로를 먼저 더해요.'
    },
    'rect-area': {
      label: '직사각형 넓이', band: '초3~5', prereq: 'mul-group',
      why: '넓이는 가로 × 세로예요. 한 줄에 몇 개씩 몇 줄인지 세는 것과 같아요.'
    },
    'frac-add': {
      label: '같은 분모 분수 덧셈', band: '초3~4', prereq: 'frac-meaning',
      why: '분모가 같으면 조각 크기가 같아서 분자끼리만 더해요. 분모는 그대로예요.'
    },
    'frac-compare': {
      label: '분수로 나타내기(색칠한 부분)', band: '초3~4', prereq: 'frac-meaning',
      why: '전체를 몇 조각으로 나눴는지(분모)와 몇 조각을 세는지(분자)를 먼저 확인해요.'
    },
    'decimal-add': {
      label: '소수 덧셈', band: '초3~4', prereq: 'frac-meaning',
      why: '0.1은 1/10이에요. 소수점 자리를 맞춰 같은 자리끼리 더해요.'
    },
    'shape-name': {
      label: '도형 이름', band: '초2~3', prereq: 'shape-basic',
      why: '변의 수와 꼭짓점을 세면 도형 이름을 알 수 있어요.'
    },
    'circle-basic': {
      label: '원(반지름·지름)', band: '초3~6', prereq: 'shape-basic',
      why: '반지름은 중심에서 가장자리까지, 지름은 그 두 배예요. 두 낱말을 헷갈리면 각 문제도 틀려요.'
    },
    'rule-num': {
      label: '규칙 찾기', band: '초1~3', prereq: 'pattern-basic',
      why: '수 사이의 차이를 먼저 구해요. 몇씩 커지는지 알면 다음 수가 보여요.'
    },
    'pattern-shape': {
      label: '모양 규칙', band: '초1~2', prereq: 'pattern-basic',
      why: '몇 개가 한 번씩 되풀이되는지 세어 보면 다음 모양을 알 수 있어요.'
    },

    /* ---------- math.html 사진 오답에서 쓰는 개념 ---------- */
    'frac-op': {
      label: '분수의 덧셈·뺄셈', band: '초3~중1', prereq: 'frac-meaning',
      why: '분모가 다르면 조각 크기가 달라서 그냥 더할 수 없어요. 통분(같은 크기로 맞추기)이 먼저예요.'
    },
    'frac-muldiv': {
      label: '분수의 곱셈·나눗셈', band: '초5~중1', prereq: 'frac-meaning',
      why: '분수 나눗셈은 "곱하기 역수"예요. 분수의 뜻과 곱셈이 먼저 잡혀야 해요.'
    },
    'decimal-op': {
      label: '소수의 계산', band: '초4~중1', prereq: 'frac-meaning',
      why: '0.1이 1/10이라는 걸 알면 소수점 자리 맞추기가 쉬워져요.'
    },
    'measure': {
      label: '단위(길이·들이·무게)', band: '초3~5', prereq: 'measure-basic',
      why: '단위를 하나로 바꾼 뒤 계산해요. 1m·1L·1kg의 관계가 기준이에요.'
    },
    'geometry': {
      label: '도형·각도', band: '초3~중1', prereq: 'angle-basic',
      why: '직각 90°, 평각 180°, 삼각형 내각의 합 180°가 도형 문제의 뼈대예요.'
    },
    'geometry-area': {
      label: '넓이·둘레', band: '초3~5', prereq: 'mul-group',
      why: '넓이는 가로 × 세로, 둘레는 (가로 + 세로) × 2예요. 곱셈 묶음 감각이 먼저예요.'
    },
    'math-etc': {
      label: '단원 이름이 없는 오답', band: '', prereq: null, noDrill: true,
      why: '사진을 올릴 때 단원을 적어 주시면 어느 기초 개념이 약한지 짚어 드릴 수 있어요.'
    },

    /* ---------- 중학 단원 ---------- */
    'm1-prime': {
      label: '소인수분해', band: '중1', prereq: 'divisibility',
      why: '소수로 나눠 보는 힘이 먼저예요. 2·3·5의 배수를 바로 알아보면 소인수분해가 빨라져요.'
    },
    'm1-int': {
      label: '정수와 유리수', band: '중1', prereq: 'int-negative',
      why: '음수의 크기와 부호 규칙이 흔들리면 계산 순서도 같이 틀려요.'
    },
    'm1-algebra': {
      label: '문자와 식·일차방정식', band: '중1', prereq: 'eq-balance',
      why: '등식의 성질(양변에 같은 것)을 쓰면 x를 남길 수 있어요. 이 감각이 없으면 이항을 외워야 해요.'
    },
    'm1-coord': {
      label: '좌표평면과 그래프', band: '중1', prereq: 'int-negative',
      why: 'x·y가 음수인 곳을 읽으려면 수직선과 음수가 익숙해야 해요.'
    },
    'm1-geometry': {
      label: '기본 도형과 평행선', band: '중1', prereq: 'angle-basic',
      why: '엇각·동위각은 180°와 직각을 기준으로 셈해요. 각도의 기본이 먼저예요.'
    },
    'm1-solid': {
      label: '다각형·원·입체도형', band: '중1', prereq: 'angle-basic',
      why: 'n각형 내각의 합 (n−2)×180°는 삼각형 180°에서 출발해요.'
    },
    'm1-stats': {
      label: '자료의 정리와 해석', band: '중1', prereq: 'mean-share',
      why: '평균 = 합 ÷ 개수예요. 중앙값·최빈값도 평균 감각 위에서 이해돼요.'
    },
    'm2-repeat': {
      label: '유리수와 순환소수', band: '중2', prereq: 'div-share',
      why: '분수를 소수로 바꾸는 건 계속 나누는 일이에요. 나눗셈이 막히면 소수도 멈춰요.'
    },
    'm2-expr': {
      label: '식의 계산(지수법칙)', band: '중2', prereq: 'power-meaning',
      why: 'a²×a³ = a⁵는 거듭제곱의 뜻에서 나와요. 2³을 6으로 아는 실수가 여기까지 와요.'
    },
    'm2-ineq': {
      label: '일차부등식과 연립방정식', band: '중2', prereq: 'eq-balance',
      why: '부등식도 양변에 같은 것을 해요. 단, 음수로 나누면 부등호가 뒤집혀요.'
    },
    'm2-linefunc': {
      label: '일차함수와 그래프', band: '중2', prereq: 'm1-coord',
      why: '기울기는 (y의 변화량) ÷ (x의 변화량)이에요. 좌표 읽기가 먼저예요.'
    },
    'm2-tri': {
      label: '삼각형과 사각형의 성질', band: '중2', prereq: 'angle-basic',
      why: '외각 = 이웃하지 않은 두 내각의 합은 삼각형 내각 180°에서 나와요.'
    },
    'm2-similar': {
      label: '도형의 닮음과 피타고라스', band: '중2', prereq: 'ratio-basic',
      why: '닮음비 2 : 1 → 넓이비 4 : 1은 비율 계산이에요. 비율이 약하면 넓이비가 흔들려요.'
    },
    'm2-prob': {
      label: '경우의 수와 확률', band: '중2', prereq: 'mul-group',
      why: '곱의 법칙은 "몇 가지씩 몇 묶음"이에요. 곱셈의 뜻이 잡혀야 경우의 수가 보여요.'
    },
    'm3-sqrt': {
      label: '제곱근과 실수', band: '중3', prereq: 'power-meaning',
      why: '√18 = 3√2는 18을 제곱수 × 나머지로 나눠요. 거듭제곱과 제곱수가 기준이에요.'
    },
    'm3-factor': {
      label: '곱셈공식과 인수분해', band: '중3', prereq: 'distribute',
      why: '곱셈공식은 분배법칙을 빠르게 쓴 것이에요. 전개를 손으로 해 보면 공식이 외워져요.'
    },
    'm3-quadeq': {
      label: '이차방정식', band: '중3', prereq: 'm3-factor',
      why: '인수분해해서 (x−r₁)(x−r₂) = 0을 만들면 해가 보여요. 인수분해가 먼저예요.'
    },
    'm3-quadfunc': {
      label: '이차함수와 그래프', band: '중3', prereq: 'm1-coord',
      why: '꼭짓점 (p, q)를 읽는 일은 좌표 읽기예요. 그래프의 모양보다 좌표가 먼저예요.'
    },
    'm3-trig': {
      label: '삼각비', band: '중3', prereq: 'ratio-basic',
      why: 'sin = 높이 ÷ 빗변이에요. 비율의 뜻이 잡혀야 삼각비가 계산돼요.'
    },
    'm3-circle': {
      label: '원의 성질', band: '중3', prereq: 'angle-basic',
      why: '원주각은 중심각의 절반이에요. 각도 계산이 기본이에요.'
    },
    'm3-spread': {
      label: '대푯값과 산포도', band: '중3', prereq: 'mean-share',
      why: '평균에서 얼마나 떨어졌는지를 재는 게 분산이에요. 평균이 먼저예요.'
    }
  };

  /* ============================================================
     2. 저장
     ============================================================ */
  var STORE = { v: 1, defs: {}, recs: {} };

  function load() {
    try {
      var raw = global.localStorage && localStorage.getItem(LS_KEY);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (!o || typeof o !== 'object') return;
      STORE.v = 1;
      STORE.defs = (o.defs && typeof o.defs === 'object') ? o.defs : {};
      STORE.recs = (o.recs && typeof o.recs === 'object') ? o.recs : {};
    } catch (e) { /* 저장이 없거나 깨져도 화면은 동작 */ }
  }
  function save() {
    try {
      if (!global.localStorage) return;
      localStorage.setItem(LS_KEY, JSON.stringify(STORE));
    } catch (e) { /* 용량·사생활 모드에서도 앱은 계속 */ }
  }
  function recKey(app, kid, cid) { return String(app) + '|' + String(kid) + '|' + String(cid); }

  function getConcept(cid) {
    if (!cid) return null;
    var c = STORE.defs[cid] || CATALOG[cid];
    if (!c) return null;
    if (!c.id) c.id = cid;
    return c;
  }

  function trim(s, n) {
    s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  }

  function pushRecent(rec, info) {
    if (!info) return;
    var item = {
      t: Date.now(),
      q: trim(info.q || '', 90),
      given: trim(info.given || '', 40)
    };
    if (!item.q && !item.given) return;
    rec.recent = [item].concat(rec.recent || []).slice(0, MAX_RECENT);
  }

  /* ============================================================
     3. 기록
     ============================================================ */
  function record(app, kid, cid, ok, info) {
    if (!app || !cid || !getConcept(cid)) return false;
    var k = recKey(app, kid || 'all', cid);
    var rec = STORE.recs[k] || (STORE.recs[k] = { r: 0, w: 0, ev: 0, last: 0, recent: [] });
    if (ok) rec.r = (rec.r || 0) + 1;
    else {
      rec.w = (rec.w || 0) + 1;
      pushRecent(rec, info);
    }
    rec.last = Date.now();
    save();
    return true;
  }

  function evidence(app, kid, cid, key, info) {
    if (!app || !cid || !key || !getConcept(cid)) return false;
    var k = recKey(app, kid || 'all', cid);
    var rec = STORE.recs[k] || (STORE.recs[k] = { r: 0, w: 0, ev: 0, last: 0, recent: [] });
    rec.keys = rec.keys || {};
    if (rec.keys[key]) return false;
    if (Object.keys(rec.keys).length > 400) rec.keys = {};
    rec.keys[key] = 1;
    rec.ev = (rec.ev || 0) + 1;
    rec.last = Date.now();
    pushRecent(rec, info);
    save();
    return true;
  }

  function register(def) {
    if (!def || !def.id) return;
    var have = STORE.defs[def.id] || CATALOG[def.id];
    if (have) { have.id = def.id; return; }
    STORE.defs[def.id] = {
      id: def.id,
      label: trim(def.label || def.id, 60),
      why: trim(def.why || '', 160),
      prereq: def.prereq || null,
      band: def.band || ''
    };
    save();
  }

  /* ============================================================
     4. 약점 계산
     ============================================================ */
  function recencyBonus(last) {
    if (!last) return 0;
    var days = (Date.now() - last) / 86400000;
    if (days <= 3) return 3;
    if (days <= 7) return 1;
    return 0;
  }

  function summary(opts) {
    opts = opts || {};
    var apps = opts.apps || null;
    var kid = opts.kid || null;
    var only = opts.only || null;
    var agg = {};

    Object.keys(STORE.recs).forEach(function (key) {
      var parts = key.split('|');
      var a = parts[0], k = parts[1], cid = parts.slice(2).join('|');
      if (apps && apps.indexOf(a) < 0) return;
      if (kid && k !== kid) return;
      if (only && only.indexOf(cid) < 0) return;
      var concept = getConcept(cid);
      if (!concept) return;
      var rec = STORE.recs[key] || {};
      var o = agg[cid];
      if (!o) o = agg[cid] = { cid: cid, concept: concept, r: 0, w: 0, ev: 0, last: 0, kids: [], recent: [] };
      o.r += rec.r || 0;
      o.w += rec.w || 0;
      o.ev += rec.ev || 0;
      o.last = Math.max(o.last, rec.last || 0);
      if (o.kids.indexOf(k) < 0) o.kids.push(k);
      (rec.recent || []).forEach(function (it) { o.recent.push(it); });
    });

    var list = Object.keys(agg).map(function (cid) {
      var o = agg[cid];
      o.wrong = o.w + o.ev;
      o.total = o.r + o.w;
      o.acc = o.total ? o.r / o.total : null;
      o.recent.sort(function (x, y) { return (y.t || 0) - (x.t || 0); });
      o.recent = o.recent.slice(0, MAX_RECENT);
      o.score = o.wrong * 2
        + (o.total >= 3 && o.acc != null ? (1 - o.acc) * 4 : 0)
        + recencyBonus(o.last);
      return o;
    }).filter(function (o) { return o.wrong > 0; });

    list.sort(function (x, y) {
      if (y.score !== x.score) return y.score - x.score;
      return (y.last || 0) - (x.last || 0);
    });
    if (opts.limit) list = list.slice(0, opts.limit);
    return list;
  }

  function trace(cid) {
    var chain = [], seen = {}, cur = getConcept(cid);
    while (cur) {
      chain.push(cur);
      if (seen[cur.id]) break;
      seen[cur.id] = 1;
      cur = cur.prereq ? getConcept(cur.prereq) : null;
      if (chain.length > 8) break;
    }
    var drill = null;
    for (var i = chain.length - 1; i >= 0; i--) {
      if (chain[i].drill && chain[i].drill.length) { drill = chain[i]; break; }
    }
    return { chain: chain, drill: drill };
  }

  function chainLabels(cid) {
    return trace(cid).chain.map(function (c) { return c.label; });
  }

  /* ============================================================
     5. 화면 (B. 문제지 계열 토큰)
     ============================================================ */
  var CSS = [
    '.wk-host{display:block;margin:0}',
    '.wk-panel{background:#FFFDF7;border:1.5px solid #DCD6C6;border-radius:16px;padding:14px 14px 12px;',
    ' color:#23262B;font-family:Pretendard,system-ui,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;word-break:keep-all;overflow-wrap:anywhere}',
    '.wk-h{margin:0 0 10px}',
    '.wk-h h3{margin:0;font-size:16px;font-weight:900;letter-spacing:-.02em;color:#23262B;line-height:1.3}',
    '.wk-h p{margin:3px 0 0;font-size:12px;font-weight:600;color:#6E7480;line-height:1.45}',
    '.wk-list{display:flex;flex-direction:column;gap:9px}',
    '.wk-card{background:#fff;border:1.5px solid #E7E1D2;border-radius:13px;padding:11px 12px 12px;position:relative}',
    '.wk-card-top{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin-bottom:4px}',
    '.wk-rank{flex:0 0 auto;width:22px;height:22px;border-radius:7px;background:#23262B;color:#fff;font-size:12px;font-weight:900;display:grid;place-items:center}',
    '.wk-name{font-size:14.5px;font-weight:900;color:#23262B;line-height:1.3}',
    '.wk-kid{font-size:11px;font-weight:800;color:#0F766E;background:#E7F5F1;border-radius:99px;padding:2px 7px}',
    '.wk-meta{font-size:11.5px;font-weight:700;color:#6E7480;margin-left:auto}',
    '.wk-why{margin:5px 0 0;font-size:12.5px;font-weight:600;color:#4A4F58;line-height:1.5}',
    '.wk-trace{margin-top:7px;background:#F7F2E6;border-radius:9px;padding:7px 9px;font-size:12px;font-weight:700;color:#5B5F68;line-height:1.5}',
    '.wk-trace b{color:#0F766E;font-weight:900}',
    '.wk-trace .lab{display:inline-block;font-size:10.5px;font-weight:900;color:#8A6A2F;background:#FFE066;border-radius:4px;padding:1px 5px;margin-right:5px;vertical-align:1px}',
    '.wk-recent{margin-top:6px;font-size:11.5px;font-weight:600;color:#6E7480}',
    '.wk-recent b{color:#E5356B;font-weight:800}',
    '.wk-btn{margin-top:9px;width:100%;min-height:46px;border:0;border-radius:11px;background:#0F766E;color:#fff;',
    ' font:800 14px/1.2 Pretendard,system-ui,sans-serif;cursor:pointer;padding:0 12px;letter-spacing:-.01em}',
    '.wk-btn:active{transform:scale(.99)}',
    '.wk-btn.ghost{background:#fff;color:#0F766E;border:1.5px solid #BFD9D3;margin-top:6px}',
    '.wk-btn[disabled]{opacity:.55;cursor:default}',
    '.wk-empty{font-size:12.5px;font-weight:600;color:#6E7480;line-height:1.6;background:#fff;border:1px dashed #DCD6C6;border-radius:11px;padding:12px}',
    '.wk-foot{margin-top:9px;font-size:10.5px;font-weight:600;color:#8B9099;line-height:1.4}',
    '.wk-inline .wk-card{margin:0}',
    /* 시트(모달) */
    '.wk-modal{position:fixed;inset:0;z-index:2147483600;display:flex;align-items:flex-end;justify-content:center;',
    ' background:rgba(20,24,30,.45);opacity:0;transition:opacity .18s ease}',
    '.wk-modal.on{opacity:1}',
    '.wk-sheet{width:100%;max-width:520px;max-height:92vh;overflow:auto;background:#FFFDF7;border-radius:18px 18px 0 0;',
    ' padding:16px 16px calc(20px + env(safe-area-inset-bottom,0px));color:#23262B;',
    ' font-family:Pretendard,system-ui,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;word-break:keep-all;overflow-wrap:anywhere;',
    ' transform:translateY(14px);transition:transform .2s ease}',
    '.wk-modal.on .wk-sheet{transform:translateY(0)}',
    '.wk-sheet-head{display:flex;align-items:center;gap:8px;margin-bottom:6px}',
    '.wk-kicker{font-size:11px;font-weight:900;color:#0F766E;letter-spacing:.06em}',
    '.wk-x{margin-left:auto;width:44px;height:44px;border:0;border-radius:12px;background:#F1ECE0;color:#5B5F68;font-size:18px;font-weight:900;cursor:pointer}',
    '.wk-sheet h3{margin:2px 0 4px;font-size:19px;font-weight:900;letter-spacing:-.02em;line-height:1.3}',
    '.wk-sheet .sub{margin:0 0 12px;font-size:12.5px;font-weight:600;color:#6E7480;line-height:1.5}',
    '.wk-prog{display:flex;align-items:center;gap:8px;font-size:12px;font-weight:900;color:#6E7480;margin-bottom:8px}',
    '.wk-dots{display:flex;gap:5px}',
    '.wk-dots i{width:8px;height:8px;border-radius:99px;background:#E0D9C8;display:block}',
    '.wk-dots i.on{background:#0F766E}',
    '.wk-q{font-size:18px;font-weight:800;line-height:1.55;color:#23262B;margin:0 0 12px}',
    '.wk-opts{display:flex;flex-direction:column;gap:8px}',
    '.wk-opt{width:100%;min-height:48px;text-align:left;border:1.5px solid #DCD6C6;background:#fff;border-radius:11px;',
    ' padding:10px 12px;font:700 14.5px/1.4 Pretendard,system-ui,sans-serif;color:#23262B;cursor:pointer;display:flex;gap:9px;align-items:flex-start}',
    '.wk-opt .n{flex:0 0 auto;width:20px;height:20px;border-radius:99px;background:#F1ECE0;color:#6E7480;font-size:11px;font-weight:900;display:grid;place-items:center;margin-top:1px}',
    '.wk-opt.right{border-color:#2F6BFF;background:#EDF3FF}',
    '.wk-opt.right .n{background:#2F6BFF;color:#fff}',
    '.wk-opt.wrong{border-color:#E5356B;background:#FFF0F4}',
    '.wk-opt.wrong .n{background:#E5356B;color:#fff}',
    '.wk-opt.dim{opacity:.5}',
    '.wk-fb{margin-top:10px;font-size:13px;font-weight:700;line-height:1.55;border-radius:11px;padding:10px 12px;display:none}',
    '.wk-fb.on{display:block}',
    '.wk-fb.ok{background:#EDF3FF;color:#1D4ED8}',
    '.wk-fb.no{background:#FFF0F4;color:#B42355}',
    '.wk-fb small{display:block;margin-top:4px;font-size:12px;font-weight:600;color:#4A4F58;line-height:1.5}',
    '.wk-done{text-align:center;padding:12px 4px 2px}',
    '.wk-done .big{font-size:34px;line-height:1.1}',
    '.wk-done .sc{font-size:20px;font-weight:900;margin-top:6px}',
    '.wk-done .msg{font-size:13px;font-weight:600;color:#4A4F58;margin:6px 0 12px;line-height:1.55}',
    '.wk-row{display:flex;gap:8px}',
    '.wk-row .wk-btn{margin-top:0}',
    '@media (min-width:420px){.wk-opts{display:grid;grid-template-columns:1fr 1fr}}',
    '@media (prefers-reduced-motion:reduce){.wk-modal,.wk-sheet{transition:none}}'
  ].join('');

  function ensureCSS() {
    if (!global.document) return;
    if (document.getElementById('wk-style')) return;
    var st = document.createElement('style');
    st.id = 'wk-style';
    st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function kidLabel(k) {
    var def = KID[k];
    return def ? (def.icon + ' ' + def.name) : (k === 'all' ? '' : k);
  }

  function fmtCount(n) { return String(n); }

  function recentLine(it) {
    if (!it || !it.q) return '';
    return it.given ? (it.q + ' · 내 답 ' + it.given) : it.q;
  }

  function buildCard(it, idx, opts) {
    opts = opts || {};
    var card = el('article', 'wk-card');
    card.setAttribute('data-cid', it.cid);

    var top = el('div', 'wk-card-top');
    top.appendChild(el('span', 'wk-rank', String(idx + 1)));
    top.appendChild(el('span', 'wk-name', it.concept.label));
    if (opts.showKids !== false && it.kids && it.kids.length) {
      it.kids.forEach(function (k) {
        if (k === 'all') return;
        var kd = KID[k];
        top.appendChild(el('span', 'wk-kid', kd ? (kd.icon + ' ' + kd.name) : k));
      });
    }
    var meta = [];
    meta.push('틀린 문제 ' + fmtCount(it.wrong) + '개');
    if (it.total >= 2 && it.acc != null) meta.push('정답률 ' + Math.round(it.acc * 100) + '%');
    top.appendChild(el('span', 'wk-meta', meta.join(' · ')));
    card.appendChild(top);

    if (it.concept.why) card.appendChild(el('p', 'wk-why', it.concept.why));

    var tr = trace(it.cid);
    if (tr.chain.length > 1) {
      var tbox = el('div', 'wk-trace');
      tbox.appendChild(el('span', 'lab', '역추적'));
      var parts = tr.chain.map(function (c) { return c.label; });
      /* 마지막(바닥) 개념은 굵게 */
      parts.forEach(function (t, i) {
        if (i) tbox.appendChild(document.createTextNode(' → '));
        if (i === parts.length - 1) tbox.appendChild(el('b', null, t));
        else tbox.appendChild(document.createTextNode(t));
      });
      card.appendChild(tbox);
    }

    var recs = (it.recent || []).slice(0, 2).map(recentLine).filter(Boolean);
    if (recs.length) {
      var r = el('div', 'wk-recent');
      r.appendChild(document.createTextNode('최근 틀린 문제: '));
      recs.forEach(function (line, i) {
        if (i) r.appendChild(document.createElement('br'));
        r.appendChild(el('b', null, line));
      });
      card.appendChild(r);
    }

    if (tr.drill) {
      var b = el('button', 'wk-btn', '기초 3문제 바로 다지기');
      b.type = 'button';
      b.addEventListener('click', function () {
        openDrill(tr.drill.id, { app: (opts.app || (opts.apps && opts.apps[0]) || null), kid: (opts.kid || it.kids[0]), onDone: opts.onDone });
      });
      card.appendChild(b);
    } else if (it.concept.noDrill) {
      card.appendChild(el('div', 'wk-foot', '단원 이름을 적어서 사진을 다시 올리면 기초 개념까지 짚어 드려요.'));
    } else {
      card.appendChild(el('div', 'wk-foot', '이 개념의 기초 문제는 아직 없어요.'));
    }
    return card;
  }

  function panel(host, opts) {
    if (!host || !global.document) return;
    ensureCSS();
    opts = opts || {};
    while (host.firstChild) host.removeChild(host.firstChild);

    var box = el('section', 'wk-panel');
    box.setAttribute('aria-label', opts.title || '오늘의 약점');
    var h = el('div', 'wk-h');
    h.appendChild(el('h3', null, opts.title || '오늘의 약점 TOP 3 · 역추적 처방'));
    h.appendChild(el('p', null, opts.sub || '틀린 문제에서 기초 개념까지 거슬러 짚어 드려요'));
    box.appendChild(h);

    var limit = opts.limit || 3;
    var list = summary({ apps: opts.apps, kid: opts.kid, limit: limit, only: opts.only });

    if (!list.length) {
      box.appendChild(el('div', 'wk-empty', opts.emptyText ||
        '아직 모인 오답이 없어요. 문제를 풀면 여기에 약점 TOP 3가 쌓여요.'));
    } else {
      var wrap = el('div', 'wk-list');
      list.forEach(function (it, i) {
        wrap.appendChild(buildCard(it, i, { apps: opts.apps, kid: opts.kid, app: opts.app, onDone: opts.onDone }));
      });
      box.appendChild(wrap);
      if (opts.foot !== false) box.appendChild(el('div', 'wk-foot', '이 기기에 저장돼요 · 틀린 기록이 쌓일수록 더 정확해져요'));
    }
    host.appendChild(box);
    return list;
  }

  function inlineHint(host, opts) {
    if (!host || !global.document) return false;
    opts = opts || {};
    ensureCSS();
    while (host.firstChild) host.removeChild(host.firstChild);
    host.hidden = false;

    var list = summary({ apps: opts.apps, kid: opts.kid, limit: 1, only: opts.concept ? [opts.concept] : null });
    if (!list.length) { host.hidden = true; return false; }
    var it = list[0];
    var tr = trace(it.cid);

    var box = el('div', 'wk-panel wk-inline');
    var top = el('div', 'wk-card-top');
    top.appendChild(el('span', 'wk-kid', '지금 약한 곳'));
    top.appendChild(el('span', 'wk-name', it.concept.label));
    box.appendChild(top);
    if (it.concept.why) box.appendChild(el('p', 'wk-why', it.concept.why));
    if (tr.chain.length > 1) {
      var tbox = el('div', 'wk-trace');
      tbox.appendChild(el('span', 'lab', '먼저'));
      var last = tr.chain[tr.chain.length - 1];
      tbox.appendChild(document.createTextNode(' '));
      tbox.appendChild(el('b', null, last.label));
      box.appendChild(tbox);
    }
    var row = el('div', 'wk-row');
    if (tr.drill) {
      var b = el('button', 'wk-btn', '기초 3문제');
      b.type = 'button';
      b.addEventListener('click', function () {
        openDrill(tr.drill.id, { app: opts.app || (opts.apps && opts.apps[0]), kid: opts.kid, onDone: opts.onDone });
      });
      row.appendChild(b);
    }
    var b2 = el('button', 'wk-btn ghost', '약점 TOP 3');
    b2.type = 'button';
    b2.addEventListener('click', function () {
      openPanel({ apps: opts.apps, kid: opts.kid, app: opts.app, limit: 3,
        title: '지금 약한 곳 TOP 3', sub: '틀린 문제에서 기초 개념까지 짚어 봐요' });
    });
    row.appendChild(b2);
    box.appendChild(row);
    host.appendChild(box);
    return true;
  }

  /* ---------- 시트 공통 ---------- */
  var sheetState = { lastFocus: null };

  function sheetOpen(inner, label) {
    ensureCSS();
    var back = el('div', 'wk-modal');
    back.setAttribute('role', 'dialog');
    back.setAttribute('aria-modal', 'true');
    back.setAttribute('aria-label', label || '약점');
    var box = el('div', 'wk-sheet');
    box.appendChild(inner);
    back.appendChild(box);
    document.body.appendChild(back);
    sheetState.lastFocus = document.activeElement;
    requestAnimationFrame(function () { back.classList.add('on'); });
    var close = function () {
      back.classList.remove('on');
      setTimeout(function () {
        if (back.parentNode) back.parentNode.removeChild(back);
        if (sheetState.lastFocus && sheetState.lastFocus.focus) { try { sheetState.lastFocus.focus(); } catch (e) {} }
      }, 190);
      document.removeEventListener('keydown', onKey);
    };
    function onKey(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', onKey);
    back.addEventListener('click', function (e) { if (e.target === back) close(); });
    var x = box.querySelector('[data-wk-close]');
    if (x) { try { x.focus(); } catch (e) {} }
    box.addEventListener('click', function (e) {
      if (e.target.closest('[data-wk-close]')) close();
    });
    return { back: back, box: box, close: close };
  }

  function closeButton() {
    var b = el('button', 'wk-x', '✕');
    b.type = 'button';
    b.setAttribute('data-wk-close', '1');
    b.setAttribute('aria-label', '닫기');
    return b;
  }

  function openPanel(opts) {
    if (!global.document) return;
    opts = opts || {};
    var frag = document.createDocumentFragment();
    var head = el('div', 'wk-sheet-head');
    head.appendChild(el('span', 'wk-kicker', '약점 노트'));
    head.appendChild(closeButton());
    frag.appendChild(head);

    var body = el('div');
    frag.appendChild(body);
    var s = sheetOpen(frag, '약점 노트');
    panel(body, opts);
    return s;
  }

  /* ---------- 기초 3문제 ---------- */
  function plain(s) { return String(s == null ? '' : s).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim(); }

  function openDrill(cid, opts) {
    if (!global.document) return;
    opts = opts || {};
    var tr = trace(cid);
    if (!tr.drill) return;
    var concept = tr.drill;
    var items = concept.drill.slice(0, 3);
    var idx = 0, right = 0, answered = false;

    var frag = document.createDocumentFragment();
    var head = el('div', 'wk-sheet-head');
    head.appendChild(el('span', 'wk-kicker', '기초 3문제 · ' + (APP_NAME[opts.app] || '기초 다지기')));
    head.appendChild(closeButton());
    frag.appendChild(head);

    var h3 = el('h3', null, concept.label);
    frag.appendChild(h3);
    var sub = el('p', 'sub', concept.why || '');
    frag.appendChild(sub);

    var prog = el('div', 'wk-prog');
    var progTxt = el('span', null, '1 / 3');
    var dots = el('div', 'wk-dots');
    for (var i = 0; i < 3; i++) dots.appendChild(el('i'));
    prog.appendChild(progTxt); prog.appendChild(dots);
    frag.appendChild(prog);

    var qEl = el('p', 'wk-q');
    frag.appendChild(qEl);
    var optBox = el('div', 'wk-opts');
    frag.appendChild(optBox);
    var fb = el('div', 'wk-fb');
    fb.setAttribute('role', 'status');
    fb.setAttribute('aria-live', 'polite');
    frag.appendChild(fb);
    var next = el('button', 'wk-btn wk-next', '다음 문제');
    next.type = 'button';
    next.hidden = true;
    frag.appendChild(next);

    var doneBox = el('div', 'wk-done');
    doneBox.hidden = true;
    frag.appendChild(doneBox);

    var sheet = sheetOpen(frag, '기초 3문제');

    function paintDots() {
      Array.prototype.forEach.call(dots.children, function (d, i) {
        d.className = i < idx ? 'on' : '';
      });
    }

    function paint() {
      answered = false;
      var it = items[idx];
      progTxt.textContent = (idx + 1) + ' / 3';
      paintDots();
      qEl.textContent = it.q;
      fb.className = 'wk-fb';
      fb.textContent = '';
      next.hidden = true;
      while (optBox.firstChild) optBox.removeChild(optBox.firstChild);
      it.opts.forEach(function (txt, i) {
        var b = el('button', 'wk-opt');
        b.type = 'button';
        b.appendChild(el('span', 'n', String(i + 1)));
        b.appendChild(el('span', null, txt));
        b.setAttribute('aria-label', (i + 1) + '번 보기: ' + txt);
        b.addEventListener('click', function () { choose(i, b); });
        optBox.appendChild(b);
      });
    }

    function choose(i, btn) {
      if (answered) return;
      answered = true;
      var it = items[idx];
      var ok = (i === it.ans);
      Array.prototype.forEach.call(optBox.children, function (b, j) {
        b.disabled = true;
        if (j === it.ans) b.classList.add('right');
        else if (j === i) b.classList.add('wrong');
        else b.classList.add('dim');
      });
      fb.className = 'wk-fb on ' + (ok ? 'ok' : 'no');
      fb.innerHTML = '';
      fb.appendChild(document.createTextNode(ok ? '○ 정답이에요!' : '× 아쉬워요. 정답은 ' + it.opts[it.ans] + '예요.'));
      var small = el('small', null, it.why || '');
      fb.appendChild(small);
      if (ok) right++;
      if (opts.app) record(opts.app, opts.kid || 'all', concept.id, ok, { q: it.q, given: it.opts[i] });
      next.hidden = false;
      next.focus && next.focus();
    }

    function finish() {
      progTxt.textContent = '3 / 3';
      paintDots();
      qEl.textContent = '';
      while (optBox.firstChild) optBox.removeChild(optBox.firstChild);
      fb.className = 'wk-fb';
      next.hidden = true;
      doneBox.hidden = false;
      while (doneBox.firstChild) doneBox.removeChild(doneBox.firstChild);
      doneBox.appendChild(el('div', 'big', right === 3 ? '🌟' : '💪'));
      doneBox.appendChild(el('div', 'sc', '3문제 중 ' + right + '문제 정답'));
      doneBox.appendChild(el('div', 'msg', right === 3
        ? '기초가 단단해졌어요. 이제 원래 문제로 돌아가요.'
        : right === 2 ? '거의 다 왔어요. 한 번 더 하면 손에 익어요.'
        : '괜찮아요. 설명을 읽고 한 번 더 해 봐요.'));
      var row = el('div', 'wk-row');
      var again = el('button', 'wk-btn ghost', '한 번 더');
      again.type = 'button';
      again.addEventListener('click', function () {
        idx = 0; right = 0;
        doneBox.hidden = true;
        paint();
      });
      var close = el('button', 'wk-btn', '닫기');
      close.type = 'button';
      close.addEventListener('click', function () { sheet.close(); if (opts.onDone) opts.onDone(right); });
      row.appendChild(again); row.appendChild(close);
      doneBox.appendChild(row);
    }

    next.addEventListener('click', function () {
      idx++;
      if (idx >= items.length) finish();
      else paint();
    });

    paint();
    return sheet;
  }

  /* ============================================================
     6. 단원 이름 → 개념
     ============================================================ */
  var RULES = [
    [/(소인수|최대공약수|최소공배수|공약수|공배수|약수|배수)/, 'm1-prime'],
    [/(분수).*(곱|나눗|나누|÷|\/)/, 'frac-muldiv'],
    [/(분수).*(덧|빼|더하|빼기|\+|-|−)/, 'frac-op'],
    [/(분수|통분|약분)/, 'frac-op'],
    [/(소수).*(곱|나누|덧|빼|\+|-|−)/, 'decimal-op'],
    [/(순환소수)/, 'm2-repeat'],
    [/(소수)/, 'decimal-op'],
    [/(받아내림|받아내리|뺄셈|빼기|−)/, 'sub-borrow'],
    [/(받아올림|받아올리|덧셈|더하기|\+)/, 'add-carry'],
    [/(구구단|곱셈|곱하기|×)/, 'gugudan'],
    [/(나눗셈|나누기|÷)/, 'divide'],
    [/(시계|몇 시|시간)/, 'clock'],
    [/(들이|무게|mL|kg|리터|그램)/i, 'measure'],
    [/(넓이|둘레)/, 'geometry-area'],
    [/(각도|직각|예각|둔각|평행|삼각형|사각형|다각형|도형|반지름|지름|원주)/, 'geometry'],
    [/(규칙|수열)/, 'rule-num'],
    [/(이차방정식)/, 'm3-quadeq'],
    [/(부등식|연립)/, 'm2-ineq'],
    [/(인수분해|곱셈공식)/, 'm3-factor'],
    [/(이차함수)/, 'm3-quadfunc'],
    [/(방정식|문자와 식|일차식|등식)/, 'm1-algebra'],
    [/(함수|그래프|정비례|반비례)/, 'm2-linefunc'],
    [/(좌표|사분면)/, 'm1-coord'],
    [/(정수|음수|유리수)/, 'm1-int'],
    [/(확률|경우의 수)/, 'm2-prob'],
    [/(평균|중앙값|최빈값|자료|대푯값)/, 'm1-stats'],
    [/(닮음|피타고라스|삼각비|비율|비례식)/, 'm2-similar'],
    [/(제곱근|루트|√)/, 'm3-sqrt'],
    [/(지수|거듭제곱)/, 'm2-expr'],
    [/(원의 성질|원주각|중심각)/, 'm3-circle'],
    [/(자리값|자리|큰 수|세 자리|두 자리)/, 'num-place']
  ];

  function classify(text) {
    var t = String(text || '');
    if (!t) return 'math-etc';
    var hit = null;
    for (var i = 0; i < RULES.length; i++) {
      if (!RULES[i][1]) continue;
      if (RULES[i][0].test(t)) {
        /* '단원'의 '원' 같은 오탐을 피하려고 원 관련 규칙은 위에서 이미 좁혔다 */
        hit = RULES[i][1];
        break;
      }
    }
    if (hit === 'm2-repeat') {
      /* '소수'가 소수(素數)인지 소수(小數)인지 애매하면 단원 이름의 앞뒤로 판단 */
      if (/소인수|소수들|소수로/.test(t)) hit = 'm1-prime';
    }
    return hit || 'math-etc';
  }

  /* ============================================================
     7. 초기화
     ============================================================ */
  load();
  /* CATALOG 각 항목에 id 부여 */
  Object.keys(CATALOG).forEach(function (k) { CATALOG[k].id = k; });

  global.Weakness = {
    CATALOG: CATALOG,
    KIDS: KID,
    record: record,
    evidence: evidence,
    register: register,
    summary: summary,
    trace: trace,
    chainLabels: chainLabels,
    panel: panel,
    inlineHint: inlineHint,
    openDrill: openDrill,
    openPanel: openPanel,
    classify: classify,
    kidLabel: kidLabel,
    _key: LS_KEY
  };
})(typeof window !== 'undefined' ? window : this);
