import React, { useState, useEffect, useRef, useMemo } from "react";

/* ------------------------------------------------------------------ */
/*  세션 데이터 (백엔드 응답 예시 — 프론트 데모용으로 임베드)              */
/*  실제 연동 시 sendToBackend() 의 fetch 로 교체하세요.                  */
/* ------------------------------------------------------------------ */
import { SESSION } from "./session.js";

/* ------------------------------------------------------------------ */
/*  역할(에이전트) 메타                                                  */
/* ------------------------------------------------------------------ */
const AGENTS = {
  "PD":            { short: "PD",  color: "#2b82c9", tint: "#dceffb", name: "PD" },
  "작가":          { short: "작",  color: "#3a4a7a", tint: "#e3e7f1", name: "작가" },
  "조연출":        { short: "조",  color: "#5a6b3b", tint: "#e6ebde", name: "조연출" },
  "편집자":        { short: "편",  color: "#8a4a6e", tint: "#f1e2ec", name: "편집자" },
  "CG/그래픽 담당": { short: "CG",  color: "#1f9b9b", tint: "#d9efef", name: "CG/그래픽" },
  "system":        { short: "SYS", color: "#5d6b78", tint: "#e3eaf0", name: "기획 요청" },
  "나":            { short: "나",  color: "#16293b", tint: "#dde7ef", name: "나" },
};
const meta = (a) => AGENTS[a] || AGENTS["system"];

/* ------------------------------------------------------------------ */
/*  기획서 카드 — 기본 필드 + 라운드별 변경 기록                          */
/* ------------------------------------------------------------------ */
const BASE_FIELDS = [
  { key: "title",    label: "작품명",     value: "흙의 기억" },
  { key: "format",   label: "형식",       value: "60분 휴먼 다큐멘터리" },
  { key: "schedule", label: "편성",       value: "주 1편 · 총 6편 시리즈" },
  { key: "shoot",    label: "촬영 기간",  value: "6주 밀착 취재" },
  { key: "tone",     label: "촬영 톤",    value: "자연광 위주 · 잔잔한 톤" },
  { key: "budget",   label: "예산",       value: "3억 원" },
  { key: "cg",       label: "CG 방향",    value: "타이틀 그래픽 수준 최소화" },
  { key: "air",      label: "방영 목표",  value: "6월 말" },
];

// 각 라운드가 끝날 때 카드에 반영되는 변경 (실시간 채팅 시 턴 종료 시점에 적용)
const ROUND_PATCHES = {
  1: [{ key: "shoot", value: "6주 밀착 취재", status: "쟁점", note: "PD: 6주·3억·6월말은 제작 리스크 큼" }],
  2: [{ key: "shoot", value: "6주 → 8주 연장 검토", status: "쟁점", note: "PD 8주 제안 · 작가 6주 고수 · 조연출 리스크 우려" }],
  3: [
    { key: "shoot",   value: "6주 확정", status: "확정", note: "8주 연장 기각, 6주 유지 최종 결정" },
    { key: "density", label: "제작 밀도", value: "서사 전환점 질적 집중", status: "신규", note: "1~3주 관계·충돌 / 4~6주 성찰·결단" },
  ],
  4: [{ key: "cg", value: "자체 제작 전환 검토", status: "쟁점", note: "VFX 외주 단가 인상 → 자체제작 영향 검토 요청" }],
  5: [{ key: "cg", value: "VFX 외주 고수 · 질감 중심 미니멀", status: "확정", note: "자체제작 기각 (일정·품질 리스크), 타이틀 그래픽 한정" }],
  6: [{ key: "risk", label: "리스크 관리", value: "현장 준비 +3일 · 합성 전문가 1명 추가", status: "확정", note: "외주 안정화 위한 예산·인력 배분 승인" }],
};

const STATUS_STYLE = {
  "쟁점": { bg: "#fbe9d6", fg: "#9a4b16", dot: "#d97b2e" },
  "확정": { bg: "#dfeede", fg: "#2f6b3a", dot: "#3a8c4c" },
  "신규": { bg: "#e3e7f5", fg: "#39468a", dot: "#4a5bbf" },
};

// 누적 적용: maxRound 까지의 모든 패치를 BASE_FIELDS 에 반영
function buildFields(maxRound, glowRound = null) {
  let next = BASE_FIELDS.map((f) => ({ ...f, changedRound: null, glow: false }));
  for (let r = 1; r <= maxRound; r++) {
    const patches = ROUND_PATCHES[r];
    if (!patches) continue;
    patches.forEach((p) => {
      const i = next.findIndex((f) => f.key === p.key);
      if (i >= 0) next[i] = { ...next[i], prevValue: next[i].value, value: p.value, status: p.status, note: p.note, changedRound: r, glow: r === glowRound };
      else next.push({ key: p.key, label: p.label, value: p.value, status: p.status, note: p.note, changedRound: r, glow: r === glowRound });
    });
  }
  return next;
}

/* ================================================================== */
function App() {
  const conv = SESSION.conversation;
  const maxRound = SESSION.rounds[SESSION.rounds.length - 1];

  // 데모: 임베드된 대화는 '완료된 상태'로 전부 표시. 사용자가 보낸 메시지는 뒤에 추가.
  const [extraMsgs, setExtraMsgs] = useState([]);
  const shownMsgs = useMemo(() => [...conv, ...extraMsgs], [conv, extraMsgs]);
  const maxShownRound = useMemo(() => shownMsgs.reduce((a, m) => Math.max(a, m.round), 1), [shownMsgs]);

  // 새 턴이 들어오면 변경된 기획서 필드를 잠깐 색으로 플래시
  const [flashRound, setFlashRound] = useState(null);

  // 카드
  const [fields, setFields] = useState(() => buildFields(maxRound));
  const [appliedRound, setAppliedRound] = useState(maxRound);
  const [minutesDoc, setMinutesDoc] = useState(null); // 모달에 띄울 회의록 markdown (null이면 닫힘)

  // 좌측 패널 보기: "chat" = 대화 세션, "conflict" = 충돌 세션
  const [tab, setTab] = useState("chat");

  const displayMsgs = shownMsgs;

  // 입력
  const [input, setInput] = useState("");
  const [attachment, setAttachment] = useState(null);
  const [pdfBusy, setPdfBusy] = useState(false);

  const scrollRef = useRef(null);

  /* ---- 충돌 카드 → 해당 라운드 대화로 점프 ---- */
  const scrollToRound = (r) => {
    setTab("chat");
    // 탭 전환 후 DOM이 그려질 시간을 준 뒤 스크롤
    window.setTimeout(() => {
      const el = document.getElementById(`round-anchor-${r}`);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  };

  /* ---- 폰트 주입 ---- */
  useEffect(() => {
    const id = "kk-fonts";
    if (!document.getElementById(id)) {
      const l = document.createElement("link");
      l.id = id; l.rel = "stylesheet";
      l.href = "https://fonts.googleapis.com/css2?family=Gowun+Batang:wght@400;700&family=IBM+Plex+Sans+KR:wght@300;400;500;600;700&display=swap";
      document.head.appendChild(l);
    }
  }, []);

  /* ---- 카드 = 최신 라운드 시점의 누적 상태. flashRound 만 색 플래시 ---- */
  useEffect(() => {
    setFields(buildFields(maxShownRound, flashRound));
    setAppliedRound(maxShownRound);
    if (flashRound != null) {
      const t = window.setTimeout(() => {
        setFields((prev) => prev.map((f) => ({ ...f, glow: false })));
        setFlashRound(null);
      }, 1700);
      return () => window.clearTimeout(t);
    }
  }, [flashRound, maxShownRound]);

  /* ---- 스크롤 따라가기 ---- */
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [displayMsgs.length, pdfBusy]);

  /* ---- PDF 텍스트 추출 ---- */
  const loadPdfJs = () =>
    new Promise((resolve, reject) => {
      if (window.pdfjsLib) return resolve(window.pdfjsLib);
      const s = document.createElement("script");
      s.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
      s.onload = () => {
        try { window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js"; } catch (e) {}
        resolve(window.pdfjsLib);
      };
      s.onerror = reject;
      document.head.appendChild(s);
    });

  const handleFile = async (file) => {
    if (!file) return;
    if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
      setPdfBusy(true);
      try {
        const pdfjs = await loadPdfJs();
        const buf = await file.arrayBuffer();
        const pdf = await pdfjs.getDocument({ data: buf }).promise;
        let text = "";
        for (let p = 1; p <= pdf.numPages; p++) {
          const page = await pdf.getPage(p);
          const c = await page.getTextContent();
          text += c.items.map((it) => it.str).join(" ") + "\n";
        }
        setAttachment({ name: file.name, text: text.trim(), pages: pdf.numPages });
      } catch (e) {
        setAttachment({ name: file.name, text: "", error: true });
      } finally {
        setPdfBusy(false);
      }
    } else {
      const text = await file.text();
      setAttachment({ name: file.name, text });
    }
  };

  /* ---- 백엔드 연동 자리 (실제 구현은 실시간 채팅) ----
     아래 sendToBackend 가 새 라운드의 에이전트 메시지들과 변경된 기획서를 돌려주면,
     - setExtraMsgs 로 말풍선을 붙이고
     - setFlashRound(round) 로 카드 색을 플래시.
       예)
       const data = await sendToBackend({ query, attachment });
       data.new_messages.forEach(m => setExtraMsgs(prev => [...prev, m]));
       setFlashRound(data.round);   // 턴 종료 → 해당 필드 색 플래시
       // 또는 백엔드가 구조화된 기획서를 주면 setFields(data.fields) 로 직접 교체
  */
  const sendToBackend = async (payload) => {
    // const res = await fetch("/api/session", {
    //   method: "POST",
    //   headers: { "Content-Type": "application/json" },
    //   body: JSON.stringify(payload),
    // });
    // return await res.json();
    return null; // 프론트 데모에서는 응답 없음
  };

  const send = async () => {
    if (!input.trim() && !attachment) return;
    const lastRound = shownMsgs[shownMsgs.length - 1]?.round || 0;
    const nextRound = lastRound + 1;
    const userMsg = {
      role: "user", agent: "나", round: nextRound,
      content: input.trim() || `[첨부 파일] ${attachment?.name}`,
      attachment: attachment ? { name: attachment.name, pages: attachment.pages, error: attachment.error } : null,
      ts: new Date().toISOString(),
    };
    setExtraMsgs((m) => [...m, userMsg]);
    const query = input.trim();
    const att = attachment;
    setInput("");
    setAttachment(null);

    const pending = { role: "agent", agent: "system", round: nextRound, content: "__PENDING__", ts: new Date().toISOString() };
    setExtraMsgs((m) => [...m, pending]);
    const data = await sendToBackend({ query, attachment: att });
    setExtraMsgs((m) => m.map((x) => (x === pending ? { ...x, content: "백엔드 연결 시 PD·작가·조연출·편집자·CG 에이전트의 응답이 실시간으로 채워지고, 턴이 끝나면 우측 기획서 카드의 변경 필드가 색으로 표시됩니다. (현재는 프론트엔드 데모)" } : x)));
  };

  return (
    <div style={S.root}>
      <style>{CSS}</style>

      {/* ===== 헤더 ===== */}
      <header style={S.header}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
          <span style={S.logoDot} />
          <h1 style={S.h1}>회의실</h1>
          <span style={S.sub}>멀티 에이전트 기획 검토</span>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          {Object.entries(AGENTS).filter(([k]) => ["PD","작가","조연출","편집자","CG/그래픽 담당"].includes(k)).map(([k, m]) => (
            <span key={k} style={{ ...S.legend, color: m.color, borderColor: m.color }}>{m.name}</span>
          ))}
        </div>
      </header>

      {/* ===== 본문 ===== */}
      <div style={S.body}>
        {/* ----- 좌측: 대화 / 충돌 세션 ----- */}
        <section style={S.chatCol}>
          {/* 세션 전환 탭 */}
          <div style={S.tabBar}>
            <button onClick={() => setTab("chat")}
              style={{ ...S.tab, ...(tab === "chat" ? S.tabOn : {}) }}>대화 세션</button>
            <button onClick={() => setTab("conflict")}
              style={{ ...S.tab, ...(tab === "conflict" ? S.tabOn : {}) }}>충돌 세션</button>
          </div>

          {tab === "chat" ? (
            <div ref={scrollRef} style={S.thread}>
              {displayMsgs.map((m, i) => {
                const next = displayMsgs[i + 1];
                const roundEnd = m.content !== "__PENDING__" && next && next.round !== m.round;
                const prevMsg = displayMsgs[i - 1];
                const roundStart = !prevMsg || prevMsg.round !== m.round;
                return (
                  <React.Fragment key={i}>
                    {roundStart && <div id={`round-anchor-${m.round}`} style={{ scrollMarginTop: 12 }} />}
                    <Bubble m={m} prev={displayMsgs[i - 1]} />
                    {roundEnd && (
                      <div style={S.roundEnd}>
                        <span style={S.roundEndLine} />
                        <span style={S.roundEndLabel}>R{m.round}</span>
                        <span style={S.roundEndLine} />
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
              {pdfBusy && <div style={S.typing}>PDF 텍스트 추출 중…</div>}
            </div>
          ) : (
            <div style={S.thread}>
              <ConflictList conflicts={SESSION.conflicts} onJump={scrollToRound} />
            </div>
          )}

          {/* 입력 바 — 대화 세션에서만 노출 */}
          {tab === "chat" && (
          <div style={S.inputWrap}>
            {attachment && (
              <div style={S.chip}>
                <span style={{ fontWeight: 600 }}>📄 {attachment.name}</span>
                {attachment.pages ? <span style={S.chipMeta}>{attachment.pages}p · {attachment.text.length.toLocaleString()}자</span> : null}
                {attachment.error ? <span style={{ ...S.chipMeta, color: "#2b82c9" }}>추출 실패(파일만 첨부)</span> : null}
                <button style={S.chipX} onClick={() => setAttachment(null)}>✕</button>
              </div>
            )}
            <div style={S.inputRow}>
              <label style={S.attachBtn} title="PDF / 텍스트 첨부">
                <input type="file" accept=".pdf,.txt,text/plain,application/pdf" style={{ display: "none" }}
                  onChange={(e) => handleFile(e.target.files?.[0])} />
                ＋
              </label>
              <textarea
                style={S.textarea}
                rows={1}
                placeholder="기획안이나 추가 요청을 입력하세요 (PDF·텍스트 첨부 가능)…"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
              />
              <button style={S.sendBtn} onClick={send}>보내기</button>
            </div>
          </div>
          )}
        </section>

        {/* ----- 사이드: 기획서 카드 ----- */}
        <aside style={S.side}>
          <div style={S.card}>
            <div style={S.cardHead}>
              <div>
                <div style={S.cardKicker}>기획서 · 합의 결과</div>
                <h2 style={S.cardTitle}>흙의 기억</h2>
              </div>
              <span style={S.roundBadge}>R{appliedRound}</span>
            </div>

            <div style={S.fieldList}>
              {fields.map((f) => {
                const st = f.status ? STATUS_STYLE[f.status] : null;
                return (
                  <div key={f.key} className={f.glow ? "kk-glow" : ""} style={{ ...S.field, ...(f.changedRound ? S.fieldChanged : {}) }}>
                    <div style={S.fieldTop}>
                      <span style={S.fieldLabel}>{f.label}</span>
                      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        {st && (
                          <span style={{ ...S.statusTag, background: st.bg, color: st.fg }}>
                            <span style={{ ...S.statusDot, background: st.dot }} />{f.status}
                          </span>
                        )}
                        {f.changedRound && <span style={S.changeBadge}>R{f.changedRound} 변경</span>}
                      </div>
                    </div>
                    <div style={S.fieldValue}>{f.value}</div>
                    {f.prevValue && f.prevValue !== f.value && (
                      <div style={S.diff}><span style={S.diffOld}>{f.prevValue}</span><span style={S.diffArrow}>→</span><span style={S.diffNew}>{f.value}</span></div>
                    )}
                    {f.note && <div style={S.fieldNote}>{f.note}</div>}
                  </div>
                );
              })}
            </div>

            <button style={S.minutesBtn} onClick={() => setMinutesDoc(SESSION.minutes)}>📋 최종 회의록 보기</button>
          </div>
        </aside>
      </div>

      {/* ===== 회의록 모달 ===== */}
      {minutesDoc && (
        <div style={S.modalBg} onClick={() => setMinutesDoc(null)}>
          <div style={S.modal} onClick={(e) => e.stopPropagation()}>
            <button style={S.modalX} onClick={() => setMinutesDoc(null)}>✕</button>
            <Markdown text={minutesDoc} />
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  말풍선                                                              */
/* ------------------------------------------------------------------ */
function Bubble({ m, prev }) {
  const a = m.role === "user" ? "나" : m.agent;
  const mm = meta(a);
  const mine = m.role === "user";
  const sameAsPrev = prev && (prev.role === m.role) && ((prev.role === "user") || prev.agent === m.agent) && prev.round === m.round;
  const pending = m.content === "__PENDING__";

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: mine ? "flex-end" : "flex-start", marginTop: sameAsPrev ? 4 : 16 }}>
      {!sameAsPrev && (
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 5, flexDirection: mine ? "row-reverse" : "row" }}>
          <span style={{ ...bubbleStyles.avatar, background: mm.color }}>{mm.short}</span>
          <span style={{ ...bubbleStyles.name, color: mm.color }}>{mm.name}</span>
          <span style={bubbleStyles.round}>R{m.round}</span>
        </div>
      )}
      <div style={{
        ...bubbleStyles.bubble,
        background: mine ? "#16293b" : mm.tint,
        color: mine ? "#eef5fb" : "#16293b",
        borderColor: mine ? "#16293b" : mm.color + "55",
        borderLeft: mine ? undefined : `3px solid ${mm.color}`,
        marginLeft: mine ? 76 : 0, marginRight: mine ? 0 : 76,
        borderTopLeftRadius: !mine && !sameAsPrev ? 4 : 14,
        borderTopRightRadius: mine && !sameAsPrev ? 4 : 14,
      }}>
        {pending ? <span style={bubbleStyles.dots}><i/><i/><i/></span> : <BubbleText text={m.content} />}
        {m.attachment && (
          <div style={bubbleStyles.att}>📄 {m.attachment.name}{m.attachment.pages ? ` · ${m.attachment.pages}p` : ""}</div>
        )}
      </div>
    </div>
  );
}

function BubbleText({ text }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <span style={{ whiteSpace: "pre-wrap", lineHeight: 1.62 }}>
      {parts.map((p, i) =>
        p.startsWith("**") && p.endsWith("**")
          ? <strong key={i} style={{ fontWeight: 700 }}>{p.slice(2, -2)}</strong>
          : <React.Fragment key={i}>{p}</React.Fragment>
      )}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/*  충돌 세션 — 합의 과정에서 감지된 쟁점 목록                            */
/* ------------------------------------------------------------------ */
const CONFLICT_CAT = {
  schedule: "일정",
  budget:   "예산",
  creative: "연출·서사",
  quality:  "품질",
  resource: "자원·인력",
};

function ConflictList({ conflicts, onJump }) {
  if (!conflicts || conflicts.length === 0) {
    return <div style={S.conflictEmpty}>감지된 충돌이 없습니다.</div>;
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {conflicts.map((c, i) => {
        const raised = c.raisedRound ?? c.raised_round ?? null;
        const resolvedR = c.resolvedRound ?? c.resolved_round ?? null;
        const isResolved = resolvedR != null || c.resolved;
        // 태그 색/문구 결정
        let tagStyle, dotColor, tagText;
        if (resolvedR != null) {
          tagStyle = S.resolvedTag; dotColor = "#3a8c4c";
          tagText = raised != null ? `R${raised} 발생 → R${resolvedR} 해소` : `R${resolvedR} 해소`;
        } else if (isResolved) {
          tagStyle = S.resolvedTag; dotColor = "#3a8c4c"; tagText = "해결됨";
        } else {
          tagStyle = S.openTag; dotColor = "#d97b2e";
          tagText = raised != null ? `R${raised} 발생 · 진행 중` : "미해결";
        }
        return (
        <div key={i} style={S.conflictCard}>
          <div style={S.conflictHead}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={S.conflictNo}>충돌 {i + 1}</span>
              <span style={S.conflictCat}>{CONFLICT_CAT[c.category] || c.category}</span>
            </div>
            <span style={tagStyle}>
              <span style={{ ...S.statusDot, background: dotColor }} />
              {tagText}
            </span>
          </div>

          <div style={S.conflictAgents}>
            {(c.agents || []).map((a) => {
              const mm = meta(a);
              return <span key={a} style={{ ...S.agentChip, color: mm.color, background: mm.tint, borderColor: mm.color + "55" }}>{mm.name}</span>;
            })}
          </div>

          <div style={S.conflictDesc}>{c.desc}</div>

          {(raised != null || resolvedR != null) && onJump && (
            <div style={{ display: "flex", gap: 6, marginTop: 10, flexWrap: "wrap" }}>
              {raised != null && (
                <span style={S.roundJump} onClick={() => onJump(raised)}>R{raised} 대화 보기</span>
              )}
              {resolvedR != null && resolvedR !== raised && (
                <span style={S.roundJump} onClick={() => onJump(resolvedR)}>R{resolvedR} 대화 보기</span>
              )}
            </div>
          )}

          {c.resolution && (
            <div style={S.conflictReso}>
              <div style={S.conflictResoLabel}>제안된 해결 방향</div>
              {c.resolution}
            </div>
          )}
        </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  간단 마크다운 (회의록)                                              */
/* ------------------------------------------------------------------ */
function Markdown({ text }) {
  const lines = text.split("\n");
  return (
    <div style={{ fontFamily: "'IBM Plex Sans KR', sans-serif", color: "#16293b" }}>
      {lines.map((ln, i) => {
        if (ln.startsWith("## ")) return <h3 key={i} style={{ fontFamily: "'Gowun Batang', serif", fontSize: 18, margin: "20px 0 8px", color: "#2b82c9" }}>{ln.slice(3)}</h3>;
        if (ln.startsWith("# ")) return <h2 key={i} style={{ fontFamily: "'Gowun Batang', serif", fontSize: 26, margin: "4px 0 12px" }}>{ln.slice(2)}</h2>;
        if (ln.startsWith("- [x] ") || ln.startsWith("- [ ] ")) {
          const done = ln.startsWith("- [x]");
          return <div key={i} style={{ display: "flex", gap: 8, padding: "4px 0", fontSize: 13.5 }}><span>{done ? "✅" : "⬜"}</span><span><Inline t={ln.slice(6)} /></span></div>;
        }
        if (ln.startsWith("*   ") || ln.startsWith("- ")) return <div key={i} style={{ paddingLeft: 14, fontSize: 14, margin: "3px 0" }}>• <Inline t={ln.replace(/^\*\s+|\-\s+/, "").replace(/^\*\s*/, "")} /></div>;
        if (ln.trim() === "") return <div key={i} style={{ height: 6 }} />;
        return <p key={i} style={{ fontSize: 14, margin: "4px 0", lineHeight: 1.6 }}><Inline t={ln} /></p>;
      })}
    </div>
  );
}
function Inline({ t }) {
  const parts = t.split(/(\*\*[^*]+\*\*)/g);
  return <>{parts.map((p, i) => p.startsWith("**") && p.endsWith("**") ? <strong key={i}>{p.slice(2, -2)}</strong> : <React.Fragment key={i}>{p}</React.Fragment>)}</>;
}

/* ------------------------------------------------------------------ */
/*  스타일                                                              */
/* ------------------------------------------------------------------ */
const ink = "#16293b";
const paper = "#eef5fb";
const S = {
  root: { fontFamily: "'IBM Plex Sans KR', sans-serif", background: paper, color: ink, height: "100vh",
          backgroundImage: "radial-gradient(#00000008 1px, transparent 1px)", backgroundSize: "22px 22px", display: "flex", flexDirection: "column" },
  header: { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 26px",
            borderBottom: "1px solid #cfe0ee", background: "#e9f2fa", flexWrap: "wrap", gap: 10 },
  logoDot: { width: 12, height: 12, borderRadius: "50%", background: "#2b82c9", boxShadow: "0 0 0 4px #2b82c922" },
  h1: { fontFamily: "'Gowun Batang', serif", fontSize: 26, fontWeight: 700, margin: 0, letterSpacing: "-0.5px" },
  sub: { fontSize: 12.5, color: "#6d7c8a" },
  legend: { fontSize: 11.5, fontWeight: 600, padding: "3px 9px", borderRadius: 20, border: "1px solid", background: "#fff" },
  body: { flex: 1, display: "flex", alignItems: "stretch", minHeight: 0 },
  chatCol: { flex: 1, display: "flex", flexDirection: "column", minWidth: 0, borderRight: "1px solid #cfe0ee" },
  tabBar: { display: "flex", gap: 6, padding: "10px 26px", borderBottom: "1px solid #dbe9f4", background: "#f1f7fc" },
  tab: { padding: "6px 14px", borderRadius: 8, border: "1px solid #bfd6e8", background: "#fff", cursor: "pointer",
         fontSize: 13, fontWeight: 600, fontFamily: "inherit", color: "#6d7c8a" },
  tabOn: { background: ink, color: paper, borderColor: ink },
  thread: { flex: 1, overflowY: "auto", padding: "22px 26px", minHeight: 0, background: "#fbfdff" },
  typing: { fontSize: 13, color: "#6d7c8a", marginTop: 12, fontStyle: "italic" },
  roundEnd: { display: "flex", alignItems: "center", gap: 10, margin: "20px 0 4px" },
  roundEndLine: { flex: 1, height: 1, background: "#cfe0ee" },
  roundEndLabel: { fontSize: 14, fontWeight: 700, color: "#9aabb8", letterSpacing: .5, whiteSpace: "nowrap" },

  conflictEmpty: { fontSize: 13.5, color: "#6d7c8a", padding: "20px 4px" },
  conflictCard: { background: "#fff", border: "1px solid #d4e5f1", borderLeft: "3px solid #2b82c9", borderRadius: 12,
                  padding: "14px 16px", boxShadow: "0 8px 22px -18px #00000040" },
  conflictHead: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 10, flexWrap: "wrap" },
  conflictNo: { fontSize: 13, fontWeight: 700, color: ink },
  conflictCat: { fontSize: 11, fontWeight: 700, color: "#2b6ca3", background: "#dceffb", padding: "2px 8px", borderRadius: 20 },
  resolvedTag: { display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11.5, fontWeight: 700, color: "#2f6b3a", background: "#dfeede", padding: "3px 9px", borderRadius: 20 },
  openTag: { display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11.5, fontWeight: 700, color: "#9a4b16", background: "#fbe9d6", padding: "3px 9px", borderRadius: 20 },
  roundTag: { display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11.5, fontWeight: 700, padding: "3px 9px", borderRadius: 20 },
  roundJump: { fontSize: 11, fontWeight: 700, color: "#2b6ca3", background: "#eaf4fc", border: "1px solid #bfdcf2", padding: "2px 8px", borderRadius: 7, cursor: "pointer" },
  conflictAgents: { display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 },
  agentChip: { fontSize: 11.5, fontWeight: 600, padding: "2px 9px", borderRadius: 20, border: "1px solid" },
  conflictDesc: { fontSize: 13.5, lineHeight: 1.6, color: "#2c3a48" },
  conflictReso: { marginTop: 10, padding: "10px 12px", background: "#f1f7fc", borderRadius: 8, fontSize: 13, lineHeight: 1.55, color: "#2c3a48" },
  conflictResoLabel: { fontSize: 10.5, fontWeight: 700, letterSpacing: .5, textTransform: "uppercase", color: "#2e9bd0", marginBottom: 4 },

  inputWrap: { borderTop: "1px solid #cfe0ee", background: "#e9f2fa", padding: "12px 16px" },
  inputRow: { display: "flex", gap: 8, alignItems: "flex-end" },
  attachBtn: { width: 40, height: 40, borderRadius: 10, border: "1px solid #bfd6e8", background: "#fff", display: "flex",
               alignItems: "center", justifyContent: "center", fontSize: 22, cursor: "pointer", color: "#5e6e7c", flexShrink: 0 },
  textarea: { flex: 1, resize: "none", border: "1px solid #bfd6e8", borderRadius: 10, padding: "10px 12px", fontSize: 14,
              fontFamily: "inherit", background: "#fff", color: ink, maxHeight: 120, lineHeight: 1.5 },
  sendBtn: { padding: "0 18px", height: 40, borderRadius: 10, border: "none", background: "#2b82c9", color: "#fff",
             fontWeight: 600, fontSize: 14, cursor: "pointer", flexShrink: 0, fontFamily: "inherit" },
  chip: { display: "inline-flex", alignItems: "center", gap: 8, background: "#fff", border: "1px solid #bfd6e8",
          borderRadius: 8, padding: "5px 10px", fontSize: 12.5, marginBottom: 8 },
  chipMeta: { color: "#6d7c8a" },
  chipX: { border: "none", background: "none", cursor: "pointer", color: "#2b82c9", fontSize: 13 },

  side: { width: 380, flexShrink: 0, background: "#e9f2fa", overflowY: "auto" },
  card: { margin: 16, background: "#ffffff", border: "1px solid #d4e5f1", borderRadius: 16, padding: 18,
          boxShadow: "0 14px 30px -22px #00000040" },
  cardHead: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14, paddingBottom: 12, borderBottom: "1px dashed #d4e5f1" },
  cardKicker: { fontSize: 11, letterSpacing: 1.5, textTransform: "uppercase", color: "#2e9bd0", fontWeight: 600 },
  cardTitle: { fontFamily: "'Gowun Batang', serif", fontSize: 24, margin: "2px 0 0", fontWeight: 700 },
  roundBadge: { fontSize: 12, fontWeight: 700, color: paper, background: ink, padding: "4px 9px", borderRadius: 20 },
  fieldList: { display: "flex", flexDirection: "column", gap: 8 },
  field: { padding: "9px 11px", borderRadius: 10, background: "#f1f7fc", border: "1px solid transparent", transition: "background .5s, border-color .5s" },
  fieldChanged: { background: "#fff", border: "1px solid #d9e8f3" },
  fieldTop: { display: "flex", justifyContent: "space-between", alignItems: "center" },
  fieldLabel: { fontSize: 11.5, color: "#7c8b99", fontWeight: 600, letterSpacing: .3 },
  fieldValue: { fontSize: 14.5, fontWeight: 600, marginTop: 2, color: ink },
  fieldNote: { fontSize: 12, color: "#6d7c8a", marginTop: 4, lineHeight: 1.45 },
  statusTag: { display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, fontWeight: 700, padding: "2px 7px", borderRadius: 20 },
  statusDot: { width: 6, height: 6, borderRadius: "50%" },
  changeBadge: { fontSize: 10.5, fontWeight: 700, color: "#2b82c9", background: "#dceffb", padding: "2px 6px", borderRadius: 5 },
  diff: { display: "flex", gap: 6, alignItems: "center", marginTop: 5, fontSize: 12, flexWrap: "wrap" },
  diffOld: { textDecoration: "line-through", color: "#9aabb8" },
  diffArrow: { color: "#2e9bd0" },
  diffNew: { color: "#3a8c4c", fontWeight: 600 },
  minutesBtn: { width: "100%", marginTop: 16, padding: "11px", borderRadius: 10, border: "1px solid #bfd6e8",
                background: "#eef5fb", cursor: "pointer", fontWeight: 600, fontSize: 13.5, fontFamily: "inherit", color: ink },

  modalBg: { position: "fixed", inset: 0, background: "#16293b99", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, zIndex: 50 },
  modal: { background: "#ffffff", borderRadius: 16, maxWidth: 720, width: "100%", maxHeight: "84vh", overflowY: "auto", padding: "28px 32px", position: "relative", boxShadow: "0 30px 60px -20px #00000060" },
  modalX: { position: "absolute", top: 16, right: 18, border: "none", background: "none", fontSize: 18, cursor: "pointer", color: "#6d7c8a" },
};

const bubbleStyles = {
  avatar: { width: 26, height: 26, borderRadius: 8, color: "#fff", fontSize: 11, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 },
  name: { fontSize: 13, fontWeight: 700 },
  round: { fontSize: 10.5, color: "#9aabb8", border: "1px solid #d4e5f1", borderRadius: 10, padding: "1px 6px" },
  bubble: { maxWidth: "100%", padding: "11px 15px", borderRadius: 14, fontSize: 14, border: "1px solid", boxShadow: "0 6px 16px -14px #00000050" },
  att: { marginTop: 8, fontSize: 12, opacity: .85, borderTop: "1px solid #ffffff30", paddingTop: 6 },
  dots: { display: "inline-flex", gap: 4 },
};

const CSS = `
  *{ box-sizing:border-box; }
  ::-webkit-scrollbar{ width:9px; height:9px; }
  ::-webkit-scrollbar-thumb{ background:#bfd6e8; border-radius:9px; }
  ::-webkit-scrollbar-track{ background:transparent; }
  @keyframes kkglow{
    0%{ box-shadow:0 0 0 0 #2e9bd000; background:#e3f2fc; }
    25%{ box-shadow:0 0 0 4px #2e9bd033; background:#cfe8fa; }
    100%{ box-shadow:0 0 0 0 #2e9bd000; }
  }
  .kk-glow{ animation:kkglow 1.6s ease-out; }
  @keyframes kkdot{ 0%,80%,100%{ opacity:.25; } 40%{ opacity:1; } }
  span i{ width:6px; height:6px; border-radius:50%; background:currentColor; display:inline-block; animation:kkdot 1.2s infinite; }
  span i:nth-child(2){ animation-delay:.2s; } span i:nth-child(3){ animation-delay:.4s; }
  textarea:focus, input:focus{ outline:2px solid #2b82c944; }
  button:hover{ filter:brightness(.97); }
`;

export default App;