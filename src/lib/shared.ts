// Logic shared by the browser and the server.

export type Group = "elementary" | "middle" | "high";
export type Method = "qr" | "badge" | "kiosk" | "teacher";

export type Student = {
  id: string; name: string; grp: Group; note: string; badge: string;
  visitor: boolean; sample: boolean; created_at: string; parent_phone: string; parent_email: string;
  /** The teacher this student belongs to. Teachers see only their own students; admins see all. */
  teacher_id: string | null;
  /** False when the parent asked not to get the weekly lesson text. Missing before the schema update. */
  lesson_texts?: boolean;
  /** The student's own phone, for homework reminders. Missing before the schema update. */
  student_phone?: string;
  /** The parent's name, and the child's kids-ministry class. Missing before the schema update. */
  parent_name?: string;
  class_id?: string | null;
  /** Kids-ministry children never show on the teacher screens. Missing before the schema update. */
  ministry?: "discipleship" | "kids";
};
/** A homework reminder for one lesson: when the parent and the student were texted. */
export type Reminder = { student_id: string; date: string; parent_at: string | null; student_at: string | null };
/** A weekly lesson message logged as sent to a child's parent. */
export type ParentMessage = { id: string; student_id: string; lesson_date: string | null; announcement_id: string | null; badge: string | null; channel: "text" | "email" | "copy"; sent_by: string | null; sent_at: string };
/** What a parent message is about: a Sunday's lesson, an announcement, or the child's badge link. */
export type Topic = { lesson_date: string } | { announcement_id: string } | { badge: true };
/** A child who missed a class day: when the parent was asked about it, and their reply. */
export type Absence = {
  student_id: string; date: string; channel: "text" | "email" | "copy" | null; notified_by: string | null; notified_at: string | null;
  reason: AbsenceReason | null; reply: string; replied_at: string | null;
};
export const ABSENCE_REASONS = { sick: "Sick", travel: "Travelling", family: "Family reasons", other: "Something else" } as const;
export type AbsenceReason = keyof typeof ABSENCE_REASONS;
/** A notice on parents' badge pages. No teacher_id means every family; no grp means every group. */
export type Announcement = {
  id: string; title: string; body: string; grp: Group | null; teacher_id: string | null;
  pinned: boolean; ends_on: string | null; author: string; created_by: string | null; created_at: string;
};
/** Whether an announcement is meant for this child's family, and still showing on the given day. */
export const announcementFor = (a: Announcement, s: Pick<Student, "grp" | "teacher_id">, today: string) =>
  (!a.ends_on || a.ends_on >= today) && (!a.grp || a.grp === s.grp) && (!a.teacher_id || a.teacher_id === s.teacher_id);
/** A phone number as typed, reduced to digits for texting. 10 digits are taken as a US number. Empty if it can't be one. */
export function cleanPhone(raw: string): string {
  const d = raw.replace(/\D/g, "");
  if (d.length < 7 || d.length > 15) return "";
  if (raw.trim().startsWith("+")) return "+" + d;
  return d.length === 10 ? "+1" + d : d.length === 11 && d[0] === "1" ? "+" + d : d;
}
/** A link that opens the phone's Messages app with the number and text filled in. `?&body=` works on both iPhone and Android. */
export const cleanEmail = (raw: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw.trim()) ? raw.trim().toLowerCase() : "";
export const mailHref = (email: string, subject: string, body: string) => `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
export const smsHref = (phone: string, body: string) => `sms:${phone}?&body=${encodeURIComponent(body)}`;
export type Checkin = {
  id: string; student_id: string; date: string; at: string; method: Method;
  pickup: string | null; out_at: string | null;
  /** Kids ministry: who dropped the child off and who picked them up. Missing before the schema update. */
  dropoff_name?: string; dropoff_phone?: string; pickup_name?: string; pickup_phone?: string;
};
export type Session = { date: string; secret: string; theme: string; started_at: string };
/** One session of the discipleship course, laid out like the teacher manual. big_idea is the session's aim. */
export type Lesson = {
  date: string; session_no: number | null; unit: string; title: string; subtitle: string; big_idea: string;
  objectives: string[]; scriptures: { ref: string; text: string }[]; passage: string;
  outline: { heading: string; body: string }[]; review: { q: string; a: string }[];
  discussion: string[]; stuck: string[]; verse_ref: string; verse_text: string;
  /** Teachers only: the book chapters behind the session, the manual's notes, key terms, what to keep if time is short, and Scriptures for preparation. */
  book: string; notes: { heading: string; body: string }[]; terms: { term: string; meaning: string }[];
  essentials: string[]; further: string;
};
/** Every session runs the same hour: Reading, Teaching, Responding. */
export const THE_HOUR: [string, string, number][] = [
  ["Reading", "Gather; open question before any teaching", 4],
  ["", "Scriptures aloud, readers assigned in advance", 11],
  ["Teaching", "The five moves of the outline, about four minutes each", 20],
  ["Responding", "Review questions, in small groups", 12],
  ["", "Open discussion questions, back together", 8],
  ["", "Memory verse and prayer", 5],
];
export const sessionLabel = (l: Pick<Lesson, "session_no">) => l.session_no ? `Session ${l.session_no}` : "Session";
/** A student's answer to one workbook question. mark, note and read are added by the teacher when reviewing. */
export type Answer = { q: string; a: string; mark?: Mark; note?: string; read?: string };
/** How a teacher marks one answer. */
export const MARKS = { good: "Well done", almost: "Almost", again: "Look at this again" } as const;
export type Mark = keyof typeof MARKS;
/** The "read again" choice that points to the lesson map instead of a Scripture. */
export const READ_MAP = "The lesson map";
/** Teachers who sign in with a username get a private placeholder email in this domain. */
export const USERNAME_DOMAIN = "teachers.shepherd.local";
/** The email to sign in with: a typed email as is, or a username turned into its placeholder email. */
export const loginEmail = (login: string) => { const l = login.trim().toLowerCase(); return l.includes("@") ? l : `${l}@${USERNAME_DOMAIN}`; };
/** How to show a sign-in: the username for placeholder emails, otherwise the email. */
export const loginName = (email: string) => email.endsWith("@" + USERNAME_DOMAIN) ? email.slice(0, -USERNAME_DOMAIN.length - 1) : email;
export type StaffRole = "teacher" | "admin";
/** Kids ministry: leaders run it and add volunteers; volunteers check children in and out. Admins can do both. */
export type KidsRole = "admin" | "leader" | "volunteer";
export const KIDS_ROLES: Record<KidsRole, string> = { admin: "Admin", leader: "Leader", volunteer: "Volunteer" };
export const isKidsRole = (r: unknown): r is KidsRole => r === "admin" || r === "leader" || r === "volunteer";
/** A volunteer's ID is their username; the PIN is their password. */
export const newVolunteerId = () => "V" + String(1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9000));
export const newPin = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0");
export type KidsClass = { id: string; name: string; ages: string; room: string; sort: number };
/** Which volunteers serve in a class on a Sunday. */
export type KidsShift = { date: string; class_id: string; volunteers: string[]; starts: string; ends: string; note: string };
/** An elementary child as the kids screens see them. */
export type KidsChild = Pick<Student, "id" | "name" | "note" | "parent_phone" | "visitor"> & { parent_name: string; class_id: string | null };
export type KidsCheckin = Pick<Checkin, "id" | "student_id" | "date" | "at" | "out_at" | "pickup"> & { dropoff_name: string; dropoff_phone: string; pickup_name: string; pickup_phone: string };

export type NoteKind = "note" | "incident" | "follow-up";
export const NOTE_KINDS: Record<NoteKind, string> = { note: "Teacher note", incident: "Incident report", "follow-up": "Follow-up" };
export type StudentNote = { id: string; student_id: string; kind: NoteKind; body: string; author: string; created_at: string };

/** The class agreement's version. Change it when the wording changes, so parents sign the new one. */
export const CONSENT_FORM = "2026-11";

/** A parent's signed class agreement. The signature is a PNG data URL drawn on their phone. */
export type Consent = {
  id: string; student_id: string; form: string; student_name: string; parent_name: string;
  parent_phone: string; signature: string; signed_on: string; signed_at: string;
};

export type Progress = {
  student_id: string; date: string; verse_done: boolean; reflection: string; updated_at: string;
  /** Workbook answers, with each question's text kept alongside so later edits to the lesson don't shift them. */
  answers: Answer[]; submitted_at: string | null; reviewed_at: string | null; teacher_comment: string;
  /** Missing until the reflection-review columns from schema.sql exist. */
  reflection_reviewed_at?: string | null; reflection_comment?: string;
};
/** Where a student's reflection stands for one session: none written, waiting for the teacher, or read. */
export function reflectionStatus(p: Progress | undefined | null): "none" | "new" | "read" {
  if (!p?.reflection?.trim()) return "none";
  return p.reflection_reviewed_at ? "read" : "new";
}
/** Where a student's workbook answers stand for one session. */
export function answerStatus(p: Progress | undefined | null): "none" | "started" | "submitted" | "reviewed" {
  if (!p) return "none";
  if (p.reviewed_at) return "reviewed";
  if (p.submitted_at) return "submitted";
  return p.answers?.some(x => x.a.trim()) ? "started" : "none";
}

export type ScheduleItem = {
  id?: string; date: string; section: string; teachers: string[];
  room: string; starts: string; ends: string; note: string; sort: number;
};
export const DEFAULT_SECTIONS = ["Preschool", "Elementary", "Middle & High School", "Discipleship"];
/** The color class for a schedule section, matched from its name. */
export function sectionTone(section: string): string {
  const s = section.toLowerCase();
  if (/pre-?school|nursery|toddler/.test(s)) return "g-pre";
  if (/elem|kinder|primary/.test(s)) return "g-elementary";
  if (/high|youth|teen/.test(s)) return "g-high";
  if (/middle|junior/.test(s)) return "g-middle";
  return "g-disc";
}

export const GROUPS: Record<Group, { label: string; grades: string; print: string }> = {
  elementary: { label: "Elementary", grades: "K–5", print: "#E0604A" },
  middle: { label: "Middle School", grades: "6–8", print: "#2C9466" },
  high: { label: "High School", grades: "9–12", print: "#5757CF" },
};
export const GROUP_KEYS = Object.keys(GROUPS) as Group[];
export const METHODS: Record<Method, string> = { qr: "Phone scan", badge: "Badge", kiosk: "Kiosk", teacher: "Roll call" };

export const CHURCH_NAME = process.env.NEXT_PUBLIC_CHURCH_NAME || "Kids & Youth Discipleship";
export const TIMEZONE = process.env.NEXT_PUBLIC_CHURCH_TIMEZONE || "America/New_York";

/** Today's date (YYYY-MM-DD) in the church's time zone. */
export function dayKey(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}
export function prettyDate(key: string, long = false): string {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, long
    ? { weekday: "long", month: "long", day: "numeric" }
    : { weekday: "short", month: "short", day: "numeric" });
}
/** Class meets on Sundays only: check-in opens then, and attendance counts only Sundays. */
export function isClassDay(key: string): boolean {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 0;
}
export const NOT_CLASS_DAY = "Check-in is only open on Sundays.";
/** The next Sunday on or after a date key. */
export function sundayFrom(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return addDays(key, (7 - new Date(Date.UTC(y, m - 1, d)).getUTCDay()) % 7);
}
/** "14:30" → "2:30 PM" */
export function clockTime(hm: string): string {
  const [h, m] = hm.split(":").map(Number);
  if (Number.isNaN(h)) return "";
  return new Date(2000, 0, 1, h, m || 0).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}
export function timeOf(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}
export const firstName = (n: string) => n.split(/\s+/)[0];
export const initials = (n: string) => n.split(/\s+/).map(p => p[0] || "").join("").slice(0, 2).toUpperCase();

const ALPH = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function randomCode(n: number): string {
  const r = crypto.getRandomValues(new Uint32Array(n));
  return Array.from(r, x => ALPH[x % ALPH.length]).join("");
}
export const newBadge = () => "SHP-" + randomCode(6);
/** What a badge's QR code holds: a link a phone camera opens to the student's lesson. */
export const badgeLink = (origin: string, badge: string) => `${origin}/s/${badge}`;
/** The badge code in what a scanner typed: the link above, or a bare code from badges printed before it. */
export const scannedBadge = (text: string) => { const t = text.trim().toUpperCase(); return t.match(/SHP-[A-Z0-9]+/)?.[0] ?? t; };

/* Rotating door code: derived from the session secret and the 30-second window. */
export const WINDOW_MS = 30000;
function hash32(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function codeFor(secret: string, w: number): string {
  let h = hash32(secret + ":" + w), o = "";
  for (let i = 0; i < 6; i++) { o += ALPH[h % 31]; h = Math.floor(h / 31); }
  return o;
}
export const curWin = (t = Date.now()) => Math.floor(t / WINDOW_MS);
export function codeIsValid(secret: string, code: string): boolean {
  const w = curWin();
  return code === codeFor(secret, w) || code === codeFor(secret, w - 1);
}

/* Attendance */
/** Consecutive class days attended, newest first. Today doesn't break a streak before check-in. */
export function streak(classDaysDesc: string[], attended: Set<string>, today: string): number {
  let n = 0, i = 0;
  if (classDaysDesc[0] === today && !attended.has(today)) i = 1;
  for (; i < classDaysDesc.length; i++) { if (attended.has(classDaysDesc[i])) n++; else break; }
  return n;
}

/* Discipleship */
export function badgesFor(p: { classes: number; streak: number; verses: number; notes: number }) {
  return [
    { name: "First Steps", desc: "Came to a session", on: p.classes >= 1 },
    { name: "Faithful Four", desc: "4 sessions in a row", on: p.streak >= 4 },
    { name: "Verse Keeper", desc: "Learned 3 memory verses", on: p.verses >= 3 },
    { name: "Reflective Heart", desc: "Wrote notes on 3 sessions", on: p.notes >= 3 },
    { name: "Unit Finisher", desc: "Came to 5 sessions", on: p.classes >= 5 },
  ];
}
export function verseChunks(text: string, grp: Group): string[] {
  const w = text.split(/\s+/).filter(Boolean), size = grp === "elementary" ? 3 : grp === "middle" ? 2 : 1, out: string[] = [];
  for (let i = 0; i < w.length; i += size) out.push(w.slice(i, i + size).join(" "));
  return out;
}
export function shuffle<T>(a: T[]): T[] {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}
export const pickupCode = () => String(100 + Math.floor(Math.random() * 900));

export const SAMPLE_STUDENTS: [string, Group, string][] = [
  ["Ella M.", "elementary", "Peanut allergy"], ["Noah R.", "elementary", ""], ["Sofia K.", "elementary", ""],
  ["Mateo L.", "middle", ""], ["Grace T.", "middle", "Asthma inhaler in bag"], ["Jonah P.", "middle", ""],
  ["Abigail S.", "high", ""], ["Daniel O.", "high", ""], ["Hannah W.", "high", ""],
];
