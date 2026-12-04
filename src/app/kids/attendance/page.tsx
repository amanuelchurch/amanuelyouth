"use client";
// Leaders look back at any Sunday: who came, who dropped each child off and who picked them up.
import { useCallback, useEffect, useState } from "react";
import { SundayPicker } from "@/components/ui";
import { Path, RecordHead, Related, Tabs, Tile, isLeader, kidsApi, prettyPhone, useKidsMe } from "@/components/kids";
import { saveFile } from "@/lib/browser";
import { addDays, dayKey, initials, prettyDate, sundayFrom, timeOf, type KidsCheckin, type KidsChild, type KidsClass } from "@/lib/shared";

type Desk = { today: string; date: string; classes: KidsClass[]; children: KidsChild[]; checkins: KidsCheckin[] };
const day = (d: string) => prettyDate(d).replace(/^\w+, /, "");

export default function KidsAttendance() {
  const me = useKidsMe();
  const [date, setDate] = useState(() => { const t = dayKey(), s = sundayFrom(t); return s === t ? t : addDays(s, -7); });
  const [d, setD] = useState<Desk | null>(null), [err, setErr] = useState(""), [tab, setTab] = useState("");
  const load = useCallback((day: string) => { setD(null); kidsApi<Desk>(`/api/kids?date=${day}`).then(x => { setD(x); setErr(""); }, e => setErr(e.message)); }, []);
  useEffect(() => { if (isLeader(me)) load(date); }, [date, load, me]);
  if (!isLeader(me)) return <p className="sf-empty">Only leaders can see past attendance.</p>;

  const kid = new Map((d?.children || []).map(k => [k.id, k]));
  const cls = (id: string | null | undefined) => d?.classes.find(c => c.id === id)?.name || "No class";
  const all = (d?.checkins || []).map(c => ({ c, k: kid.get(c.student_id)! })).filter(r => r.k).sort((a, b) => cls(a.k.class_id).localeCompare(cls(b.k.class_id)) || a.k.name.localeCompare(b.k.name));
  const rows = all.filter(r => !tab || (tab === "none" ? !d?.classes.some(c => c.id === r.k.class_id) : r.k.class_id === tab));
  const waiting = all.filter(r => !r.c.out_at);
  const perClass = [...new Set(all.map(r => cls(r.k.class_id)))].map(n => [n, all.filter(r => cls(r.k.class_id) === n).length] as const);
  const today = d?.today || dayKey();

  function download() {
    const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const lines = [["Child", "Class", "Checked in", "Dropped off by", "Drop-off phone", "Picked up", "Picked up by", "Pickup phone"],
      ...all.map(({ c, k }) => [k.name, cls(k.class_id), timeOf(c.at), c.dropoff_name, c.dropoff_phone, c.out_at ? timeOf(c.out_at) : "", c.pickup_name, c.pickup_phone])];
    saveFile(`kids-attendance-${date}.csv`, lines.map(l => l.map(x => q(x || "")).join(",")).join("\n"), "text/csv");
  }

  return (
    <>
      <RecordHead icon="attendance" tone="teal" label="Attendance" title={prettyDate(date, true)}
        actions={<div className="sf-group">
          <button className="sf-btn" onClick={() => setDate(addDays(date, -7))} aria-label="A week earlier">←</button>
          <SundayPicker value={date} today={today} onChange={setDate} />
          <button className="sf-btn" onClick={() => setDate(addDays(date, 7))} aria-label="A week later">→</button>
          <button className="sf-btn" disabled={!all.length} onClick={download}>Download CSV</button>
        </div>}
        fields={[["Children", d ? all.length : "–"], ["Picked up", d ? all.length - waiting.length : "–"], ["Not picked up", d ? waiting.length : "–"], ["Classes", d ? perClass.length : "–"]]} />
      {err && <div className="sf-alert" role="alert">{err}</div>}

      <Path label="Sundays" current={date} onPick={setDate}
        steps={[-28, -21, -14, -7, 0].map(n => { const x = addDays(date, n); return { key: x, label: `${x === today ? "Today · " : ""}${day(x)}` }; }).concat(date < sundayFrom(today) ? [{ key: addDays(date, 7), label: day(addDays(date, 7)) }] : [])}
        action={<button className="sf-btn brand pill" disabled={!all.length} onClick={download}>Download CSV</button>} />

      <div className="sf-cols">
        <section className="sf-card sf-maincol">
          <Tabs label="Class" value={tab} onChange={setTab} tabs={[["", "All classes"], ...(d?.classes || []).map(c => [c.id, c.name] as [string, string]), ...(all.some(r => !d?.classes.some(c => c.id === r.k.class_id)) ? [["none", "No class"] as [string, string]] : [])]} />
          <h3 className="sf-sec"><span>Checked in</span></h3>
          {!d && !err && <p className="sf-empty">Loading…</p>}
          {d && (
            <ul className="sf-timeline">
              {rows.map(({ c, k }) => (
                <li key={c.id} className={`sf-item ${c.out_at ? "is-out" : "is-here"}`}>
                  <Tile text={initials(k.name)} tone={c.out_at ? "teal" : "orange"} />
                  <div className="sf-item-body">
                    <div className="sf-item-title"><span className="sf-link-plain">{k.name}</span><span className="sf-badge">{cls(k.class_id)}</span>{!c.out_at && <span className="sf-badge warn">Not picked up</span>}</div>
                    <dl className="sf-inline">
                      <div><dt>Dropped off by</dt><dd>{c.dropoff_name || "–"}{c.dropoff_phone && <> · <a className="sf-link" href={`tel:${c.dropoff_phone}`}>{prettyPhone(c.dropoff_phone)}</a></>}</dd></div>
                      <div><dt>Picked up by</dt><dd>{c.pickup_name || "–"}{c.pickup_phone && <> · <a className="sf-link" href={`tel:${c.pickup_phone}`}>{prettyPhone(c.pickup_phone)}</a></>}</dd></div>
                    </dl>
                  </div>
                  <div className="sf-item-side"><span className="sf-item-when">In {timeOf(c.at)}<br /><small>{c.out_at ? `Out ${timeOf(c.out_at)}` : "Still here"}</small></span></div>
                </li>
              ))}
              {!rows.length && <li className="sf-empty">No children were checked in{tab ? " in this class" : ""} on this day.</li>}
            </ul>
          )}
        </section>

        <aside className="sf-side">
          <Related icon="classes" tone="purple" title="By class" count={perClass.length}>
            {perClass.length ? perClass.map(([n, k]) => <div key={n} className="sf-rel-item"><Tile icon="classes" tone="purple" size={30} /><div><span className="sf-link-plain">{n}</span><dl className="sf-kv"><dt>Children</dt><dd>{k}</dd></dl></div></div>)
              : <p className="sf-empty sm">Nobody checked in.</p>}
          </Related>
          <Related icon="alert" tone="orange" title="Not picked up" count={waiting.length}>
            {waiting.length ? waiting.map(({ c, k }) => <div key={c.id} className="sf-rel-item"><Tile text={initials(k.name)} tone="orange" size={30} /><div><span className="sf-link-plain">{k.name}</span><dl className="sf-kv"><dt>In</dt><dd>{timeOf(c.at)}</dd><dt>Parent</dt><dd>{c.dropoff_name || k.parent_name || "–"}{(c.dropoff_phone || k.parent_phone) && <> · <a className="sf-link" href={`tel:${c.dropoff_phone || k.parent_phone}`}>{prettyPhone(c.dropoff_phone || k.parent_phone)}</a></>}</dd></dl></div></div>)
              : <p className="sf-empty sm">Every child was picked up.</p>}
          </Related>
        </aside>
      </div>
    </>
  );
}
