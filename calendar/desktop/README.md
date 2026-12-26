# 일정 앱 — desktop 화면

desktop 틀의 칸(QtWebEngine) 안에서 도는 일정 앱 화면. React 19 + Ant Design 6.7.4 compact(시안 token — memo-test 와 같은
`theme.js`·`proto.css`), vite 7. 본체와는 틀이 넣는 `window.ium`(SDK)으로만 말한다.

```
desktop/
  web/            원본(src/·test/·package.json·vite.config.js) — node_modules 는 여기 두지 않는다(묶음 복사 상한)
  dist/           빌드 산출물. manifest 의 screens.desktop = desktop/dist/index.html
  Dockerfile.build, build.sh
```

## 빌드·시험

```
./build.sh        # container 안에서: npm install(이 단계만 network) → node --test(단위 시험, --network none) → dist/ 꺼내기
```

host 에 node 가 없어도 된다. 단위 시험(`web/test/lib.test.js`)은 화면·SDK 없이 `web/src/lib.js`(날짜 셈·달 격자·띠/칩 배치·
알람 시각·저장 본문)만 본다.

## 구조

| file | 하는 일 |
|---|---|
| `src/lib.js` | 그리는 것과 무관한 계산 전부(시험 대상) |
| `src/store.js` | collection `events` 를 칸의 기억에 비춤: 기간 query(쪽 넘김)·쓰기 응답·`ium.onChange`·`ium.onResync`(보는 기간 다시 읽기). 같은 record 는 version 큰 쪽, 지운 것은 묘비로 |
| `src/main.jsx` | 앱 껍데기: 맨 윗줄(틀 고정 단추 자리 비움)·보기 전환·키보드·`setMenu`·`setDocumentTitle`·지우기+되돌리기 |
| `src/MonthView.jsx` | 넓은 칸의 달 격자(주 줄 = CSS grid, 띠·칩·「+N」) |
| `src/NarrowView.jsx` | 좁은·낮은 칸: 작은 달(점) + 일정 목록 |
| `src/AlarmsView.jsx` | 다가오는 알람 |
| `src/Editor.jsx` | 편집기(409·404·422·507 처리)·하루 목록 |

## 화면 규칙

- **폭·높이**: 칸 폭 ≥ 460 이고 높이 ≥ 260 이면 달 격자, 아니면 작은 달 + 목록(높이 < 330 이면 목록만). 맨 윗줄은 폭 640·420·240
  에서 글 단추 → icon 단추 → 최소(‹ 달 › +)로 줄인다. 달 격자의 열 폭이 104px 보다 좁으면 칩의 시각을 빼고 이름만 둔다.
- **칸 한 줄 수**는 주 줄 높이에서 셈한다(줄 17px). 넘친 칸은 마지막 줄이 「+N」 — 누르면 그 날 목록.
- **맨 윗줄 양끝**은 `--ium-inset-top-left-w`·`--ium-inset-top-right-w`(+높이)만큼 비운다. 대화 상자도 위 inset 아래에서 연다.
- **날 누르기**: 빈 날 → 새 일정, 일정 있는 날 → 하루 목록. 칩·띠·목록 줄 → 편집기.
- **키보드**(입력 칸 밖, 대화 상자 없을 때): 화살표 날 옮기기 · Enter 날 열기 · N 새 일정 · PageUp/PageDown 달 · T/Home 오늘 ·
  Delete 초점 둔 일정 지우기(되돌리기 알림) · Esc 대화 상자 닫기 · 편집기 Ctrl+Enter 저장.
- **⋯ menu**(`setMenu`): 새 일정(Ctrl+N) · 오늘로 · 이전/다음 달 · 달력/알람 보기 · 취소한 일정 보기.
- **문서 이름**(`setDocumentTitle`): 「2026년 12월」 또는 「알람」.
