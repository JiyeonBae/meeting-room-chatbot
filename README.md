# 회의실 — 멀티 에이전트 기획 검토 챗봇 (프론트엔드)

PD·작가·조연출·편집자·CG 다섯 역할이 기획안을 두고 토론하는 과정을
**역할별 말풍선** + **실시간 반영되는 기획서 카드**로 보여주는 React UI입니다.

## 실행 방법 (VS Code)

```bash
npm install
npm run dev
```

브라우저에서 http://localhost:5173 가 자동으로 열립니다.

- 빌드: `npm run build` → `dist/`
- 빌드 미리보기: `npm run preview`

> Node.js 18 이상 권장.

## 폴더 구조

```
.
├─ index.html
├─ package.json
├─ vite.config.js
└─ src/
   ├─ main.jsx       # 진입점
   ├─ App.jsx        # 전체 UI (말풍선 · 기획서 카드 · 입력 · 회의록)
   └─ session.js     # 데모용 세션 데이터 (백엔드 응답 예시)
```

## 주요 기능

- **역할별 말풍선** — 역할마다 색·아바타 구분, 라운드(R1~R6) 표시
- **라운드 선택 보기** — 채팅 상단 `전체 / R1 … R6` 로 특정 라운드만, 그 시점의 기획서 카드 상태 확인
- **기획서 카드** — 작품명·촬영기간·예산·CG 방향 등을 카드로. 턴이 끝날 때
  변경된 필드가 색 플래시 + `R3 변경` 뱃지 + `이전값 → 새값` diff + `쟁점/확정/신규` 태그
- **입력** — 텍스트 + **PDF/텍스트 첨부**(PDF는 pdf.js 로 브라우저에서 텍스트 추출)
- **최종 회의록** 모달

## 백엔드 연결 (실시간 채팅)

`src/App.jsx` 의 `sendToBackend()` 가 연결 지점입니다. 현재는 `null` 을 반환하는 stub 입니다.

```js
const sendToBackend = async (payload) => {
  const res = await fetch("/api/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),     // { query, attachment }
  });
  return await res.json();
};
```

백엔드가 새 라운드의 메시지/기획서를 돌려주면:

```js
const data = await sendToBackend({ query, attachment });
data.new_messages.forEach(m => setExtraMsgs(prev => [...prev, m])); // 말풍선 추가
setViewRound(null);
setFlashRound(data.round);   // 턴 종료 → 카드 해당 필드 색 플래시
// 구조화된 기획서를 주면: setFields(data.fields)
```

스트리밍(SSE/WebSocket)이라면 에이전트 메시지를 받을 때마다 `setExtraMsgs` 로
하나씩 append 하고, 라운드가 끝나는 시점에 `setFlashRound(round)` 를 호출하면 됩니다.

## 데이터 형태 (session.js / 백엔드 응답)

```
{
  sessionId, proposalText, currentQuery,
  conversation: [{ role:"agent"|"user", agent, content, round, ts }, ...],
  conflicts: [{ agents, category, desc, resolved }, ...],
  minutes: "마크다운 회의록",
  rounds: [1,2,3,4,5,6]
}
```

기획서 카드의 필드/라운드별 변경 매핑은 `App.jsx` 상단의
`BASE_FIELDS`, `ROUND_PATCHES` 에서 정의합니다. 백엔드가 구조화된 기획서를 직접 주는
구조라면 이 부분을 백엔드 응답으로 대체하면 됩니다.
