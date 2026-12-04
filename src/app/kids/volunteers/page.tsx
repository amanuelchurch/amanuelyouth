"use client";
// Leaders add volunteers. The app gives each one a volunteer ID and a 6-digit PIN to sign in with.
import { useCallback, useEffect, useState } from "react";
import { isLeader, kidsApi, prettyPhone, useKidsMe } from "@/components/kids";
import { KIDS_ROLES, prettyDate, smsHref } from "@/lib/shared";

type Vol = { id: string; name: string; role: "leader" | "volunteer"; volunteer_id: string | null; phone: string; last_sign_in_at: string | null; me: boolean };
type Creds = { name: string; volunteer_id: string; pin: string; phone: string };

export default function KidsVolunteers() {
  const me = useKidsMe();
  const [d, setD] = useState<{ volunteers: Vol[]; canAddLeaders: boolean } | null>(null), [err, setErr] = useState(""), [msg, setMsg] = useState("");
  const [creds, setCreds] = useState<Creds | null>(null);
  const load = useCallback(() => kidsApi<{ volunteers: Vol[]; canAddLeaders: boolean }>("/api/kids/volunteers").then(x => { setD(x); setErr(""); }, e => setErr(e.message)), []);
  useEffect(() => { if (isLeader(me)) load(); }, [load, me]);
  if (!isLeader(me)) return <p className="muted">Only leaders can manage volunteers.</p>;

  async function run(f: () => Promise<unknown>, ok: string) { try { await f(); setMsg(ok); await load(); } catch (e: any) { setMsg(e.message); } }

  return (
    <>
      <section className="dc kd-hero"><div className="dc-body">
        <p className="eyebrow">Leaders</p><h1>Volunteers</h1>
        <p className="muted">Add a volunteer and the app gives them an ID and a PIN. They sign in with those to see their schedule, the classes and the check-in desk. They never see the discipleship lessons.</p>
      </div></section>
      {err && <div className="banner" role="alert">{err}</div>}
      {msg && <div className="banner" role="status">{msg}</div>}
      {creds && <CredCard c={creds} onDone={() => setCreds(null)} />}
      {d && <AddVolunteer canAddLeaders={d.canAddLeaders} onAdded={c => { setCreds(c); setMsg(""); load(); }} />}

      <section className="dc">
        <div className="dc-head"><h2>Volunteers and leaders <span className="muted">{d?.volunteers.length ?? ""}</span></h2></div>
        {!d && !err && <p className="dc-body muted">Loading…</p>}
        {d && (
          <div className="tbl-wrap" style={{ margin: 0 }}>
            <table className="tbl">
              <thead><tr><th>Name</th><th>Volunteer ID</th><th>Phone</th><th>Role</th><th>Last sign-in</th><th><span className="sr">Actions</span></th></tr></thead>
              <tbody>
                {d.volunteers.map(v => (
                  <tr key={v.id}>
                    <td><b>{v.name}</b>{v.me && <> <span className="chip m">You</span></>}</td>
                    <td><code className="kd-id">{v.volunteer_id || "–"}</code></td>
                    <td>{v.phone ? <a href={`tel:${v.phone}`}>{prettyPhone(v.phone)}</a> : <span className="muted">–</span>}</td>
                    <td>{d.canAddLeaders && !v.me
                      ? <select className="input" style={{ width: "auto" }} aria-label={`Role for ${v.name}`} value={v.role} onChange={e => run(() => kidsApi("/api/kids/volunteers", "PATCH", { id: v.id, role: e.target.value }), `${v.name} is now a ${e.target.value}.`)}><option value="volunteer">Volunteer</option><option value="leader">Leader</option></select>
                      : KIDS_ROLES[v.role]}</td>
                    <td>{v.last_sign_in_at ? prettyDate(v.last_sign_in_at.slice(0, 10)) : <span className="muted">Never</span>}</td>
                    <td className="acts"><VolActions v={v} canEdit={!v.me && (v.role === "volunteer" || d.canAddLeaders)} onPin={c => setCreds(c)} run={run} /></td>
                  </tr>
                ))}
                {!d.volunteers.length && <tr><td colSpan={6} className="empty muted">No volunteers yet. Add the first one above.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

function AddVolunteer({ canAddLeaders, onAdded }: { canAddLeaders: boolean; onAdded: (c: Creds) => void }) {
  const [f, setF] = useState({ name: "", phone: "", role: "volunteer" }), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    try { const c = await kidsApi<Creds>("/api/kids/volunteers", "POST", f); onAdded(c); setF({ name: "", phone: "", role: "volunteer" }); }
    catch (e: any) { setErr(e.message); }
    setBusy(false);
  }
  return (
    <form className="dc" onSubmit={submit}>
      <div className="dc-head"><h2>Add a volunteer</h2></div>
      <div className="dc-body kd-addvol">
        <div className="field"><label htmlFor="vn">Full name</label><input className="input" id="vn" required maxLength={80} placeholder="Ruth Alemu" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></div>
        <div className="field"><label htmlFor="vp">Phone (optional)</label><input className="input" id="vp" type="tel" maxLength={30} placeholder="(555) 123-4567" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} /></div>
        {canAddLeaders && <div className="field"><label htmlFor="vr">Role</label><select className="input" id="vr" value={f.role} onChange={e => setF({ ...f, role: e.target.value })}><option value="volunteer">Volunteer</option><option value="leader">Leader</option></select></div>}
        <button className="btn" disabled={busy}>{busy ? "Adding…" : "Add and get ID"}</button>
      </div>
      {err && <p className="err dc-body" role="alert" style={{ paddingTop: 0 }}>{err}</p>}
    </form>
  );
}

function CredCard({ c, onDone }: { c: Creds; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = `Hi ${c.name.split(/\s+/)[0]}! Your kids ministry sign-in:\n${location.origin}/login\nVolunteer ID: ${c.volunteer_id}\nPIN: ${c.pin}\nYou'll see your schedule, your classes and the check-in desk.`;
  return (
    <section className="dc kd-cred" role="status">
      <div className="dc-body">
        <p className="eyebrow">Give these to {c.name}</p>
        <div className="kd-cred-codes">
          <div><span>Volunteer ID</span><b>{c.volunteer_id}</b></div>
          <div><span>PIN</span><b>{c.pin}</b></div>
        </div>
        <p className="muted small">This is the only time the PIN is shown. If it's lost, use Reset PIN.</p>
        <div className="chips">
          {c.phone && <a className="btn" href={smsHref(c.phone, text)}>Text it to {prettyPhone(c.phone)}</a>}
          <button className="btn ghost" onClick={() => { navigator.clipboard.writeText(text); setCopied(true); }}>{copied ? "Copied!" : "Copy sign-in details"}</button>
          <button className="btn ghost" onClick={onDone}>Done</button>
        </div>
      </div>
    </section>
  );
}

function VolActions({ v, canEdit, onPin, run }: { v: Vol; canEdit: boolean; onPin: (c: Creds) => void; run: (f: () => Promise<unknown>, ok: string) => Promise<void> }) {
  const [mode, setMode] = useState<"" | "remove" | "edit">(""), [phone, setPhone] = useState(prettyPhone(v.phone));
  if (!canEdit) return null;
  if (mode === "remove") return <><button className="btn danger sm" onClick={() => run(() => kidsApi(`/api/kids/volunteers?id=${v.id}`, "DELETE"), `${v.name} was removed. Their ID no longer works.`)}>Yes, remove</button><button className="btn ghost sm" onClick={() => setMode("")}>Keep</button></>;
  if (mode === "edit") return (
    <form className="co" style={{ justifyContent: "flex-end" }} onSubmit={async e => { e.preventDefault(); await run(() => kidsApi("/api/kids/volunteers", "PATCH", { id: v.id, phone }), "Phone saved."); setMode(""); }}>
      <input className="input" autoFocus type="tel" aria-label="Phone" value={phone} onChange={e => setPhone(e.target.value)} style={{ width: 150 }} />
      <button className="btn sm">Save</button><button type="button" className="btn ghost sm" onClick={() => setMode("")}>Cancel</button>
    </form>
  );
  return <>
    <button className="btn ghost sm" onClick={() => setMode("edit")}>Phone</button>
    <button className="btn ghost sm" onClick={async () => { try { const r = await kidsApi<{ pin: string }>("/api/kids/volunteers", "PATCH", { id: v.id, resetPin: true }); onPin({ name: v.name, volunteer_id: v.volunteer_id || "", pin: r.pin, phone: v.phone }); } catch (e: any) { await run(() => Promise.reject(e), ""); } }}>Reset PIN</button>
    <button className="btn ghost sm" onClick={() => setMode("remove")}>Remove</button>
  </>;
}
