# Technical documentation

Architecture, data model and design decisions for Paper-Free.

For local setup, see [DEVELOPMENT.md](./DEVELOPMENT.md).  
For production deployment, see [DEPLOYMENT.md](./DEPLOYMENT.md).

---

## System overview

```mermaid
flowchart LR
  subgraph Clients
    Student[Student app\nExpo / Android / iOS / web]
    Admin[Admin panel\nReact / Vite]
  end

  API[Fastify API\nNode 22]
  DB[(PostgreSQL)]
  R2[(Cloudflare R2)]

  Student -->|JWT| API
  Admin -->|JWT| API
  API --> DB
  API -->|presigned uploads| R2
  Student -->|PUT image| R2
  Admin -->|PUT image| R2
```

- The API is the only source of truth for content, attempts and scoring.
- The student app and admin panel are separate clients sharing the same REST API.
- PostgreSQL stores users, content, attempts, error books and records.
- R2 stores question images, avatars and student answer photos.
- Images are uploaded directly from the client to R2 via short-lived presigned URLs; the API never streams
  image bytes.

---

## Technology

| Layer | Technology |
| --- | --- |
| API | Node 22, Fastify 5, TypeScript, Prisma 6, Zod |
| Database | PostgreSQL |
| Auth | JWT access tokens, rotating hashed refresh tokens, bcrypt |
| Student app | Expo SDK 53, React Native 0.79, Expo Router, NativeWind, TanStack Query, Zustand, i18next |
| Admin panel | React 19, Vite, Tailwind CSS, React Router, TanStack Query |
| Storage | Cloudflare R2 (S3-compatible presigned PUT) |
| Hosting | Railway (API + Postgres), Cloudflare Pages/Vercel (web), EAS (native) |

---

## Roles and permissions

| Capability | Student | Teacher | Admin |
| --- | --- | --- | --- |
| Browse published content | ✅ | ✅ | ✅ |
| Take quizzes | ✅ | ✅ | ✅ |
| Own error books/records | ✅ | ✅ | ✅ |
| Create/edit subjects | — | ✅ | ✅ |
| Create papers/questions | — | ✅ (own papers) | ✅ |
| Publish papers | — | ✅ (own papers) | ✅ |
| Manage classes | — | ✅ (own classes) | ✅ |
| View class analytics | — | ✅ (own classes) | ✅ |
| Manage users | — | — | ✅ |
| Reset passwords | — | — | ✅ |
| Import/export content | — | ✅ | ✅ |
| Delete attempted content | — | — | — (blocked) |

Server-side guards enforce these rules. Hiding a button in the UI is not considered authorization.

---

## Authentication

1. `POST /auth/login` verifies the password with bcrypt.
2. The API issues:
   - a short-lived JWT access token (default 15 minutes), and
   - a random refresh token (default 30 days), stored **hashed** in `RefreshToken`.
3. The client stores tokens:
   - native: `expo-secure-store`
   - web: `localStorage`
4. On `401`, the client calls `POST /auth/refresh`. Refresh tokens rotate: the old token is revoked and a
   new one is issued.
5. `POST /auth/logout` revokes the current refresh token.
6. A password reset from the admin panel revokes all refresh tokens for that user.

Access tokens contain only the user id and role. Every authenticated request reloads the user from the
database, so role changes take effect immediately.

### Guest accounts

`POST /auth/guest` creates a temporary student account with a random email and password. The guest can
use the app normally. `POST /auth/upgrade-guest` converts the same user to a real account with an email,
name, password and optional class code, preserving all attempts and error books.

`POST /me/merge-guest` also exists for clients that keep local guest data.

---

## Data model

Main Prisma models:

| Model | Purpose |
| --- | --- |
| `User` | Students, teachers, admins and guests |
| `RefreshToken` | Hashed rotating refresh tokens |
| `Class` | School class with join code and teacher |
| `Enrollment` | Student ↔ class membership |
| `Subject` | Subject code, English/Chinese names |
| `Paper` | Exam paper metadata, duration, language, marking mode, publish state |
| `Question` | MC or long answer, marks, prompt, model answer, marking scheme, images |
| `QuestionOption` | MC options with exactly one correct option |
| `Attempt` | One student quiz attempt |
| `AttemptQuestion` | Per-question state and a snapshot of the question |
| `ErrorBook` | Default or custom error book |
| `ErrorBookItem` | Question saved into an error book, with `AUTO` or `MANUAL` source |

### Attempt snapshots

`AttemptQuestion.snapshot` stores the question prompt, marks, options, correct option, model answer and
marking scheme at the time of the attempt.

This means:

- editing a question later does not corrupt historical records;
- deleting attempted questions is blocked (delete protection);
- review screens always show what the student actually saw.

---

## Question lifecycle

1. Admin/teacher creates a subject.
2. Creates a paper with duration, language and marking mode.
3. Adds questions with marks, options/model answer/marking scheme.
4. Publishes the paper.
5. Student creates an attempt:
   - `FULL` — all questions
   - `RANGE` — selected question ids
   - `RANDOM` — shuffled subset
6. Optional countdown is based on `Paper.durationMinutes`; the server stores `expiresAt`.
7. Student answers are saved to `AttemptQuestion`.
8. Submit computes MC correctness and moves long answers to self-marking.
9. Student self-marks long answers (0–max marks).
10. Completed attempts add incorrect questions to the default error book.

---

## Scoring

### Multiple choice

- Exactly one correct option per question.
- Correct = full marks; wrong/unanswered = 0.
- In full-paper mode, feedback is hidden until review.
- In range/random practice, feedback can be immediate.

### Long answer

- `Question.marks` is the maximum.
- The student self-awards a value from 0 to the maximum.
- A long answer is considered fully correct only when it receives full marks.
- Partial marks count toward the score but not toward the “fully correct” question count.

### Accuracy

Learning records show:

- attempt score / maximum score;
- percentage of fully correct questions;
- per-subject accuracy;
- time spent.

The server recalculates MC scores from the stored snapshot. The client never determines the final score.

---

## API surface

Base URL: `/v1`

### Auth and profile

- `POST /auth/register`
- `POST /auth/login`
- `POST /auth/guest`
- `POST /auth/upgrade-guest`
- `POST /auth/refresh`
- `POST /auth/logout`
- `GET/PATCH /me`
- `DELETE /me`
- `GET /me/classes`

### Content

- `GET /subjects`
- `GET /subjects/:id/papers`
- `GET /papers/:id`
- `GET /papers/:id/summary`

All content endpoints require authentication.

### Attempts

- `POST /attempts`
- `GET /attempts/:id`
- `PATCH /attempts/:id/answers/:questionId`
- `GET /attempts/:id/answers/:questionId/key`
- `POST /attempts/:id/self-mark`
- `POST /attempts/:id/submit`
- `GET /attempts/:id/review`
- `GET /me/attempts`
- `GET /me/stats`

### Error books

- `GET/POST /me/error-books`
- `GET/PATCH/DELETE /me/error-books/:id`
- `POST /me/error-books/:id/items`
- `DELETE /me/error-books/:id/items/:questionId`

### Admin/teacher

- `/admin/stats`
- `/admin/subjects`
- `/admin/papers`
- `/admin/papers/:id/questions`
- `/admin/questions/:id`
- `/admin/papers/:id/questions/reorder`
- `/admin/classes`
- `/admin/classes/:id/rotate-code`
- `/admin/classes/:id/students`
- `/admin/users`
- `/admin/users/:id/reset-password`
- `/admin/users/:id/role`
- `/admin/analytics/classes/:id`
- `/admin/analytics/students/:id`
- `/admin/import/questions`
- `/admin/export/papers/:id`

---

## Storage and images

`POST /uploads/presign` returns:

- a short-lived presigned `PUT` URL,
- the object key,
- the public URL (if configured).

Clients upload directly to R2 using that URL. The API stores only the object key.

Folders:

- `questions/`
- `answers/`
- `schemes/`
- `avatars/<userId>/`
- `student-answers/<userId>/`

Allowed content types: JPEG, PNG, WebP, HEIC/HEIF and PDF.

If R2 is not configured, the API returns `503 STORAGE_NOT_CONFIGURED` and the clients show a clear message.

> Privacy note: student answer photos are served from the same public R2 bucket as question images. For a
> stricter school deployment, put student answer photos in a private bucket or serve them through signed
> GET URLs.

---

## Error handling

The API returns a consistent shape:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Some fields are invalid",
    "details": {}
  }
}
```

- Zod validation errors → `400`
- missing/invalid authentication → `401`
- insufficient role/ownership → `403`
- missing records → `404`
- conflicts (duplicate email, attempted-content deletion) → `409`
- unexpected failures → `500`

---

## Security

- Passwords hashed with bcrypt (12 rounds on registration; seeded accounts use 10).
- Refresh tokens stored hashed and rotated.
- Role and ownership checks on every protected route.
- Class join codes and teacher scoping.
- Last-admin demotion is blocked.
- CORS is restricted with `CORS_ORIGINS`.
- Global rate limiting enabled.
- Content endpoints require authentication.
- Delete protection for papers/subjects/questions with attempts.
- Secrets are environment variables; `.env` files are ignored by git.

---

## Scalability and limits

- Designed for one school / a few hundred students.
- PostgreSQL and Prisma handle the workload comfortably.
- The API is stateless, so it can scale horizontally.
- R2 keeps image traffic off the API.
- No offline mode in v1.
- No real-time/live exam mode.
- No email service; password resets are admin-driven.
- Math is authored as images; no LaTeX renderer.

---

## Related documents

- [Development guide](./DEVELOPMENT.md)
- [Deployment guide](./DEPLOYMENT.md)
- [Root README](../README.md)
