# Shepherd Check-In

Check-in and discipleship lessons for a church's kids and youth. Next.js 15 App Router with React 19 and TypeScript, Supabase for the database and teacher sign-in, deployed on Vercel. See `README.md` for what the app does and how to set it up.

## Run it

```bash
cp .env.example .env.local   # fill in the values; ask the project owner for the Supabase keys
npm install
npm run dev                  # http://localhost:3000
npm run build                # type-checks and builds; run before pushing
```

There is no test suite or linter. `npm run build` is the check.

Never commit `.env.local` or print the `SUPABASE_SERVICE_ROLE_KEY` or `STUDENT_TOKEN_SECRET`.

## Who reaches the data, and how

- **Teachers** sign in with Supabase Auth. Teacher pages (`src/app/teacher/…`) query Supabase directly from the browser with `sb()` from `src/lib/supabase-browser.ts`. Row-level security in `supabase/schema.sql` limits what they see. Teachers see only their own students; admins see all (`is_staff()`, `is_admin()`, `sees_student()`).
- **Students and parents** never touch the database. They go through the server routes in `src/app/api/…`, which use the service-role client `admin()` from `src/lib/server.ts`. Each route must check who is calling before reading or writing:
  - `readTicket()`: the phone scanned today's rotating door code
  - `studentFromToken()`: the signed token a student's phone keeps
  - the badge code in the URL (`/b/[badge]`, `/api/badge/[badge]/…`) for parents
  - `staffFrom(req)` / `kidsStaffFrom(req)`: a signed-in teacher or kids-ministry leader, from the `Authorization: Bearer` header
- Medical notes and student reflections are teacher-only. Don't return them from student or parent routes. Use `publicStudent()` when sending a student to a phone.
- **Kids ministry** (`src/app/kids/…`, `/api/kids/…`) is separate from discipleship. Kids-ministry children (`students.ministry = 'kids'`) never show on the teacher screens, and kids leaders and volunteers aren't teachers.

## Where things live

```
supabase/schema.sql       the whole database: tables, RLS policies, grants
src/lib/shared.ts         types and logic used by browser and server: groups, dates, class days, badges, streaks
src/lib/server.ts         server only: admin() client, signed tokens, auth checks, json()/fail(), shared queries
src/lib/browser.ts        browser helpers: api() fetch wrapper, localStorage, file downloads
src/lib/summaries.ts      lesson summaries for the Match it up game
src/components/           shared UI (ui.tsx has Logo, Qr, Avatar, SundayPicker, Celebrate, Footer)
src/app/api/…             routes for students, parents and kids ministry
src/app/teacher/…         teacher screens
src/app/kids/…            kids ministry screens
src/app/c/[code]          student check-in after scanning the door code
src/app/lesson            student lesson
src/app/b/[badge]         parent badge page
src/app/s/[badge]         opened by scanning a badge QR: remembers the student, then opens their lesson
```

## Conventions

- **Database changes:** there are no migrations. Add the change to the end of `supabase/schema.sql` and make it safe to run again (`create table if not exists`, `add column if not exists`, `drop policy if exists` before `create policy`). The whole file is re-run in the Supabase SQL Editor. New columns may be missing on older databases, so mark them optional in the types in `shared.ts`.
- **Dates and class days:** use `dayKey()` and `isClassDay()` from `shared.ts`, which use the church's time zone. Classes and attendance are on Sundays only.
- **API routes:** respond with `json(data)` or `fail("Message for the user.", status)`. Error messages are shown directly to children, parents and teachers, so write them in plain, friendly English.
- **Imports:** use the `@/` alias for `src/` (for example `@/lib/server`).
- **Style:** match the surrounding code. It's compact, with short comments explaining *why*. Each file starts with a one-line comment saying what it's for.
- **Commits:** short, plain-English messages that describe the change from the user's point of view (see `git log`).

## Working together

Several people work on this repo. Pull before starting (`git pull`), keep commits focused, and don't commit unrelated local changes. Tell the team when you change `supabase/schema.sql`, because someone has to re-run it in Supabase.
