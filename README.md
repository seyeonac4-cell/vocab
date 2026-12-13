# 📚 윤진 영단어 암기·시험

`pokemon-quest` 대시보드에서 **독립 앱**으로 나온 공부 앱입니다. 안드로이드 크롬에서
주소를 열고 **⋮ → 홈 화면에 추가 → 설치**를 고르면 크롬 마크 없는 진짜 앱(WebAPK)으로 깔립니다.

- 라이브: <https://seyeonac4-cell.github.io/vocab/>
- 매니페스트 `id`·`start_url`·`scope`: 모두 `/vocab/`
- 서비스 워커: `sw.js` (범위 `/vocab/`, 껍데기만 캐시 · 네트워크 우선)
- 아이콘: `assets/vocab/`
- 정기 자동 반영: `vocab-data.json` 은 항상 `https://seyeonac4-cell.github.io/pokemon-quest/vocab-data.json` 를 먼저 읽고, 실패하면 이 저장소의 사본을 씁니다.

## 파일

| 파일 | 역할 |
| --- | --- |
| `index.html` | 앱 본체 |
| `study-key.js` | 공용 스크립트 |
| `weakness-tracker.js` | 공용 스크립트 |
| `pwa-install.js` | 공용 스크립트 |

## 데이터 연동

- `vocab-data.json` — 포켓몬 퀘스트 원본을 먼저 fetch하고 실패할 때만 `./vocab-data.json` 로 폴백합니다.
