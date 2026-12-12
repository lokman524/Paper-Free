# Paper-Free

**A bilingual exam-practice platform for schools.**

Paper-Free helps students practise real exam papers, track mistakes, and see their progress. Teachers and admins manage subjects, papers, questions, classes, accounts and analytics from a web panel.

Built for a school-scale pilot (up to roughly 500 students), with Android, iOS and web clients.

---

## Why Paper-Free

- Students practise full papers, question ranges, or random sets.
- Multiple-choice questions are marked automatically.
- Long answers are self-marked against model answers and marking schemes, with partial marks.
- Wrong answers go into an error book automatically.
- Learning records show attempts, accuracy and per-subject progress.
- Teachers author content and monitor their classes.
- Admins manage the whole school.
- The interface switches between **English** and **繁體中文**.

---

## Roles

| Role | What they can do |
| --- | --- |
| **Student** | Browse subjects and papers, take quizzes, self-mark long answers, save error books, view learning records, update profile/language |
| **Teacher** | Author subjects/papers/questions they own, create classes, manage students, view class analytics |
| **Admin** | Everything, plus all content, all classes, user accounts, password resets, role changes, imports/exports and school-wide stats |
| **Guest** | Try the app without registering. Guest progress is upgraded in place when they create an account. |

---

## Features

### Student app

- Email/password login, signup with class code, and guest mode.
- Home dashboard with accuracy, attempts and subject shortcuts.
- Subject → paper → question browsing.
- Quiz modes: full paper, custom range, random set.
- Optional countdown timer with automatic submission.
- Immediate MC feedback in practice modes; hidden during full-paper attempts.
- Long-answer typed responses and photo attachments.
- Self-marking at the end of a quiz or immediately after each long answer, configured per paper.
- Review screen with correct options, your answers, model answers, marking schemes and marks.
- Automatic wrong-answer collection into the default error book.
- Custom error books with add/remove and “practise these questions”.
- Learning records with attempt history and subject accuracy.
- Profile photo upload (requires R2), language switch and logout.
- Responsive layout for phone, tablet and web.

### Teacher/admin panel

- Dashboard with school-wide metrics.
- Subject, paper and question management.
- Question editor with MC/long-answer types, marks, topics, model answers, marking schemes and images.
- Question reordering and publish/unpublish.
- JSON and CSV question import.
- Paper export as JSON.
- Classes with join codes, teacher assignment and student management.
- Class analytics with per-student accuracy.
- User management: create users, change roles, reset passwords.
- Teacher-scoped access to classes, students and analytics.

---

## Tech stack

| Layer | Technology |
| --- | --- |
| Student app | Expo SDK 53, React Native 0.79, Expo Router, NativeWind, TanStack Query, Zustand, i18next |
| Admin panel | React 19, Vite, TypeScript, Tailwind CSS, React Router, TanStack Query |
| API | Node 22, Fastify 5, TypeScript, Prisma 6, PostgreSQL, Zod |
| Auth | JWT access tokens, rotating hashed refresh tokens, bcrypt |
| Images | Cloudflare R2 presigned uploads |
| Hosting | Railway (API + Postgres), Cloudflare Pages/Vercel (web), EAS Build (native) |

---

## Repository layout

```text
paper-free/
  apps/
    api/        Fastify + Prisma API with migrations and seed data
    admin/      React/Vite admin panel
    mobile/     Expo student app (Android, iOS, web)
  packages/
    shared/     Shared TypeScript DTOs and types
  infra/        Local Postgres and deployment helpers
  DEPLOYMENT.md Full production deployment guide
```

---

## Requirements

- Node 22 LTS (`>=22 <23`). Expo SDK 53 is not tested on Node 26.
  With `fnm`: `fnm install 22 && fnm use 22`.
- npm 10+
- PostgreSQL 14+ (or use the embedded dev database)
- Optional: Cloudflare R2 bucket for image uploads

---

## Quick start

```bash
npm install

# 1. Database
#    Windows/no Docker: starts an embedded PostgreSQL on :5432
npm run db:start

#    Or with Docker:
#    docker compose -f infra/docker-compose.yml up -d

# 2. Apply migrations and demo data
npm run db:deploy
npm run db:seed

# 3. API — http://localhost:4000
npm run dev:api

# 4. Admin panel — http://localhost:5173
npm run dev:admin

# 5. Student app
npm run dev:mobile
# press w for web, a for Android, i for iOS
```

### Environment files

Copy the examples and edit:

- `apps/api/.env` — from `apps/api/.env.example`
- `apps/mobile/.env` — from `apps/mobile/.env.example`
- `apps/admin/.env` — from `apps/admin/.env.example`

For a physical phone, set `EXPO_PUBLIC_API_URL` to your computer's LAN address, for example
`http://192.168.1.20:4000/v1`. The Android emulator uses `http://10.0.2.2:4000/v1`.

---

## Demo accounts

Only shown in development builds. Do not use these credentials in production.

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@paperfree.local` | `Admin123!` |
| Teacher | `teacher@paperfree.local` | `Teacher123!` |
| Student | `student@paperfree.local` | `Student123!` |

Class join code: `DSE2026`.

The seed creates three DSE-style subjects with sample papers so the full flow can be tested immediately.

---

## Testing

```bash
npm run typecheck   # API, admin and mobile
npm test            # API unit tests
npm run build       # API + admin production builds
```

Manual smoke test:

1. Log in as the student and take a paper.
2. Answer MC questions and a long question.
3. Submit and self-mark the long answer.
4. Confirm the error book and learning record.
5. Log in as admin and edit/publish a paper.
6. Create a class and view its analytics.

---

## API overview

Base URL: `/v1`

- `POST /auth/register`, `/auth/login`, `/auth/guest`, `/auth/upgrade-guest`
- `POST /auth/refresh`, `/auth/logout`
- `GET/PATCH /me`, `DELETE /me`
- `GET /my/classes`
- `GET /subjects`, `/subjects/:id/papers`, `/papers/:id`
- `POST /attempts`, `GET /attempts/:id`
- `PATCH /attempts/:id/answers/:questionId`
- `GET /attempts/:id/answers/:questionId/key`
- `POST /attempts/:id/self-mark`, `/attempts/:id/submit`
- `GET /attempts/:id/review`
- `GET /me/attempts`, `GET /me/stats`
- `GET/POST/PATCH/DELETE /me/error-books`, item endpoints
- `POST /uploads/presign`
- `/admin/*` for content, classes, users, analytics and import/export

Content endpoints require an authenticated student or guest.

---

## Image storage

Question images, avatars and student answer photos use Cloudflare R2 presigned uploads. Add these to
`apps/api/.env` to enable uploads:

```env
R2_ACCOUNT_ID=...
R2_ACCESS_KEY_ID=...
R2_SECRET_ACCESS_KEY=...
R2_BUCKET=paper-free
R2_PUBLIC_URL=https://your-public-r2-url
```

Add a CORS rule allowing `PUT` from the admin/web origins with `Content-Type` allowed.

Without R2, image upload controls show a clear “not configured” message; the rest of the app works normally.

---

## Deployment

See **[DEPLOYMENT.md](./DEPLOYMENT.md)** for the full production guide:

- Railway API + PostgreSQL
- First admin account
- Cloudflare R2
- Cloudflare Pages admin + student web
- EAS Android/iOS builds
- Domains, CORS, backups and security checklist

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev:api` | API with watch mode |
| `npm run dev:admin` | Admin panel dev server |
| `npm run dev:mobile` | Expo dev server |
| `npm run export:web` | Export the student web app |
| `npm run typecheck` | Type-check all workspaces |
| `npm test` | Run API unit tests |
| `npm run build` | Build API + admin |
| `npm run db:start` | Embedded local PostgreSQL |
| `npm run db:deploy` | Apply committed migrations |
| `npm run db:migrate` | Create a new Prisma migration |
| `npm run db:seed` | Seed demo data |
| `npm run db:push` | Push schema directly (prototyping only) |

---

## Design notes

- **Server-side scoring:** the client never decides the final mark.
- **Question snapshots:** attempts store a snapshot of each question, so editing a question later does not
  corrupt historical records.
- **Guest upgrade:** guests get a temporary account; creating an account upgrades the same user so error
  books and records are preserved.
- **Teacher scoping:** teachers can edit papers they created and only manage their own classes.
- **Delete protection:** papers, subjects and questions that have student attempts cannot be deleted.
- **Bilingual UI:** English and Traditional Chinese, with content language tags.

---

## Current limitations

- Online-only; there is no offline mode.
- Math-heavy questions use images; LaTeX rendering is not included.
- Password reset is admin-only; there is no email service configured.
- Teacher-assigned homework and live exams are not part of v1.
- App Store/Play Store submission requires school branding, a privacy policy and store accounts.
- Student answer photos are stored in the configured R2 bucket; review the bucket's privacy settings for
  your school's requirements.

---

## License

Private school project. Add a license before distributing publicly.
