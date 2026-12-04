// Leaders add volunteers. Each gets a volunteer ID (their username) and a 6-digit PIN (their password).
// Admins can also add leaders. Leaders manage volunteers only; nobody here can touch teacher accounts.
import { admin, fail, json, kidsStaffFrom } from "@/lib/server";
import { cleanPhone, loginEmail, newPin, newVolunteerId } from "@/lib/shared";

type Role = "leader" | "volunteer";

async function guard(req: Request) {
  const me = await kidsStaffFrom(req);
  if (!me) return { error: fail("Sign in first.", 401) };
  if (me.role === "volunteer") return { error: fail("Only leaders can manage volunteers.", 403) };
  return { me };
}
/** The roles this person may give or change: admins handle leaders too. */
const manages = (role: string, mine: string) => role === "volunteer" || (role === "leader" && mine === "admin");
const pickRole = (r: unknown, mine: string): Role => r === "leader" && mine === "admin" ? "leader" : "volunteer";

export async function GET(req: Request) {
  const g = await guard(req); if (g.error) return g.error;
  const db = admin();
  const { data: rows, error } = await db.from("staff").select("user_id, name, role, volunteer_id, phone, added_at").in("role", ["leader", "volunteer"]);
  if (error) return fail("The volunteer list isn't turned on yet. Run the latest supabase/schema.sql in Supabase.", 500);
  const seen = await Promise.all((rows || []).map(r => db.auth.admin.getUserById(r.user_id).then(u => u.data.user?.last_sign_in_at || null)));
  const volunteers = (rows || []).map((r, i) => ({ id: r.user_id, name: r.name, role: r.role as Role, volunteer_id: r.volunteer_id, phone: r.phone, added_at: r.added_at, last_sign_in_at: seen[i], me: r.user_id === g.me.id }))
    .sort((a, b) => (a.role === b.role ? 0 : a.role === "leader" ? -1 : 1) || a.name.localeCompare(b.name));
  return json({ volunteers, canAddLeaders: g.me.role === "admin" });
}

export async function POST(req: Request) {
  const g = await guard(req); if (g.error) return g.error;
  const body = await req.json().catch(() => ({}));
  const name = String(body.name || "").trim().slice(0, 80), phone = String(body.phone || "").trim() ? cleanPhone(String(body.phone)) : "";
  if (!name) return fail("Add the volunteer's name.");
  if (String(body.phone || "").trim() && !phone) return fail("That phone number doesn't look right.");
  const role = pickRole(body.role, g.me.role), pin = newPin(), db = admin();
  // Try a few IDs in case one is taken.
  for (let tries = 0; tries < 8; tries++) {
    const id = newVolunteerId();
    const { data, error } = await db.auth.admin.createUser({ email: loginEmail(id), password: pin, email_confirm: true, user_metadata: { name } });
    if (error) { if (/already|registered|exists/i.test(error.message)) continue; return fail(error.message, 400); }
    const ins = await db.from("staff").insert({ user_id: data.user.id, role, name, volunteer_id: id, phone });
    if (ins.error) { await db.auth.admin.deleteUser(data.user.id); if (ins.error.code === "23505") continue; return fail("That didn't save. Run the latest supabase/schema.sql in Supabase, then try again.", 500); }
    return json({ volunteer_id: id, pin, name, phone, role });
  }
  return fail("Couldn't find a free volunteer ID. Try again.", 500);
}

async function target(id: string, mine: string) {
  const { data } = await admin().from("staff").select("role, volunteer_id").eq("user_id", id).maybeSingle();
  return data && manages(data.role, mine) ? data : null;
}

export async function PATCH(req: Request) {
  const g = await guard(req); if (g.error) return g.error;
  const body = await req.json().catch(() => ({}));
  const id = String(body.id || ""), db = admin();
  if (id === g.me.id) return fail("Ask an admin to change your own account.", 409);
  if (!(await target(id, g.me.role))) return fail("That volunteer isn't on the list anymore.", 404);
  let pin: string | undefined;
  if (body.resetPin) {
    pin = newPin();
    const { error } = await db.auth.admin.updateUserById(id, { password: pin });
    if (error) return fail(error.message, 400);
  }
  const patch: Record<string, string> = {};
  if (typeof body.name === "string" && body.name.trim()) patch.name = body.name.trim().slice(0, 80);
  if (typeof body.phone === "string") { const p = body.phone.trim() ? cleanPhone(body.phone) : ""; if (body.phone.trim() && !p) return fail("That phone number doesn't look right."); patch.phone = p; }
  if (body.role === "leader" || body.role === "volunteer") { if (g.me.role !== "admin") return fail("Only admins can make someone a leader.", 403); patch.role = body.role; }
  if (Object.keys(patch).length) { const { error } = await db.from("staff").update(patch).eq("user_id", id); if (error) return fail("That didn't save. Try again.", 500); }
  return json({ ok: true, pin });
}

export async function DELETE(req: Request) {
  const g = await guard(req); if (g.error) return g.error;
  const id = new URL(req.url).searchParams.get("id") || "";
  if (id === g.me.id) return fail("You can't remove yourself. Ask an admin.", 409);
  if (!(await target(id, g.me.role))) return fail("That volunteer isn't on the list anymore.", 404);
  // Volunteer sign-ins exist only for this app, so the whole sign-in goes, and the ID stops working.
  const { error } = await admin().auth.admin.deleteUser(id);
  return error ? fail("That didn't save. Try again.", 500) : json({ ok: true });
}
