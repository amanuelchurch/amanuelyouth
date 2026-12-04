"use client";
// The check-in desk. A volunteer finds the child, records who dropped them off with a phone number, and hands
// the parent a pickup code. At pickup the parent shows the code, and the volunteer records who took the child.
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Path, RecordHead, Related, Sheet, Tabs, Tile, isLeader, kidsApi, prettyPhone, useKidsMe, useKidsSearch } from "@/components/kids";
import { CHURCH_NAME, firstName, initials, prettyDate, smsHref, timeOf, type KidsCheckin, type KidsChild, type KidsClass, type KidsShift } from "@/lib/shared";

type Desk = { today: string; date: string; classDay: boolean; classes: KidsClass[]; children: KidsChild[]; checkins: KidsCheckin[] };
type Show = "all" | "waiting" | "here" | "out";
type Open = { kind: "in" | "out" | "edit"; child: KidsChild } | { kind: "add" } | null;

type Duty = { classes: KidsClass[]; people: { id: string; name: string }[]; shifts: KidsShift[] };

export default function KidsDesk() {
  const me = useKidsMe(), { q, setQ } = useKidsSearch();
  const [d, setD] = useState<Desk | null>(null), [err, setErr] = useState(""), [duty, setDuty] = useState<Duty | null>(null);
  const [cls, setCls] = useState(""), [show, setShow] = useState<Show>("all");
  const [open, setOpen] = useState<Open>(null), [flash, setFlash] = useState("");

  const load = useCallback(() => kidsApi<Desk>("/api/kids").then(x => { setD(x); setErr(""); }, e => setErr(e.message)), []);
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, [load]);
  useEffect(() => { if (d?.today) kidsApi<Duty>(`/api/kids/schedule?date=${d.today}`).then(setDuty, () => {}); }, [d?.today]);
  const close = useCallback(() => setOpen(null), []);

  const byChild = useMemo(() => new Map((d?.checkins || []).map(c => [c.student_id, c])), [d]);
  const className = (id: string | null) => d?.classes.find(c => c.id === id)?.name || "";
  const status = (k: KidsChild): Show => { const c = byChild.get(k.id); return !c ? "waiting" : c.out_at ? "out" : "here"; };
  const inClass = (d?.children || []).filter(k => !cls || (cls === "none" ? !k.class_id : k.class_id === cls));
  const list = inClass.filter(k => (!q.trim() || [k.name, k.parent_name, k.parent_phone].some(x => x?.toLowerCase().includes(q.trim().toLowerCase()))) && (show === "all" || status(k) === show));
  const count = (st: Show) => inClass.filter(k => st === "all" || status(k) === st).length;
  const here = d ? d.checkins.filter(c => !c.out_at) : [], out = d ? d.checkins.filter(c => c.out_at).length : 0;
  const kid = (id: string) => d?.children.find(k => k.id === id);
  const notes = (d?.children || []).filter(k => k.note);
  const onDuty = (duty?.shifts || []).filter(s => s.volunteers.length);
  const add = () => setOpen({ kind: "add" });

  async function undo(c: KidsCheckin, k: KidsChild) {
    try { await kidsApi("/api/kids", "POST", { action: "undo", checkinId: c.id }); setFlash(`${k.name}'s check-in was undone.`); load(); } catch (e: any) { setFlash(e.message); }
  }

  return (
    <>
      <RecordHead icon="desk" tone="orange" label="Check-in desk" title={d ? prettyDate(d.today, true) : "Today"}
        actions={<div className="sf-group"><button className="sf-btn" onClick={add}>+ Add a child</button><Link className="sf-btn" href="/kids/classes">Classes</Link><Link className="sf-btn" href="/kids/schedule">Schedule</Link></div>}
        fields={[["Checked in", d?.checkins.length ?? "–"], ["Still here", d ? here.length : "–"], ["Picked up", d ? out : "–"], ["Children", d?.children.length ?? "–"], ["Volunteers on duty", duty ? new Set(onDuty.flatMap(s => s.volunteers)).size : "–"]]} />
      {d && !d.classDay && <div className="sf-alert">Today isn't a Sunday. Check-in opens on Sunday morning.</div>}
      {err && <div className="sf-alert" role="alert">{err}</div>}
      {flash && <div className="sf-alert ok" role="status">{flash} <button className="linkbtn" onClick={() => setFlash("")}>OK</button></div>}

      <Path label="Show children" current={show} onPick={k => setShow(k as Show)}
        steps={[{ key: "all", label: `Everyone (${count("all")})` }, { key: "waiting", label: `Not here yet (${count("waiting")})` }, { key: "here", label: `Here now (${count("here")})` }, { key: "out", label: `Picked up (${count("out")})` }]}
        action={<button className="sf-btn brand pill" onClick={add}>+ Add a child</button>} />

      <div className="sf-cols">
        <section className="sf-card sf-maincol">
          <Tabs label="Class" value={cls} onChange={setCls} tabs={[["", "All classes"], ...(d?.classes || []).map(c => [c.id, c.name] as [string, string]), ...(d?.children.some(k => !k.class_id) ? [["none", "No class"] as [string, string]] : [])]} />
          <div className="sf-composer">
            <div className="sf-subtabs"><span aria-current="true">Find a child</span></div>
            <form className="sf-composer-row" onSubmit={e => e.preventDefault()}>
              <label htmlFor="kq">Child or parent</label>
              <input id="kq" className="sf-input" placeholder="Type a name or phone number" value={q} onChange={e => setQ(e.target.value)} />
              <button type="button" className="sf-btn brand" onClick={add}>Add a child</button>
            </form>
          </div>
          <h3 className="sf-sec"><span>Children</span></h3>
          {!d && !err && <p className="sf-empty">Loading children…</p>}
          {d && (
            <ul className="sf-timeline">
              {list.map(k => {
                const c = byChild.get(k.id), st = status(k);
                return (
                  <li key={k.id} className={`sf-item is-${st}`}>
                    <Tile text={initials(k.name)} tone={st === "here" ? "green" : st === "out" ? "gray" : "orange"} />
                    <div className="sf-item-body">
                      <div className="sf-item-title"><button className="sf-link" onClick={() => setOpen({ kind: "edit", child: k })}>{k.name}</button>
                        {k.visitor && <span className="sf-badge">Visitor</span>}
                        {k.note && <span className="sf-badge bad" title={k.note}>⚠ {k.note}</span>}
                      </div>
                      <dl className="sf-inline">
                        <div><dt>Parent</dt><dd>{k.parent_name || "Not added"}</dd></div>
                        {k.parent_phone && <div><dt>Phone</dt><dd><a className="sf-link" href={`tel:${k.parent_phone}`}>{prettyPhone(k.parent_phone)}</a></dd></div>}
                        <div><dt>Class</dt><dd>{className(k.class_id) || "Not set"}</dd></div>
                      </dl>
                      {c && <p className="sf-item-note">Checked in {timeOf(c.at)}{c.dropoff_name && <> by {c.dropoff_name}</>}{c.out_at && <> · Picked up {timeOf(c.out_at)}{c.pickup_name && <> by {c.pickup_name}</>}</>}</p>}
                    </div>
                    <div className="sf-item-side">
                      <span className="sf-item-when">{st === "waiting" ? "Not here yet" : st === "here" ? <>Here<br /><small>since {timeOf(c!.at)}</small></> : "Picked up"}</span>
                      <div className="sf-item-acts">
                        {st === "waiting" && <button className="sf-btn brand" disabled={!d.classDay} onClick={() => setOpen({ kind: "in", child: k })}>Check in</button>}
                        {st === "here" && c && <>
                          {c.pickup && <span className="sf-code" title="Pickup code">#{c.pickup}</span>}
                          <button className="sf-btn dark" onClick={() => setOpen({ kind: "out", child: k })}>Check out</button>
                          {isLeader(me) && <button className="sf-btn ghost sm" onClick={() => undo(c, k)}>Undo</button>}
                        </>}
                      </div>
                    </div>
                  </li>
                );
              })}
              {!list.length && <li className="sf-empty">{d.children.length ? "No child matches." : "No children yet. Add the first one."}</li>}
            </ul>
          )}
        </section>

        <aside className="sf-side">
          <Related icon="child" tone="green" title="Here now" count={here.length} foot={here.length > 0 && <button className="sf-link" onClick={() => setShow("here")}>View all</button>}>
            {here.length ? here.slice(0, 6).map(c => { const k = kid(c.student_id); return k && (
              <div key={c.id} className="sf-rel-item"><Tile text={initials(k.name)} tone="green" size={30} />
                <div><button className="sf-link" onClick={() => setOpen({ kind: "out", child: k })}>{k.name}</button>{c.pickup && <span className="sf-badge">#{c.pickup}</span>}
                  <dl className="sf-kv"><dt>Since</dt><dd>{timeOf(c.at)}</dd><dt>Dropped off by</dt><dd>{c.dropoff_name || "–"}</dd></dl></div></div>); })
              : <p className="sf-empty sm">Nobody is checked in right now.</p>}
          </Related>
          <Related icon="alert" tone="red" title="Allergy & medical notes" count={notes.length}>
            {notes.length ? notes.slice(0, 8).map(k => (
              <div key={k.id} className="sf-rel-item"><Tile text={initials(k.name)} tone={status(k) === "here" ? "green" : "gray"} size={30} />
                <div><button className="sf-link" onClick={() => setOpen({ kind: "edit", child: k })}>{k.name}</button>
                  <dl className="sf-kv"><dt>Note</dt><dd className="bad">{k.note}</dd><dt>Status</dt><dd>{status(k) === "here" ? "Here now" : status(k) === "out" ? "Picked up" : "Not here"}</dd></dl></div></div>))
              : <p className="sf-empty sm">No notes.</p>}
          </Related>
          <Related icon="volunteers" tone="purple" title="On duty today" count={onDuty.length} foot={<Link className="sf-link" href="/kids/schedule">View schedule</Link>}>
            {onDuty.length ? onDuty.map(s => (
              <div key={s.class_id} className="sf-rel-item"><Tile icon="classes" tone="purple" size={30} />
                <div><b className="sf-link-plain">{duty!.classes.find(c => c.id === s.class_id)?.name || "A class"}</b>
                  <dl className="sf-kv"><dt>Volunteers</dt><dd>{s.volunteers.map(v => duty!.people.find(p => p.id === v)?.name || "Removed").join(", ")}</dd></dl></div></div>))
              : <p className="sf-empty sm">Nobody is on the schedule today.</p>}
          </Related>
        </aside>
      </div>

      {d && open?.kind === "in" && <CheckInSheet child={open.child} onClose={close} onDone={load} />}
      {d && open?.kind === "out" && byChild.get(open.child.id) && <CheckOutSheet child={open.child} c={byChild.get(open.child.id)!} onClose={close} onDone={m => { setFlash(m); load(); }} />}
      {d && (open?.kind === "add" || open?.kind === "edit") && (
        <ChildSheet child={open.kind === "edit" ? open.child : null} classes={d.classes} classDay={d.classDay} onClose={close}
          onSaved={(k, checkin) => { load(); setOpen(checkin ? { kind: "in", child: k } : null); }} />
      )}
    </>
  );
}

function ParentFields({ who, name, phone, set }: { who: string; name: string; phone: string; set: (p: { name?: string; phone?: string }) => void }) {
  return (
    <div className="kd-two">
      <div className="field"><label htmlFor="pn">{who}</label><input className="input" id="pn" required maxLength={80} autoComplete="off" placeholder="Parent's full name" value={name} onChange={e => set({ name: e.target.value })} /></div>
      <div className="field"><label htmlFor="pp">Phone number</label><input className="input" id="pp" required type="tel" inputMode="tel" maxLength={30} autoComplete="off" placeholder="(555) 123-4567" value={phone} onChange={e => set({ phone: e.target.value })} /></div>
    </div>
  );
}

function CheckInSheet({ child, onClose, onDone }: { child: KidsChild; onClose: () => void; onDone: () => void }) {
  const [p, setP] = useState({ name: child.parent_name, phone: prettyPhone(child.parent_phone) });
  const [busy, setBusy] = useState(false), [err, setErr] = useState(""), [done, setDone] = useState<KidsCheckin | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    try {
      const r = await kidsApi<{ checkin: KidsCheckin }>("/api/kids", "POST", { action: "checkin", studentId: child.id, dropoffName: p.name, dropoffPhone: p.phone });
      setDone(r.checkin); onDone();
    } catch (e: any) { setErr(e.message); }
    setBusy(false);
  }
  if (done) {
    const text = `${CHURCH_NAME}: ${firstName(child.name)} is checked in. Your pickup code is ${done.pickup}. Show it to the teacher when you pick up ${firstName(child.name)}.`;
    return (
      <Sheet title={`${child.name} is checked in`} onClose={onClose}>
        <div className="kd-done">
          <span className="eyebrow">Pickup code</span>
          <b className="kd-bigcode">{done.pickup}</b>
          <p className="muted">Give this code to {done.dropoff_name || "the parent"}. They show it when they pick up {firstName(child.name)}.</p>
          <div className="chips" style={{ justifyContent: "center" }}>
            {done.dropoff_phone && <a className="btn ghost" href={smsHref(done.dropoff_phone, text)}>Text the code to {prettyPhone(done.dropoff_phone)}</a>}
            <button className="btn" onClick={onClose}>Done</button>
          </div>
        </div>
      </Sheet>
    );
  }
  return (
    <Sheet title={`Check in ${child.name}`} onClose={onClose}>
      <form className="kd-form" onSubmit={submit}>
        {child.note && <p className="kd-alert">⚠ {child.note}</p>}
        <ParentFields who="Dropped off by" name={p.name} phone={p.phone} set={x => setP({ ...p, ...x })} />
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn big" disabled={busy}>{busy ? "Checking in…" : `Check in ${firstName(child.name)}`}</button>
      </form>
    </Sheet>
  );
}

function CheckOutSheet({ child, c, onClose, onDone }: { child: KidsChild; c: KidsCheckin; onClose: () => void; onDone: (msg: string) => void }) {
  const me = useKidsMe();
  const [code, setCode] = useState(""), [p, setP] = useState({ name: c.dropoff_name || child.parent_name, phone: prettyPhone(c.dropoff_phone || child.parent_phone) });
  const [override, setOverride] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    try {
      await kidsApi("/api/kids", "POST", { action: "checkout", checkinId: c.id, code, override, pickupName: p.name, pickupPhone: p.phone });
      onClose(); onDone(`${child.name} was picked up by ${p.name}.`);
    } catch (e: any) { setErr(e.message); setBusy(false); }
  }
  return (
    <Sheet title={`Check out ${child.name}`} onClose={onClose}>
      <form className="kd-form" onSubmit={submit}>
        <p className="muted small">Dropped off at {timeOf(c.at)}{c.dropoff_name && <> by <b>{c.dropoff_name}</b></>}{c.dropoff_phone && <> · {prettyPhone(c.dropoff_phone)}</>}</p>
        {c.pickup && !override && (
          <div className="field"><label htmlFor="pc">Pickup code from the parent</label>
            <input className="input kd-codein" id="pc" required inputMode="numeric" pattern="[0-9]*" maxLength={3} autoComplete="off" placeholder="•••" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ""))} /></div>
        )}
        <ParentFields who="Picked up by" name={p.name} phone={p.phone} set={x => setP({ ...p, ...x })} />
        {isLeader(me) && c.pickup && <label className="kd-check"><input type="checkbox" checked={override} onChange={e => setOverride(e.target.checked)} /> The parent lost the code. I checked their ID.</label>}
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn big" disabled={busy}>{busy ? "Checking out…" : `Check out ${firstName(child.name)}`}</button>
      </form>
    </Sheet>
  );
}

function ChildSheet({ child, classes, classDay, onClose, onSaved }: { child: KidsChild | null; classes: KidsClass[]; classDay: boolean; onClose: () => void; onSaved: (k: KidsChild, checkin: boolean) => void }) {
  const [f, setF] = useState({ name: child?.name || "", classId: child?.class_id || "", parentName: child?.parent_name || "", parentPhone: prettyPhone(child?.parent_phone || ""), note: child?.note || "", visitor: true });
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  async function save(checkin: boolean) {
    setBusy(true); setErr("");
    try {
      const r = await kidsApi<{ child: KidsChild }>("/api/kids", "POST", child ? { action: "edit", studentId: child.id, ...f } : { action: "add", ...f });
      onSaved(r.child, checkin);
    } catch (e: any) { setErr(e.message); setBusy(false); }
  }
  return (
    <Sheet title={child ? `Edit ${child.name}` : "Add a child"} onClose={onClose}>
      <form className="kd-form" onSubmit={e => { e.preventDefault(); save(!child && classDay); }}>
        <div className="kd-two">
          <div className="field"><label htmlFor="cn">Child's name</label><input className="input" id="cn" required maxLength={40} autoComplete="off" placeholder="First and last name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></div>
          <div className="field"><label htmlFor="cc">Class</label>
            <select className="input" id="cc" value={f.classId} onChange={e => setF({ ...f, classId: e.target.value })}>
              <option value="">{classes.length ? "Not set" : "No classes yet"}</option>
              {classes.map(c => <option key={c.id} value={c.id}>{c.name}{c.ages ? ` (${c.ages})` : ""}</option>)}
            </select></div>
        </div>
        <ParentFields who="Parent's name" name={f.parentName} phone={f.parentPhone} set={x => setF({ ...f, ...(x.name !== undefined ? { parentName: x.name } : {}), ...(x.phone !== undefined ? { parentPhone: x.phone } : {}) })} />
        <div className="field"><label htmlFor="cno">Allergies or medical notes (optional)</label><input className="input" id="cno" maxLength={300} placeholder="Peanut allergy" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></div>
        {!child && <label className="kd-check"><input type="checkbox" checked={f.visitor} onChange={e => setF({ ...f, visitor: e.target.checked })} /> First-time visitor</label>}
        {err && <p className="err" role="alert">{err}</p>}
        <div className="chips">
          <button className="btn" disabled={busy}>{busy ? "Saving…" : !child && classDay ? "Save and check in" : "Save"}</button>
          {!child && classDay && <button type="button" className="btn ghost" disabled={busy} onClick={() => save(false)}>Save only</button>}
        </div>
      </form>
    </Sheet>
  );
}
