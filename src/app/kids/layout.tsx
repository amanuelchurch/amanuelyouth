"use client";
// The kids-ministry screens for leaders and volunteers: check-in, the schedule, classes and, for leaders,
// volunteers and attendance. They never show the discipleship lessons.
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { sb } from "@/lib/supabase-browser";
import { Logo } from "@/components/ui";
import { KIcon, KidsContext, KidsSearch, isLeader, type KidsMe } from "@/components/kids";
import { CHURCH_NAME, KIDS_ROLES, initials, isKidsRole } from "@/lib/shared";

const TABS: [string, string, string, boolean][] = [
  ["/kids", "Check-in", "desk", false], ["/kids/schedule", "Schedule", "schedule", false], ["/kids/classes", "Classes", "classes", false],
  ["/kids/volunteers", "Volunteers", "volunteers", true], ["/kids/attendance", "Attendance", "attendance", true],
];

export default function KidsLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter(), path = usePathname();
  const [me, setMe] = useState<KidsMe | "teacher" | "none" | null>(null), [q, setQ] = useState("");
  useEffect(() => {
    sb().auth.getSession().then(async ({ data }) => {
      if (!data.session) { router.replace("/login"); return; }
      const id = data.session.user.id;
      let r = await sb().from("staff").select("role, name, volunteer_id").eq("user_id", id).maybeSingle();
      // Before the kids schema update there's no volunteer_id column; admins can still look around.
      if (r.error) r = await sb().from("staff").select("role, name").eq("user_id", id).maybeSingle() as typeof r;
      const row = r.data;
      setMe(!row ? "none" : isKidsRole(row.role) ? { id, role: row.role, name: row.name || "", volunteer_id: row.volunteer_id ?? null } : row.role === "teacher" ? "teacher" : "none");
    });
    const { data: sub } = sb().auth.onAuthStateChange((_e, s) => { if (!s) router.replace("/login"); });
    return () => sub.subscription.unsubscribe();
  }, [router]);

  if (me === null) return <div className="wrap"><p className="muted" style={{ padding: 40 }}>Loading…</p></div>;
  if (typeof me === "string") return (
    <div className="sf"><main className="sf-page"><section className="sf-card" style={{ maxWidth: 520, margin: "60px auto", padding: 20 }}>
      <h1 style={{ fontSize: "1.4rem" }}>{me === "teacher" ? "This is for the kids ministry" : "This account isn't set up for the kids ministry"}</h1>
      <p className="muted">{me === "teacher" ? "Your teacher account opens the discipleship screens." : "Ask your kids ministry leader to add you as a volunteer, then sign in with your volunteer ID and PIN."}</p>
      <div className="chips">{me === "teacher" && <Link className="sf-btn brand" href="/teacher">Go to the teacher screens</Link>}<button className="sf-btn" onClick={() => sb().auth.signOut()}>Sign out</button></div>
    </section></main></div>
  );

  const who = me.name || me.volunteer_id || "Volunteer";
  const tabs = TABS.filter(([, , , lead]) => !lead || isLeader(me));
  return (
    <KidsContext.Provider value={me}>
      <KidsSearch.Provider value={{ q, setQ }}>
        <div className="sf">
          <nav className="sf-rail noprint" aria-label="Pages">
            <Link href="/kids" className="sf-rail-logo" aria-label="Kids Check-In home"><Logo size={30} /></Link>
            {tabs.map(([href, label, icon]) => (
              <Link key={href} href={href} aria-current={path === href ? "page" : undefined} title={label}><KIcon name={icon} size={20} /><span>{label}</span></Link>
            ))}
            {me.role === "admin" && <Link href="/teacher" className="sf-rail-end" title="Teacher screens"><KIcon name="teacher" size={20} /><span>Teachers</span></Link>}
          </nav>
          <div className="sf-main">
            <header className="sf-top noprint">
              <div className="sf-brand"><b>Kids Check-In</b><small>{CHURCH_NAME}</small></div>
              <form className="sf-search" role="search" onSubmit={e => { e.preventDefault(); if (path !== "/kids") router.push("/kids"); }}>
                <KIcon name="search" size={16} />
                <input aria-label="Find a child or parent" placeholder="Find a child or parent" value={q} onChange={e => { setQ(e.target.value); if (path !== "/kids" && e.target.value) router.push("/kids"); }} />
              </form>
              <div className="sf-me">
                <span className="sf-me-txt"><b>{who}</b><small>{KIDS_ROLES[me.role]}{me.volunteer_id ? ` · ${me.volunteer_id}` : ""}</small></span>
                <span className="sf-av" aria-hidden="true">{initials(who) || "V"}</span>
                <button className="sf-icon-btn" onClick={() => sb().auth.signOut()} aria-label="Sign out" title="Sign out"><KIcon name="logout" size={18} /></button>
              </div>
            </header>
            <main className="sf-page">{children}</main>
          </div>
        </div>
      </KidsSearch.Provider>
    </KidsContext.Provider>
  );
}
