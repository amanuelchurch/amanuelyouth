"use client";
// Volunteers see the Sundays they serve and every class's plan for a Sunday. Leaders assign volunteers to classes.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { SundayPicker } from "@/components/ui";
import { isLeader, kidsApi, prettyPhone, useKidsMe } from "@/components/kids";
import { addDays, clockTime, dayKey, prettyDate, sundayFrom, type KidsClass, type KidsShift } from "@/lib/shared";

type Person = { id: string; name: string; role: string; phone: string };
type Plan = { today: string; date: string; classes: KidsClass[]; people: Person[]; shifts: KidsShift[]; mine: KidsShift[]; posted: string[] };
const blank = (date: string, class_id: string): KidsShift => ({ date, class_id, volunteers: [], starts: "", ends: "", note: "" });
const hours = (s: KidsShift) => s.starts ? `${clockTime(s.starts)}${s.ends ? `–${clockTime(s.ends)}` : ""}` : "";

export default function KidsSchedule() {
  const me = useKidsMe();
  const [date, setDate] = useState(() => sundayFrom(dayKey()));
  const [p, setP] = useState<Plan | null>(null), [err, setErr] = useState(""), [msg, setMsg] = useState("");
  const [edit, setEdit] = useState<KidsShift[] | null>(null), [busy, setBusy] = useState(false);

  const load = useCallback((day: string) => kidsApi<Plan>(`/api/kids/schedule?date=${day}`).then(x => { setP(x); setErr(""); }, e => setErr(e.message)), []);
  useEffect(() => { setEdit(null); load(date); }, [date, load]);

  const name = (id: string) => p?.people.find(x => x.id === id)?.name || "Removed volunteer";
  const cls = (id: string) => p?.classes.find(c => c.id === id);
  const shiftFor = (id: string) => p?.shifts.find(s => s.class_id === id);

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

  return (
    <>
      <section className="dc kd-hero"><div className="dc-body">
        <p className="eyebrow">Volunteer schedule</p>
        <h1>{isLeader(me) ? "Who serves where" : "My schedule"}</h1>
        <p className="muted">{isLeader(me) ? "Pick a Sunday and put volunteers in each class. They see it when they sign in." : "The Sundays you serve, and who is in each class."}</p>
      </div></section>
      {err && <div className="banner" role="alert">{err}</div>}
      {msg && <div className="banner" role="status">{msg}</div>}

      {p && (
        <section className="dc">
          <div className="dc-head"><h2>My Sundays</h2></div>
          <ul className="kd-mine">
            {p.mine.length ? p.mine.map(s => {
              const c = cls(s.class_id), team = s.volunteers.filter(v => v !== me.id);
              return (
                <li key={s.date + s.class_id} className={s.date === p.today ? "is-today" : ""}>
                  <button className="kd-mine-date" onClick={() => setDate(s.date)}><b>{prettyDate(s.date).split(",")[0]}</b><span>{prettyDate(s.date).split(", ")[1] || prettyDate(s.date)}</span></button>
                  <div><b>{c?.name || "A class"}</b>{c?.room && <span className="muted"> · Room {c.room}</span>}{hours(s) && <span className="muted"> · {hours(s)}</span>}
                    <div className="muted small">{team.length ? `With ${team.map(name).join(", ")}` : "Just you so far"}{s.note && ` · ${s.note}`}</div></div>
                </li>
              );
            }) : <li className="kd-empty muted">You're not on the schedule for any coming Sunday.</li>}
          </ul>
        </section>
      )}

      <section className="dc">
        <div className="dc-head kd-wrap">
          <h2>Classes on {prettyDate(date, true)}</h2>
          <div className="chips" style={{ alignItems: "center" }}>
            <button className="btn ghost sm" onClick={() => setDate(addDays(date, -7))} aria-label="A week earlier">←</button>
            <SundayPicker value={date} today={p?.today || dayKey()} onChange={setDate} />
            <button className="btn ghost sm" onClick={() => setDate(addDays(date, 7))} aria-label="A week later">→</button>
            {isLeader(me) && p && !edit && p.classes.length > 0 && <button className="btn sm" onClick={startEdit}>Edit this Sunday</button>}
          </div>
        </div>
        {!p && !err && <p className="dc-body muted">Loading…</p>}
        {p && !p.classes.length && <p className="dc-body muted">No classes yet. {isLeader(me) ? <Link href="/kids/classes">Add your classes first.</Link> : "Your leader will add them."}</p>}

        {p && !edit && p.classes.length > 0 && (
          <div className="kd-cards">
            {p.classes.map(c => {
              const s = shiftFor(c.id);
              return (
                <article key={c.id} className="kd-card">
                  <div className="kd-card-top"><h3>{c.name}</h3>{c.room && <span className="kd-room">Room {c.room}</span>}</div>
                  <p className="muted small">{[c.ages, s && hours(s)].filter(Boolean).join(" · ") || " "}</p>
                  {s?.volunteers.length ? (
                    <ul className="kd-people">{s.volunteers.map(v => { const x = p.people.find(y => y.id === v); return (
                      <li key={v} className={v === me.id ? "is-me" : ""}><span className="dash-av sm">{(x?.name || "?").slice(0, 1)}</span>{x?.name || "Removed volunteer"}{v === me.id && " (you)"}
                        {isLeader(me) && x?.phone && v !== me.id && <a className="muted small" href={`tel:${x.phone}`}>{prettyPhone(x.phone)}</a>}</li>); })}</ul>
                  ) : <p className="kd-gap">No volunteers yet</p>}
                  {s?.note && <p className="small">{s.note}</p>}
                </article>
              );
            })}
          </div>
        )}

        {p && edit && (
          <form onSubmit={save}>
            <div className="kd-edit">
              {edit.map((s, i) => (
                <fieldset key={s.class_id} className="kd-card">
                  <legend><b>{cls(s.class_id)?.name}</b>{cls(s.class_id)?.room && <span className="muted"> · Room {cls(s.class_id)!.room}</span>}</legend>
                  <div className="kd-pick" role="group" aria-label={`Volunteers for ${cls(s.class_id)?.name}`}>
                    {p.people.filter(x => x.role !== "admin" || s.volunteers.includes(x.id)).map(x => {
                      const on = s.volunteers.includes(x.id), elsewhere = !on && edit.some(o => o !== s && o.volunteers.includes(x.id));
                      return <button type="button" key={x.id} aria-pressed={on} className={elsewhere ? "busy" : ""} title={elsewhere ? "Already in another class this Sunday" : undefined}
                        onClick={() => set(i, { volunteers: on ? s.volunteers.filter(v => v !== x.id) : [...s.volunteers, x.id] })}>{on ? "✓ " : ""}{x.name}</button>;
                    })}
                    {!p.people.some(x => x.role !== "admin") && <span className="muted small">No volunteers yet. <Link href="/kids/volunteers">Add volunteers.</Link></span>}
                  </div>
                  <div className="kd-three">
                    <div className="field"><label htmlFor={`st${i}`}>Starts</label><input className="input" id={`st${i}`} type="time" value={s.starts} onChange={e => set(i, { starts: e.target.value })} /></div>
                    <div className="field"><label htmlFor={`en${i}`}>Ends</label><input className="input" id={`en${i}`} type="time" value={s.ends} onChange={e => set(i, { ends: e.target.value })} /></div>
                    <div className="field"><label htmlFor={`nt${i}`}>Note</label><input className="input" id={`nt${i}`} maxLength={200} placeholder="Bring the craft box" value={s.note} onChange={e => set(i, { note: e.target.value })} /></div>
                  </div>
                </fieldset>
              ))}
            </div>
            <div className="kd-foot">
              <button type="button" className="btn ghost" onClick={copyLast}>Copy last Sunday</button>
              <span style={{ flex: 1 }} />
              <button type="button" className="btn ghost" onClick={() => setEdit(null)}>Cancel</button>
              <button className="btn" disabled={busy}>{busy ? "Saving…" : "Save schedule"}</button>
            </div>
          </form>
        )}
      </section>

      {p && p.posted.length > 0 && (
        <section className="dc">
          <div className="dc-head"><h2>Planned Sundays</h2></div>
          <div className="kd-pills" style={{ padding: "12px 16px" }}>{p.posted.map(x => <button key={x} aria-pressed={x === date} onClick={() => setDate(x)}>{prettyDate(x)}</button>)}</div>
        </section>
      )}
    </>
  );
}
