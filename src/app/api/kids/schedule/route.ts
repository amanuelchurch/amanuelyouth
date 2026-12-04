// The kids-ministry classes and which volunteers serve in each one on a Sunday.
// Everyone sees the classes, a Sunday's plan and their own upcoming Sundays. Leaders change them.
import { admin, fail, json, kidsStaffFrom } from "@/lib/server";
import { dayKey, isClassDay, type KidsClass, type KidsShift } from "@/lib/shared";

export const dynamic = "force-dynamic";
const NOT_READY = "The kids schedule isn't turned on yet. Run the latest supabase/schema.sql in Supabase.";
const text = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
const hm = (v: unknown) => typeof v === "string" && /^\d{2}:\d{2}$/.test(v) ? v : "";

export async function GET(req: Request) {
  const me = await kidsStaffFrom(req);
  if (!me) return fail("Sign in as a volunteer first.", 401);
  const date = new URL(req.url).searchParams.get("date") || "";
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail("That date doesn't look right.");
  const db = admin(), today = dayKey();
  const [classes, people, day, ahead, counts] = await Promise.all([
    db.from("kids_classes").select("*").order("sort"),
    db.from("staff").select("user_id, name, role, phone").in("role", ["admin", "leader", "volunteer"]),
    date ? db.from("kids_schedule").select("*").eq("date", date) : Promise.resolve({ data: [], error: null }),
    db.from("kids_schedule").select("*").gte("date", today).order("date").limit(500),
    db.from("students").select("class_id").eq("ministry", "kids").not("class_id", "is", null),
  ]);
  if (classes.error || day.error || ahead.error) return fail(NOT_READY, 500);
  const shifts = (ahead.data || []) as KidsShift[];
  const kids: Record<string, number> = {};
  for (const r of counts.data || []) kids[r.class_id] = (kids[r.class_id] || 0) + 1;
  return json({
    me, today, date,
    classes: classes.data as KidsClass[], kids,
    // Admins appear only once they're on a Sunday's plan, so the picker lists leaders and volunteers.
    people: (people.data || []).map(p => ({ id: p.user_id, name: p.name || "Unnamed", role: p.role, phone: p.phone || "" })),
    shifts: day.data as KidsShift[],
    mine: shifts.filter(s => s.volunteers.includes(me.id)),
    posted: [...new Set(shifts.map(s => s.date))],
  });
}

export async function PUT(req: Request) {
  const me = await kidsStaffFrom(req);
  if (!me) return fail("Sign in first.", 401);
  if (me.role === "volunteer") return fail("Only leaders can change the schedule.", 403);
  const body = await req.json().catch(() => ({}));
  const db = admin();

  // The class list: rows with an id are kept and updated, new rows are added, missing ones are removed.
  if (Array.isArray(body.classes)) {
    const rows = (body.classes as Record<string, unknown>[]).slice(0, 40).map((c, i) => ({
      ...(typeof c.id === "string" && /^[0-9a-f-]{36}$/i.test(c.id) ? { id: c.id } : {}),
      name: text(c.name, 60), ages: text(c.ages, 40), room: text(c.room, 40), sort: i,
    })).filter(c => c.name);
    const { data: had, error } = await db.from("kids_classes").select("id");
    if (error) return fail(NOT_READY, 500);
    const keep = new Set(rows.map(r => r.id).filter(Boolean));
    const gone = (had || []).map(r => r.id as string).filter(id => !keep.has(id));
    if (gone.length) { const del = await db.from("kids_classes").delete().in("id", gone); if (del.error) return fail("That didn't save. Try again.", 500); }
    const old = rows.filter(r => r.id), fresh = rows.filter(r => !r.id);
    if (old.length) { const up = await db.from("kids_classes").upsert(old); if (up.error) return fail("That didn't save. Try again.", 500); }
    if (fresh.length) { const ins = await db.from("kids_classes").insert(fresh); if (ins.error) return fail("That didn't save. Try again.", 500); }
    return json({ ok: true });
  }

  // One Sunday's plan: replaces whatever was there.
  const date = String(body.date || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !isClassDay(date)) return fail("Pick a Sunday.");
  const { data: staff } = await db.from("staff").select("user_id").in("role", ["admin", "leader", "volunteer"]);
  const known = new Set((staff || []).map(s => s.user_id as string));
  const rows = (Array.isArray(body.shifts) ? body.shifts as Record<string, unknown>[] : []).map(s => ({
    date, class_id: String(s.class_id || ""),
    volunteers: [...new Set(Array.isArray(s.volunteers) ? s.volunteers.filter((v): v is string => typeof v === "string" && known.has(v)) : [])],
    starts: hm(s.starts), ends: hm(s.ends), note: text(s.note, 200),
  })).filter(s => /^[0-9a-f-]{36}$/i.test(s.class_id) && (s.volunteers.length || s.starts || s.ends || s.note));
  const bad = rows.find(r => r.starts && r.ends && r.ends <= r.starts);
  if (bad) return fail("One class ends before it starts.");
  const del = await db.from("kids_schedule").delete().eq("date", date);
  if (del.error) return fail(NOT_READY, 500);
  if (rows.length) { const ins = await db.from("kids_schedule").insert(rows); if (ins.error) return fail("That didn't save. Try again.", 500); }
  return json({ ok: true });
}
