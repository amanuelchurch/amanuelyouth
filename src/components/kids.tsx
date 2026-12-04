"use client";
// Shared pieces for the kids-ministry screens: who's signed in, the API helper, and the pop-up sheet.
import { createContext, useContext, useEffect, useRef } from "react";
import { sb } from "@/lib/supabase-browser";
import type { KidsRole } from "@/lib/shared";

export type KidsMe = { id: string; role: KidsRole; name: string; volunteer_id: string | null };
export const KidsContext = createContext<KidsMe | null>(null);
export const useKidsMe = () => useContext(KidsContext)!;
export const isLeader = (me: KidsMe) => me.role !== "volunteer";

/** Calls a kids API route with the volunteer's sign-in token. */
export async function kidsApi<T = { ok: true }>(path: string, method = "GET", body?: object): Promise<T> {
  const { data } = await sb().auth.getSession();
  const r = await fetch(path, { method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token || ""}` }, body: body ? JSON.stringify(body) : undefined, cache: "no-store" });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Something went wrong. Try again.");
  return d as T;
}

/** A sheet over the page for one task, such as checking a child in. Escape or the backdrop closes it. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    box.current?.querySelector<HTMLElement>("input, select, button.btn")?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    addEventListener("keydown", key);
    return () => { removeEventListener("keydown", key); prev?.focus?.(); };
  }, [onClose]);
  return (
    <div className="kd-scrim" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="kd-sheet" role="dialog" aria-modal="true" aria-label={title} ref={box}>
        <div className="kd-sheet-head"><h2>{title}</h2><button className="kd-x" onClick={onClose} aria-label="Close">✕</button></div>
        {children}
      </div>
    </div>
  );
}

/** "+15551234567" → "(555) 123-4567" for US numbers; anything else as stored. */
export function prettyPhone(p: string) {
  const m = p.match(/^\+1(\d{3})(\d{3})(\d{4})$/);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : p;
}

/** The search box in the top bar. It filters the check-in desk from any page. */
export const KidsSearch = createContext<{ q: string; setQ: (q: string) => void }>({ q: "", setQ: () => {} });
export const useKidsSearch = () => useContext(KidsSearch);

// Line icons on a 24-unit grid, for the side rail, header tiles and related lists.
const PATHS: Record<string, string> = {
  desk: "M9 3.5h6v3H9zM7 5H5v16h14V5h-2M8.5 13.5l2.5 2.5 4.5-5",
  schedule: "M3.5 5h17v15.5h-17zM3.5 10h17M8 2.5v5M16 2.5v5M7.5 14h3M13.5 14h3M7.5 17.5h3",
  classes: "M4 21V9l8-5.5L20 9v12M9 21v-6h6v6M3 21h18",
  volunteers: "M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.7-3.6 3.3-5.5 6.5-5.5s5.8 1.9 6.5 5.5M16 4.7a3.5 3.5 0 0 1 0 6.6M18 14.8c1.9.8 3.1 2.5 3.5 5.2",
  attendance: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4",
  child: "M12 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM6 21v-3a6 6 0 0 1 12 0v3",
  alert: "M12 3 2 20.5h20zM12 9.5v5M12 17.5v.01",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  key: "M15 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM12 12v9M12 17h3M12 20h2",
  out: "M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10",
  logout: "M10 4H5v16h5M14 8l4 4-4 4M18 12H8",
  teacher: "M12 6.5C10.3 5 7.8 4.3 4 4.5v14c3.8-.2 6.3.5 8 2 1.7-1.5 4.2-2.2 8-2v-14c-3.8-.2-6.3.5-8 2ZM12 6.5v14",
};
export function KIcon({ name, size = 18 }: { name: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>;
}
/** A colored square holding an icon or a few letters, like the tiles beside record titles. */
export function Tile({ icon, text, tone, size = 32 }: { icon?: string; text?: string; tone: string; size?: number }) {
  return <span className={`sf-tile t-${tone}`} style={{ width: size, height: size }} aria-hidden="true">{icon ? <KIcon name={icon} size={Math.round(size * .58)} /> : text}</span>;
}

/** The record header: tile, label and title, a button group, and a row of key fields. */
export function RecordHead({ icon, tone, label, title, actions, fields }: { icon: string; tone: string; label: string; title: React.ReactNode; actions?: React.ReactNode; fields?: [string, React.ReactNode][] }) {
  return (
    <section className="sf-head">
      <div className="sf-head-top">
        <Tile icon={icon} tone={tone} size={40} />
        <div className="sf-head-title"><p>{label}</p><h1>{title}</h1></div>
        {actions && <div className="sf-head-acts">{actions}</div>}
      </div>
      {fields && <dl className="sf-fields">{fields.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
    </section>
  );
}

/** The chevron path. Steps before the current one show as done; clicking a step picks it. */
export type Step = { key: string; label: string; done?: boolean };
export function Path({ steps, current, onPick, action, label }: { steps: Step[]; current: string; onPick: (key: string) => void; action?: React.ReactNode; label: string }) {
  const at = steps.findIndex(s => s.key === current);
  return (
    <nav className="sf-path" aria-label={label}>
      <ol>
        {steps.map((s, i) => {
          const state = i === at ? "cur" : s.done ?? i < at ? "done" : "todo";
          return <li key={s.key} className={`is-${state}`}><button onClick={() => onPick(s.key)} aria-current={i === at ? "step" : undefined} title={s.label}>
            {state === "done" ? <span className="sf-path-ok" aria-hidden="true">✓</span> : null}<span className={state === "done" ? "sf-path-lbl" : ""}>{s.label}</span></button></li>;
        })}
      </ol>
      {action}
    </nav>
  );
}

/** Uppercase tabs over the main column. */
export function Tabs<T extends string>({ tabs, value, onChange, label }: { tabs: [T, string][]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div className="sf-tabs" role="tablist" aria-label={label}>
      {tabs.map(([k, t]) => <button key={k} role="tab" aria-selected={value === k} onClick={() => onChange(k)}>{t}</button>)}
    </div>
  );
}

/** A related-list card for the right column: icon tile, title with a count, items, and a footer link. */
export function Related({ icon, tone, title, count, children, foot }: { icon: string; tone: string; title: string; count?: number; children: React.ReactNode; foot?: React.ReactNode }) {
  return (
    <section className="sf-card sf-rel">
      <header><Tile icon={icon} tone={tone} size={26} /><h2>{title}{count !== undefined && <> ({count})</>}</h2></header>
      <div className="sf-rel-body">{children}</div>
      {foot && <footer>{foot}</footer>}
    </section>
  );
}
