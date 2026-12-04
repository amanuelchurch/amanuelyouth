"use client";
// Leaders look back at any Sunday: who came, who dropped each child off and who picked them up.
import { useCallback, useEffect, useState } from "react";
import { SundayPicker } from "@/components/ui";
import { isLeader, kidsApi, prettyPhone, useKidsMe } from "@/components/kids";
import { saveFile } from "@/lib/browser";
import { addDays, dayKey, prettyDate, sundayFrom, timeOf, type KidsCheckin, type KidsChild, type KidsClass } from "@/lib/shared";

type Desk = { today: string; date: string; classes: KidsClass[]; children: KidsChild[]; checkins: KidsCheckin[] };

export default function KidsAttendance() {
  const me = useKidsMe();
  const [date, setDate] = useState(() => { const t = dayKey(), s = sundayFrom(t); return s === t ? t : addDays(s, -7); });
  const [d, setD] = useState<Desk | null>(null), [err, setErr] = useState("");
  const load = useCallback((day: string) => { setD(null); kidsApi<Desk>(`/api/kids?date=${day}`).then(x => { setD(x); setErr(""); }, e => setErr(e.message)); }, []);
  useEffect(() => { if (isLeader(me)) load(date); }, [date, load, me]);
  if (!isLeader(me)) return <p className="muted">Only leaders can see past attendance.</p>;

  const kid = new Map((d?.children || []).map(k => [k.id, k]));
  const cls = (id: string | null | undefined) => d?.classes.find(c => c.id === id)?.name || "No class";
  const rows = (d?.checkins || []).map(c => ({ c, k: kid.get(c.student_id)! })).filter(r => r.k).sort((a, b) => cls(a.k.class_id).localeCompare(cls(b.k.class_id)) || a.k.name.localeCompare(b.k.name));
  const perClass = [...new Set(rows.map(r => cls(r.k.class_id)))].map(n => [n, rows.filter(r => cls(r.k.class_id) === n).length] as const);

  function download() {
    const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const lines = [["Child", "Class", "Checked in", "Dropped off by", "Drop-off phone", "Picked up", "Picked up by", "Pickup phone"],
      ...rows.map(({ c, k }) => [k.name, cls(k.class_id), timeOf(c.at), c.dropoff_name, c.dropoff_phone, c.out_at ? timeOf(c.out_at) : "", c.pickup_name, c.pickup_phone])];
    saveFile(`kids-attendance-${date}.csv`, lines.map(l => l.map(x => q(x || "")).join(",")).join("\n"), "text/csv");
  }

  return (
    <>
      <section className="dc kd-hero"><div className="dc-body kd-hero-in">
        <div><p className="eyebrow">Leaders</p><h1>Attendance</h1><p className="muted">Every child checked in on a Sunday, with who dropped them off and who picked them up.</p></div>
        <div className="chips" style={{ alignItems: "center" }}>
          <button className="btn ghost sm" onClick={() => setDate(addDays(date, -7))} aria-label="A week earlier">←</button>
          <SundayPicker value={date} today={dayKey()} onChange={setDate} />
          <button className="btn ghost sm" onClick={() => setDate(addDays(date, 7))} aria-label="A week later">→</button>
        </div>
      </div></section>
      {err && <div className="banner" role="alert">{err}</div>}

      <section className="dc">
        <div className="dc-head kd-wrap">
          <h2>{prettyDate(date, true)} <span className="muted">· {rows.length} {rows.length === 1 ? "child" : "children"}</span></h2>
          <div className="chips">{perClass.map(([n, k]) => <span key={n} className="chip m">{n}: {k}</span>)}{rows.length > 0 && <button className="btn ghost sm" onClick={download}>Download CSV</button>}</div>
        </div>
        {!d && !err && <p className="dc-body muted">Loading…</p>}
        {d && (
          <div className="tbl-wrap" style={{ margin: 0 }}>
            <table className="tbl">
              <thead><tr><th>Child</th><th>Class</th><th>In</th><th>Dropped off by</th><th>Out</th><th>Picked up by</th></tr></thead>
              <tbody>
                {rows.map(({ c, k }) => (
                  <tr key={c.id}>
                    <td><b>{k.name}</b></td><td>{cls(k.class_id)}</td><td>{timeOf(c.at)}</td>
                    <td>{c.dropoff_name || <span className="muted">–</span>}{c.dropoff_phone && <div className="muted small">{prettyPhone(c.dropoff_phone)}</div>}</td>
                    <td>{c.out_at ? timeOf(c.out_at) : <span className="chip fire">Not picked up</span>}</td>
                    <td>{c.pickup_name || <span className="muted">–</span>}{c.pickup_phone && <div className="muted small">{prettyPhone(c.pickup_phone)}</div>}</td>
                  </tr>
                ))}
                {!rows.length && <tr><td colSpan={6} className="empty muted">No children were checked in on this day.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
