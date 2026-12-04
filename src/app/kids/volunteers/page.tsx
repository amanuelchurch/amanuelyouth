"use client";
// Leaders add volunteers. The app gives each one a volunteer ID and a 6-digit PIN to sign in with.
import { useCallback, useEffect, useState } from "react";
import { RecordHead, Related, Tabs, Tile, isLeader, kidsApi, prettyPhone, useKidsMe } from "@/components/kids";
import { KIDS_ROLES, initials, prettyDate, smsHref } from "@/lib/shared";

type Vol = { id: string; name: string; role: "leader" | "volunteer"; volunteer_id: string | null; phone: string; last_sign_in_at: string | null; me: boolean };
type Creds = { name: string; volunteer_id: string; pin: string; phone: string };
type Show = "all" | "volunteer" | "leader";

export default function KidsVolunteers() {
  const me = useKidsMe();
  const [d, setD] = useState<{ volunteers: Vol[]; canAddLeaders: boolean } | null>(null), [err, setErr] = useState(""), [msg, setMsg] = useState("");
  const [creds, setCreds] = useState<Creds | null>(null), [show, setShow] = useState<Show>("all");
  const load = useCallback(() => kidsApi<{ volunteers: Vol[]; canAddLeaders: boolean }>("/api/kids/volunteers").then(x => { setD(x); setErr(""); }, e => setErr(e.message)), []);
  useEffect(() => { if (isLeader(me)) load(); }, [load, me]);
  if (!isLeader(me)) return <p className="sf-empty">Only leaders can manage volunteers.</p>;

  async function run(f: () => Promise<unknown>, ok: string) { try { await f(); setMsg(ok); await load(); } catch (e: any) { setMsg(e.message); } }
  const all = d?.volunteers || [], list = all.filter(v => show === "all" || v.role === show);
  const never = all.filter(v => !v.last_sign_in_at);

  return (
    <>
      <RecordHead icon="volunteers" tone="blue" label="Volunteers" title="Volunteers & leaders"
        actions={<div className="sf-group"><button className="sf-btn" onClick={() => document.getElementById("vn")?.focus()}>+ Add a volunteer</button><button className="sf-btn" onClick={load}>Refresh</button></div>}
        fields={[["Everyone", d ? all.length : "–"], ["Volunteers", d ? all.filter(v => v.role === "volunteer").length : "–"], ["Leaders", d ? all.filter(v => v.role === "leader").length : "–"], ["Never signed in", d ? never.length : "–"]]} />
      {err && <div className="sf-alert" role="alert">{err}</div>}
      {msg && <div className="sf-alert ok" role="status">{msg}</div>}

      <div className="sf-cols">
        <section className="sf-card sf-maincol">
          <Tabs label="Show" value={show} onChange={setShow} tabs={[["all", "Everyone"], ["volunteer", "Volunteers"], ["leader", "Leaders"]]} />
          {d && <AddVolunteer canAddLeaders={d.canAddLeaders} onAdded={c => { setCreds(c); setMsg(""); load(); }} />}
          <h3 className="sf-sec"><span>Team</span></h3>
          {!d && !err && <p className="sf-empty">Loading…</p>}
          {d && (
            <ul className="sf-timeline">
              {list.map(v => (
                <li key={v.id} className={`sf-item ${v.last_sign_in_at ? "is-here" : "is-waiting"}`}>
                  <Tile text={initials(v.name)} tone={v.role === "leader" ? "purple" : "blue"} />
                  <div className="sf-item-body">
                    <div className="sf-item-title"><span className="sf-link-plain">{v.name}</span><span className="sf-badge">{KIDS_ROLES[v.role]}</span>{v.me && <span className="sf-badge ok">You</span>}</div>
                    <dl className="sf-inline">
                      <div><dt>Volunteer ID</dt><dd><code className="sf-id">{v.volunteer_id || "–"}</code></dd></div>
                      <div><dt>Phone</dt><dd>{v.phone ? <a className="sf-link" href={`tel:${v.phone}`}>{prettyPhone(v.phone)}</a> : "–"}</dd></div>
                      {d.canAddLeaders && !v.me && <div><dt>Role</dt><dd><select className="sf-input sm" aria-label={`Role for ${v.name}`} value={v.role} onChange={e => run(() => kidsApi("/api/kids/volunteers", "PATCH", { id: v.id, role: e.target.value }), `${v.name} is now a ${e.target.value}.`)}><option value="volunteer">Volunteer</option><option value="leader">Leader</option></select></dd></div>}
                    </dl>
                  </div>
                  <div className="sf-item-side">
                    <span className="sf-item-when">{v.last_sign_in_at ? <>Signed in<br /><small>{prettyDate(v.last_sign_in_at.slice(0, 10))}</small></> : "Never signed in"}</span>
                    <div className="sf-item-acts"><VolActions v={v} canEdit={!v.me && (v.role === "volunteer" || d.canAddLeaders)} onPin={c => setCreds(c)} run={run} /></div>
                  </div>
                </li>
              ))}
              {!list.length && <li className="sf-empty">{all.length ? "Nobody here." : "No volunteers yet. Add the first one above."}</li>}
            </ul>
          )}
        </section>

        <aside className="sf-side">
          {creds && <CredCard c={creds} onDone={() => setCreds(null)} />}
          <Related icon="key" tone="orange" title="How volunteers sign in">
            <ol className="sf-steps">
              <li>Add the volunteer here. The app gives them a <b>volunteer ID</b> and a <b>6-digit PIN</b>.</li>
              <li>Text or hand them both. The PIN is shown only once.</li>
              <li>They sign in on the usual login page with the ID and PIN, and see their schedule, the classes and the check-in desk.</li>
              <li>Lost PIN? Use <b>Reset PIN</b> for a new one.</li>
            </ol>
          </Related>
          <Related icon="clock" tone="gray" title="Never signed in" count={never.length}>
            {never.length ? never.map(v => <div key={v.id} className="sf-rel-item"><span className="sf-av">{initials(v.name)}</span><div><span className="sf-link-plain">{v.name}</span><dl className="sf-kv"><dt>ID</dt><dd>{v.volunteer_id || "–"}</dd></dl></div></div>)
              : <p className="sf-empty sm">Everyone has signed in.</p>}
          </Related>
        </aside>
      </div>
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
    <form className="sf-composer" onSubmit={submit}>
      <div className="sf-subtabs"><span aria-current="true">Add a volunteer</span></div>
      <div className="sf-addvol">
        <div className="field"><label htmlFor="vn">Full name</label><input className="sf-input" id="vn" required maxLength={80} placeholder="Ruth Alemu" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></div>
        <div className="field"><label htmlFor="vp">Phone (optional)</label><input className="sf-input" id="vp" type="tel" maxLength={30} placeholder="(555) 123-4567" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} /></div>
        {canAddLeaders && <div className="field"><label htmlFor="vr">Role</label><select className="sf-input" id="vr" value={f.role} onChange={e => setF({ ...f, role: e.target.value })}><option value="volunteer">Volunteer</option><option value="leader">Leader</option></select></div>}
        <button className="sf-btn brand" disabled={busy}>{busy ? "Adding…" : "Add and get ID"}</button>
      </div>
      {err && <p className="err" role="alert">{err}</p>}
    </form>
  );
}

function CredCard({ c, onDone }: { c: Creds; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = `Hi ${c.name.split(/\s+/)[0]}! Your kids ministry sign-in:\n${location.origin}/login\nVolunteer ID: ${c.volunteer_id}\nPIN: ${c.pin}\nYou'll see your schedule, your classes and the check-in desk.`;
  return (
    <section className="sf-card sf-rel sf-cred" role="status">
      <header><Tile icon="key" tone="orange" size={26} /><h2>Give these to {c.name}</h2></header>
      <div className="sf-rel-body">
        <div className="sf-cred-codes"><div><span>Volunteer ID</span><b>{c.volunteer_id}</b></div><div><span>PIN</span><b>{c.pin}</b></div></div>
        <p className="muted small">This is the only time the PIN is shown. If it's lost, use Reset PIN.</p>
        <div className="sf-stack">
          {c.phone && <a className="sf-btn brand" href={smsHref(c.phone, text)}>Text it to {prettyPhone(c.phone)}</a>}
          <button className="sf-btn" onClick={() => { navigator.clipboard.writeText(text); setCopied(true); }}>{copied ? "Copied!" : "Copy sign-in details"}</button>
          <button className="sf-btn" onClick={onDone}>Done</button>
        </div>
      </div>
    </section>
  );
}

function VolActions({ v, canEdit, onPin, run }: { v: Vol; canEdit: boolean; onPin: (c: Creds) => void; run: (f: () => Promise<unknown>, ok: string) => Promise<void> }) {
  const [mode, setMode] = useState<"" | "remove" | "edit">(""), [phone, setPhone] = useState(prettyPhone(v.phone));
  if (!canEdit) return null;
  if (mode === "remove") return <div className="sf-group"><button className="sf-btn danger" onClick={() => run(() => kidsApi(`/api/kids/volunteers?id=${v.id}`, "DELETE"), `${v.name} was removed. Their ID no longer works.`)}>Yes, remove</button><button className="sf-btn" onClick={() => setMode("")}>Keep</button></div>;
  if (mode === "edit") return (
    <form className="sf-group" onSubmit={async e => { e.preventDefault(); await run(() => kidsApi("/api/kids/volunteers", "PATCH", { id: v.id, phone }), "Phone saved."); setMode(""); }}>
      <input className="sf-input sm" autoFocus type="tel" aria-label="Phone" value={phone} onChange={e => setPhone(e.target.value)} style={{ width: 140 }} />
      <button className="sf-btn brand">Save</button><button type="button" className="sf-btn" onClick={() => setMode("")}>Cancel</button>
    </form>
  );
  return <div className="sf-group">
    <button className="sf-btn" onClick={() => setMode("edit")}>Phone</button>
    <button className="sf-btn" onClick={async () => { try { const r = await kidsApi<{ pin: string }>("/api/kids/volunteers", "PATCH", { id: v.id, resetPin: true }); onPin({ name: v.name, volunteer_id: v.volunteer_id || "", pin: r.pin, phone: v.phone }); } catch (e: any) { await run(() => Promise.reject(e), ""); } }}>Reset PIN</button>
    <button className="sf-btn" onClick={() => setMode("remove")}>Remove</button>
  </div>;
}
