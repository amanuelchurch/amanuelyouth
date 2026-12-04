"use client";
// Volunteers see the Sundays they serve and every class's plan for a Sunday. Leaders assign volunteers to classes.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { SundayPicker } from "@/components/ui";
import { Path, RecordHead, Related, Tabs, Tile, isLeader, kidsApi, prettyPhone, useKidsMe } from "@/components/kids";
import { KIDS_ROLES, addDays, clockTime, dayKey, initials, isKidsRole, prettyDate, sundayFrom, type KidsClass, type KidsShift } from "@/lib/shared";

type Person = { id: string; name: string; role: string; phone: string };
type Plan = { today: string; date: string; classes: KidsClass[]; people: Person[]; shifts: KidsShift[]; mine: KidsShift[]; posted: string[] };
const blank = (date: string, class_id: string): KidsShift => ({ date, class_id, volunteers: [], starts: "", ends: "", note: "" });
const hours = (s?: KidsShift) => s?.starts ? `${clockTime(s.starts)}${s.ends ? `–${clockTime(s.ends)}` : ""}` : "";
const day = (d: string) => prettyDate(d).replace(/^\w+, /, "");

export default function KidsSchedule() {
  const me = useKidsMe();
  const [date, setDate] = useState(() => sundayFrom(dayKey()));
  const [p, setP] = useState<Plan | null>(null), [err, setErr] = useState(""), [msg, setMsg] = useState("");
  const [edit, setEdit] = useState<KidsShift[] | null>(null), [busy, setBusy] = useState(false);

  const load = useCallback((d: string) => kidsApi<Plan>(`/api/kids/schedule?date=${d}`).then(x => { setP(x); setErr(""); }, e => setErr(e.message)), []);
  useEffect(() => { setEdit(null); load(date); }, [date, load]);

  const name = (id: string) => p?.people.find(x => x.id === id)?.name || "Removed volunteer";
  const cls = (id: string) => p?.classes.find(c => c.id === id);
  const shiftFor = (id: string) => p?.shifts.find(s => s.class_id === id);
  const team = (p?.people || []).filter(x => x.role !== "admin");
  const staffed = (p?.shifts || []).filter(s => s.volunteers.length);
  const next = p?.mine.find(s => s.date >= p.today);

  function startEdit() { if (p) setEdit(p.classes.map(c => ({ ...blank(date, c.id), ...shiftFor(c.id) }))); }
  const set = (i: number, patch: Partial<KidsShift>) => setEdit(e => e && e.map((s, j) => j === i ? { ...s, ...patch } : s));
  async function copyLast() {
    try {
      const prev = await kidsApi<Plan>(`/api/kids/schedule?date=${addDays(date, -7)}`);
      if (!prev.shifts.length) return setMsg(`Nothing was planned for ${prettyDate(addDays(date, -7))}.`);
      setEdit(p!.classes.map(c => ({ ...blank(date, c.id), ...prev.shifts.find(s => s.class_id === c.id), date })));
      setMsg(`Copied from ${prettyDate(addDays(date, -7))}. Change anything that's different, then save.`);
    } catch (e: any) { setMsg(e.message); }
  }
  async function save(e: React.FormEvent) {
    e.preventDefault(); if (!edit) return;
    setBusy(true); setMsg("");
    try { await kidsApi("/api/kids/schedule", "PUT", { date, shifts: edit }); setEdit(null); await load(date); setMsg(`Saved. Volunteers can see ${prettyDate(date)} now.`); }
    catch (e: any) { setMsg(e.message); }
    setBusy(false);
  }

  const leader = isLeader(me);
  return (
    <>
      <RecordHead icon="schedule" tone="green" label={leader ? "Volunteer schedule" : "My schedule"} title={prettyDate(date, true)}
        actions={<div className="sf-group">
          <button className="sf-btn" onClick={() => setDate(addDays(date, -7))} aria-label="A week earlier">←</button>
          <SundayPicker value={date} today={p?.today || dayKey()} onChange={setDate} />
          <button className="sf-btn" onClick={() => setDate(addDays(date, 7))} aria-label="A week later">→</button>
          {leader && p && !edit && p.classes.length > 0 && <button className="sf-btn" onClick={startEdit}>Edit</button>}
        </div>}
        fields={[["Classes", p?.classes.length ?? "–"], ["Volunteers serving", p ? new Set(staffed.flatMap(s => s.volunteers)).size : "–"], ["Classes without volunteers", p ? p.classes.length - staffed.length : "–"], ["My next Sunday", next ? <button className="sf-link" onClick={() => setDate(next.date)}>{prettyDate(next.date)}</button> : "Not scheduled"]]} />
      {err && <div className="sf-alert" role="alert">{err}</div>}
      {msg && <div className="sf-alert ok" role="status">{msg}</div>}

      <Path label="Sundays" current={date} onPick={setDate}
        steps={[-14, -7, 0, 7, 14].map(n => { const d = addDays(date, n); return { key: d, label: `${d === p?.today ? "Today · " : ""}${day(d)}` }; })}
        action={leader && p && p.classes.length > 0 ? (edit ? <button className="sf-btn brand pill" onClick={copyLast}>Copy last Sunday</button> : <button className="sf-btn brand pill" onClick={startEdit}>✓ Plan this Sunday</button>) : undefined} />

      <div className="sf-cols">
        <section className="sf-card sf-maincol">
          <Tabs label="View" value={edit ? "edit" : "plan"} onChange={v => v === "edit" ? startEdit() : setEdit(null)} tabs={leader ? [["plan", "Classes"], ["edit", "Edit plan"]] : [["plan", "Classes"]]} />
          {!p && !err && <p className="sf-empty">Loading…</p>}
          {p && !p.classes.length && <p className="sf-empty">No classes yet. {leader ? <Link className="sf-link" href="/kids/classes">Add your classes first.</Link> : "Your leader will add them."}</p>}

          {p && !edit && p.classes.length > 0 && <>
            <h3 className="sf-sec"><span>Who serves where</span></h3>
            <ul className="sf-timeline">
              {p.classes.map(c => {
                const s = shiftFor(c.id), mineHere = s?.volunteers.includes(me.id);
                return (
                  <li key={c.id} className={`sf-item ${s?.volunteers.length ? "is-here" : "is-waiting"}`}>
                    <Tile icon="classes" tone="purple" />
                    <div className="sf-item-body">
                      <div className="sf-item-title"><span className="sf-link-plain">{c.name}</span>{mineHere && <span className="sf-badge ok">You serve here</span>}</div>
                      <dl className="sf-inline">
                        <div><dt>Room</dt><dd>{c.room || "–"}</dd></div>
                        {c.ages && <div><dt>Ages</dt><dd>{c.ages}</dd></div>}
                        <div><dt>Time</dt><dd>{hours(s) || "–"}</dd></div>
                      </dl>
                      {s?.volunteers.length
                        ? <div className="sf-people">{s.volunteers.map(v => { const x = p.people.find(y => y.id === v); return <span key={v} className={`sf-person ${v === me.id ? "me" : ""}`}><span className="sf-av sm">{initials(x?.name || "?")}</span>{x?.name || "Removed volunteer"}{leader && x?.phone && v !== me.id && <a className="sf-link" href={`tel:${x.phone}`}>{prettyPhone(x.phone)}</a>}</span>; })}</div>
                        : <p className="sf-warn">No volunteers yet</p>}
                      {s?.note && <p className="sf-item-note muted">{s.note}</p>}
                    </div>
                    <div className="sf-item-side"><span className="sf-item-when">{s?.volunteers.length ? `${s.volunteers.length} serving` : "Open"}</span></div>
                  </li>
                );
              })}
            </ul>
          </>}

          {p && edit && (
            <form onSubmit={save}>
              <div className="sf-edit">
                {edit.map((s, i) => (
                  <fieldset key={s.class_id} className="sf-composer">
                    <legend><b>{cls(s.class_id)?.name}</b>{cls(s.class_id)?.room && <span className="muted"> · Room {cls(s.class_id)!.room}</span>}</legend>
                    <div className="sf-pick" role="group" aria-label={`Volunteers for ${cls(s.class_id)?.name}`}>
                      {p.people.filter(x => x.role !== "admin" || s.volunteers.includes(x.id)).map(x => {
                        const on = s.volunteers.includes(x.id), elsewhere = !on && edit.some(o => o !== s && o.volunteers.includes(x.id));
                        return <button type="button" key={x.id} aria-pressed={on} className={elsewhere ? "busy" : ""} title={elsewhere ? "Already in another class this Sunday" : undefined}
                          onClick={() => set(i, { volunteers: on ? s.volunteers.filter(v => v !== x.id) : [...s.volunteers, x.id] })}>{on ? "✓ " : ""}{x.name}</button>;
                      })}
                      {!team.length && <span className="muted small">No volunteers yet. <Link className="sf-link" href="/kids/volunteers">Add volunteers.</Link></span>}
                    </div>
                    <div className="sf-three">
                      <div className="field"><label htmlFor={`st${i}`}>Starts</label><input className="sf-input" id={`st${i}`} type="time" value={s.starts} onChange={e => set(i, { starts: e.target.value })} /></div>
                      <div className="field"><label htmlFor={`en${i}`}>Ends</label><input className="sf-input" id={`en${i}`} type="time" value={s.ends} onChange={e => set(i, { ends: e.target.value })} /></div>
                      <div className="field"><label htmlFor={`nt${i}`}>Note</label><input className="sf-input" id={`nt${i}`} maxLength={200} placeholder="Bring the craft box" value={s.note} onChange={e => set(i, { note: e.target.value })} /></div>
                    </div>
                  </fieldset>
                ))}
              </div>
              <div className="sf-foot">
                <button type="button" className="sf-btn" onClick={copyLast}>Copy last Sunday</button>
                <span style={{ flex: 1 }} />
                <button type="button" className="sf-btn" onClick={() => setEdit(null)}>Cancel</button>
                <button className="sf-btn brand" disabled={busy}>{busy ? "Saving…" : "Save schedule"}</button>
              </div>
            </form>
          )}
        </section>

        <aside className="sf-side">
          <Related icon="schedule" tone="green" title="My Sundays" count={p?.mine.length ?? 0}>
            {p?.mine.length ? p.mine.slice(0, 6).map(s => { const c = cls(s.class_id), others = s.volunteers.filter(v => v !== me.id); return (
              <div key={s.date + s.class_id} className="sf-rel-item"><Tile text={s.date.slice(8).replace(/^0/, "")} tone={s.date === p.today ? "blue" : "green"} size={30} />
                <div><button className="sf-link" onClick={() => setDate(s.date)}>{prettyDate(s.date)}</button>
                  <dl className="sf-kv"><dt>Class</dt><dd>{c?.name || "A class"}{c?.room ? ` · Room ${c.room}` : ""}</dd>{hours(s) && <><dt>Time</dt><dd>{hours(s)}</dd></>}<dt>With</dt><dd>{others.length ? others.map(name).join(", ") : "Just you so far"}</dd></dl></div></div>); })
              : <p className="sf-empty sm">You're not on the schedule for any coming Sunday.</p>}
          </Related>
          <Related icon="volunteers" tone="purple" title="Team" count={team.length} foot={leader && <Link className="sf-link" href="/kids/volunteers">View all</Link>}>
            {team.length ? team.slice(0, 8).map(x => (
              <div key={x.id} className="sf-rel-item"><span className="sf-av">{initials(x.name)}</span>
                <div><span className="sf-link-plain">{x.name}</span>{x.id === me.id && <span className="sf-badge">You</span>}
                  <dl className="sf-kv"><dt>Role</dt><dd>{isKidsRole(x.role) ? KIDS_ROLES[x.role] : x.role}</dd>{leader && x.phone && <><dt>Phone</dt><dd><a className="sf-link" href={`tel:${x.phone}`}>{prettyPhone(x.phone)}</a></dd></>}</dl></div></div>))
              : <p className="sf-empty sm">No volunteers yet.</p>}
          </Related>
          {p && p.posted.length > 0 && (
            <Related icon="clock" tone="blue" title="Planned Sundays" count={p.posted.length}>
              <div className="sf-chiplist">{p.posted.map(x => <button key={x} className="sf-chip" aria-pressed={x === date} onClick={() => setDate(x)}>{prettyDate(x)}</button>)}</div>
            </Related>
          )}
        </aside>
      </div>
    </>
  );
}
