# Development guide

Technical onboarding for engineers working on Paper-Free.

For architecture and data design, see [TECHNICAL.md](./TECHNICAL.md).  
For production deployment, see [DEPLOYMENT.md](./DEPLOYMENT.md).

---

## Repository layout

```text
paper-free/
  apps/
    api/        Fastify + Prisma API
      prisma/   Schema, migrations and demo seed
      src/      Routes, auth, scoring, storage
    admin/      React + Vite admin panel
    mobile/     Expo student app (Android, iOS, web)
      app/      Expo Router screens
      lib/      API client, storage, i18n, image picker
      store/    Auth state
  packages/
    shared/     Shared TypeScript DTOs and types
  docs/
    DEVELOPMENT.md
    TECHNICAL.md
    DEPLOYMENT.md
    screenshots/
    assets/
  infra/        Docker Postgres and local helpers
```

---

## Requirements

- **Node 22 LTS** (`>=22 <23`). Do not use Node 26 with Expo SDK 53.
  With `fnm`: `fnm install 22 && fnm use 22`.
- npm 10+
- PostgreSQL 14+ (or the embedded dev database)
- Optional: Cloudflare R2 bucket for image uploads

---

## First-time setup

```bash
npm install

# Database. Windows/no Docker:
npm run db:start

# Or with Docker:
# docker compose -f infra/docker-compose.yml up -d

# Apply migrations and demo data
npm run db:deploy
npm run db:seed
```

Start the three apps in separate terminals:

```bash
npm run dev:api     # http://localhost:4000
npm run dev:admin   # http://localhost:5173
npm run dev:mobile  # Expo; press w for web
```

### Environment files

Copy the examples:

- `apps/api/.env` — from `apps/api/.env.example`
- `apps/mobile/.env` — from `apps/mobile/.env.example`
- `apps/admin/.env` — from `apps/admin/.env.example`

For a physical phone, set `EXPO_PUBLIC_API_URL` to the computer's LAN address, e.g.
`http://192.168.1.20:4000/v1`. Android emulator uses `http://10.0.2.2:4000/v1`.

### Demo accounts

Development only:

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@paperfree.local` | `Admin123!` |
| Teacher | `teacher@paperfree.local` | `Teacher123!` |
| Student | `student@paperfree.local` | `Student123!` |

Class code: `DSE2026`.

Production builds hide demo credentials. Do not seed production with these accounts.

---

## Commands

| Command | Description |
| --- | --- |
| `npm run dev:api` | API with watch mode |
| `npm run dev:admin` | Admin panel dev server |
| `npm run dev:mobile` | Expo dev server |
| `npm run export:web` | Export the student web app to `apps/mobile/dist` |
| `npm run typecheck` | Type-check API, admin and mobile |
| `npm test` | Run API unit tests |
| `npm run build` | Build API + admin |
| `npm run db:start` | Embedded local PostgreSQL |
| `npm run db:deploy` | Apply committed migrations |
| `npm run db:migrate` | Create a new Prisma migration |
| `npm run db:seed` | Seed demo data |
| `npm run db:push` | Push schema directly; prototyping only |

---

## API development

Routes live in `apps/api/src/routes/`.

- `auth.ts` — register, login, guest, upgrade, refresh, profile
- `content.ts` — subjects, papers, questions
- `attempts.ts` — create attempt, save answers, submit, self-mark, review, stats
- `errorBooks.ts` — error book CRUD and items
- `admin.ts` — content, classes, users, analytics, imports/exports
- `uploads.ts` — presigned R2 uploads

Shared helpers:

- `lib/auth.ts` — JWT, refresh tokens, guards, default error book
- `lib/score.ts` — MC/long-answer scoring and attempt summaries
- `lib/serialize.ts` — API response shapes
- `lib/storage.ts` — R2 presigning and public URLs

When changing the database:

```bash
# edit apps/api/prisma/schema.prisma
npm run db:migrate -w @paper-free/api -- --name your_change
npm run db:generate -w @paper-free/api
```

Commit the generated migration under `apps/api/prisma/migrations/`.

---

## Mobile app development

The student app lives in `apps/mobile/`.

- Screens: `app/(tabs)`, `app/(pages)`, `app/(login)`
- API client: `lib/api.ts`
- Auth store: `store/auth.store.ts`
- Bilingual copy: `lib/i18n.ts`
- Image picking: `lib/imagePicker.ts`
- Alerts/confirmations: `lib/alert.ts`

Key routes:

- `/` — home
- `/subject_selection` — subjects and papers
- `/quiz/[subject]` — quiz setup
- `/quiz/Question/[id]` — active attempt
- `/attempt/[id]` — review and self-marking
- `/saved` — error books
- `/records` — learning records
- `/settings` — account and language

Web image picking uses a normal file input and object URLs. Native uses `expo-image-picker` and
`expo-file-system` for uploads.

---

## Admin development

The admin panel lives in `apps/admin/`.

- `src/pages` — dashboard, content, paper editor, classes, users, import
- `src/lib/api.ts` — authenticated API client and R2 upload
- `src/lib/auth.tsx` — session state
- `src/components` — layout and shared UI

Teacher scoping and delete protection are enforced by the API, not just the UI.

---

## Testing

```bash
npm run typecheck
npm test
npm run build
```

Manual smoke test:

1. Student login → question bank → Math paper → quiz.
2. Answer MC and long questions.
3. Submit and self-mark long answers.
4. Check error book and learning records.
5. Admin login → dashboard → paper editor → classes → users.
6. Test image upload if R2 is configured.

---

## Troubleshooting

| Problem | Fix |
| --- | --- |
| Expo/Metro fails on Node 26 | `fnm use 22` or install Node 22 |
| `db:start` port in use | Stop the other PostgreSQL or set `PAPERFREE_PG_PORT` |
| Database connection error | Check `DATABASE_URL` in `apps/api/.env` |
| Web app calls `localhost` from phone | Set `EXPO_PUBLIC_API_URL` to the LAN IP |
| Image upload returns 503 | Configure R2 variables in `apps/api/.env` |
| Metro watches admin cache and crashes | `apps/mobile/metro.config.js` blocks `apps/admin/.vite`; restart Expo |
| 401 after restarting API | JWT secret changed or session expired; log in again |

---

## Workflow

1. Create a branch from `main`.
2. Make the change.
3. Run `npm run typecheck`, `npm test`, `npm run build`.
4. Test the affected flow in the browser/app.
5. Commit and push; deploy via the instructions in [DEPLOYMENT.md](./DEPLOYMENT.md).
