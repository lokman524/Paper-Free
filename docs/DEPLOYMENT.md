# Paper-Free deployment guide

This guide takes the repository from a clean machine to a live school deployment:

- API + PostgreSQL on Railway
- Admin panel on Cloudflare Pages (or Vercel)
- Student web app on Cloudflare Pages
- Android/iOS builds with EAS
- Cloudflare R2 for images

Replace these placeholders throughout:

| Placeholder | Example |
| --- | --- |
| `YOUR_DOMAIN` | `school.edu` |
| `API_URL` | `https://api.school.edu/v1` |
| `ADMIN_URL` | `https://admin.school.edu` |
| `WEB_URL` | `https://app.school.edu` |

---

## 0. Prerequisites

- GitHub account with this repository pushed.
- Node 22 LTS (the repo has `.nvmrc`).
- Railway account.
- Cloudflare account (R2 + Pages).
- Expo account and EAS CLI for native builds.
- Apple Developer account for iOS builds.
- Google Play Console account for Android store release.

Install and check locally:

```bash
npm install
npm run typecheck
npm test
npm run build
```

Do not deploy with Node 26; Expo SDK 53 expects Node 22.

---

## 1. Push the code

The implementation is on the `rebuild` branch. Commit and merge it into the branch your hosting provider watches:

```bash
git commit -m "Paper-Free deployment-ready build"
git switch main
git merge rebuild
git push origin main
```

If you prefer to deploy from `rebuild`, point Railway and Pages at that branch instead.

---

## 2. Create the production database

1. In Railway, create a project.
2. Add **PostgreSQL**.
3. Open the Postgres service and copy `DATABASE_URL`.
4. Keep the database private. Only enable a TCP proxy if you need external access from your machine.
5. Enable backups in the Postgres service settings.

The API runs migrations with Prisma. Do not use `prisma db push` in production.

---

## 3. Deploy the API on Railway

Create a new service from the GitHub repository.

### Build settings

| Setting | Value |
| --- | --- |
| Root directory | repository root (leave blank) |
| Build command | `npm ci --include=dev && npm run db:generate -w @paper-free/api && npm run build -w @paper-free/api` |
| Start command | `npm run start -w @paper-free/api` |
| Pre-deploy command | `npm run db:deploy -w @paper-free/api` |
| Healthcheck path | `/health` |

If Railway does not expose a pre-deploy command on your plan, run the migration manually after the first deploy:

```bash
railway run npm run db:deploy -w @paper-free/api
```

`prisma` is in the API runtime dependencies, so migrations work even when dev dependencies are pruned.

### Environment variables

Set these on the API service:

```env
NODE_ENV=production
HOST=0.0.0.0
NIXPACKS_NODE_VERSION=22
DATABASE_URL=${{Postgres.DATABASE_URL}}
JWT_SECRET=<generate a long random value>
ACCESS_TOKEN_TTL=15m
REFRESH_TOKEN_TTL_DAYS=30
CORS_ORIGINS=https://admin.school.edu,https://app.school.edu
```

Generate a JWT secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

If your Railway Postgres service has a different name, replace `Postgres` in the variable reference.

Add the R2 variables from section 5.

### Custom domain

In Railway, add a custom domain such as `api.school.edu`, then create the DNS record Railway shows.

Test:

```bash
curl https://api.school.edu/health
```

Expected:

```json
{"ok":true,"service":"paper-free-api"}
```

---

## 4. Create the first admin account

### Option A — demo seed (fastest)

After the database migration has run, open a Railway shell for the API service and run:

```bash
npm run db:seed -w @paper-free/api
```

Demo credentials are only shown in development builds; production builds hide the demo account box.
This creates the demo accounts:

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@paperfree.local` | `Admin123!` |
| Teacher | `teacher@paperfree.local` | `Teacher123!` |
| Student | `student@paperfree.local` | `Student123!` |

Immediately change the admin password and remove the demo teacher/student accounts. You can update the admin email and remove demo users from the Railway Postgres query console:

```sql
UPDATE "User"
SET email = 'admin@school.edu', name = 'School Admin'
WHERE email = 'admin@paperfree.local';

DELETE FROM "User"
WHERE email IN ('teacher@paperfree.local', 'student@paperfree.local');

DELETE FROM "Class"
WHERE "joinCode" = 'DSE2026';

DELETE FROM "Subject"
WHERE code IN ('MATH', 'PHYS', 'CHEM');
```

Then log in as `admin@school.edu` with `Admin123!` and reset the password from **Users → Reset password**.

### Option B — create only an admin (recommended for production)

Do not run the demo seed. Generate a bcrypt hash locally:

```bash
node -e "console.log(require('bcryptjs').hashSync(process.argv[1], 12))" "YourStrongPassword"
```

Run this in the Railway Postgres query console, replacing the email/hash/name:

```sql
INSERT INTO "User"
  (id, email, "passwordHash", name, role, "isGuest", "preferredLanguage", "createdAt", "updatedAt")
VALUES
  ('admin_' || substr(md5(random()::text), 1, 20),
   'admin@school.edu',
   '<bcrypt hash>',
   'School Admin',
   'ADMIN',
   false,
   'EN',
   now(),
   now());
```

Log in to the admin panel with that email and password. The default error book is created automatically on first login.

---

## 5. Configure Cloudflare R2

Images are required for question images and optional profile photos.

1. Cloudflare dashboard → **R2** → **Create bucket**.
   - Name: `paper-free`
2. Create an API token:
   - R2 → **Manage R2 API Tokens** → **Create API token**
   - Permissions: **Object Read & Write**
   - Scope: the `paper-free` bucket
   - Save the **Access Key ID**, **Secret Access Key** and **Account ID**.
3. Expose the bucket for public reads:
   - Use a custom domain such as `files.school.edu` (recommended), or the R2.dev public URL for testing.
   - Set the public base URL as `R2_PUBLIC_URL`.
4. Add a CORS policy to the bucket:

```json
[
  {
    "AllowedOrigins": [
      "https://admin.school.edu",
      "https://app.school.edu",
      "http://localhost:8081",
      "http://localhost:5173"
    ],
    "AllowedMethods": ["GET", "HEAD", "PUT"],
    "AllowedHeaders": ["Content-Type"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

5. Add these variables to the Railway API service:

```env
R2_ACCOUNT_ID=<cloudflare account id>
R2_ACCESS_KEY_ID=<access key id>
R2_SECRET_ACCESS_KEY=<secret access key>
R2_BUCKET=paper-free
R2_PUBLIC_URL=https://files.school.edu
```

6. Redeploy/restart the API.

If the variables are missing, `/uploads/presign` returns `503 STORAGE_NOT_CONFIGURED` and the app shows a clear message instead of crashing.

Test after login: admin → paper editor → question image upload.

---

## 6. Deploy the admin panel

### Cloudflare Pages (recommended)

1. Cloudflare dashboard → **Workers & Pages** → **Create** → **Pages** → connect the GitHub repository.
2. Settings:

| Setting | Value |
| --- | --- |
| Framework preset | None / Vite |
| Root directory | `/` |
| Build command | `npm ci && npm run build -w @paper-free/admin` |
| Build output directory | `apps/admin/dist` |
| Environment variables | `VITE_API_URL=https://api.school.edu/v1`, `NODE_VERSION=22` |

3. Add the custom domain `admin.school.edu`.
4. The repo includes `apps/admin/public/_redirects` with `/* /index.html 200`, so React Router routes work after refresh.

`VITE_API_URL` is baked into the build. Rebuild the site after changing it.

### Vercel alternative

- Project root: repository root
- Install command: `npm ci`
- Build command: `npm run build -w @paper-free/admin`
- Output directory: `apps/admin/dist`
- Environment: `VITE_API_URL=https://api.school.edu/v1`, `NODE_VERSION=22`
- Add an SPA rewrite to `index.html`.

---

## 7. Deploy the student web app

Expo web builds are static files. `EXPO_PUBLIC_API_URL` is inlined at build time.

Local production test:

```bash
# PowerShell
$env:EXPO_PUBLIC_API_URL="https://api.school.edu/v1"
npm run export:web -w @paper-free/mobile
# output: apps/mobile/dist
```

Cloudflare Pages settings:

| Setting | Value |
| --- | --- |
| Root directory | `/` |
| Build command | `npm ci && npm run export:web -w @paper-free/mobile` |
| Build output directory | `apps/mobile/dist` |
| Environment variables | `EXPO_PUBLIC_API_URL=https://api.school.edu/v1`, `NODE_VERSION=22` |

Add the custom domain `app.school.edu`.

The repo includes `apps/mobile/public/_redirects` for client-side route fallback.

If you use a different host, serve the contents of `apps/mobile/dist` as static files and rewrite unknown paths to `index.html`.

---

## 8. Build the Android and iOS apps

The app uses Expo managed workflow; the native `ios/` folder is generated by EAS/prebuild.

```bash
cd apps/mobile
npx eas-cli login
npx eas-cli init
```

Before the first store build, change the identifiers in `app.json` if needed:

```json
"ios": { "bundleIdentifier": "edu.school.paperfree" },
"android": { "package": "edu.school.paperfree" }
```

Set the production API URL for EAS. In `eas.json`, add it to the production profile:

```json
"build": {
  "production": {
    "autoIncrement": true,
    "env": {
      "EXPO_PUBLIC_API_URL": "https://api.school.edu/v1"
    }
  }
}
```

Or store it as an EAS environment variable and select it in the build profile.
Set the URL for every profile you build, including `preview`; otherwise the app falls back to the local API URL.

Builds:

```bash
# Internal test build
npx eas-cli build --platform android --profile preview
npx eas-cli build --platform ios --profile preview

# Production builds
npx eas-cli build --platform android --profile production
npx eas-cli build --platform ios --profile production
```

Submit:

```bash
npx eas-cli submit --platform android --profile production
npx eas-cli submit --platform ios --profile production
```

Requirements:

- The API URL must be HTTPS. iOS blocks plain HTTP in production.
- Android package and iOS bundle identifier must be unique and owned by the school.
- iOS builds require an Apple Developer account and signing credentials.
- TestFlight/Play internal testing is recommended before public release.
- Prepare a privacy policy and store data-collection disclosures before submitting.

---

## 9. Domains, CORS and HTTPS checklist

Final URLs:

```text
API:    https://api.school.edu/v1
Admin:  https://admin.school.edu
Web:    https://app.school.edu
Files:  https://files.school.edu
```

Update `CORS_ORIGINS` on Railway to exactly:

```env
CORS_ORIGINS=https://admin.school.edu,https://app.school.edu
```

Rules:

- No trailing slash in CORS origins.
- Include every browser origin that calls the API.
- Native apps do not send a browser origin, so they are unaffected by CORS.
- All public endpoints must use HTTPS.
- If the API URL has a trailing slash, fix it; clients expect `https://api.school.edu/v1`.

---

## 10. Post-deployment verification

Run through this checklist:

- [ ] `GET /health` returns `{"ok":true}`.
- [ ] Admin can log in at `ADMIN_URL`.
- [ ] Admin can create a subject, paper and questions.
- [ ] Admin can publish the paper.
- [ ] Admin can create a class and share the join code.
- [ ] Student can register with the class code.
- [ ] Student can see the published paper.
- [ ] Student can take a full-paper quiz.
- [ ] MC answers are marked correctly.
- [ ] Long answers can be self-marked with partial marks.
- [ ] Wrong answers appear in the default error book.
- [ ] Learning records show the attempt.
- [ ] Profile photo upload works (R2 configured).
- [ ] Question image upload works (R2 configured).
- [ ] Admin class analytics show student progress.
- [ ] Password reset works from the admin panel.
- [ ] Refreshing an admin page does not 404 (SPA fallback).
- [ ] Refreshing a student web route does not 404.
- [ ] Mobile build points at the production API.

---

## 11. Security checklist

- [ ] Remove demo accounts if you seeded them.
- [ ] Change the admin email and password.
- [ ] Use a unique 64+ character `JWT_SECRET`.
- [ ] Restrict the R2 token to the `paper-free` bucket.
- [ ] Do not expose the Postgres database publicly unless required.
- [ ] Enable Postgres backups.
- [ ] Set `CORS_ORIGINS` to the exact production origins.
- [ ] Keep `apps/api/.env` out of git.
- [ ] Do not commit R2 keys or EAS credentials.
- [ ] Consider Cloudflare Access or Railway private networking for the admin panel if it should not be public.
- [ ] Review student data/privacy requirements for your school.

Rotating `JWT_SECRET` signs everyone out; that is expected.

---

## 12. Ongoing deployment workflow

```bash
git switch main
git pull
# make changes
npm run typecheck
npm test
npm run build
git commit -m "Describe the change"
git push origin main
```

- Railway redeploys the API and runs the pre-deploy migration.
- Cloudflare Pages redeploys the admin and student web apps.
- EAS builds only run when you trigger them, or when you add an EAS GitHub integration.

---

## 13. Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| API 500 on all requests | Database unavailable or migration not applied | Check `DATABASE_URL`, run `npm run db:deploy -w @paper-free/api` |
| `P1001` | Railway database unreachable | Use the Railway internal `DATABASE_URL`, check service status |
| 401 after redeploy | JWT secret changed or session expired | Log in again |
| Browser CORS error | Origin missing from `CORS_ORIGINS` | Add the exact origin and redeploy |
| Admin refresh gets 404 | SPA rewrite missing | Ensure `_redirects` is in the deployed output |
| Upload returns 503 | R2 env missing | Add `R2_*` variables and restart API |
| Upload returns 403 | R2 CORS or content-type mismatch | Check bucket CORS and `R2_PUBLIC_URL` |
| Images upload but do not display | `R2_PUBLIC_URL` wrong or bucket not public-read | Fix the public domain |
| Mobile web calls localhost | `EXPO_PUBLIC_API_URL` missing at build time | Set it and rebuild |
| Android emulator cannot reach API | `localhost` is the emulator | Use `10.0.2.2` locally, production URL in builds |
| Railway build fails on TypeScript | Dev dependencies were skipped | Build with `npm ci --include=dev` |
| Prisma migration command missing | `prisma` pruned | It is now a runtime dependency; ensure the package change is deployed |

---

## 14. Approximate running costs

| Service | Typical cost |
| --- | --- |
| Railway API + Postgres | ~$5–15/month depending on usage |
| Cloudflare R2 | Free tier usually enough; storage is cheap, egress free |
| Cloudflare Pages | Free |
| EAS Build | Free limited tier; paid plans for more builds |
| Apple Developer | $99/year |
| Google Play Console | One-time fee |

---

## 15. What to do after deployment

1. Add the school's real subjects, papers and questions.
2. Create teacher accounts and classes.
3. Share class join codes with students.
4. Test one complete student quiz flow.
5. Enable R2 and verify uploads.
6. Set up database backups and uptime monitoring.
7. Do a small pilot with one class before rolling out school-wide.
