"use client";
// A student's session for the week: the aim, Scriptures and questions, the memory verse game, the match-the-summary game,
// their notes and badges.
// Earlier sessions open from the past-lessons list, and students on a shared computer can sign out.
import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Footer, Logo } from "@/components/ui";
import { HowToVideo } from "@/components/how-to-video";
import { hasMap, LessonMap } from "@/components/lesson-map";
import { api, confetti, recall, store } from "@/lib/browser";
import { MARKS, READ_MAP, answerStatus, firstName, prettyDate, sessionLabel, shuffle, verseChunks, type Group, type Mark, type Progress } from "@/lib/shared";
import type { StudentLesson } from "@/lib/server";

type Me = {
  student: { id: string; name: string; grp: Group }; lesson: StudentLesson | null; progress: Progress | null; modelAnswers: string[] | null;
  current: boolean; past: { date: string; session_no: number | null; title: string }[];
  feedback?: { date: string; session_no: number | null; title: string; answers: string; reflection: string; reread?: string[] }[];
  streak: number; badges: { name: string; desc: string; on: boolean }[];
};
type Mode = "menu" | "verse" | "match" | "notes" | "answers" | "map";

export default function LessonPage() {
  return <Suspense fallback={null}><Lesson /></Suspense>;
}

function Lesson() {
  const sp = useSearchParams(), router = useRouter();
  const fromBadge = sp.get("b"), fromParent = !!sp.get("t");
  const [token, setToken] = useState<string | null>(null);
  const [me, setMe] = useState<Me | null>(null), [err, setErr] = useState("");
  const [mode, setMode] = useState<Mode>("menu");
  // ?d=YYYY-MM-DD opens an earlier lesson, for example from a homework reminder.
  const [date, setDate] = useState<string | null>(() => /^\d{4}-\d{2}-\d{2}$/.test(sp.get("d") || "") ? sp.get("d") : null);

  useEffect(() => {
    let tk = sp.get("t");
    if (!tk) { try { tk = JSON.parse(recall("shepherd.me") || "null")?.token; } catch {} }
    if (!tk) { setErr("Sign in with the code on your badge, or scan the code at the door."); return; }
    setToken(tk);
  }, [sp]);

  useEffect(() => {
    if (!token) return;
    api<Me>(`/api/me?token=${encodeURIComponent(token)}${date ? `&date=${date}` : ""}`)
      .then(m => { setMe(m); setErr(""); setMode("menu"); scrollTo({ top: 0 }); })
      .catch(e => setErr(e.message));
  }, [token, date]);

  function signOut() { store("shepherd.me"); router.replace("/"); }

  async function save(fields: object): Promise<boolean> {
    try { const r = await api<Pick<Me, "progress" | "streak" | "badges">>("/api/me", { token, date: me?.lesson?.date, ...fields }); setMe(m => m && { ...m, ...r }); setErr(""); return true; }
    catch (e: any) { setErr(e.message); return false; }
  }

  const L = me?.lesson, g = me?.student.grp, p = me?.progress;
  const back = fromBadge ? <Link className="linkbtn" href={`/b/${fromBadge}`}>← Back to the badge</Link> : null;
  const toMenu = <button className="linkbtn" style={{ alignSelf: "flex-start" }} onClick={() => setMode("menu")}>← Back to the lesson</button>;

  // The activities, shown as the to-do list. `done` is set only for the ones whose progress is saved.
  const todo: { key: Mode; ico: string; title: string; sub: string; st: string; done?: boolean }[] = !L ? [] : [
    ...(L.review.length > 0 ? [{ key: "answers" as Mode, ico: "📝", title: "Workbook questions", sub: `${L.review.length} questions · answer and submit`,
      st: { none: "Start", started: "Keep going", submitted: "Submitted ✓", reviewed: "Reviewed ✓" }[answerStatus(p)], done: !["none", "started"].includes(answerStatus(p)) }] : []),
    { key: "verse", ico: "📖", title: "Memory verse", sub: L.verse_ref, st: p?.verse_done ? "Learned ✓" : "Play", done: !!p?.verse_done },
    ...(L.match.length >= 2 ? [{ key: "match" as Mode, ico: "🔗", title: "Match it up", sub: "Link each heading to its summary", st: "Play" }] : []),
    ...(hasMap(L.session_no) ? [{ key: "map" as Mode, ico: "🗺️", title: "Lesson map", sub: "The big ideas, drawn out", st: "Look" }] : []),
    { key: "notes", ico: "✏️", title: "My notes", sub: "What stood out to you",
      st: p?.reflection_reviewed_at && p.reflection_comment?.trim() ? "Reply 💬" : p?.reflection_reviewed_at ? "Read ✓" : p?.reflection ? "Saved ✓" : "Write", done: !!p?.reflection },
  ];
  const tracked = todo.filter(t => t.done !== undefined), doneCount = tracked.filter(t => t.done).length;
  const menu = !!(me && L && g && mode === "menu");
  const tabs = !L ? [] : ([["today", "Today"], ["todo", "To-do"], ...(L.scriptures.length ? [["scriptures", "Scriptures"]] : []), ...(me && me.past.length > 1 ? [["lessons", "All lessons"]] : []), ["badges", "Badges"]] as [string, string][]);

  return (
    <div className="dash">
      <header className="dash-bar">
        <div className="dash-bar-in">
          <div className="brand"><Logo size={30} /><b>Shepherd Check-In</b></div>
          {me && (
            <div className="dash-user">
              <span className="dash-av" aria-hidden>{me.student.name.split(/\s+/).map(w => w[0]).slice(0, 2).join("").toUpperCase()}</span>
              <span className="dash-name">{firstName(me.student.name)}</span>
              {!fromParent && <button className="linkbtn" onClick={signOut}>Sign out</button>}
            </div>
          )}
        </div>
        {menu && (
          <nav className="dash-tabs" aria-label="Lesson sections">
            {tabs.map(([id, label], i) => <a key={id} href={`#${id}`} aria-current={i === 0 ? "page" : undefined}>{label}</a>)}
          </nav>
        )}
      </header>

      <main className="dash-main">
        {menu && me && L && (
          <>
            {back}
            {!me.current && <div className="past-note"><span>You're looking at an earlier lesson.</span><button className="linkbtn" onClick={() => setDate(null)}>Back to this week's lesson</button></div>}
            <div className="dash-grid">
              <section id="today" className="dc dc-hero">
                <div className="dc-head"><h2>This week's lesson</h2><span className="muted small">{[L.unit, sessionLabel(L)].filter(Boolean).join(" · ")}</span></div>
                <div className="dc-body">
                  <h1>{L.title}</h1>
                  {L.subtitle && <p className="muted">{L.subtitle}</p>}
                  {L.big_idea && <p className="dash-aim"><strong>Aim.</strong> {L.big_idea}</p>}
                  <div className="dash-stats">
                    <div><small>Activities done</small><b>{doneCount}<span> / {tracked.length}</span></b></div>
                    <div><small>Week streak</small><b>{me.streak} 🔥</b></div>
                    <div><small>Badges</small><b>{me.badges.filter(b => b.on).length}<span> / {me.badges.length}</span></b></div>
                  </div>
                  <div className="dash-meter" role="progressbar" aria-label="Activities done" aria-valuemin={0} aria-valuemax={tracked.length} aria-valuenow={doneCount}>
                    <span style={{ width: `${tracked.length ? (doneCount / tracked.length) * 100 : 0}%` }} />
                  </div>
                </div>
              </section>

              <section id="todo" className="dc dc-todo">
                <div className="dc-head"><h2>Your to-do</h2><span className="muted small">{todo.length} activities</span></div>
                <div className="todo-list">
                  {todo.map(t => (
                    <button key={t.key} className={`todo-row ${t.done ? "is-done" : ""}`} onClick={() => setMode(t.key)}>
                      <span className="todo-ico" aria-hidden>{t.ico}</span>
                      <span className="todo-txt"><b>{t.title}</b><small>{t.sub}</small></span>
                      <span className="todo-st">{t.st}</span>
                      <span className="todo-chev" aria-hidden>›</span>
                    </button>
                  ))}
                </div>
              </section>

              <section className="dc dc-teacher" aria-label="From your teacher">
                <div className="dc-head"><h2>💬 From your teacher</h2></div>
                {me.feedback?.length ? (
                  <div className="dc-body stack" style={{ gap: 10 }}>
                    {me.feedback.map(f => (
                      <div key={f.date} className="fb-item">
                        <span className="eyebrow">{f.session_no ? `Session ${f.session_no}` : prettyDate(f.date)}{f.title ? ` · ${f.title}` : ""}</span>
                        {f.answers && <p><b>On your answers:</b> {f.answers}</p>}
                        {f.reflection && <p><b>On your notes:</b> {f.reflection}</p>}
                        {!!f.reread?.length && <p><b>📖 Read again:</b> {f.reread.join(" · ")}</p>}
                        {f.date !== L.date && <button className="linkbtn" style={{ alignSelf: "flex-start" }} onClick={() => setDate(me.past[0]?.date === f.date ? null : f.date)}>Open this lesson</button>}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="dc-empty"><EmptyHills /><p className="muted small">Nothing new from your teacher yet. When they read your answers or notes, it shows up here.</p></div>
                )}
              </section>

              <div className="dc-video"><HowToVideo /></div>

              {L.scriptures.length > 0 && (
                <section id="scriptures" className="dc dc-scrip">
                  <div className="dc-head"><h2>Key Scriptures</h2><span className="muted small">{L.scriptures.length} passages</span></div>
                  <div className="dc-body stack" style={{ gap: 12 }}>
                    {L.scriptures.map((x, i) => <div key={i} className="scripture"><b>{x.ref}</b>{x.text && <p>{x.text}</p>}</div>)}
                  </div>
                </section>
              )}

              <div className="dc-side">
                {me.past.length > 1 && (
                  <section id="lessons" className="dc">
                    <div className="dc-head"><h2>All lessons</h2></div>
                    <div className="dc-body stack" style={{ gap: 8 }}>
                      <p className="muted small">Open any session to answer its questions, learn its verse or look at its map.</p>
                      <div className="past-list">
                        {me.past.map((x, i) => (
                          <button key={x.date} className="past-item" aria-current={x.date === L.date ? "page" : undefined} onClick={() => setDate(i === 0 ? null : x.date)}>
                            <b>{sessionLabel(x)} · {x.title}</b><small>{i === 0 ? "This week" : prettyDate(x.date)}</small>
                          </button>
                        ))}
                      </div>
                    </div>
                  </section>
                )}
                <section id="badges" className="dc">
                  <div className="dc-head"><h2>{firstName(me.student.name)}'s badges</h2></div>
                  <div className="dc-body"><div className="bdgs">{me.badges.map(b => <div key={b.name} className={`bdg ${b.on ? "on" : ""}`}><span>{b.on ? "🏅" : "🔒"}</span><b>{b.name}</b><small>{b.desc}</small></div>)}</div></div>
                </section>
              </div>

              {L.objectives.length > 0 && <section className="dc dc-hold"><div className="dc-head"><h2>You should leave holding</h2></div><div className="dc-body"><ol className="sess-list">{L.objectives.map((x, i) => <li key={i}>{x}</li>)}</ol></div></section>}
              {L.discussion.length > 0 && <section className="dc dc-disc"><div className="dc-head"><h2>For discussion</h2></div><div className="dc-body"><ol className="sess-list">{L.discussion.map((x, i) => <li key={i}>{x}</li>)}</ol></div></section>}
            </div>
            {!fromParent && <p className="muted small dash-hint">On a shared computer, tap <b>Sign out</b> at the top when you're done.</p>}
          </>
        )}

        {!menu && <div className={`dash-sheet ${mode === "match" ? "wide" : ""}`}><div className="phone">
        {err && !me && <div className="done"><h1>Hmm, we can't open your lesson</h1><p className="muted">{err}</p>{back ?? <Link className="btn" href="/#signin">Sign in with your badge code</Link>}</div>}
        {!err && !me && <p className="muted">Loading your lesson…</p>}
        {me && !L && <div className="done"><h1>No lesson yet this week</h1><p className="muted">Your teacher hasn't posted it. Check back soon!</p>{back}</div>}
        {me && L && g && mode === "verse" && <VerseGame text={L.verse_text} reference={L.verse_ref} grp={g} name={me.student.name} toMenu={toMenu} onDone={() => save({ verseDone: true })} />}
        {me && L && mode === "match" && <MatchGame pairs={L.match} name={me.student.name} toMenu={toMenu} />}
        {me && L && mode === "answers" && <Answers questions={L.review} progress={p ?? null} modelAnswers={me.modelAnswers} scriptures={L.scriptures} onMap={hasMap(L.session_no) ? () => setMode("map") : undefined} toMenu={toMenu} save={save} />}
        {me && L && mode === "map" && L.session_no && (
          <>
            {toMenu}
            <div><p className="eyebrow">Lesson map · {sessionLabel(L)}</p><h1 style={{ fontSize: "1.6rem" }}>{L.title}</h1></div>
            <LessonMap session={L.session_no} />
            {toMenu}
          </>
        )}
        {me && L && mode === "notes" && <Notes progress={p ?? null} toMenu={toMenu} onSave={reflection => save({ reflection })} />}
        {err && me && <p className="err">{err}</p>}
        </div></div>}
        {menu && err && <p className="err">{err}</p>}
      </main>
      <Scenery />
      <Footer />
    </div>
  );
}

/** Rolling hills and pines along the bottom of the page. */
function Scenery() {
  return (
    <svg className="dash-scenery" viewBox="0 0 1440 220" preserveAspectRatio="xMidYMax slice" aria-hidden>
      <path className="h1" d="M0 150 C 220 90 420 110 640 140 S 1100 80 1440 120 V220 H0Z" />
      {[[90, 120, 1], [150, 132, .8], [1250, 100, 1.1], [1320, 118, .85], [1380, 108, 1]].map(([x, y, s], i) => (
        <path key={i} className="tree" transform={`translate(${x} ${y}) scale(${s})`} d="M0 -70 L22 -30 H12 L30 0 H-30 L-12 -30 H-22Z M-4 0 H4 V12 H-4Z" />
      ))}
      <path className="h2" d="M0 185 C 260 150 520 165 760 182 S 1180 150 1440 170 V220 H0Z" />
    </svg>
  );
}

/** A small sun-over-hills picture for empty cards. */
function EmptyHills() {
  return (
    <svg className="dc-empty-art" viewBox="0 0 160 70" aria-hidden>
      <circle cx="80" cy="30" r="14" className="sun" />
      <path d="M0 60 C 30 40 55 44 80 54 S 130 40 160 52 V70 H0Z" className="hill" />
      <path d="M20 60 L30 42 L40 60Z M120 58 L128 44 L136 58Z" className="pine" />
    </svg>
  );
}

function VerseGame({ text, reference, grp, name, toMenu, onDone }: { text: string; reference: string; grp: Group; name: string; toMenu: React.ReactNode; onDone: () => void }) {
  const [chunks] = useState(() => verseChunks(text, grp));
  const [pool, setPool] = useState<number[]>([]);
  const [stage, setStage] = useState<"read" | "build" | "done">("read");
  const [used, setUsed] = useState<number[]>([]), [miss, setMiss] = useState(0), [shake, setShake] = useState<number | null>(null);
  const next = used.length;

  function start() {
    let p = shuffle(chunks.map((_, i) => i));
    if (chunks.length > 1 && p.every((x, i) => x === i)) p = p.reverse();
    setPool(p); setUsed([]); setMiss(0); setShake(null); setStage("build");
  }
  function tap(i: number) {
    if (chunks[i] !== chunks[next]) { setMiss(m => m + 1); setShake(i); return; }
    const u = [...used, i]; setUsed(u); setShake(null);
    if (u.length === chunks.length) { setStage("done"); confetti(); onDone(); }
  }

  if (stage === "read") return (
    <>
      {toMenu}
      <div><p className="eyebrow">Memory verse</p><h1>{reference}</h1></div>
      <blockquote className="verse">{text}</blockquote>
      <p className="muted">Read it out loud three times. Then put it back together from memory.</p>
      <button className="btn big" onClick={start}>I'm ready</button>
    </>
  );
  if (stage === "build") return (
    <>
      {toMenu}
      <div><p className="eyebrow">Tap the words in order</p><h1>{reference}</h1></div>
      <div className="built">{chunks.slice(0, next).join(" ")} …</div>
      <div className="chunks">{pool.filter(i => !used.includes(i)).map(i => <button key={i} className={`chunk ${shake === i ? "shake" : ""}`} onClick={() => tap(i)}>{chunks[i]}</button>)}</div>
      <p className="muted small">{next} of {chunks.length} placed{miss ? ` · ${miss} tries` : ""}</p>
    </>
  );
  return (
    <div className="done">
      <div className="tick">✓</div>
      <h1>You learned it, {firstName(name)}!</h1>
      <blockquote className="verse">{text}<br /><strong>{reference}</strong></blockquote>
      <button className="btn" onClick={start}>Play again</button>
      {toMenu}
    </div>
  );
}

/** How many pairs one round deals, so the cards fit on a phone. */
const MATCH_ROUND = 5;

/** Like the summary tables in the book: headings on the left, summaries on the right. Drag a heading onto its summary,
 *  or tap a heading and then its summary. */
function MatchGame({ pairs, name, toMenu }: { pairs: { section: string; summary: string }[]; name: string; toMenu: React.ReactNode }) {
  const [deal, setDeal] = useState<{ heads: number[]; cards: number[] }>({ heads: [], cards: [] });
  const [held, setHeld] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ i: number; x: number; y: number; w: number } | null>(null), [over, setOver] = useState<number | null>(null);
  const [matched, setMatched] = useState<number[]>([]), [fresh, setFresh] = useState<number | null>(null);
  const [miss, setMiss] = useState(0), [shake, setShake] = useState<number | null>(null), [done, setDone] = useState(false);
  const dragged = useRef(false);
  const total = deal.heads.length;

  function start() {
    const picked = shuffle(pairs.map((_, i) => i)).slice(0, MATCH_ROUND);
    setDeal({ heads: shuffle(picked), cards: shuffle(picked) });
    setHeld(null); setMatched([]); setFresh(null); setMiss(0); setShake(null); setDone(false);
  }
  useEffect(start, [pairs]);

  function place(h: number, c: number) {
    setHeld(null); setOver(null);
    if (h !== c) { setMiss(m => m + 1); setShake(c); setTimeout(() => setShake(s => s === c ? null : s), 600); return; }
    setFresh(c); setMatched([...matched, h]);
    if (matched.length + 1 === total) { confetti(); setTimeout(() => setDone(true), 900); }
  }

  /** Follows the finger or mouse once it moves a few pixels; a press that doesn't move is left to onClick as a tap. */
  function grab(e: React.PointerEvent<HTMLButtonElement>, i: number) {
    if (e.button !== 0) return;
    const r = e.currentTarget.getBoundingClientRect(), from = { x: e.clientX, y: e.clientY };
    dragged.current = false;
    const cardAt = (ev: PointerEvent) => document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>("[data-card]");
    const move = (ev: PointerEvent) => {
      if (!dragged.current && Math.hypot(ev.clientX - from.x, ev.clientY - from.y) < 6) return;
      dragged.current = true;
      setDrag({ i, x: ev.clientX - (from.x - r.left), y: ev.clientY - (from.y - r.top), w: r.width });
      const c = cardAt(ev); setOver(c ? Number(c.dataset.card) : null);
      if (ev.clientY < 70) scrollBy(0, -12); else if (ev.clientY > innerHeight - 70) scrollBy(0, 12);
    };
    const up = (ev: PointerEvent) => {
      removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
      setDrag(null); setOver(null);
      const c = dragged.current && ev.type === "pointerup" ? cardAt(ev) : null;
      if (c) place(i, Number(c.dataset.card));
    };
    addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up);
  }

  if (done) return (
    <div className="done">
      <div className="tick">✓</div>
      <h1>All matched, {firstName(name)}!</h1>
      <p className="muted">{miss ? `${miss} wrong ${miss === 1 ? "try" : "tries"} on the way.` : "Not a single wrong try."}</p>
      <button className="btn" onClick={start}>{pairs.length > MATCH_ROUND ? "Play with new headings" : "Play again"}</button>
      {toMenu}
    </div>
  );
  return (
    <>
      {toMenu}
      <div className="mg-head">
        <p className="eyebrow">Match it up</p>
        <h1 style={{ fontSize: "1.6rem" }}>Which summary goes with each heading?</h1>
        <p className="muted small">Drag a heading onto its summary, or tap a heading and then its summary.</p>
      </div>
      <div className="mg-progress" aria-live="polite">
        <div className="mg-bar"><span style={{ width: `${total ? (matched.length / total) * 100 : 0}%` }} /></div>
        <span><b>{matched.length}</b> of {total} matched{miss ? ` · ${miss} wrong` : ""}</span>
      </div>
      <div className={`mg-board ${drag ? "dragging" : ""}`}>
        <div className="mg-col">
          <span className="mg-label">Headings</span>
          {deal.heads.map(i => matched.includes(i)
            ? <div key={i} className="mg-slot" aria-hidden>✓</div>
            : <button key={i} className={`mg-tile ${drag?.i === i ? "lifted" : ""}`} aria-pressed={held === i}
                onPointerDown={e => grab(e, i)}
                onClick={() => { if (!dragged.current) setHeld(held === i ? null : i); }}>
                <Grip />{pairs[i].section}
              </button>)}
        </div>
        <div className="mg-col">
          <span className="mg-label">Summaries</span>
          {deal.cards.map(i => matched.includes(i)
            ? <div key={i} className={`mg-card ok ${fresh === i ? "fresh" : ""}`}><span className="mg-badge">✓ {pairs[i].section}</span>{pairs[i].summary}</div>
            : <button key={i} data-card={i} className={`mg-card ${over === i ? "over" : ""} ${held !== null ? "armed" : ""} ${shake === i ? "shake" : ""}`} onClick={() => held !== null && place(held, i)}>
                <span className="mg-drop">{held !== null ? "Tap to place here" : "Drop a heading here"}</span>{pairs[i].summary}
              </button>)}
        </div>
      </div>
      {drag && <div className="mg-tile mg-ghost" style={{ left: drag.x, top: drag.y, width: drag.w }} aria-hidden><Grip />{pairs[drag.i].section}</div>}
    </>
  );
}

/** The six-dot handle that says "you can drag me". */
function Grip() {
  return (
    <svg className="mg-grip" width="10" height="16" viewBox="0 0 10 16" aria-hidden>
      {[3, 8, 13].flatMap(y => [<circle key={`a${y}`} cx="2.5" cy={y} r="1.5" />, <circle key={`b${y}`} cx="7.5" cy={y} r="1.5" />])}
    </svg>
  );
}

const MARK_ICON: Record<Mark, string> = { good: "✓", almost: "≈", again: "✗" };

function Answers({ questions, progress, modelAnswers, scriptures, onMap, toMenu, save }: { questions: string[]; progress: Progress | null; modelAnswers: string[] | null; scriptures: { ref: string; text: string }[]; onMap?: () => void; toMenu: React.ReactNode; save: (f: object) => Promise<boolean> }) {
  const [a, setA] = useState<string[]>(() => questions.map((_, i) => progress?.answers?.[i]?.a || ""));
  const [state, setState] = useState<"" | "saving" | "saved">(""), [arm, setArm] = useState(false), [busy, setBusy] = useState(false);
  const locked = !!progress?.submitted_at, filled = a.filter(x => x.trim()).length;

  // Save a moment after the student stops typing.
  useEffect(() => {
    if (locked || state !== "saving") return;
    const t = setTimeout(async () => { if (await save({ answers: a })) setState("saved"); }, 1200);
    return () => clearTimeout(t);
  }, [a, state, locked, save]);

  async function submit() {
    setBusy(true);
    if (await save({ answers: a, submit: true })) { confetti(); setArm(false); }
    setBusy(false);
  }

  return (
    <>
      {toMenu}
      <div><p className="eyebrow">Workbook questions</p><h1 style={{ fontSize: "1.6rem" }}>{locked ? "Your answers" : "Answer in your own words"}</h1></div>
      {progress?.reviewed_at ? <ReviewSummary progress={progress} hasModel={!!modelAnswers?.some(x => x.trim())} />
        : locked ? <p className="out" style={{ fontSize: "1rem" }}>Submitted ✓ Your teacher will look at them soon.</p>
        : <p className="muted small">Your answers save as you type. When you're happy with them, tap Submit at the bottom.</p>}
      {questions.map((q, i) => (
        <div key={i} className="field">
          <label htmlFor={`ans${i}`} style={{ fontSize: ".95rem", color: "var(--ink)" }}>{i + 1}. {q}</label>
          {locked ? <p className="answer">{a[i] || <span className="muted">No answer</span>}</p>
            : <textarea className="input" id={`ans${i}`} rows={3} value={a[i]} onChange={e => { const n = [...a]; n[i] = e.target.value; setA(n); setState("saving"); }} />}
          {modelAnswers?.[i]?.trim() && <p className="small"><span className="eyebrow">Answer</span> {modelAnswers[i]}</p>}
          {progress?.reviewed_at && <AnswerMark a={progress.answers?.[i]} scriptures={scriptures} onMap={onMap} />}
        </div>
      ))}
      {!locked && (
        <>
          <p className="muted small">{filled} of {questions.length} answered{state === "saving" ? " · Saving…" : state === "saved" ? " · Saved" : ""}</p>
          {arm
            ? <div className="stack" style={{ gap: 8 }}><p><strong>Submit your answers?</strong> You won't be able to change them after this.</p><button className="btn big" disabled={busy} onClick={submit}>Yes, submit</button><button className="btn ghost" onClick={() => setArm(false)}>Not yet</button></div>
            : <button className="btn big" disabled={!filled} onClick={() => setArm(true)}>Submit my answers</button>}
        </>
      )}
    </>
  );
}

function Notes({ progress, toMenu, onSave }: { progress: Progress | null; toMenu: React.ReactNode; onSave: (reflection: string) => Promise<boolean> }) {
  const [text, setText] = useState(progress?.reflection || ""), [saved, setSaved] = useState(false);
  return (
    <>
      {toMenu}
      <div><p className="eyebrow">My notes</p><h1 style={{ fontSize: "1.6rem" }}>What stood out to you this session?</h1></div>
      {progress?.reflection_reviewed_at && <div className="panel stack" style={{ gap: 6 }}><b>{progress.reflection_comment?.trim() ? "Your teacher replied 💬" : "Your teacher has read this ✓"}</b>{progress.reflection_comment?.trim() && <p style={{ whiteSpace: "pre-wrap" }}>{progress.reflection_comment}</p>}</div>}
      <div className="field"><label htmlFor="refl">A verse, a question, something to pray about. Only your teachers see this.</label><textarea className="input" id="refl" rows={6} value={text} onChange={e => { setText(e.target.value); setSaved(false); }} /></div>
      {saved && <p className="out" style={{ fontSize: "1rem" }}>Saved ✓</p>}
      <button className="btn big" onClick={async () => { await onSave(text.trim()); setSaved(true); }}>Save my notes</button>
    </>
  );
}

/** The teacher's review at the top of the answers: their comment, how the answers went, and what to read again. */
function ReviewSummary({ progress, hasModel }: { progress: Progress; hasModel: boolean }) {
  const counts = (Object.keys(MARKS) as Mark[]).map(k => [k, progress.answers.filter(a => a.mark === k).length] as const).filter(([, n]) => n);
  const reread = [...new Set(progress.answers.filter(a => a.mark && a.mark !== "good" && a.read).map(a => a.read!))];
  return (
    <div className="panel stack review-sum" style={{ gap: 8 }}>
      <b>Reviewed by your teacher ✓</b>
      {progress.teacher_comment && <p>{progress.teacher_comment}</p>}
      {counts.length > 0 && <div className="chips">{counts.map(([k, n]) => <span key={k} className={`mark mk-${k}`}>{MARK_ICON[k]} {n} {MARKS[k].toLowerCase()}</span>)}</div>}
      {reread.length > 0 && <p><b>📖 Read again:</b> {reread.join(" · ")}</p>}
      {hasModel && <p className="muted small">Compare your answers with the answers below each question.</p>}
    </div>
  );
}

/** One answer's mark, the teacher's note, and the passage to read again, which opens right here. */
function AnswerMark({ a, scriptures, onMap }: { a?: { mark?: Mark; note?: string; read?: string }; scriptures: { ref: string; text: string }[]; onMap?: () => void }) {
  const [open, setOpen] = useState(false);
  if (!a?.mark) return null;
  const passage = a.read && a.read !== READ_MAP ? scriptures.find(x => x.ref === a.read) : undefined;
  return (
    <div className={`answer-mark mk-${a.mark}`}>
      <span className={`mark mk-${a.mark}`}>{MARK_ICON[a.mark]} {MARKS[a.mark]}</span>
      {a.note && <p>{a.note}</p>}
      {a.mark !== "good" && a.read === READ_MAP && onMap && <button className="linkbtn" onClick={onMap}>🗺️ Look at the lesson map again</button>}
      {a.mark !== "good" && passage && (
        <>
          <button className="linkbtn" aria-expanded={open} onClick={() => setOpen(o => !o)}>📖 Read again: {passage.ref}</button>
          {open && passage.text && <blockquote className="verse" style={{ fontSize: ".95rem" }}>{passage.text}<br /><strong>{passage.ref}</strong></blockquote>}
        </>
      )}
    </div>
  );
}
