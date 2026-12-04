"use client";
// The check-in desk. A volunteer finds the child, records who dropped them off with a phone number, and hands
// the parent a pickup code. At pickup the parent shows the code, and the volunteer records who took the child.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Sheet, isLeader, kidsApi, prettyPhone, useKidsMe } from "@/components/kids";
import { CHURCH_NAME, firstName, initials, prettyDate, smsHref, timeOf, type KidsCheckin, type KidsChild, type KidsClass } from "@/lib/shared";

type Desk = { today: string; date: string; classDay: boolean; classes: KidsClass[]; children: KidsChild[]; checkins: KidsCheckin[] };
type Show = "all" | "waiting" | "here" | "out";
type Open = { kind: "in" | "out" | "edit"; child: KidsChild } | { kind: "add" } | null;

export default function KidsDesk() {
  const me = useKidsMe();
  const [d, setD] = useState<Desk | null>(null), [err, setErr] = useState("");
  const [q, setQ] = useState(""), [cls, setCls] = useState(""), [show, setShow] = useState<Show>("all");
  const [open, setOpen] = useState<Open>(null), [flash, setFlash] = useState("");

  const load = useCallback(() => kidsApi<Desk>("/api/kids").then(x => { setD(x); setErr(""); }, e => setErr(e.message)), []);
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, [load]);
  const close = useCallback(() => setOpen(null), []);

  const byChild = useMemo(() => new Map((d?.checkins || []).map(c => [c.student_id, c])), [d]);
  const className = (id: string | null) => d?.classes.find(c => c.id === id)?.name || "";
  const status = (k: KidsChild): Show => { const c = byChild.get(k.id); return !c ? "waiting" : c.out_at ? "out" : "here"; };
  const list = (d?.children || []).filter(k =>
    (!q.trim() || [k.name, k.parent_name, k.parent_phone].some(x => x?.toLowerCase().includes(q.trim().toLowerCase()))) &&
    (!cls || (cls === "none" ? !k.class_id : k.class_id === cls)) && (show === "all" || status(k) === show));
  const here = d ? d.checkins.filter(c => !c.out_at).length : 0, out = d ? d.checkins.filter(c => c.out_at).length : 0;

  async function undo(c: KidsCheckin, k: KidsChild) {
    try { await kidsApi("/api/kids", "POST", { action: "undo", checkinId: c.id }); setFlash(`${k.name}'s check-in was undone.`); load(); } catch (e: any) { setFlash(e.message); }
  }

  return (
    <>
      <section className="dc kd-hero">
        <div className="dc-body kd-hero-in">
          <div>
            <p className="eyebrow">{d ? prettyDate(d.today, true) : "Today"}</p>
            <h1>Check-in desk</h1>
            <p className="muted">Find the child, write down who dropped them off, and give the parent the pickup code.</p>
          </div>
          <div className="dash-stats kd-stats">
            <div><b>{d?.checkins.length ?? "–"}</b><span>Checked in</span></div>
            <div><b>{d ? here : "–"}</b><span>Still here</span></div>
            <div><b>{d ? out : "–"}</b><span>Picked up</span></div>
          </div>
        </div>
      </section>
      {d && !d.classDay && <div className="banner">Today isn't a Sunday. Check-in opens on Sunday morning.</div>}
      {err && <div className="banner" role="alert">{err}</div>}
      {flash && <div className="banner" role="status">{flash} <button className="linkbtn" onClick={() => setFlash("")}>OK</button></div>}

      <section className="dc">
        <div className="kd-tools">
          <label className="kd-search"><span className="sr">Find a child</span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
            <input className="input" placeholder="Find a child or parent" value={q} onChange={e => setQ(e.target.value)} />
          </label>
          {d && d.classes.length > 0 && (
            <select className="input kd-cls" aria-label="Class" value={cls} onChange={e => setCls(e.target.value)}>
              <option value="">All classes</option>
              {d.classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              <option value="none">No class yet</option>
            </select>
          )}
          <button className="btn" onClick={() => setOpen({ kind: "add" })}>+ Add a child</button>
        </div>
        <div className="kd-pills" role="group" aria-label="Show">
          {([["all", "Everyone"], ["waiting", "Not here yet"], ["here", "Here now"], ["out", "Picked up"]] as [Show, string][]).map(([k, label]) => (
            <button key={k} aria-pressed={show === k} onClick={() => setShow(k)}>{label}</button>
          ))}
        </div>

        {!d && !err && <p className="muted dc-body">Loading children…</p>}
        {d && (
          <ul className="kd-list">
            {list.map(k => {
              const c = byChild.get(k.id), st = status(k);
              return (
                <li key={k.id} className={`kd-row is-${st}`}>
                  <span className="kd-av" aria-hidden="true">{initials(k.name)}</span>
                  <div className="kd-info">
                    <div className="kd-name"><b>{k.name}</b>
                      {className(k.class_id) && <span className="chip m">{className(k.class_id)}</span>}
                      {k.visitor && <span className="chip visit">Visitor</span>}
                      {k.note && <span className="chip kd-note" title={k.note}>⚠ {k.note}</span>}
                    </div>
                    <div className="muted small">{k.parent_name || k.parent_phone ? <>Parent: {k.parent_name || "–"}{k.parent_phone && <> · <a href={`tel:${k.parent_phone}`}>{prettyPhone(k.parent_phone)}</a></>}</> : "No parent contact yet"}
                      {" "}<button className="linkbtn small" onClick={() => setOpen({ kind: "edit", child: k })}>Edit</button></div>
                    {c && <div className="small kd-trail">
                      In {timeOf(c.at)}{c.dropoff_name && <> by {c.dropoff_name}</>}
                      {c.out_at && <> · Out {timeOf(c.out_at)}{c.pickup_name && <> by {c.pickup_name}</>}</>}
                    </div>}
                  </div>
                  <div className="kd-act">
                    {st === "waiting" && <button className="btn" disabled={!d.classDay} onClick={() => setOpen({ kind: "in", child: k })}>Check in</button>}
                    {st === "here" && c && <>
                      {c.pickup && <span className="kd-code" title="Pickup code">#{c.pickup}</span>}
                      <button className="btn kd-outbtn" onClick={() => setOpen({ kind: "out", child: k })}>Check out</button>
                      {isLeader(me) && <button className="linkbtn small" onClick={() => undo(c, k)}>Undo</button>}
                    </>}
                    {st === "out" && <span className="out">✓ Picked up</span>}
                  </div>
                </li>
              );
            })}
            {!list.length && <li className="kd-empty muted">{d.children.length ? "No child matches." : "No children yet. Add the first one."}</li>}
          </ul>
        )}
      </section>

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
