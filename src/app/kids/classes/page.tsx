"use client";
// The kids-ministry classes, each with its room, ages and children, and who's checked in today.
// Leaders add, rename, reorder and remove classes.
import { useCallback, useEffect, useState } from "react";
import { RecordHead, Related, Tabs, Tile, isLeader, kidsApi, prettyPhone, useKidsMe } from "@/components/kids";
import { initials, timeOf, type KidsCheckin, type KidsChild, type KidsClass } from "@/lib/shared";

type Desk = { classes: KidsClass[]; children: KidsChild[]; checkins: KidsCheckin[] };
type Row = { id?: string; name: string; ages: string; room: string };
const STARTER: Row[] = [{ name: "Pre-K", ages: "Ages 3–5", room: "" }, { name: "Grades K–2", ages: "Ages 5–8", room: "" }, { name: "Grades 3–5", ages: "Ages 8–11", room: "" }];

export default function KidsClasses() {
  const me = useKidsMe();
  const [d, setD] = useState<Desk | null>(null), [err, setErr] = useState(""), [msg, setMsg] = useState("");
  const [edit, setEdit] = useState<Row[] | null>(null), [busy, setBusy] = useState(false), [tab, setTab] = useState("");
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
  const startEdit = () => d && setEdit(d.classes.length ? d.classes.map(({ id, name, ages, room }) => ({ id, name, ages, room })) : STARTER);

  const at = new Map((d?.checkins || []).map(c => [c.student_id, c]));
  const isHere = (k: KidsChild) => !!at.get(k.id) && !at.get(k.id)!.out_at;
  const known = (k: KidsChild) => !!k.class_id && !!d?.classes.some(c => c.id === k.class_id);
  const kidsOf = (id: string) => (d?.children || []).filter(k => id === "none" ? !known(k) : k.class_id === id);
  const current = d?.classes.find(c => c.id === tab);
  const shown = d ? (tab ? kidsOf(tab) : d.children) : [];
  const unplaced = d ? kidsOf("none").length : 0;

  return (
    <>
      <RecordHead icon="classes" tone="purple" label="Classes" title={current ? current.name : "All classes"}
        actions={isLeader(me) && d && !edit ? <div className="sf-group"><button className="sf-btn" onClick={startEdit}>{d.classes.length ? "Edit classes" : "Set up classes"}</button></div> : undefined}
        fields={current
          ? [["Room", current.room || "–"], ["Ages", current.ages || "–"], ["Children", shown.length], ["Here now", shown.filter(isHere).length]]
          : [["Classes", d?.classes.length ?? "–"], ["Children", d?.children.length ?? "–"], ["Here now", d ? d.children.filter(isHere).length : "–"], ["No class yet", d ? unplaced : "–"]]} />
      {err && <div className="sf-alert" role="alert">{err}</div>}
      {msg && <div className="sf-alert ok" role="status">{msg}</div>}

      <div className="sf-cols">
        <section className="sf-card sf-maincol">
          {edit ? (
            <form onSubmit={save}>
              <Tabs label="Edit" value="edit" onChange={() => {}} tabs={[["edit", "Edit classes"]]} />
              <div className="sf-classrows">
                {edit.map((r, i) => (
                  <div key={r.id || `new${i}`} className="sf-classrow">
                    <div className="field"><label htmlFor={`cn${i}`}>Class</label><input className="sf-input" id={`cn${i}`} required maxLength={60} placeholder="Grades K–2" value={r.name} onChange={e => set(i, { name: e.target.value })} /></div>
                    <div className="field"><label htmlFor={`ca${i}`}>Ages or grades</label><input className="sf-input" id={`ca${i}`} maxLength={40} placeholder="Ages 5–8" value={r.ages} onChange={e => set(i, { ages: e.target.value })} /></div>
                    <div className="field"><label htmlFor={`cr${i}`}>Room</label><input className="sf-input" id={`cr${i}`} maxLength={40} placeholder="104" value={r.room} onChange={e => set(i, { room: e.target.value })} /></div>
                    <div className="sf-group">
                      <button type="button" className="sf-btn" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${r.name || "class"} up`}>↑</button>
                      <button type="button" className="sf-btn" disabled={i === edit.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${r.name || "class"} down`}>↓</button>
                      <button type="button" className="sf-btn" onClick={() => setEdit(edit.filter((_, j) => j !== i))} aria-label={`Remove ${r.name || "class"}`}>✕</button>
                    </div>
                  </div>
                ))}
                <p className="muted small">Removing a class takes it off the schedule. Its children stay, with no class.</p>
              </div>
              <div className="sf-foot">
                <button type="button" className="sf-btn" onClick={() => setEdit([...edit, { name: "", ages: "", room: "" }])}>Add a class</button>
                <span style={{ flex: 1 }} />
                <button type="button" className="sf-btn" onClick={() => setEdit(null)}>Cancel</button>
                <button className="sf-btn brand" disabled={busy}>{busy ? "Saving…" : "Save classes"}</button>
              </div>
            </form>
          ) : <>
            <Tabs label="Class" value={tab} onChange={setTab} tabs={[["", "All"], ...(d?.classes || []).map(c => [c.id, c.name] as [string, string]), ...(unplaced ? [["none", "No class"] as [string, string]] : [])]} />
            {!d && !err && <p className="sf-empty">Loading…</p>}
            {d && <>
              <h3 className="sf-sec"><span>Children</span></h3>
              <ul className="sf-timeline">
                {shown.map(k => { const ci = at.get(k.id), st = ci ? (ci.out_at ? "out" : "here") : "waiting"; return (
                  <li key={k.id} className={`sf-item is-${st}`}>
                    <Tile text={initials(k.name)} tone={st === "here" ? "green" : st === "out" ? "gray" : "orange"} />
                    <div className="sf-item-body">
                      <div className="sf-item-title"><span className="sf-link-plain">{k.name}</span>{k.note && <span className="sf-badge bad">⚠ {k.note}</span>}</div>
                      <dl className="sf-inline">
                        <div><dt>Parent</dt><dd>{k.parent_name || "Not added"}</dd></div>
                        {k.parent_phone && <div><dt>Phone</dt><dd><a className="sf-link" href={`tel:${k.parent_phone}`}>{prettyPhone(k.parent_phone)}</a></dd></div>}
                        {!tab && <div><dt>Class</dt><dd>{d.classes.find(c => c.id === k.class_id)?.name || "Not set"}</dd></div>}
                      </dl>
                    </div>
                    <div className="sf-item-side"><span className="sf-item-when">{ci ? (ci.out_at ? <>Picked up<br /><small>{timeOf(ci.out_at)}</small></> : <>Here<br /><small>since {timeOf(ci.at)}</small></>) : "Not here"}</span></div>
                  </li>); })}
                {!shown.length && <li className="sf-empty">{d.children.length ? "No children in this class yet. Set a child's class from the check-in desk." : "No children yet. Add them from the check-in desk."}</li>}
              </ul>
            </>}
          </>}
        </section>

        <aside className="sf-side">
          <Related icon="classes" tone="purple" title="Classes" count={d?.classes.length ?? 0} foot={isLeader(me) && d && !edit && <button className="sf-link" onClick={startEdit}>Edit classes</button>}>
            {d?.classes.length ? d.classes.map(c => { const ks = kidsOf(c.id); return (
              <div key={c.id} className="sf-rel-item"><Tile text={c.room || "–"} tone="purple" size={30} />
                <div><button className="sf-link" onClick={() => setTab(c.id)}>{c.name}</button>{tab === c.id && <span className="sf-badge">Showing</span>}
                  <dl className="sf-kv"><dt>Room</dt><dd>{c.room || "–"}</dd><dt>Children</dt><dd>{ks.length} · {ks.filter(isHere).length} here now</dd></dl></div></div>); })
              : <p className="sf-empty sm">No classes yet.</p>}
          </Related>
          {current && (
            <Related icon="alert" tone="red" title="Notes in this class" count={shown.filter(k => k.note).length}>
              {shown.some(k => k.note) ? shown.filter(k => k.note).map(k => <div key={k.id} className="sf-rel-item"><Tile text={initials(k.name)} tone="gray" size={30} /><div><span className="sf-link-plain">{k.name}</span><dl className="sf-kv"><dt>Note</dt><dd className="bad">{k.note}</dd></dl></div></div>)
                : <p className="sf-empty sm">No allergy or medical notes.</p>}
            </Related>
          )}
        </aside>
      </div>
    </>
  );
}
