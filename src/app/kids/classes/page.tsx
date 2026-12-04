"use client";
// The kids-ministry classes, each with its room, ages and children, and who's checked in today.
// Leaders add, rename, reorder and remove classes.
import { useCallback, useEffect, useState } from "react";
import { isLeader, kidsApi, prettyPhone, useKidsMe } from "@/components/kids";
import { timeOf, type KidsCheckin, type KidsChild, type KidsClass } from "@/lib/shared";

type Desk = { classes: KidsClass[]; children: KidsChild[]; checkins: KidsCheckin[] };
type Row = { id?: string; name: string; ages: string; room: string };

export default function KidsClasses() {
  const me = useKidsMe();
  const [d, setD] = useState<Desk | null>(null), [err, setErr] = useState(""), [msg, setMsg] = useState("");
  const [edit, setEdit] = useState<Row[] | null>(null), [busy, setBusy] = useState(false), [openId, setOpenId] = useState<string | null>(null);
  const load = useCallback(() => kidsApi<Desk>("/api/kids").then(x => { setD(x); setErr(""); }, e => setErr(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const set = (i: number, patch: Partial<Row>) => setEdit(r => r && r.map((x, j) => j === i ? { ...x, ...patch } : x));
  const move = (i: number, by: number) => setEdit(r => { if (!r) return r; const n = [...r], [x] = n.splice(i, 1); n.splice(i + by, 0, x); return n; });
  async function save(e: React.FormEvent) {
    e.preventDefault(); if (!edit) return;
    setBusy(true); setMsg("");
    try { await kidsApi("/api/kids/schedule", "PUT", { classes: edit }); setEdit(null); await load(); setMsg("Classes saved."); }
    catch (e: any) { setMsg(e.message); }
    setBusy(false);
  }
  const at = new Map((d?.checkins || []).map(c => [c.student_id, c]));
  const groups = d ? [...d.classes.map(c => ({ c, kids: d.children.filter(k => k.class_id === c.id) })), { c: null, kids: d.children.filter(k => !k.class_id || !d.classes.some(c => c.id === k.class_id)) }] : [];

  return (
    <>
      <section className="dc kd-hero"><div className="dc-body kd-hero-in">
        <div><p className="eyebrow">Kids ministry</p><h1>Classes</h1><p className="muted">Each class, its room, and the children in it. Green means checked in today.</p></div>
        {isLeader(me) && d && !edit && <button className="btn" onClick={() => setEdit(d.classes.length ? d.classes.map(({ id, name, ages, room }) => ({ id, name, ages, room })) : [{ name: "Pre-K", ages: "Ages 3–5", room: "" }, { name: "Grades K–2", ages: "Ages 5–8", room: "" }, { name: "Grades 3–5", ages: "Ages 8–11", room: "" }])}>{d.classes.length ? "Edit classes" : "Set up classes"}</button>}
      </div></section>
      {err && <div className="banner" role="alert">{err}</div>}
      {msg && <div className="banner" role="status">{msg}</div>}

      {edit && (
        <form className="dc" onSubmit={save}>
          <div className="dc-head"><h2>Edit classes</h2></div>
          <div className="dc-body kd-classrows">
            {edit.map((r, i) => (
              <div key={r.id || `new${i}`} className="kd-classrow">
                <div className="field"><label htmlFor={`cn${i}`}>Class</label><input className="input" id={`cn${i}`} required maxLength={60} placeholder="Grades K–2" value={r.name} onChange={e => set(i, { name: e.target.value })} /></div>
                <div className="field"><label htmlFor={`ca${i}`}>Ages or grades</label><input className="input" id={`ca${i}`} maxLength={40} placeholder="Ages 5–8" value={r.ages} onChange={e => set(i, { ages: e.target.value })} /></div>
                <div className="field"><label htmlFor={`cr${i}`}>Room</label><input className="input" id={`cr${i}`} maxLength={40} placeholder="104" value={r.room} onChange={e => set(i, { room: e.target.value })} /></div>
                <div className="chips">
                  <button type="button" className="btn ghost sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${r.name || "class"} up`}>↑</button>
                  <button type="button" className="btn ghost sm" disabled={i === edit.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${r.name || "class"} down`}>↓</button>
                  <button type="button" className="btn ghost sm" onClick={() => setEdit(edit.filter((_, j) => j !== i))} aria-label={`Remove ${r.name || "class"}`}>✕</button>
                </div>
              </div>
            ))}
            <p className="muted small">Removing a class takes it off the schedule. Its children stay, with no class.</p>
          </div>
          <div className="kd-foot">
            <button type="button" className="btn ghost" onClick={() => setEdit([...edit, { name: "", ages: "", room: "" }])}>Add a class</button>
            <span style={{ flex: 1 }} />
            <button type="button" className="btn ghost" onClick={() => setEdit(null)}>Cancel</button>
            <button className="btn" disabled={busy}>{busy ? "Saving…" : "Save classes"}</button>
          </div>
        </form>
      )}

      {!d && !err && <p className="muted">Loading…</p>}
      {d && !edit && (
        <div className="kd-cards">
          {groups.filter(g => g.c || g.kids.length).map(({ c, kids }) => {
            const key = c?.id || "none", here = kids.filter(k => at.get(k.id) && !at.get(k.id)!.out_at).length, open = openId === key;
            return (
              <article key={key} className="kd-card dc">
                <div className="kd-card-top"><h3>{c?.name || "No class yet"}</h3>{c?.room && <span className="kd-room">Room {c.room}</span>}</div>
                <p className="muted small">{[c?.ages, `${kids.length} ${kids.length === 1 ? "child" : "children"}`, `${here} here now`].filter(Boolean).join(" · ")}</p>
                {kids.length > 0 && <button className="linkbtn small" aria-expanded={open} onClick={() => setOpenId(open ? null : key)} style={{ alignSelf: "flex-start" }}>{open ? "Hide children" : "Show children"}</button>}
                {open && (
                  <ul className="kd-roster">
                    {kids.map(k => { const ci = at.get(k.id); return (
                      <li key={k.id} className={ci ? (ci.out_at ? "is-out" : "is-here") : ""}>
                        <span><b>{k.name}</b>{k.note && <span className="chip kd-note">⚠ {k.note}</span>}<br />
                          <span className="muted small">{k.parent_name || "No parent name"}{k.parent_phone && <> · <a href={`tel:${k.parent_phone}`}>{prettyPhone(k.parent_phone)}</a></>}</span></span>
                        <span className="small">{ci ? (ci.out_at ? `Picked up ${timeOf(ci.out_at)}` : `Here since ${timeOf(ci.at)}`) : ""}</span>
                      </li>); })}
                  </ul>
                )}
              </article>
            );
          })}
          {!d.classes.length && !d.children.length && <p className="muted">No classes or children yet.</p>}
        </div>
      )}
    </>
  );
}
