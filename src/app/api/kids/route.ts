// The kids-ministry check-in desk: elementary children, their parents, and a Sunday's check-ins.
// Volunteers check children in with the parent's name and phone, and out with the parent's pickup code.
// Volunteers see today only; leaders and admins can look back at any Sunday.
// Only children in the kids ministry: the discipleship class's students, and their attendance, stay on the teacher screens.
import { admin, checkIn, fail, json, kidsStaffFrom } from "@/lib/server";
import { cleanPhone, dayKey, isClassDay, newBadge, type KidsChild, type KidsCheckin, type Student } from "@/lib/shared";

export const dynamic = "force-dynamic";

const CHILD = "id, name, note, parent_name, parent_phone, class_id, visitor";
const CHECKIN = "id, student_id, date, at, out_at, pickup, dropoff_name, dropoff_phone, pickup_name, pickup_phone";
const NOT_READY = "The kids check-in isn't turned on yet. Run the latest supabase/schema.sql in Supabase.";
const text = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

export async function GET(req: Request) {
  const me = await kidsStaffFrom(req);
  if (!me) return fail("Sign in as a volunteer first.", 401);
  const today = dayKey(), asked = new URL(req.url).searchParams.get("date") || today;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asked)) return fail("That date doesn't look right.");
  if (asked !== today && me.role === "volunteer") return fail("Volunteers can see today's check-in only.", 403);
  const db = admin();
  const [kids, classes] = await Promise.all([
    db.from("students").select(CHILD).eq("ministry", "kids").order("name"),
    db.from("kids_classes").select("*").order("sort"),
  ]);
  if (kids.error || classes.error) return fail(NOT_READY, 500);
  const ids = (kids.data || []).map(k => k.id);
  const ins = ids.length ? await db.from("checkins").select(CHECKIN).eq("date", asked).in("student_id", ids) : { data: [], error: null };
  if (ins.error) return fail(NOT_READY, 500);
  return json({
    me, today, date: asked, classDay: isClassDay(asked),
    classes: classes.data, children: kids.data as KidsChild[], checkins: ins.data as KidsCheckin[],
  });
}

async function child(id: unknown): Promise<Student | null> {
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await admin().from("students").select("*").eq("id", id).eq("ministry", "kids").maybeSingle();
  return data as Student | null;
}
/** A parent's name and phone as typed, checked. */
function parent(body: Record<string, unknown>, prefix: string) {
  const name = text(body[prefix + "Name"], 80), phone = cleanPhone(text(body[prefix + "Phone"], 30));
  if (!name) return { error: "Add the parent's name." };
  if (!phone) return { error: "Add a phone number we can reach the parent on." };
  return { name, phone };
}

export async function POST(req: Request) {
  const me = await kidsStaffFrom(req);
  if (!me) return fail("Sign in as a volunteer first.", 401);
  const body = await req.json().catch(() => ({})) as Record<string, unknown>;
  const db = admin(), today = dayKey(), leader = me.role !== "volunteer";

  // A child who isn't on the list yet, usually a first-time visitor at the desk.
  if (body.action === "add") {
    const name = text(body.name, 40), p = parent(body, "parent");
    if (!name) return fail("Add the child's name.");
    if (p.error) return fail(p.error);
    const classId = typeof body.classId === "string" && body.classId ? body.classId : null;
    const { data, error } = await db.from("students").insert({
      name, grp: "elementary", ministry: "kids", badge: newBadge(), visitor: !!body.visitor, note: text(body.note, 300),
      parent_name: p.name, parent_phone: p.phone, class_id: classId, teacher_id: null,
    }).select(CHILD).single();
    return error ? fail(/class_id|parent_name/.test(error.message) || /ministry/.test(error.message) ? NOT_READY : "That didn't save. Try again.", 500) : json({ child: data });
  }

  // A child's details: parent, phone, class and allergy or medical note.
  if (body.action === "edit") {
    const s = await child(body.studentId);
    if (!s) return fail("That child isn't on the list.", 404);
    const p = parent(body, "parent");
    if (p.error) return fail(p.error);
    const patch = { name: text(body.name, 40) || s.name, parent_name: p.name, parent_phone: p.phone, note: text(body.note, 300), class_id: typeof body.classId === "string" && body.classId ? body.classId : null };
    const { data, error } = await db.from("students").update(patch).eq("id", s.id).select(CHILD).single();
    return error ? fail("That didn't save. Try again.", 500) : json({ child: data });
  }

  if (body.action === "checkin") {
    const s = await child(body.studentId);
    if (!s) return fail("That child isn't on the list.", 404);
    const p = parent(body, "dropoff");
    if (p.error) return fail(p.error);
    try {
      const res = await checkIn(s, "teacher", today, { dropoff_name: p.name!, dropoff_phone: p.phone!, checked_in_by: me.id });
      // The first time we hear from a parent, keep their name and number on the child too.
      if (!s.parent_name || !s.parent_phone) await db.from("students").update({ parent_name: s.parent_name || p.name, parent_phone: s.parent_phone || p.phone }).eq("id", s.id);
      return json({ already: res.already, checkin: res.checkin });
    } catch (e: any) { return fail(e.message); }
  }

  if (body.action === "checkout" || body.action === "undo") {
    const id = typeof body.checkinId === "string" && /^[0-9a-f-]{36}$/i.test(body.checkinId) ? body.checkinId : "";
    const { data: c } = await db.from("checkins").select("id, student_id, date, pickup, out_at").eq("id", id).maybeSingle();
    if (!c || c.date !== today || !(await child(c.student_id))) return fail("That check-in isn't on today's list.", 404);

    // A child checked in by mistake. Leaders only, and only before pickup.
    if (body.action === "undo") {
      if (!leader) return fail("Ask a leader to undo a check-in.", 403);
      if (c.out_at) return fail("This child has already been picked up.", 409);
      const { error } = await db.from("checkins").delete().eq("id", c.id);
      return error ? fail("That didn't save. Try again.", 500) : json({ ok: true });
    }

    if (c.out_at) return fail("This child has already been picked up.", 409);
    // The parent shows the pickup code. A leader can release a child without it after checking ID.
    const skip = leader && body.override === true;
    if (!skip && c.pickup && text(body.code, 10) !== c.pickup) return fail("That code doesn't match. Ask the parent to show their pickup code.");
    const p = parent(body, "pickup");
    if (p.error) return fail(p.error);
    const { data, error } = await db.from("checkins").update({ out_at: new Date().toISOString(), pickup_name: p.name, pickup_phone: p.phone, checked_out_by: me.id }).eq("id", c.id).is("out_at", null).select(CHECKIN).maybeSingle();
    if (error) return fail("That didn't save. Try again.", 500);
    return data ? json({ checkin: data }) : fail("This child has already been picked up.", 409);
  }

  return fail("Unknown action.");
}
