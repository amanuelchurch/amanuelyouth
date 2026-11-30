"use client";
// Homework report: for every lesson so far, which students turned in their exercises and wrote a reflection.
import { useState } from "react";
import Link from "next/link";
import { useTeacher } from "@/components/teacher-data";
import { saveFile } from "@/lib/browser";
import { GROUPS, GROUP_KEYS, answerStatus, dayKey, prettyDate, reflectionStatus, type Group, type Lesson, type Progress, type Student } from "@/lib/shared";

const shortDate = (key: string) => { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: "short", day: "numeric" }); };
const exercisesIn = (p?: Progress) => ["submitted", "reviewed"].includes(answerStatus(p));
const reflectionIn = (p?: Progress) => reflectionStatus(p) !== "none";

export default function Homework() {
  const t = useTeacher();
  const [grp, setGrp] = useState<Group | "">("");
  // Every lesson students can open by now, oldest first.
  const lessons = t.lessons.filter(l => l.date <= t.today).sort((a, b) => a.date < b.date ? -1 : 1);
  const did = (s: Student) => t.progress.some(p => p.student_id === s.id);
  const students = t.students.filter(s => !s.sample && (!s.visitor || did(s)) && (!grp || s.grp === grp))
    .sort((a, b) => GROUP_KEYS.indexOf(a.grp) - GROUP_KEYS.indexOf(b.grp) || a.name.localeCompare(b.name));
  // A lesson from before a student joined isn't counted against them, but still shows anything they turned in.
  const owes = (s: Student, l: Lesson) => dayKey(new Date(s.created_at)) <= l.date;
  const hasExercises = (l: Lesson) => l.review.length > 0;

  const totals = (s: Student) => {
    let ex = 0, exOf = 0, re = 0, reOf = 0;
    for (const l of lessons) {
      const p = t.prog(s.id, l.date), on = owes(s, l);
      if (hasExercises(l) && (on || exercisesIn(p))) { exOf++; if (exercisesIn(p)) ex++; }
      if (on || reflectionIn(p)) { reOf++; if (reflectionIn(p)) re++; }
    }
    return { ex, exOf, re, reOf };
  };

  function exportCsv() {
    const mark = (yes: boolean, on: boolean) => yes ? "Yes" : on ? "No" : "";
    const rows = [["Name", "Group", ...lessons.flatMap(l => [`${l.session_no ?? ""} ${l.title} — Exercises`.trim(), `${l.session_no ?? ""} ${l.title} — Reflection`.trim()])],
      ...students.map(s => [s.name, GROUPS[s.grp].label, ...lessons.flatMap(l => {
        const p = t.prog(s.id, l.date), on = owes(s, l);
        return [hasExercises(l) ? mark(exercisesIn(p), on) : "", mark(reflectionIn(p), on)];
      })])];
    saveFile(`homework-${t.today}.csv`, rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n"), "text/csv");
  }

  if (!t.loaded) return <p className="muted">Loading…</p>;

  return (
    <>
      <section className="view-head">
        <div>
          <p className="eyebrow">Teaching</p>
          <h1>Homework</h1>
          <p className="theme">Who turned in their exercises and wrote a reflection, lesson by lesson.</p>
        </div>
        <div className="chips" style={{ alignItems: "center" }}>
          <select className="input" style={{ width: "auto" }} aria-label="Group" value={grp} onChange={e => setGrp(e.target.value as Group | "")}>
            <option value="">All groups</option>
            {GROUP_KEYS.map(k => <option key={k} value={k}>{GROUPS[k].label}</option>)}
          </select>
          <button className="btn ghost sm" onClick={exportCsv} disabled={!lessons.length}>Export as CSV</button>
        </div>
      </section>

      <section className="panel">
        <p className="muted small">E = exercises submitted · R = reflection written. ✓ done · ✗ not done · … exercises started but not submitted · blank means the lesson was before they joined, or it has no exercises.</p>
        {lessons.length && students.length ? (
          <div className="tbl-wrap">
            <table className="tbl grid">
              <thead>
                <tr>
                  <th rowSpan={2}>Name</th><th rowSpan={2}>Group</th><th rowSpan={2} className="num">Exercises</th><th rowSpan={2} className="num">Reflections</th>
                  {lessons.map(l => <th key={l.date} colSpan={2} className={`day${l.date === t.currentLesson?.date ? " sel" : ""}`} title={`${l.title} · ${prettyDate(l.date, true)}`}>{l.session_no ? `L${l.session_no}` : shortDate(l.date)}<br /><span className="muted small">{shortDate(l.date)}</span></th>)}
                </tr>
                <tr>
                  {lessons.flatMap(l => [<th key={l.date + "e"} className="day" title="Exercises submitted">E</th>, <th key={l.date + "r"} className="day" title="Reflection written">R</th>])}
                </tr>
              </thead>
              <tbody>
                {students.map(s => {
                  const n = totals(s);
                  return (
                    <tr key={s.id} className={`g-${s.grp}`}>
                      <td><Link href={`/teacher/students/${s.id}`}><b>{s.name}</b></Link></td>
                      <td><span className="chip">{GROUPS[s.grp].label}</span></td>
                      <td className="num">{n.exOf ? `${n.ex}/${n.exOf}` : <span className="muted">–</span>}</td>
                      <td className="num">{n.reOf ? `${n.re}/${n.reOf}` : <span className="muted">–</span>}</td>
                      {lessons.flatMap(l => {
                        const p = t.prog(s.id, l.date), on = owes(s, l), sel = l.date === t.currentLesson?.date ? " sel" : "";
                        const ex = exercisesIn(p), started = answerStatus(p) === "started", re = reflectionIn(p);
                        return [
                          <td key={l.date + "e"} className={`day${sel}`}>{!hasExercises(l) ? "" : ex ? <span className="yes" aria-label="Exercises submitted">✓</span> : started ? <span className="muted" aria-label="Exercises started, not submitted" title="Started, not submitted">…</span> : on ? <span className="no" aria-label="Exercises not submitted">✗</span> : ""}</td>,
                          <td key={l.date + "r"} className={`day${sel}`}>{re ? <span className="yes" aria-label="Reflection written">✓</span> : on ? <span className="no" aria-label="No reflection">✗</span> : ""}</td>,
                        ];
                      })}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={4}><b>Turned in</b></td>
                  {lessons.flatMap(l => {
                    const due = students.filter(s => owes(s, l)), sel = l.date === t.currentLesson?.date ? " sel" : "";
                    return [
                      <td key={l.date + "e"} className={`day small${sel}`}>{hasExercises(l) ? `${due.filter(s => exercisesIn(t.prog(s.id, l.date))).length}/${due.length}` : ""}</td>,
                      <td key={l.date + "r"} className={`day small${sel}`}>{`${due.filter(s => reflectionIn(t.prog(s.id, l.date))).length}/${due.length}`}</td>,
                    ];
                  })}
                </tr>
              </tfoot>
            </table>
          </div>
        ) : <p className="empty">{lessons.length ? "No students in this group yet." : "No lessons yet. Once a lesson's date arrives, it shows up here."}</p>}
      </section>
    </>
  );
}
