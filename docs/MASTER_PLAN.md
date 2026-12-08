# Master Plan — UrConnections v2 (TypeScript · Express · Postgres · Docker)

**Goal:** Move from "React + Supabase" to a stack the owner writes, understands, and runs end to end:
a TypeScript monorepo with an Express API, your own authentication, Postgres, Docker, and self-hosted deployment.
**Why:** to learn by building. Every stage lists what you'll learn, and the code is explained as it's written.

**How to use this file:** do the stages **in order**, **one branch and one PR per stage** (`stage-03-docker-dev`, …).
Each stage ends in something you can run and see working. The v1 site stayed on Supabase and Vercel until **Stage 16** (launched 2026-10-27), so nothing broke while you learned. **No data is migrated**: v1 only has the owner's test data, so v2 starts fresh from the seed script and real content created after launch.
When a stage is done, tick it in the [progress table](#progress) and note anything surprising.

Audit IDs (B, S, D, O, P, A…) refer to [CODE_AUDIT.md](CODE_AUDIT.md). This plan replaced Phases 2–6 of the earlier [REFACTOR_ROADMAP.md](https://github.com/Abdelrahman-Elshafey/UrConnection/blob/v1-supabase/docs/REFACTOR_ROADMAP.md) (kept in the `v1-supabase` tag), and those audit items are folded into the stages below.

**Status (2026-12-03): Stages 0–16 are done and v2 is live (2026-10-27).** Stage 17+ is optional feature work; done so far: four languages, the phone menu and the navbar language menu (see the [progress table](#progress)). Stage 18 (done 2026-12-03) moved the server's front door out of this project: the server and the domain are the owner's and host several projects (inventory: repo `aelshafey-server`, `docs/PROJECTS.md`). Sections 1–4 below are the original plan, kept as the record of what was decided and why; the [progress table](#progress) notes where reality differed.

---

## 1. Decisions

| Topic | Choice | Why |
|---|---|---|
| Language | **TypeScript everywhere**, `strict: true` from day one | Catches the bug class we kept fixing (null fields, wrong props). Shared types between API and UI. |
| Repo layout | **Monorepo with npm workspaces**: `web/`, `api/`, `packages/shared/` | One install and one repo. The shared package holds schemas and types used by both sides. |
| API | **Node.js (current LTS) + Express 5** | The most learning material available. Express 5 handles async errors natively. |
| Validation | **zod**, in `packages/shared` | One schema validates the API request **and** the React form, and gives the TS type via `z.infer`. |
| Database | **PostgreSQL** (latest stable) in Docker | Same database as today. The data is relational (users ↔ groups ↔ future members). |
| DB access | **Kysely** (type-safe SQL query builder) + **SQL migrations** | Reads like SQL, so you learn SQL rather than an ORM's magic, and it's fully typed. |
| Passwords | **argon2id** (`argon2` package) | Current best practice. Only argon2id is needed, since there are no old accounts to import. |
| Sessions | **Server-side sessions in Postgres**, random token in an `httpOnly; Secure; SameSite=Lax` cookie | Simpler and safer than JWT in localStorage: XSS can't read it, and logout really revokes it. |
| Google login | **`arctic`** (small OAuth 2.0 library) with state + PKCE | You write the flow yourself; the library only handles the protocol details. |
| Email | **nodemailer**. **Mailpit** catches all mail in dev. Any SMTP provider in prod | See every email locally without sending real mail. |
| File storage | **Garage** (S3-compatible, self-hosted in Docker; chosen in Stage 10 because MinIO's community edition was archived in April 2026), used through the AWS SDK behind a `Storage` interface. Images converted to WebP with **sharp** on the server | Learn the S3 API, which is the same as AWS. Server-side conversion closes S5 for good. |
| Tests | **Vitest** (both sides) + **Supertest** (API) + React Testing Library | Vite-native and fast. |
| Logging | **pino** (JSON logs) + request IDs | Production-grade logs from the start. |
| Containers | **Docker** multi-stage images + **Docker Compose** (dev and prod files) | The core deployment skill. |
| Hosting | One **VPS** (Hetzner/DigitalOcean, about $5–10/month), **Caddy** reverse proxy with automatic HTTPS | Full control, the most to learn, and cheap. |
| Routing in prod | Caddy serves **one domain**: `/api/*` → API container, everything else → web container | Same origin means **no CORS** and simple cookies. |
| CI/CD | **GitHub Actions**: lint + typecheck + test on every PR, then build images → GHCR → deploy over SSH | Automated, repeatable deploys. |

---

## 2. Target architecture

```mermaid
flowchart LR
  B[Browser] -->|HTTPS| C[Caddy :443]
  C -->|/api/*| A[api: Express + TS]
  C -->|/*| W[web: Nginx serving React build]
  A --> P[(Postgres)]
  A --> M[(Garage S3: avatars)]
  A -->|SMTP| E[Mail: Mailpit in dev, provider in prod]
  A -->|OAuth| G[Google]
```

```
Find_Study/
  package.json            # npm workspaces root: scripts that run across all packages
  tsconfig.base.json      # shared strict TS settings
  docker-compose.yml      # dev: postgres, mailpit, garage (+ api/web optional)
  compose.prod.yml        # prod: caddy, web, api, postgres, garage, backup
  Caddyfile
  .github/workflows/      # ci.yml, deploy.yml
  packages/shared/src/    # zod schemas + inferred types + constants (topics, platforms, countries)
  api/src/
    index.ts              # starts the server
    app.ts                # builds the Express app (imported by tests)
    config.ts             # env vars validated with zod: crash early if misconfigured
    db/                   # kysely instance, generated types, migrations/
    modules/
      auth/               # routes, service, sessions, passwords, oauth, emails
      groups/             # routes, service, repository
      users/              # profile, avatar
    middleware/           # requireAuth, validate(schema), errorHandler, rateLimit, originCheck
    lib/                  # logger, mailer, storage (S3 client)
  web/src/                # today's app, converted to TS (same feature folders)
```

### Data model (target)
```sql
users          (id uuid pk, email citext unique, password_hash text null, email_verified_at timestamptz null,
                display_name text, phone text, country text, city text, avatar_key text null,
                created_at, updated_at)
oauth_accounts (provider text, provider_user_id text, user_id uuid fk → users, pk(provider, provider_user_id))
sessions       (id_hash text pk, user_id uuid fk, expires_at timestamptz, created_at, user_agent text, ip inet)
email_tokens   (token_hash text pk, user_id uuid fk, purpose text check in ('verify','reset'),
                expires_at timestamptz, used_at timestamptz null)
groups         (id uuid pk, user_id uuid fk → users on delete cascade, title, description, topic, platform,
                meeting_link, country, city, created_at)   -- + the CHECK constraints from Phase 1
indexes: groups(country, city), groups(topic), groups(platform), groups(user_id), sessions(user_id)
```
Tokens (session, verify, reset) are random 32 bytes. **Only their SHA-256 hash is stored**, so a leaked database can't be used to log in.

### API (target)
| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/health` | – | liveness and DB check |
| POST | `/api/auth/register` | – | create account, send verification email |
| POST | `/api/auth/login` | – | email + password → session cookie |
| POST | `/api/auth/logout` | ✔ | delete the session |
| GET | `/api/auth/me` | – | current user or `null` (replaces `getSession`) |
| POST | `/api/auth/verify-email` | – | consume the verify token |
| POST | `/api/auth/forgot-password` · `/reset-password` | – | reset flow |
| GET | `/api/auth/google` · `/google/callback` | – | OAuth redirect and callback |
| GET | `/api/groups?query&topic&country&city&platform&cursor` | – | **server-side filtering + pagination** (P4) |
| GET | `/api/groups/:id` | – | detail |
| POST | `/api/groups` | ✔ | create (owner = session user) |
| DELETE | `/api/groups/:id` | ✔ owner | delete |
| GET | `/api/users/me/groups` | ✔ | my groups |
| PATCH | `/api/users/me` | ✔ | update profile |
| PUT · DELETE | `/api/users/me/avatar` | ✔ | upload (multipart) / remove |

---

## 3. Ground rules for every stage
1. Branch `stage-XX-name` from `dev`. Keep the PR small. Merge only when `npm run lint && npm run typecheck && npm test` pass.
2. **No secrets in git.** Every service reads env vars validated by `config.ts`. Commit a `.env.example`.
3. **Docs checklist: every stage, before its commit.** Each doc must describe the code *as it is after the stage*. Don't add notes on top of stale text; rewrite the outdated part.
   - [ ] **MASTER_PLAN.md**: tick the stage in the progress table, plus a short note of what was done or changed from the plan
   - [ ] **ARCHITECTURE.md**: folder map, routing, data flow, query keys (regenerate the map from `git ls-files`, not from memory)
   - [ ] **CODE_AUDIT.md**: mark the items the stage fixed (`[x]` / `[~]`) and add stage notes
   - [ ] **CLAUDE.md**: commands, layout, conventions, if any changed
   - [ ] **README.md**: setup steps, commands, stack, if any changed
   - [ ] **`.env.example`** files: every new env var is listed (no real values)
4. Claude explains the *why* for each new concept as it's written, and flags security-critical code with `// SECURITY:` comments.
5. Prefer boring, well-known libraries for anything cryptographic. **Never hand-roll crypto.**

---

## 4. Stages

### Stage 0 — Freeze the current version
- Commit Phases 0–1 on `dev`, merge to `main`, and tag **`v1-supabase`** (a safe point to return to).
- Decide what happens to the v1 site while v2 is built. It only holds test data, but while it's online anyone can sign up, post groups, or upload files:
  - keep it up as a demo → run the two Phase 1 migrations ([SUPABASE.md](https://github.com/Abdelrahman-Elshafey/UrConnection/blob/v1-supabase/docs/SUPABASE.md), about 10 minutes), **or**
  - nobody needs it → **pause the Supabase project** in its dashboard (the Vercel site then just shows errors, which you can take down too).
- **Done when:** the tag exists, and the v1 site is either hardened or paused.

### Stage 1 — Monorepo + TypeScript foundation
**You'll learn:** npm workspaces, `tsconfig` (strict, `moduleResolution`, project references), ESLint for TS.
- Move the app into `web/` (with `git mv`, so history is kept). Root `package.json` with `"workspaces": ["web", "api", "packages/*"]`.
- `tsconfig.base.json` (strict) plus a `web/tsconfig.json` with `allowJs: true`, so JS and TS can live side by side during the conversion.
- `typescript-eslint` added to the flat config. Root scripts: `lint`, `typecheck`, `test`, `dev`.
- Create `packages/shared` (empty `index.ts`) and import it from `web` to prove the wiring.
- **Done when:** `npm install && npm run dev` still runs the Supabase app, and `npm run typecheck` passes.

### Stage 2 — Shared schemas + typed data layer (frontend still on Supabase)
**You'll learn:** TS basics (types, unions, generics, `as const`), `z.infer`, typing hooks and React Query.
- Move into `packages/shared`: `groupSchema` → `createGroupSchema` + `Group` type, `TOPICS` (D5), `PLATFORMS` keys (icons stay in web), countries (O7: pre-sorted data), and the profile and auth schemas (O3: separate `loginSchema` / `signupSchema`).
- Convert `web/src/lib`, `services`, and all `hooks` to `.ts`. Add query-key factories (D7).
- **Done when:** the data layer is 100% TS with no `any`, and the forms use the shared schemas.

### Stage 3 — Docker dev environment + API skeleton + CI
**You'll learn:** images vs containers, volumes, networks, Compose, health checks, env validation, the Express request lifecycle, GitHub Actions.
- `docker-compose.yml`: `postgres` (with a named volume). Services are added in the stage that first uses them: mail catcher in Stage 8, file storage in Stage 10.
- `api/`: Express 5 + TS, run with `tsx watch` in dev. `config.ts` (zod-validated env), `app.ts`, and `index.ts`. pino logger with request IDs. `GET /api/health` checks the DB connection. Error-handler middleware returning a consistent JSON error shape. `helmet`.
- Vite dev proxy: `/api` → `http://localhost:3000`, so dev is same-origin too.
- `.github/workflows/ci.yml`: install → lint → typecheck → test, on every PR.
- **Done when:** `docker compose up -d && npm run dev` serves the web app plus `/api/health` → `{ ok: true, db: "up" }`, and CI is green on the PR.

### Stage 4 — Database schema + migrations + seed
**You'll learn:** schema design, primary and foreign keys, `CHECK` constraints, indexes, migrations (up/down), `citext`, UUIDs, typed queries.
- Kysely instance, plus migrations for every table in §2 (the groups constraints carry over from Phase 1). Run with `npm run db:migrate -w api`.
- DB types are **hand-written** in `api/src/db/types.ts` (kysely-codegen was tried, but it pulls in vulnerable dependencies). Database tests insert into and read every table, so the types can't silently drift from the SQL.
- A seed script with a few users and about 50 groups across countries, for realistic dev data.
- Database tests (`npm run test:db`) against a separate `*_test` database: migrations, every CHECK constraint, and a check that the shared topic/platform lists match the DB constraints. CI runs them against a Postgres service.
- **Done when:** `db:migrate` + `db:seed` work from scratch, and `db:reset` rebuilds everything.

### Stage 5 — Groups API (read) + switch the home and detail pages
**You'll learn:** REST design, query validation, pagination (cursor vs offset), SQL `WHERE`/`ILIKE`/indexes, the repository pattern, API testing with Supertest.
- `GET /api/groups` with filters + cursor pagination (P4, P8), and `GET /api/groups/:id`. Each route validates its input with the shared schemas. Select explicit columns only (R2).
- Web: a typed `apiClient` (`fetch` wrapper that adds the JSON shape, error handling, and `credentials: "include"`). `groupsApi.ts` now reads from the API. The v1 Supabase version keeps running from `main` / tag `v1-supabase` until Stage 16, so `dev` can switch for real, with no toggle needed.
- Rewrite home filters as **`useGroupFilters()`** with the URL as the single source of truth (O1, finishes B13 and fixes B29), plus "Load more".
- Tests: the filters, pagination, and a 404 for an unknown id.
- **Done when:** the home page and group detail run against your own API with seed data.

### Stage 6 — Authentication core (the big lesson)
**You'll learn:** password hashing, sessions vs JWT, cookies (`httpOnly`, `Secure`, `SameSite`), CSRF, timing-safe comparisons, rate limiting, account-enumeration safety.
- `POST /register`, `/login`, `/logout`, and `GET /me`. Hash with argon2id. Session token: `crypto.randomBytes(32)`, store `sha256(token)`, 30-day expiry, sliding renewal.
- `requireAuth` middleware loads `req.user` from the cookie.
- **CSRF:** SameSite=Lax, plus an **Origin header check** on every non-GET request.
- **Rate limit** login and register (`express-rate-limit`, per IP and per email).
- Generic error messages ("Invalid email or password"), with no hint about which part was wrong.
- Web: `auth.service.ts` and `useUser` call the API, and the route loaders stay as they are (they already use `ensureQueryData`). The sign-out flow is in `useSignOut` (D9).
- Tests: register → login → me → logout, wrong password, rate limit, a missing Origin header is rejected.
- **Done when:** you can sign up, log in, and log out with your own backend, and the cookie is visible but unreadable from JS.

### Stage 7 — Groups API (write) with ownership rules
**You'll learn:** authorization (vs authentication), ownership checks in SQL, transactions, mapping DB errors to HTTP status codes.
- `POST /api/groups` (`user_id` from the session, never from the body), `DELETE /api/groups/:id` (`WHERE id = $1 AND user_id = $2` → 404 if no row), and `GET /api/users/me/groups`.
- Web: create and delete through the API. Replace `alert`/`confirm` with `Toast`/`ConfirmDialog` (finishes B4).
- **Done when:** a user can create and delete only their own groups, and a test proves user B can't delete A's group.

### Stage 8 — Email verification + password reset
**You'll learn:** one-time tokens, expiry, email templates, SMTP, why "if the email exists, we sent a link" is the right message.
- Add the **Mailpit** service to `docker-compose.yml` (web UI on :8025).
- `email_tokens` (hashed, 24h verify, 1h reset, single use). Use nodemailer in dev → open Mailpit to see the email.
- Unverified users can log in but **can't create groups** until they verify (product rule; adjust if you like).
- Web: a verify-email landing page, plus "Forgot password" and "Reset password" pages.
- **Done when:** the whole flow works locally with Mailpit, and reused or expired tokens are rejected.

### Stage 9 — Google sign-in (OAuth 2.0)
**You'll learn:** the OAuth authorization-code flow, `state` + PKCE, ID tokens, account linking.
- `GET /api/auth/google` → redirect, then `/callback`: verify state, exchange the code, read the verified email, find or create the user and the `oauth_accounts` row, create a session.
- Linking rule: if a user with the same **verified** email exists, link the account. Otherwise create a new user.
- **Done when:** "Continue with Google" works against your API (Google Cloud console has the localhost redirect URI).

### Stage 10 — Profile + avatars on S3 storage (Garage)
**You'll learn:** multipart uploads (`multer`), validating files by their *content* (not the name), image processing, the S3 API, cache-busting.
- **First, re-check the storage choice.** MinIO reportedly stopped publishing free Docker images in late 2025. Compare S3-compatible alternatives (e.g. Garage, SeaweedFS) with plain files on a Docker volume served by Caddy, then add the chosen service to `docker-compose.yml`.
- `PATCH /api/users/me` (shared profile schema). `PUT /api/users/me/avatar`: max 5 MB in → `sharp` → 512px WebP → `avatars/<uid>.webp` in MinIO. `DELETE` removes it.
- The browser no longer compresses anything, so `browser-image-compression` is removed (P2, O6, S5 all closed).
- Web: the profile page uses the API. `startEditing` stays (B22 fix).
- **Done when:** the avatar round-trip works, and an SVG or HTML file renamed to `.png` is rejected.

### Stage 11 — Frontend in full TypeScript + UI kit
**You'll learn:** typing components (props, children, events), `ComponentProps`, polymorphic buttons, `useId`, accessibility basics.
- Convert all remaining `.jsx` → `.tsx`, then set `allowJs: false`.
- Build the UI kit in `web/src/components/ui`: Button, Spinner, BackLink, Avatar, PageHero, PlatformBadge, Toast, ConfirmDialog, plus form fields with linked labels (D1–D12, A1–A4).
- Rewrite the pages on top of it: AuthPage → LoginForm/SignupForm (O3), ProfilePage sections, Navbar with a mobile menu, Footer, GroupCard with `onDelete` (O9).
- Theme tokens via `@theme` (D11).
- **Done when:** there are no `.jsx` files left, no `any`, and every form field has a label.

### Stage 12 — Frontend performance
**You'll learn:** code splitting, lazy routes, bundle analysis, Web Vitals.
- RR7 `lazy` routes (P1), route `errorElement` + 404 (R4), a prefetching loader for group detail (R3).
- Self-host the Inter font (P7). Explicit transitions and a lighter blur (P6). Image attributes (P9).
- **Done when:** the home JS bundle is **≤ 190 KB gzip** (baseline 237), and Lighthouse mobile results are recorded here.

### Stage 13 — Production Docker images
**You'll learn:** multi-stage builds, small images (alpine/distroless), non-root users, `.dockerignore`, health checks, image size.
- `api/Dockerfile`: build stage (`tsc`) → runtime stage (Node, prod deps only, `USER node`, `HEALTHCHECK`).
- `web/Dockerfile`: build stage (`vite build`) → `nginx:alpine` serving `dist/` with SPA fallback and long cache headers for `/assets/*`.
- `compose.prod.yml`: caddy, web, api, postgres, garage, plus a `backup` service (a nightly `pg_dump` to a volume, then off-site in Stage 14).
- `Caddyfile`: domain, automatic HTTPS, `/api/*` → api:3000, the rest → web:80. The security headers move here from `vercel.json`, with the CSP **enforced**.
- **Done when:** `docker compose -f compose.prod.yml up` runs the whole production stack locally at `https://localhost`.

### Stage 14 — Server + first deployment (staging)
**You'll learn:** Linux server basics, SSH keys, firewall, DNS, TLS certificates, off-site backups, restore drills.
- **Needs:** a domain name (about $10/year) and a VPS.
- **Decided (2026-10-18):** `aelshafey.com` at Cloudflare Registrar (one personal domain, a subdomain per portfolio project), Cloudflare DNS (grey cloud first), OVHcloud VPS-1 with Ubuntu 26.04 LTS. Every server step, with commands and the why: **[SERVER_SETUP.md](SERVER_SETUP.md)**.
- Server setup: non-root sudo user, SSH key only (password login off), `ufw` (22/80/443), unattended upgrades, Docker Engine + Compose plugin.
- DNS: `staging.<domain>` → VPS. Deploy with `git pull`, then `docker compose -f compose.prod.yml up -d --build`.
- Off-site backups (for example Backblaze B2 or another S3 bucket via `rclone`), plus a **tested restore** into a scratch database.
- Uptime monitoring on `/api/health` (for example UptimeRobot or Better Stack free tier).
- **Done when:** staging runs on HTTPS, backups land off-site, and a restore has been practiced once.

### Stage 15 — CI/CD
**You'll learn:** building images in CI, container registries, deploy keys and secrets, zero-downtime-ish restarts.
- `deploy.yml`: on push to `main` → build the api and web images → push to **GHCR** → SSH to the VPS → `docker compose pull && docker compose up -d` → smoke-test `/api/health`.
- Secrets live in GitHub Actions secrets and in the server `.env`, never in the repo.
- **Done when:** merging to `main` deploys to staging automatically.

### Stage 16 — Launch v2 and retire Supabase
**You'll learn:** launch checklists, DNS cutover, cleaning up cloud resources and secrets.
- No data migration: v1 only had test data (owner decision). Production starts with an empty database. Create the real groups after launch, and keep the seed script for dev only.
- Pre-launch checklist: the security checklist (§5) is all ticked, backups are running and a restore has been tested, `/api/health` is monitored, the Google OAuth redirect URI is set to the production domain, and the SMTP provider is verified (SPF/DKIM on the domain).
- Point the production domain at the VPS. Remove the Vercel project (or redirect it to the new domain).
- Supabase: download anything you want to keep (optional), then **delete the project**. Remove the `@supabase/supabase-js` dependency, the `supabase/` folder, `docs/SUPABASE.md`, and the Supabase env vars. `v1-supabase` stays as a git tag for history.
- **Done when:** production runs fully on your stack, and no Supabase code, keys, or project remain.

### Stage 17+ — Features on your own stack (optional, any order)
~~Group members~~ → done as "opened via UrConnections" (real chat members can't be known; see the progress table) · "X groups in your city" social proof · ~~report-a-group plus a simple admin flag~~ (done, see the progress table) · theme toggle (R7) · ~~per-user creation limit~~ (done: 10 per 24 h, `GROUPS_PER_DAY`) · full-text search (`tsvector`) for better search results: **postponed** (owner, 2026-12-06): multi-word search was fixed with `ILIKE` per word instead (CODE_AUDIT notes); revisit with thousands of groups or a need for "best match first" · "opened in the last 30 days" instead of an all-time total (one row per group per day, no personal data), so a dead group's number fades: only if real traffic shows it matters.

---

## 5. Security checklist (re-check at Stages 6, 9, 10, 14)
Ticked after Stage 10: each ticked item has tests. CSP enforced in Stage 13. Re-checked at Stage 14: HSTS on the real domain; database backups copied off-site and a restore from the off-site copy tested. `npm audit` in CI since Stage 15. Still open: regular base-image rebuilds.
- [x] Passwords hashed with argon2id. Never logged, never returned.
- [x] Session, verify, and reset tokens are random 32 bytes, **stored hashed**, with an expiry, and single use where it applies.
- [x] Cookie: `httpOnly`, `Secure` (prod), `SameSite=Lax`, `Path=/`. The session is rotated on login.
- [x] Origin check on every state-changing request. No CORS needed (same origin).
- [x] Rate limits on login, register, forgot-password, and avatar upload.
- [x] Every route validates its input with zod. The body never decides `user_id`.
- [x] Ownership enforced in SQL (`AND user_id = $user`), with a test for "user B can't touch A's data".
- [x] Uploads are checked by content (sharp decode), re-encoded, and size-limited.
- [x] `helmet` + CSP enforced (Caddy, Stage 13). Errors never leak stack traces in prod.
- [~] Dependencies: `npm audit` in CI (Stage 15, production deps, high and above). Docker base images are rebuilt on every deploy, but not on a schedule yet.
- [x] Backups tested by restoring them (database, from the off-site R2 copy, Stage 14). Avatars (Garage) mirrored to R2 too, restore drill on the server passed (Stage 16, 2026-10-27).

---

## Progress

| Stage | Status | Notes |
|---|---|---|
| 0 Freeze v1 + Supabase hardening | ✅ | Commits pushed, `main` merged, tag `v1-supabase` pushed (2026-10-08). Closed by Stage 16: the Supabase project is deleted instead of paused. |
| 1 Monorepo + TS foundation | ✅ | `web/` + `packages/shared`, TS 6 strict, `tsc -b`, typescript-eslint, `TOPICS` shared (D5). Bundle unchanged at 237 KB. **Vercel: set Root Directory = `web` before the next deploy from a branch containing this layout.** |
| 2 Shared schemas + typed data layer | ✅ | Shared: topics, platforms (meta), countries (pre-sorted), group/auth/profile zod schemas. Web data layer (lib, services, hooks, api) is 100% TS, no `any`. Query-key factory. Components still `.jsx` (Stage 11). Bundle 236.7 KB. |
| 3 Docker dev + API skeleton + CI | ✅ | Postgres 18 in Docker (host port **5433**, because a native Windows Postgres uses 5432). Express 5 API: zod-validated config, pino + request ids, helmet, JSON errors, graceful shutdown, `/api/health`. 6 Vitest/Supertest tests. Vite `/api` proxy. CI workflow. Bundle 244 KB (npm moved zod to 4.6.5 when the API was added). |
| 4 DB schema + migrations + seed | ✅ | Migration 0001 (users, oauth_accounts, sessions, email_tokens, groups; citext, uuidv7, updated_at trigger, CHECKs, indexes). Kysely + hand-written types. CLI: migrate / rollback / reset / seed (3 users, 60 groups, validated with the shared schema). 44 DB tests incl. shared↔DB drift check; CI runs them. |
| 5 Groups read API + home/detail switch | ✅ | `GET /api/groups` (filters, ILIKE search with escaped wildcards, uuidv7 cursor pagination) + `GET /api/groups/:id`. Shared contract: `groupListQuerySchema`, `groupListResponseSchema`. Web: `apiClient` (validates responses), `useGroups` (infinite query, Load more), `useGroupFilters` (URL = source of truth; O1/B13/B29). 18 unit + 57 DB tests. **Transitional:** profile "my groups" and create/delete still use Supabase until Stage 7. |
| 6 Auth core | ✅ | register / login / logout / me + `PATCH /api/users/me` (pulled forward from Stage 10 so the profile page keeps working). argon2id, sha256-hashed session tokens in httpOnly SameSite=Lax cookies (`__Host-sid` in prod), 30-day sliding expiry, rotation on login, Origin-check CSRF, rate limits (per IP + per email failures), timing-safe login. Web: `useUser` reads `/api/auth/me`, `useSignOut` (D9). **Paused until later stages:** Google button (Stage 9), avatar upload (Stage 10); create/delete + "my groups" still Supabase (Stage 7). Found and fixed: register spread the plain password into the insert (caught by a test). |
| 7 Groups write + ownership | ✅ | `POST /api/groups` (owner = session user), `PATCH /api/groups/:id` (**owner decision: title, description, topic, country, city editable; meeting link and platform fixed after creation**), `DELETE /api/groups/:id`, `GET /api/users/me/groups`. Ownership inside the SQL (`WHERE id AND user_id`); others get 404. Web: shared `GroupForm` (create/edit), `/groups/:id/edit`, owner-only Edit/Delete on cards and detail. Groups no longer use Supabase. 14 new DB tests with two users. Toast/ConfirmDialog moved to Stage 11 (UI kit). |
| 8 Email verification + reset | ✅ | Mailpit in docker-compose (inbox http://localhost:8025). nodemailer behind a `Mailer` interface (fake in tests). One-time tokens (sha256-hashed, verify 24h / reset 1h, consumed by one atomic UPDATE, a new link cancels older ones). Verify on sign-up + resend; forgot-password answers before doing any work (no enumeration by text or timing); reset signs out everywhere. **Creating groups requires a verified email.** Web: verify page uses a button (mail scanners / StrictMode), forgot + reset pages, unverified banner. 12 new DB tests. Register's 409 kept as a documented trade-off. |
| 9 Google OAuth | ✅ | **Vercel (owner decision):** v1 on `main` stays live as is; no v2 stage is ever deployed to Vercel (root `vercel.json` turns off Git deployments for every branch containing it; the Vercel project is deleted in Stage 16). `GET /api/auth/google` + `/callback` with `arctic` (state + PKCE S256 in a 10-min httpOnly cookie, `prompt=select_account`). ID token checked for `iss`, `aud`, `email_verified`. Linking: by `sub` → verified email (link) → **unverified email: Google wins, password removed and sessions ended (pre-hijack defence, an addition to the plan)** → new password-less user. Errors redirect to `/login?error=<code>` (shared `OAUTH_ERROR_MESSAGES`). `startSession` extracted so every sign-in rotates the same way. Google is optional (`GOOGLE_CLIENT_ID`/`SECRET`; off when empty). Removed the dead `VITE_AUTH_REDIRECT_URL`. 14 unit + 8 DB tests with a fake Google. |
| 10 Profile + avatars (Garage) | ✅ | **Storage: Garage v2.4.1** (MinIO CE archived Apr 2026; owner chose S3 over plain files to learn the S3 API). Single-node, bucket + key created by `--default-bucket`; the API enables website access at startup. `PUT`/`DELETE /api/users/me/avatar`: multer (memory, 5 MB) → sharp (JPEG/PNG/WebP only, ≤50 M px, 512×512 WebP, EXIF dropped) → `avatars/<uid>/<uuid>.webp` with immutable caching (new key = new URL, instead of `?t=`). Browsers read `/media/*` (Vite proxy → Garage website endpoint). **Beyond the plan:** the web app's Supabase client, deps and `VITE_*` vars removed (nothing used them any more); bundle 248 → 180 KB gzip. S5, O6, P2 closed. 8 unit + 9 DB tests; real round trip checked against Garage. |
| 11 Full TS frontend + UI kit | ✅ | Started with a code review (audit section M + D13–D18, done first: ScrollRestoration, `react-router`, skipToken, React 19 `<title>`, FilterBar props, API `limitRequests`/`signedInUser`). Then: all `.tsx`, `allowJs` off, no `any`; UI kit in `components/ui` (Button, Field components with `useId` labels, CountryCityFields via FormProvider, ConfirmDialog on native `<dialog>`, Toast with React 19 `use()`, …), `@theme` color tokens, `/login` + `/signup` split (O3), one DeleteGroupDialog per page (O9), separate typed create/edit forms. Checked page by page in headless Chrome: found and fixed 404 retries and the missing hydrate fallback. **Not done:** a mobile nav menu (**done 2026-11-17**: `MobileMenu`, see CODE_AUDIT notes). Bundle 179.0 KB gzip. |
| 12 Frontend performance | ✅ | Lazy routes for every page except home (P1/R5): home JS **179.0 → 166.3 KB gzip** (zod stays: apiClient validates responses), then **→ 151.3** by loading the city lists only once a country is chosen (`@urconnections/shared/cities` entry + `useCities`). `RouteError` errorElement incl. "new version, reload" for missing chunks (R4). Detail loader prefetches the group in parallel with its chunk (R3). Inter self-hosted via `@fontsource-variable/inter` (P7, the biggest win). `transition` instead of `transition-all`, lighter blur (P6). Avatar img attributes (P9). Page-loading bar. **Lighthouse mobile: home 81–88 → 96 (LCP 3.2–3.8 → 2.3 s), detail 89 → 95.** Also on this branch: card layout and keep-scroll-on-filter fixes found while using the app. |
| 13 Production Docker images | ✅ | API bundled with **esbuild** (Node can't run our TS; shared package inlined, npm deps external) → `api/Dockerfile` multi-stage on node:24-bookworm-slim (Debian: sharp/argon2 binaries), non-root, HEALTHCHECK; 447 MB. `web/Dockerfile` → nginx-unprivileged :8080, SPA fallback, immutable `/assets`; 91 MB. `compose.prod.yml`: caddy (only public ports) → web/api, one-off `migrate` before api, postgres, garage, nightly `backup` (+ `npm run prod:backup`). Caddyfile: auto HTTPS (local CA for localhost), **CSP enforced** + security headers (S8). Secrets in `.env.prod` (`npm run prod:env`). **Found and fixed:** zod's eval probe under the strict CSP (`shared/src/zod.ts`, jitless), first backup taken before migrations. Full journey checked on `https://localhost`; backup restore tested. HSTS left for Stage 14. |
| 14 VPS + staging deploy + backups | ✅ | Domain `aelshafey.com` (Cloudflare), DNS `urconnections` → VPS (grey cloud). OVH VPS-1, Ubuntu 26.04: key-only SSH (no root, `AllowUsers ubuntu`), ufw 22/80/443, auto security updates, Docker 29.9 + Compose with log limits. **Found:** PowerShell 5.1 piping added a BOM to `authorized_keys`. **Live at https://urconnections.aelshafey.com** (2026-10-19): `.env.prod` generated on the server with openssl, Let's Encrypt certificate via HTTP-01, internal ports closed. Email: **Resend** free plan over SMTP (100/day), DKIM + SPF on `aelshafey.com`; a Mailpit placeholder (read through an SSH tunnel) bridged the gap before it. **Off-site backups** (2026-10-20): `offsite` service (rclone, opt-in profile) copies dumps to a Cloudflare R2 bucket every 6 h with a bucket-scoped key; **restore drill from R2 passed** (all counts matched). HSTS on the real domain. **Found:** `docker exec -T` in a piped script swallows the rest of it (`</dev/null`). UptimeRobot checks `/api/health` every 5 min; DMARC `p=none`. HSTS comes only from Caddy (helmet's turned off: API responses had two differing headers). **Found:** single-file bind mounts keep the old file after `git pull` (restart the service); `node_modules` workspace links still pointed at the old `D:\Find_Study` folder (`npm install`). **Not done:** Google sign-in (Stage 16 checklist); **avatars (Garage volume) are not backed up yet**. See [SERVER_SETUP.md](SERVER_SETUP.md). |
| 15 CI/CD | ✅ | **Deploys from `dev`, not `main`** (v1 still lives on `main` until Stage 16; switch the trigger at launch). `deploy.yml` reuses `ci.yml` (`workflow_call`) → api/web images to GHCR tagged with the commit (public, like the repo; layer cache in GitHub Actions) → SSH with a **dedicated deploy key restricted by a forced command** (`command=…deploy.sh,restrict`: tested, it can't run anything else or tunnel) and a pinned host key → `scripts/deploy.sh` (validates the commit id, detached checkout, backup first, pull, `up --wait`, restarts services whose single-file mount changed, prunes) → smoke test from outside. Key in the GitHub environment `staging`. `npm audit --omit=dev --audit-level=high` in CI. Rollback = re-run an older Deploy run. First deploy 2026-10-22 (`1bbf4bc`). See [SERVER_SETUP.md](SERVER_SETUP.md) §12. |
| 16 Launch v2 + retire Supabase | ✅ | No data migration (owner decision). **Avatar backups** (2026-10-26): the `offsite` service mirrors the Garage bucket to R2 (`storage/`; removed pictures kept in `storage-removed/<time>/` for `OFFSITE_KEEP_DAYS`); **restore drill on the server passed 2026-10-27** (`0 differences, 1 matching file`). **Google sign-in live in production** (2026-10-27). Address kept: `urconnections.aelshafey.com` (owner decision), so no DNS change. **Launch PR** (`stage-16-launch`): deploys now run from `main` (CI on `dev`/`stage-*`); `main`'s v1 history joined with `git merge -s ours` (it had diverged from `dev` in May, a plain merge would conflict everywhere), so dev → main is a fast-forward; removed `supabase/`, `docs/SUPABASE.md`, both `vercel.json`; Supabase dropped from CLAUDE.md, README, ARCHITECTURE and the `.agents/rules` (replaced by their v2 equivalents). Vercel project deleted before the first merge into `main` (else Vercel would have built v2); **v2 launched 2026-10-27**: dev → main merged (PR #18), first deploy from `main`, site + API + Google sign-in checked live; Supabase project deleted. From now on: feature branches → PR into `dev`, PR dev → main (merge commit) = a release. |
| 17 Languages (en/it/de/fr) | ✅ | PR #20, review fixes 2026-11-16 (PR #21). Own translation layer (`web/src/i18n`, no library): English bundled, the other languages one ~3.8 KB gzip chunk each, typed keys, plurals via `Intl.PluralRules`. Validation and API errors translated by key/code. Only a language picked in the switcher is saved. **Owner decision:** country names stay English in every language. |
| 17 Phone menu | ✅ | PR #23: below `sm` the navbar shows a ☰ button opening `MobileMenu` (native `<dialog>`), with the account links, language and sign-out. |
| 17 Navbar language menu | ✅ | PRs #25 + #27 (2026-11-18): `LanguageMenu`, a 🌐 + code pill with our own panel instead of a native select (disclosure pattern, keyboard support). Checked at 640/1280px in de/fr, light and dark. |
| 17 Page transitions | ✅ | PR #32 (2026-11-29): page changes cross-fade with the View Transitions API, turned on centrally by wrapping `router.navigate` (only when the pathname changes; filter changes stay instant); the navbar keeps its place. |
| 17 Scroll motion, footer, paging | ✅ | Merged 2026-11-29 (with PR #34; `feat/scroll-motion`): group cards fade up as they scroll into view (`lib/motion.ts`), same-page links glide to the top, a compact glass footer (226 → 110 px), the filter bar no longer sticky, 20 groups per page on the home page (API default) and 8 at a time on the profile, cards clickable with a hover fill, pointer cursor on everything clickable. |
| 17 Location per person + new logo | ✅ | PR #40 (`feat/location-expiry-logo`, 2026-11-30): the location question is asked per person (guest / each account) and again after 6 h, in a small floating glass card that stays until answered; cards reveal left to right; new lightning-bolt logo and tab icon. Audit B41–B44. |
| 17 Design polish | ✅ | PRs #34, #36, #37 (2026-11-29, `feat/design-polish`): two design reviews. Readable greys (≈4.8:1) and placeholders, near-black/near-white text (`ink`), glass surfaces over a page glow instead of grey bands, a compact hero (first groups on the first screen), one blue action per card ("Connect now" + platform icon), equal filters and a swipeable topic row on phones, plain wording in all four languages, sentence-case labels, 44px icon targets, `canvas-dark` (#0b0b0c) dark background, spacing on 16/24/40/64, `PageHero size="task"` for forms, a search icon button that widens, eased filter hovers, our own favicon, and **`GlassSelect`**: our own glass dropdown for every select (filters, forms, language picker) in every browser, with select-only-combobox keyboard support and a hidden native select so react-hook-form works unchanged. **Not done** (review points for later): a shorter sign-up, password rules shown up front, a sticky "Connect now" bar on phones, skeleton cards while loading, an "opens WhatsApp" hint, "created 3 days ago", a success moment with a share link after creating a group. |
| 17 "Opened via UrConnections" | ✅ | `feat/group-opens` (2026-12-06), migration 0002. Replaces "group members": a chat's real members live on WhatsApp/Discord/… and can't be known, so a group shows how many different people opened its link from our site (social proof, R8). **Owner decisions:** that honest label (never "members"); guests count too, **without a cookie** (no consent banner), recognised for one day by an anonymous hash of IP + browser with a daily in-memory salt, at most 3 per network per group per day; a guest's browser also remembers the groups it counted and doesn't send them again (so a regular counts once, like an account); the number shows only from 3 on; a small over-count (a guest who clears their storage, on another day or after a deploy) is accepted. Signed-in visitors count once ever, the owner never. ARCHITECTURE §3, CODE_AUDIT notes. |
| 17 Report a group + admins | ✅ | `feat/reports-admin` (2026-12-06), migration 0003. Signed-in accounts with a verified email report a group (reason + optional note, 10 a day); admins review every reported or hidden group at `/admin` and hide, restore or delete it. **Owner decisions:** verified accounts only (guests could hide any group with three private windows); **3 reports from different accounts hide a group at once, and it stays hidden until the admin checks it** (restore or delete; editing doesn't bring it back); admins emailed on the first report and on an automatic hide; admins set only by hand in the database (SERVER_SETUP §6), checked by the API on every request (`requireAdmin`, others get 404); one PR. Not done (later, if needed): telling the owner, appeals, several admin roles, a history of resolved reports. ARCHITECTURE §3. |
| 17 Delete your account | ✅ | `feat/delete-account` (2026-12-06), no migration (the cascades already existed). A last section on `/profile`: the password again (Google-only accounts: their email), then the account and everything of it is gone (groups, sessions, picture), every device signed out, a goodbye email. Audit S18; the privacy page (S19) is next. |
| 17 Privacy page | ✅ | `feat/privacy-page` (2026-12-08): `/privacy` in four languages, linked from the footer, sign-up and Delete account. What is stored and why, for how long, the services used, the rights and the two cookies. Contact: the owner's own email (SERVER_SETUP §7). Audit S19. |
| 18 Shared edge (the server's front door) | ✅ | PR #42, released in #43, **cutover 2026-12-03** (aelshafey-server `docs/CUTOVER.md`). The VPS and the domain are the owner's, so the Caddy on 80/443 moved out of this repo into the server's own (`aelshafey-server`: hostname → project gateway only, HTTPS, HSTS, one Docker network per project, **owner decision** over one shared network). Here: `caddy` → `gateway` on plain HTTP `:80`, no published ports, joins `edge-urconnections` as `urconnections-gateway`; trusts the edge's `X-Forwarded-For` and the API trusts **2** proxy hops (new test); certificate volumes removed; `prod:up` runs a `local-edge` stand-in; `deploy.sh` creates the network if missing and removes only its own older images (the server is shared). Server-wide runbook and the inventory of every project moved to the edge repo (`docs/SERVER_SETUP.md`, `docs/PROJECTS.md`). **Cutover:** the same certificate copied (not re-issued), a few seconds of downtime, the client IP of a new session = the owner's real IP, the other project on the server untouched. **Follow-ups:** remove the old `caddy` container and volumes from ~2026-12-10; check the edge's first renewal around 2026-12-20. Audit S14–S17. |
