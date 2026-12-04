"use client";
// The kids-ministry screens for leaders and volunteers: check-in, the schedule, classes and, for leaders,
// volunteers and attendance. They never show the discipleship lessons.
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { sb } from "@/lib/supabase-browser";
import { Footer, Logo } from "@/components/ui";
import { KidsContext, isLeader, type KidsMe } from "@/components/kids";
import { CHURCH_NAME, KIDS_ROLES, initials, isKidsRole } from "@/lib/shared";

const TABS: [string, string, boolean][] = [
  ["/kids", "Check-in", false], ["/kids/schedule", "Schedule", false], ["/kids/classes", "Classes", false],
  ["/kids/volunteers", "Volunteers", true], ["/kids/attendance", "Attendance", true],
];

export default function KidsLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter(), path = usePathname();
  const [me, setMe] = useState<KidsMe | "teacher" | "none" | null>(null);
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
    <div className="dash"><main className="dash-main"><section className="dc" style={{ maxWidth: 520, margin: "60px auto" }}><div className="dc-body">
      <h1>{me === "teacher" ? "This is for the kids ministry" : "This account isn't set up for the kids ministry"}</h1>
      <p className="muted">{me === "teacher" ? "Your teacher account opens the discipleship screens." : "Ask your kids ministry leader to add you as a volunteer, then sign in with your volunteer ID and PIN."}</p>
      <div className="chips">{me === "teacher" && <Link className="btn" href="/teacher">Go to the teacher screens</Link>}<button className="btn ghost" onClick={() => sb().auth.signOut()}>Sign out</button></div>
    </div></section></main></div>
  );

  const who = me.name || me.volunteer_id || "Volunteer";
  return (
    <KidsContext.Provider value={me}>
      <div className="dash kd">
        <header className="dash-bar noprint">
          <div className="dash-bar-in">
            <Link href="/kids" className="brand" style={{ textDecoration: "none", color: "inherit" }}><Logo size={34} /><div><b>Kids Check-In</b><small>{CHURCH_NAME}</small></div></Link>
            <div className="dash-user" style={{ marginLeft: "auto" }}>
              {me.role === "admin" && <Link href="/teacher" className="btn ghost sm">Teacher screens</Link>}
              <span className="dash-av" aria-hidden="true">{initials(who) || "V"}</span>
              <span className="kd-who"><span className="dash-name">{who}</span><small className="muted">{KIDS_ROLES[me.role]}{me.volunteer_id ? ` · ${me.volunteer_id}` : ""}</small></span>
              <button className="btn ghost sm" onClick={() => sb().auth.signOut()}>Sign out</button>
            </div>
          </div>
          <nav className="dash-tabs" aria-label="Pages">
            {TABS.filter(([, , lead]) => !lead || isLeader(me)).map(([href, label]) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>{label}</Link>)}
          </nav>
        </header>
        <main className="dash-main">{children}</main>
        <Footer />
      </div>
    </KidsContext.Provider>
  );
}
