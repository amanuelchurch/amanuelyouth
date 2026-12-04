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
