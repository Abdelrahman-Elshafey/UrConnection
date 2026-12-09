# Architecture — UrConnections

> **Current as of 2026-12-03** (Stage 18: the server's front door moved to its own repo; this stack now runs behind it with no published ports). Updated whenever the code changes (see MASTER_PLAN.md §3).
> This file describes the code **as it is now**. Line numbers drift, so search by symbol name.

## 1. Folder map

```
package.json                # npm workspaces root: ["web", "api", "packages/*"]; scripts dev (web+api), stop:dev, test, lint, typecheck, db:up/down/logs, prod:* (production stack + local edge)
scripts/stop-dev.js         # npm run stop:dev [-- ports]: stops leftover node servers on 3000/5173/4173 (Windows: taskkill /T, whole tree); other programs are left alone
package-lock.json           # the only lockfile (don't delete: it pins every version)
tsconfig.base.json          # shared strict TS settings (strict, noUncheckedIndexedAccess, bundler resolution)
tsconfig.json               # solution file: `npm run typecheck` = tsc -b over web + api + packages/shared
docker-compose.yml          # dev services: postgres:18-alpine on 127.0.0.1:5433 (volume pgdata) + mailpit (SMTP :1025, inbox http://localhost:8025)
                            #   + garage v2.4.1 (S3 API :3900, website :3902; --single-node --default-bucket creates bucket + key; volume garage)
docker/garage/garage.toml   # Garage config, dev and prod (sqlite metadata, replication 1, [s3_api] + [s3_web] root domains)
compose.prod.yml            # production stack (Stage 13; Stage 18: no published ports): gateway (joins network edge-urconnections as urconnections-gateway) → web + api; migrate (one-off) → api; postgres, garage, backup, offsite (opt-in profile, Stage 14), local-edge (profile local-edge, your computer only). Secrets from .env.prod
Caddyfile                   # the gateway: plain HTTP :80, trusts the edge's X-Forwarded-For (trusted_proxies private_ranges), security headers + enforced CSP, /api → api:3000, /media → garage:3902, rest → web:8080
docker/local-edge/Caddyfile # stand-in for the server's edge on your computer: https://localhost (Caddy's local CA) → urconnections-gateway:80
scripts/ensure-edge-network.js # npm run prod:up runs it first: creates the external Docker network edge-urconnections if missing
.env.prod.example           # template for .env.prod (gitignored): APP_ORIGIN, local-edge ports, DB password, Garage keys, SMTP, Google. `npm run prod:env` fills in random secrets
docker/nginx/web.conf       # nginx in the web image: SPA fallback to index.html (no-cache), /assets/ cached 1 year (immutable), missing assets → 404
docker/backup/backup.sh     # pg_dump --format=custom into the backups volume: at start + every 24 h, `once` for on-demand; keeps BACKUP_KEEP_DAYS
docker/backup/offsite.sh    # every 6 h to Cloudflare R2: rclone copy of the dumps (never deletes because a local file vanished) + mirror of the avatar storage (removed files kept in storage-removed/); keeps OFFSITE_KEEP_DAYS
scripts/gen-prod-env.js     # npm run prod:env: .env.prod from the template with random secrets (never overwrites an existing file)
.dockerignore               # keeps node_modules, dist, .git, docs and every .env out of image builds
.gitattributes              # *.sh keep LF line endings (they run in Linux containers)
.github/workflows/ci.yml    # on push to dev/stage-*, every PR (and called by deploy.yml): npm ci → npm audit (prod deps) → lint → typecheck → test → test:db (Postgres service) → build
.github/workflows/deploy.yml # on push to main: ci.yml → build api + web images → GHCR (tag = commit) → SSH → scripts/deploy.sh → smoke test
scripts/deploy.sh           # runs ON THE SERVER (forced command of the deploy key): checkout commit → edge network if missing → backup → pull → up --wait → restart changed mounts → remove our older images (only urconnections-*)
eslint.config.js            # one flat config for the repo: JS + typescript-eslint + react-hooks (web/src only)
.agents/rules/              # owner's standing rules: general-rules.md, auth-implmentation.md, style-guide.md
docs/                       # this file, CODE_AUDIT, MASTER_PLAN (the plan and its history), SERVER_SETUP (running the app on the server; the server itself: repo aelshafey-server)
.VSCodeCounter/             # local line-count reports (gitignored)

api/                        # @urconnections/api: Express 5 + TypeScript. Dev: tsx runs the TS directly. Production: esbuild bundle (dist/) run by plain node
  build.js                  # esbuild: src/index.ts + src/db/migrate.ts → dist/ (ESM, node24, source maps); bundles @urconnections/shared, keeps npm deps external
  Dockerfile                # multi-stage: build (npm ci + build.js) → runtime (node:24-bookworm-slim, prod deps only, USER node, HEALTHCHECK /api/health). Build context = repo root
  .env.example              # NODE_ENV, PORT, DATABASE_URL, LOG_LEVEL, APP_ORIGIN, SMTP_URL, MAIL_FROM, GOOGLE_CLIENT_ID/SECRET, S3_* (copy to api/.env)
  vitest.config.ts          # unit tests (no DB): fake DATABASE_URL, excludes *.db.test.ts
  vitest.db.config.ts       # database tests: real Postgres via TEST_DATABASE_URL (default: Docker urconnections_test)
  src/index.ts              # starts the server (listen) + graceful shutdown on SIGINT/SIGTERM
  src/app.ts                # createApp(deps): helmet → pino-http (request ids) → originCheck → express.json + cookies → loadSession → routes → 404 → error handler
  src/app.test.ts           # Supertest: health up/down, request id, 404 JSON, bad JSON 400, security headers
  src/test/fakes.ts         # fakeDeps(overrides) + sampleGroup() + fakeMailer() + fakeGoogle()/googleProfile() + fakeStorage(): fakes for createApp()
  src/test/testDb.ts        # createTestDb(): Kysely on the *_test DB + reset() / truncate() for *.db.test.ts
  src/types/express.d.ts    # adds req.user / req.sessionIdHash to Express's Request type
  src/config.ts             # loads api/.env if present; validates env with zod; exits with a clear message if invalid; GOOGLE_REDIRECT_URI
  src/db/pool.ts            # pg Pool (max 10) + checkDatabase() ("select 1")
  src/db/db.ts              # `db`: Kysely<Database> on that pool (use this for all queries)
  src/db/types.ts           # hand-written table types (Database, UsersTable, GroupsTable, ...); NewGroupRow etc.
  src/db/migrations/        # 0001_initial_schema.ts (raw SQL up/down) + index.ts (explicit ordered list)
  src/db/migrator.ts        # runMigrations(db, latest | down | reset), shared by CLI and tests
  src/db/migrate.ts         # CLI behind npm run db:migrate / db:rollback / db:reset (reset refused in production)
  src/db/connectionHelp.ts  # explainDatabaseError(): plain-language hints for DB down / wrong password / no schema (CLI scripts)
  src/db/seed.ts            # CLI behind npm run db:seed: truncates, inserts 3 users + GROUP_COUNT groups (refused in production)
  src/db/schema.db.test.ts  # 44 DB tests: migrations, CHECKs, citext, uuidv7, trigger, cascade, shared↔DB drift
  src/db/test/globalSetup.ts  # creates the *_test database if missing; refuses non-_test names
  src/lib/logger.ts         # pino (pretty in dev, JSON in prod, silent in tests); redacts auth/cookie headers
  src/lib/errors.ts         # HttpError(status, code, message, details?) + ErrorBody shape
  src/lib/validate.ts       # parseOrThrow(schema, input): typed value or 400 invalid_request with per-field details
  src/lib/rateLimit.ts      # limitRequests({ limit, windowMs, key, onlyFailures, handler }) + byIp / byUser / byEmail, HOUR / MINUTE; JSON 429 by default
  src/lib/visitorHash.ts    # createVisitorHasher: guests as HMAC(daily in-memory salt, IP + User-Agent) / HMAC(…, IP); looksLikeBot ("opened via UrConnections", Stage 17)
  src/lib/mailer.ts         # Mailer interface + createSmtpMailer (nodemailer; Mailpit in dev)
  src/lib/storage.ts        # Storage interface (put/delete) + createS3Storage (AWS SDK, path style) + enableWebsiteAccess + mediaUrl(key) = /media/<key>
  src/lib/places.ts         # checkCity({ country, city }): the city must be in that country's list (400 otherwise); groups, register, profile
  src/lib/nextPath.ts       # safeNextPath(value, siteOrigin): a same-site path or undefined (no open redirect); used by Google sign-in
  src/middleware/errorHandler.ts       # notFound (JSON 404) + errorHandler (HttpError / bad JSON / 500 without details in prod)
  src/middleware/originCheck.ts        # CSRF: non-GET requests must have Origin == APP_ORIGIN, else 403 forbidden_origin
  src/modules/health/health.routes.ts  # GET /api/health → 200 {ok,db:"up"} or 503 {ok:false,db:"down"}
  src/modules/groups/groups.repository.ts  # list / getById / listByOwner / create / countCreatedInLastDay (DB clock) / getOwned / updateOwned (editable fields only) / deleteOwned
  src/modules/groups/groups.routes.ts      # GET list + detail (public); POST, PATCH, DELETE (requireAuth, owner only, others → 404); POST capped at GROUPS_PER_DAY = 10 per user per 24 h (429 group_limit)
  src/modules/groups/groups.routes.test.ts # HTTP layer with a fake repository: validation, 400/404, response shape
  src/modules/groups/groups.db.test.ts     # real Postgres: every filter, multi-word search, search escaping, pagination, detail
  src/modules/groups/groups.write.db.test.ts  # two users: create/edit/delete ownership, fixed link/platform, my groups
  src/modules/moderation/moderation.repository.ts  # report (transaction + FOR UPDATE: count open reports, hide at REPORTS_TO_HIDE) / reviewQueue / hide / restore / deleteGroup / adminEmails
  src/modules/moderation/reports.routes.ts # POST /api/groups/:id/reports (requireAuth + requireVerified, REPORTS_PER_DAY, emails admins on the 1st report and the auto-hide); REPORTS_TO_HIDE = 3
  src/modules/moderation/admin.routes.ts   # /api/admin/* behind requireAdmin (404 for everyone else): review list, hide / restore / delete, one audit log line per action
  src/modules/moderation/emails.ts         # reportNotice: "Group reported" / "Hidden after reports" (linkEmail, escaped)
  src/modules/moderation/moderation.db.test.ts  # real Postgres: who may report, once per person, daily limit, emails, auto-hide (also 3 reports at once), admin 404s, restore/hide/delete
  src/modules/auth/passwords.ts            # argon2id hashPassword / verifyPassword + DUMMY_HASH (timing-safe login)
  src/modules/auth/tokens.ts               # newSessionToken() (32 random bytes) + hashToken() (sha256 hex)
  src/modules/auth/cookies.ts              # session cookie: sid / __Host-sid, httpOnly, SameSite=Lax, Secure in prod; TTL 30d, renew <15d; google_oauth cookie (state.verifier, 10 min)
  src/modules/auth/startSession.ts         # startSession(): new session row + cookie, drops the old one (rotation); used by every sign-in path
  src/modules/auth/sessions.repository.ts  # create / findValid (join users, DB clock) / extend / delete / deleteAllForUser / deleteExpired
  src/modules/auth/session.middleware.ts   # loadSession (cookie → req.user, sliding renewal), requireAuth (401), requireVerified (403), requireAdmin (users.is_admin, else 404), signedInUser(req) (typed user or 401), unauthenticated()
  src/modules/auth/emailTokens.repository.ts  # issue (cancels older) / consume (one atomic UPDATE: unused + unexpired + purpose)
  src/modules/auth/emails.ts               # verifyEmailMessage / resetPasswordMessage (text + escaped HTML)
  src/modules/auth/google.ts               # GoogleOAuth interface + createGoogleOAuth (arctic: PKCE URL, code exchange) + parseGoogleClaims (iss/aud/email_verified)
  src/modules/auth/google.routes.ts        # GET /api/auth/google[?next=] (state + PKCE + next in one cookie → redirect) and /callback (checks → sign in → redirect to next or /; errors → /login?error=)
  src/modules/auth/oauthAccounts.repository.ts  # signInWithGoogle: by sub → by verified email (link) → unverified email (pre-hijack wipe: password, sessions, name/phone/location/picture; returns removedAvatarKey for the route to delete) → create; one transaction
  src/modules/auth/google.test.ts          # no DB: claim checks, redirects, state/cookie checks, cancel, unverified, failed exchange
  src/modules/auth/google.db.test.ts       # real Postgres: create, reuse, email change, link, case-insensitive, pre-hijack defence, rotation
  src/modules/auth/auth.routes.ts          # register / login / logout / me + verify-email(/request), forgot-password, reset-password; rate limits
  src/modules/auth/auth.db.test.ts         # full flow with real Postgres + argon2 (cookie flags, hashing, 409/401/429, expiry)
  src/modules/auth/emailFlows.db.test.ts   # verify + reset with a fake mailer: one-time, expiry, cancel, no enumeration, sign-out
  src/modules/users/users.repository.ts    # findForLogin / create (EmailTakenError) / findByEmail / markEmailVerified / setPasswordHash / updateProfile / setAvatarKey (FOR UPDATE, returns the old key); USER_COLUMNS never include password_hash; avatar_url = mediaUrl(avatar_key)
  src/modules/users/users.routes.ts        # PATCH /api/users/me + GET /me/groups + PUT/DELETE /me/avatar (multer memory, 5 MB, 20/h per user; put new → set key → delete old) + DELETE /me (account, password again; emails.ts)
  src/modules/users/avatarImage.ts         # toAvatarWebp: real format must be jpeg/png/webp (no SVG), ≤50M pixels, rotate + 512×512 cover + WebP, EXIF dropped
  src/modules/users/avatarImage.test.ts    # no DB: formats in, SVG/HTML/GIF/corrupt out, EXIF removed
  src/modules/users/avatar.db.test.ts      # real Postgres + fake storage: upload, replace (old object deleted), SVG/HTML as .png, 413, 401/403, delete

packages/shared/            # @urconnections/shared: TS source imported directly (no build step)
  src/index.ts              # public exports (import only from "@urconnections/shared"): only what web or api use
  src/zod.ts                # `z` for every shared schema (ESLint forbids importing "zod" there): turns on zod's jitless mode in browsers, because the CSP forbids eval
  src/topics.ts             # TOPICS (as const) + Topic type + isTopic()
  src/platforms.ts          # PLATFORMS: key, label, linkPattern (RegExp), placeholder; PLATFORM_KEYS/MAP, isPlatformKey
  src/countryNames.ts       # COUNTRY_LIST (literal, alphabetical), Country type, isCountry(): exported from index.ts
  src/cities.ts             # CITIES_BY_COUNTRY (pre-sorted, `satisfies Record<Country, …>`), getCities(): its OWN entry "@urconnections/shared/cities", not in index.ts, so the web can load it on demand
  src/schemas/group.ts      # createGroupSchema (input; country must be in COUNTRY_LIST), updateGroupSchema (strict: title, description, topic, country, city), groupSchema,
                            # groupListQuerySchema, groupListResponseSchema, myGroupsResponseSchema; matching types
  src/schemas/auth.ts       # login/register/signup/password + verifyEmail, forgotPassword(+Response), resetPassword(+Form) schemas; OAUTH_ERROR_MESSAGES + oauthErrorMessage()
  src/schemas/user.ts       # userSchema (API user, never a hash) + meResponseSchema ({ user | null }); User type
  src/schemas/profile.ts    # profileFields (display_name, phone, country, city) → profileSchema (form) + profileUpdateSchema (PATCH); AVATAR_MAX_BYTES, AVATAR_MIME_TYPES

web/                        # the React app (Vite), 100% TypeScript (allowJs off since Stage 11)
  index.html                # Vite entry (/src/main.tsx); default title "UrConnections"
  vite.config.ts            # react() + tailwindcss(); strictPort (dev + preview); dev proxy /api → http://localhost:3000, /media → Garage website :3902 (Host = <bucket>.web.garage.localhost)
  Dockerfile                # multi-stage: build (npm ci + vite build) → nginxinc/nginx-unprivileged:1.30-alpine on :8080 with docker/nginx/web.conf. Build context = repo root
  tsconfig.json / tsconfig.app.json / tsconfig.node.json   # Vite-template layout; strict TS from tsconfig.base.json; Vite's client types via "types": ["vite/client"]
  public/favicon.svg        # tab icon: a lightning bolt in the blue → violet brand gradient, no background (our own, not Vite's)
  public/logo.svg · logo-dark.svg  # the logo: the bolt + "urconnections" (Inter as outlines, "ur" in the gradient); dark / light letters, picked by ui/Logo.tsx
  src/
    main.tsx                # initLocale(detectLocale()) first (no flash of English), then: self-hosted Inter (@fontsource-variable/inter) + StrictMode + QueryClientProvider + ToastProvider + <App/> + ReactQueryDevtools
    App.tsx                 # createBrowserRouter route tree; every page but home is `lazy` (own chunk); loaders requireAuth / redirectIfAuth / prefetchGroup; errorElement; hydrateFallbackElement; "*" → PageNotFound
    index.css               # Tailwind, @theme tokens (--font-sans = Inter Variable, colors accent, surface, ink #1d1d1f / ink-dark #f5f5f7 for text, canvas-dark #0b0b0c (dark page background), …), base layer, .hide-scrollbar, .animate-fade-in, .animate-float-in (soft delayed fade for LocationPrompt), .nav-progress, page-change fade (::view-transition-*), .reveal-pending/.reveal-in, .page-glow (soft blue/violet behind the glass cards and footer)
    i18n/                   # translations (own ~100-line layer, no library). See "Languages" in §4
      locales.ts            # LOCALES en/it/de/fr, LOCALE_NAMES, detectLocale() (saved choice → navigator.languages → en), saveLocale() (localStorage "locale")
      i18n.ts               # store (useSyncExternalStore) + useT() → { t, tn, locale } (tn = singular/plural); switchLocale() loads a language chunk, sets <html lang> and saves the choice (detected languages are never saved); initLocale() before the first render (waits at most 3 s for the language file, then starts in English and switches when it arrives); typed MessageKey ("nav.profile")
      messages/en.ts        # every visible text, grouped by area; the source of truth and the `Messages` type. English is bundled and the fallback
      messages/it.ts · de.ts · fr.ts  # translations, `satisfies Messages` (missing/extra key = build error); each is its own ~3.8 KB gzip chunk
      messages.test.ts      # `npm test` (Vitest): every language has the English keys, no empty texts, the same {placeholders}, both plural forms; VALIDATION_MESSAGES unique
      errors.ts             # useErrorText(): fieldError(message) (shared VALIDATION_MESSAGES sentence → `validation.<key>`) + errorMessage(error) (NetworkError → `apiErrors.network`; ApiError with known `details` → their translated VALIDATION_MESSAGES; otherwise code → `apiErrors.<code>`; English keeps the API's words except for no connection / no JSON answer)
    components/
      layout/RootLayout.tsx # <ScrollRestoration/> (React Router: top on new pages, restored on Back) + page-loading bar (useNavigation) + <Outlet/>
      layout/RouteError.tsx # errorElement: 404 response → NotFound; missing lazy chunk → "new version, reload"; anything else → "something went wrong"
      layout/MainLayout.tsx # Navbar + VerifyEmailBanner + <Outlet/> + Footer, over a fixed .page-glow layer (pages inside it have no background of their own)
      layout/Navbar.tsx     # sticky bar: logo, language (globe + code), avatar + Profile (one link), Sign Out, Create Group; Sign In carries ?next= (the current page). Phones (< sm): logo, Create Group, ☰
      layout/MobileMenu.tsx # the phone menu opened by ☰: native <dialog> (showModal) sliding in from the right; account links, LanguageSelect, Sign Out
      layout/Footer.tsx     # compact: one row (logo · links · LanguageSelect; Sign In/Register or Profile/Sign Out) + copyright line
      layout/LanguageSelect.tsx  # GlassSelect of LOCALES (names in their own language, lang per option) → switchLocale(); variant footer (opens upwards, right-aligned) | menu (labelled field)
      layout/LanguageMenu.tsx    # the navbar's switch from `sm` up: 🌐 + code pill opening our own panel of LOCALES (disclosure pattern: aria-expanded, ↑↓ Home End, Escape, click outside / Tab away closes)
      ui/                   # the UI kit (Stage 11). Pages build on these; no raw button/input styling in pages
        cx.ts               # cx(...classes): join truthy class names
        Logo.tsx            # <picture>: public/logo.svg, or logo-dark.svg in dark mode; size by a height class (navbar, footer)
        buttonClass.ts      # buttonClass({ variant: primary|dark|outline|danger, size: xs|sm|md|lg|xl, block })
        Button.tsx          # Button (loading spinner, type="button" by default) + ButtonLink (router Link styled as a button)
        Spinner.tsx         # Spinner (sm|md|lg, accent|current) + PageSpinner (full page, optional label)
        Field.tsx           # TextField, PasswordField (show/hide), SelectField (= GlassSelect + chevron), TextAreaField, ReadOnlyField: useId label wiring, aria-invalid/-describedby; glass fields, medium-weight text
        CountryCityFields.tsx  # linked country → city selects for any react-hook-form form (useFormContext; country change clears city); country names stay English in every language
        Notice.tsx          # info / error message box (role status / alert)
        BackLink.tsx        # "‹ Back to …" link
        Avatar.tsx          # picture or initial (sm | md | lg)
        PlatformBadge.tsx   # platform pill with icon + colors (getPlatform)
        GlassSelect.tsx     # our dropdown: glass list in every browser, select-only combobox a11y (keyboard, type-ahead), a hidden native <select> keeps the value (react-hook-form register / value+onChange work unchanged); used by SelectField and the home filters
        glass.ts            # glass / glassPanel: the translucent surface classes (panels, bands, fields, filter selects) instead of solid grey
        PageGlow.tsx        # the fixed .page-glow layer behind the glass (MainLayout, AuthLayout)
        PageHero.tsx        # two-line headline ("Your / Profile.") + intro; size="task": one smaller line for the create/edit forms
        NotFound.tsx        # NotFound ("Not Found" page body) + PageNotFound ("no page at this address": the "*" route and 404 errors)
        ConfirmDialog.tsx   # native <dialog> + showModal(): focus trap, Escape, backdrop click (padding on an inner div, so clicks inside never count as backdrop)
        toast/              # ToastProvider (aria-live region, 3.5 s) + useToast() (React 19 use(context)) + toastContext
    lib/
      apiClient.ts          # apiGet / apiSend / apiSendNoContent: same-origin fetch (cookie sent), JSON or FormData body, optional `keepalive`, zod-validated JSON; ApiError (status, code, details) + isNotFound; a failed connection throws NetworkError (not the browser's TypeError)
      apiClient.test.ts     # `npm test`: NetworkError on a failed fetch, AbortError passes through, error details kept
      queryClient.ts        # shared QueryClient (staleTime 60s, no refetch on focus, no retry on 4xx); also used by route loaders
      formResolver.ts       # formResolver(schema): zodResolver whose form values may also be "" (empty selects before a choice)
      format.ts             # formatLocation(place), isOwner(user, group), initialOf(user)
      cities.ts             # useCities(country): downloads the cities chunk via import() + React Query on first use (undefined while loading); cityOptions(cities, current)
      routeErrors.ts        # isChunkLoadError(error): a lazy page's file failed to download (usually a new deploy)
      pageTitle.ts          # pageTitle(name?) → "name · UrConnections"; pages render <title>{pageTitle(...)}</title> (React 19 hoists it into <head>)
      nextPath.ts           # withNext(path, next) builds ?next=; safeNextPath(next): same-site path or "/" (no open redirect)
      motion.ts             # revealOnScroll (ref: fade up on first scroll into view, one shared IntersectionObserver, rows staggered), scrollBehavior() / prefersReducedMotion()
      platforms.ts          # UI side of platforms: icon + Tailwind badge colors per PlatformKey; PLATFORMS, getPlatform(key)
    services/
      auth.service.ts       # our API: getMe, register, login, logout, updateProfile, email flows, GOOGLE_SIGN_IN_URL (no tokens in JS: the cookie is httpOnly)
    features/
      auth/
        hooks/useUser.ts              # SESSION_QUERY_KEY, sessionQueryOptions (GET /api/auth/me), useUser, useSetUser (same user), switchUser (another user or none: also drops ['groups','mine'] and the location answer + detected location), useSignOut
        hooks/useSignIn.ts            # useLogin, useRegister: switchUser, then go to ?next= (safeNextPath) or home
        hooks/useEmailFlows.ts        # useVerifyEmail, useResendVerification, useForgotPassword, useResetPassword (switchUser(null): every session ended)
        components/AuthLayout.tsx     # centered layout of every account page (BackLink, headline, tab title)
        components/LoginPage.tsx      # /login: email + password; shows ?error= from Google (oauthErrorMessage)
        components/SignupPage.tsx     # /signup: signupSchema; FormProvider for CountryCityFields; confirmPassword never sent
        components/GoogleSignIn.tsx   # "Or continue with" + plain <a href="/api/auth/google?next=…">
        components/VerifyEmailPage.tsx   # /verify-email?token=: button-triggered (scanners and StrictMode can't use the token up)
        components/ForgotPasswordPage.tsx # /forgot-password
        components/ResetPasswordPage.tsx  # /reset-password?token=
        components/VerifyEmailBanner.tsx  # under the nav for signed-in, unverified users; Resend email
      groups/
        api/groupsApi.ts              # all via our API: getGroups, getGroupById, getMyGroups, createGroup, updateGroup, deleteGroup, recordGroupOpen (keepalive)
        api/queryKeys.ts              # groupKeys factory: all / lists / list(filters) / mine / detail
        hooks/useGroups.ts            # useInfiniteQuery over getGroups: pages + fetchNextPage, keepPreviousData
        hooks/useGroupFilters.ts      # filters from/to the URL; saved search (per person, drops stale ones); what the location answer does to the URL: preset on a first visit, or added to the current filters after a later "yes"
        hooks/useLocationAnswer.ts    # the location question for one person: consent (read per render), askLocation, answerLocation, detection via useUserLocation, pendingYes; deletes someone else's / expired data
        hooks/useMyGroups.ts          # groupKeys.mine(): GET /api/users/me/groups (skipToken until signed in)
        hooks/useGroup.ts             # groupDetailQuery(id) (queryOptions, shared with the route loader) + useGroup (skipToken while there's no id)
        hooks/useCreateGroup.ts       # POST → storeSavedGroup
        hooks/useUpdateGroup.ts       # PATCH → storeSavedGroup
        hooks/groupCache.ts           # storeSavedGroup(queryClient, group): cache its detail + invalidate every group list
        hooks/useDeleteGroup.ts       # DELETE → remove detail, invalidate lists (errors shown by the caller)
        hooks/useRecordGroupOpen.ts   # "Connect now" click → POST …/opens, fire and forget (no cache update, errors silent); guests only once per browser
        utils/groupOpens.ts           # claimGuestOpen (localStorage list of counted group ids, max 200) + isOpenCountShown (from 3 on)
        hooks/useUserLocation.ts      # USER_LOCATION_QUERY_KEY ['userLocation']: ipapi.co → a COUNTRY_LIST country + city (cached via locationStorage, 6 h), never throws; forgetLocationData(queryClient) (switchUser)
        utils/locationStorage.ts      # all stored location data (localStorage): LOCATION_MEMORY_MS (6 h), locationOwner(userId) ("guest" or the id), read/saveLocationConsent(owner) ("yes" | "no" | null = not asked / expired / someone else's), readCachedLocation / cacheLocation, forgetLocation()
        utils/savedSearch.ts          # read/saveSearch(owner), hasStaleSavedSearch(owner): last home search per tab and person, max 6 h ("" = user cleared filters); lookup() → none | stale | valid
        utils/*.test.ts               # `npm test`: locationStorage + savedSearch (per person, 6 h, old formats, blocked storage) over test/memoryStorage.ts
        components/GroupList.tsx      # home page: FilterBar + server-filtered grid + Load more; error box only when nothing loaded; owns the DeleteGroupDialog; shows LocationPrompt
        components/LocationPrompt.tsx # "Show groups near you?" + Use my location / No thanks: a glass card floating top right under the navbar, a slim bar at the bottom on phones; .animate-float-in
        components/FilterBar.tsx      # hero (transparent, compact) + <search> form (round icon button that widens to show "Search" on hover/focus/typing; no browser ✕) + three GlassSelect filters (equal widths, no arrows) + topic pills (aria-pressed; one swipeable row on phones); the bar scrolls with the page (not sticky); props: filters, onChange, onSearch
        components/GroupCard.tsx      # glass card; the whole card opens the group (the title is the real link), one blue "Connect now" with the platform icon, location; hover = light-grey fill + 4px lift; reveals on scroll; owner sees Edit + Delete (44px targets, onDelete prop, no mutation per card)
        components/GroupDetail.tsx    # /groups/:groupId; owner sees Edit Group / Delete Group; 404 → Not Found, other errors → RouteError
        components/DeleteGroupDialog.tsx  # ConfirmDialog + useDeleteGroup + toast; opened with a group, null = closed
        components/GroupFormFrame.tsx # page around the create/edit forms: hero, back link, error, grid, submit
        components/GroupFormFields.tsx  # topic, title, country/city, description (useFormContext) + a slot for the platform/link row
        components/CreateGroupPage.tsx  # /create: createGroupSchema via formResolver; platform change clears the link; unverified email → notice + disabled submit
        components/EditGroupPage.tsx  # /groups/:groupId/edit (requireAuth): non-owners see Not Found; platform + link read-only
      profile/
        components/ProfilePage.tsx    # /profile: Account Information section + "Your Groups" grid, 8 at a time + "Load more" (GROUPS_STEP; DeleteGroupDialog)
        components/ProfileDetails.tsx # read view ⇄ edit form (profileSchema); form filled only on "Edit" (B22); toast on save
        components/ProfileAvatar.tsx  # picture + upload/remove with toasts; quick type/size check (AVATAR_MIME_TYPES, AVATAR_MAX_BYTES)
      moderation/
        api/moderationApi.ts          # reportGroup; admin: getReviewQueue, hideGroup, restoreGroup, adminDeleteGroup
        api/queryKeys.ts              # adminKeys ['admin', 'reports']; removed by switchUser
        hooks/useReportGroup.ts · useReviewQueue.ts (staleTime 0) · useAdminAction.ts (hide/restore/delete → invalidate admin + groups)
        components/ReportGroupButton.tsx  # quiet "Report this group" on GroupDetail (not for the owner; guests get "Sign in to report"); ConfirmDialog with reason + optional note (reportGroupSchema)
        components/AdminPage.tsx      # /admin (lazy, loader requireAdmin): every reported or hidden group with its reports, the link as text; Restore / Dismiss, Hide / Keep hidden, Delete (asks first)
      legal/
        PrivacyPage.tsx               # /privacy (lazy, public): sections from privacyText.ts; links from the footer, sign-up and Delete account
        privacyText.ts                # the page's text in en/it/de/fr (not in i18n/messages: keeps ~2 KB off the home page), CONTACT_EMAIL, OPERATOR, UPDATED
        api/avatarApi.ts              # uploadAvatar(file) = PUT multipart, removeAvatar() = DELETE; both return the updated user
        api/accountApi.ts             # deleteAccount({ confirmation }) = DELETE /api/users/me
        components/DeleteAccount.tsx  # the last /profile section + dialog (password, or email for Google-only accounts)
        hooks/useDeleteAccount.ts     # on success: switchUser(null), toast, home
        hooks/useAvatar.ts            # useUploadAvatar, useRemoveAvatar → the returned user goes into ['session'] (useSetUser)
        hooks/useUpdateProfile.ts     # PATCH /api/users/me → setQueryData(SESSION_QUERY_KEY, user)
```
**TypeScript status:** everything is TypeScript (`allowJs: false`), strict, with no `any`.

## API (Stage 3)
- **Dev:** `npm run db:up` starts Postgres, Mailpit and Garage, then `npm run dev` runs web (:5173) and api (:3000) together. The browser calls `/api/*` on :5173, and Vite forwards it to :3000, so it's the same origin as production.
- **Response contract:** success is plain JSON. Errors are always `{ "error": { "code": "...", "message": "..." } }` with a matching HTTP status. Throw `HttpError` in routes; Express 5 forwards async errors to `errorHandler`.
- **Dependency injection:** `createApp(deps)` receives things like `checkDatabase`, so tests use fakes and never need a database or an open port.
- **Endpoints so far:**
  - `GET /api/health`
  - `GET /api/groups?query&topic&country&city&platform&cursor&limit`: newest first, `{ items, nextCursor }`. limit 1–50 (default 20); bad values → 400 with `details`. `query`: split into words (`searchWords`: whitespace, repeats dropped, max 8); **every** word must appear in the title or description (`ILIKE '%word%'`, `%`/`_` escaped), in any order and also inside a longer word: "math cairo" finds "Cairo math club", "calc" finds "Calculus"
  - `GET /api/groups/:id`: one group; unknown or malformed id → 404. Every group carries `open_count` ("N opened via UrConnections")
  - `POST /api/groups/:id/opens` → always 204 (no login; Origin check; 100/h per IP): sent when "Connect now" is clicked. Counts a signed-in visitor once per group ever (never the owner), a guest once per day by anonymous hash, at most 3 guests per network per group per day (`GUEST_OPENS_PER_NETWORK`); bots (by User-Agent) don't count. See "Opened via UrConnections" below
  - `POST /api/groups/:id/reports` `{ reason, note? }` → 204 (signed in + verified email; 400 own_group; 404 hidden or unknown; 429 report_limit after 10 a day; twice = counted once). The 3rd open report from different accounts hides the group
  - `GET /api/admin/reports` → `{ items: [{ group, reports }] }` · `POST /api/admin/groups/:id/hide` · `/restore` → 204 · `DELETE /api/admin/groups/:id` → 204. **Admins only: everyone else gets 404.** A hidden group is a 404 for everyone except its owner and admins (`GET /api/groups/:id` returns it to them with `hidden: true`; lists never include it)
  - `POST /api/auth/register` → 201 `{ user }` + session cookie (409 email_taken, 400 policy) · `POST /api/auth/login` → 200 `{ user }` (401 invalid_credentials, 429) · `POST /api/auth/logout` → 204 · `GET /api/auth/me` → `{ user | null }` (no-store)
  - `PATCH /api/users/me` → `{ user }` (401 without a session; a city outside its country → 400) · `GET /api/users/me/groups` → `{ items }`
  - `PUT /api/users/me/avatar` (multipart field `avatar`) → `{ user }` (400 invalid_image / invalid_upload, 413 file_too_large, 429) · `DELETE /api/users/me/avatar` → `{ user }`
  - `DELETE /api/users/me` `{ confirmation }` (the password; the email for an account without one) → 204, cookie cleared (403 wrong_password / wrong_email, 5 wrong per hour then 429). Removes the account and, by cascade, everything of it (below); then the picture and a goodbye email
  - `POST /api/auth/verify-email/request` (session) → 204 · `POST /api/auth/verify-email` `{ token }` → 204 (400 invalid_token) · `POST /api/auth/forgot-password` `{ email }` → always 202 `{ message }` · `POST /api/auth/reset-password` `{ token, password }` → 204, all sessions ended
  - `POST /api/groups` → 201 group (owner = session user; a body `user_id` is ignored; **403 email_not_verified** without a verified email; country from the list and a city of that country, else 400) · `PATCH /api/groups/:id` → group (title, description, topic, country, city; meeting_link/platform → 400) · `DELETE /api/groups/:id` → 204. Writes need a session (401). **Not your group → 404**, the same as a missing one. At most 10 new groups per user in 24 hours, counted in the DB: the 11th → **429 group_limit**.
- **Pagination:** cursor = id of the last item. uuidv7 ids sort by creation time, so the next page is `where id < cursor order by id desc limit n+1` (the extra row says whether more exist).
- **Database workflow:** `npm run db:up` (container) → `npm run db:migrate` (tables) → `npm run db:seed` (demo data). `npm run db:reset` rebuilds from scratch. `npm run test:db` runs the DB tests in the separate `urconnections_test` database, so dev data is never touched.

## 2. Routing (`web/src/App.tsx`)

```
RootLayout (no path)                    errorElement: RouteError (full page)
├── "/"  MainLayout
│   └── (pathless)                      errorElement: RouteError (inside MainLayout: navbar stays)
│       ├── index              GroupList         (eager: in the main bundle)
│       ├── groups/:groupId    GroupDetail       lazy · loader: prefetchGroup
│       ├── groups/:groupId/edit  EditGroupPage  lazy · loader: requireAuth
│       ├── create             CreateGroupPage   lazy · loader: requireAuth  (no session → /login?next=/create)
│       ├── profile            ProfilePage       lazy · loader: requireAuth
│       ├── admin              AdminPage         lazy · loader: requireAdmin (no session → /login; not an admin → /)
│       ├── privacy            PrivacyPage       lazy (public)
│       └── *                  NotFound          (any other address)
├── "login"                LoginPage         lazy · loader: redirectIfAuth (signed in → ?next= or /)
├── "signup"               SignupPage        lazy · loader: redirectIfAuth
├── "verify-email"         VerifyEmailPage   lazy (public: the link may be opened in another browser)
├── "forgot-password"      ForgotPasswordPage  lazy
└── "reset-password"       ResetPasswordPage   lazy
```
- **Code splitting (Stage 12):** `lazy: page(() => import(...))` gives every page except the home page its own JS chunk, downloaded on first visit. React Router runs a route's `loader` and its `lazy()` in parallel. Home stays eager because almost every visit starts there.
- The loaders read the session through the cache: `queryClient.ensureQueryData(sessionQueryOptions)`, with the shared `queryClient` in `web/src/lib/queryClient.ts`. `prefetchGroup` starts `GET /api/groups/:id` (`prefetchQuery(groupDetailQuery(id))`, never throws) while the GroupDetail chunk downloads.
- `hydrateFallbackElement: <PageSpinner/>` on the root route shows a spinner while loaders and lazy pages load on the first page load. On later navigations the current page stays visible and `RootLayout` shows a thin progress bar (after 150 ms).
- Unknown addresses render `NotFound` (`*` route). Errors (a loader throws, a chunk fails to download, a render crash) render `RouteError`.
- Page changes cross-fade (View Transitions API): `App.tsx` wraps `router.navigate` so every navigation that changes the pathname gets `viewTransition: true` (filter changes, which only change `?params`, don't); the fade is styled in `index.css`, and the navbar (`view-transition-name: site-nav`) stays put. Off for `prefers-reduced-motion`; browsers without the API switch pages as before.
- Same-page links (the logo or "All groups" while on `/`) glide to the top instead of jumping: the same `router.navigate` wrapper sets `preventScrollReset` and calls `window.scrollTo({ behavior: "smooth" })`. Navigations that already keep the scroll (filter changes) are left alone. Group cards (`GroupCard`, home and profile) fade up as they first scroll into view (`revealOnScroll`, `lib/motion.ts`); cards already on screen when the page opens show at once. Both respect `prefers-reduced-motion`.
- `RootLayout` renders React Router's `<ScrollRestoration/>`. Each page sets its tab title with a React 19 `<title>` element (`lib/pageTitle.ts`).

## 3. Data layer

### TanStack Query keys
| Key | Defined in | Fetches | Invalidated by |
|---|---|---|---|
| `['session']` (`SESSION_QUERY_KEY`) | `useUser` (`sessionQueryOptions`) | `GET /api/auth/me` → `User \| null`, `staleTime: Infinity` | set directly: `switchUser` on login/register, sign-out and password reset (`null`); `useSetUser` on profile and avatar changes |
| `['groups','list',filters]` (`groupKeys.list(filters)`) | `useGroups` (infinite) | pages from `GET /api/groups` | create/edit/delete (`groupKeys.all`) |
| `['groups','mine']` (`groupKeys.mine()`) | `useMyGroups` | `GET /api/users/me/groups` | create/edit/delete (`groupKeys.all`); removed by `switchUser` |
| `['groups','detail',id]` (`groupKeys.detail`) | `useGroup` | `GET /api/groups/:id` | set by create/edit; removed on its own delete |
| `['userLocation']` (`USER_LOCATION_QUERY_KEY`) | `useUserLocation` | ipapi.co (localStorage-cached 6 h) | `staleTime` 6 h; removed by `switchUser` and by every new answer |
| `['admin','reports']` (`adminKeys.queue()`) | `useReviewQueue` | `GET /api/admin/reports` | `staleTime: 0`; invalidated by every admin action; `adminKeys.all` removed by `switchUser` (with any cached hidden group) |

`QueryClient` (`web/src/lib/queryClient.ts`) defaults: `staleTime: 60_000`, `refetchOnWindowFocus: false`, up to 3 retries for network errors and 5xx, none for 4xx.

### v2 database (own Postgres, migrations 0001–0003)
| Table | Key columns | Notes |
|---|---|---|
| `users` | `id uuid` (uuidv7), `email citext unique`, `password_hash`, `email_verified_at`, `display_name`, `phone`, `country`, `city`, `avatar_key`, `created_at`, `updated_at` | `updated_at` maintained by a trigger; profile fields default to `''` |
| `oauth_accounts` | pk `(provider, provider_user_id)`, `user_id` → users | provider ∈ `google` |
| `sessions` | pk `id_hash` (sha256 hex, CHECKed), `user_id` → users, `expires_at`, `last_seen_at`, `user_agent`, `ip inet` | the raw token is never stored |
| `email_tokens` | pk `token_hash`, `user_id`, `purpose` ∈ verify/reset, `expires_at`, `used_at` | single use |
| `groups` | `id uuid` (uuidv7), `user_id` → users, `title`, `description`, `topic`, `platform`, `meeting_link`, `country`, `city`, `created_at` | same CHECKs as the shared zod schema; indexes on user_id, (country, city), topic, platform. `open_count` (0002) = the total below |
| `group_opens_by_user` (0002) | pk `(group_id, user_id)`, both cascade | a signed-in visitor opened this group's link (once, ever) |
| `group_opens_by_guest` (0002) | pk `(group_id, day, visitor_hash)`, `network_hash`; hashes are 32 bytes | today's guests only: earlier days are deleted when the API's salt changes |
| `group_reports` (0003) | `id`, `group_id` → groups, `reporter_id` → users, `reason` ∈ spam/scam/inappropriate/broken_link/other, `note` ≤ 300, `resolved_at` + `resolved_by` + `resolution` ∈ hidden/restored (both or neither) | **partial unique index**: one *open* report per person per group; index (reporter_id, created_at) for the daily limit |

0003 also adds `users.is_admin` (default false, set only by hand: SERVER_SETUP §6) and `groups.hidden_at` + `hidden_by` (null = visible; `hidden_by` null = hidden by the reports).

All foreign keys are `on delete cascade` (except `hidden_by` / `resolved_by`: set null): deleting a user (`DELETE /api/users/me`) deletes their groups, sessions, tokens, OAuth links, reports and "opened" rows (the groups' counts stay). The user's JSON has `has_password` (computed, never the hash).

**"Opened via UrConnections" (Stage 17, migration 0002).** We can't know a chat's real members (they're on WhatsApp, Discord, …), so a group shows how many different people opened its link *from our site*, labelled exactly that way, and shown only from 3 on (`OPEN_COUNT_SHOWN_FROM`, card and detail page: "1 opened" discourages and can point at one friend). One SQL statement per click (a CTE: insert the "opened" row `on conflict do nothing`, raise `groups.open_count` only if a row was added) keeps the count atomic and free to read. Guests have no cookie: they're recognised for one UTC day by `HMAC(salt, IP + User-Agent)`, with a random salt that lives only in the API's memory and changes daily, so the stored hashes can't be turned back into IPs (not even from backups) and nobody is followed across days. On top, a guest's **browser** remembers the groups it already counted (`ur_opened_groups` in localStorage, group ids only, never sent; `utils/groupOpens.ts`) and doesn't send those again, so a regular who uses our card as a bookmark counts once, like an account. Trade-offs, accepted by the owner: a guest who clears their storage can count again after a day or an API restart, and someone faking browsers gets at most 3 counts per network per group per day; the total never shrinks (a 30-day window is a later idea, MASTER_PLAN).
**Reports and admins (Stage 17, migration 0003).** Signed-in accounts with a verified email report a group (a reason, an optional note). The **3rd open report from different accounts hides it at once** (`REPORTS_TO_HIDE`), and it **stays hidden until an admin restores or deletes it**; editing doesn't bring it back. Each report runs in one transaction that locks the group's row (`SELECT … FOR UPDATE`), so reports arriving at the same moment are counted one after another: without the lock the race test failed 1 run in 3. Hiding is a *soft delete* (`hidden_at`), so a wrong decision can be undone. Admins are marked only by hand in the database; the API checks `is_admin` (read with the session on every request) through `requireAdmin`, and answers everyone else 404, so the admin area doesn't reveal itself. The browser's `/admin` route and Admin link are only convenience. Every hidden group stays in the admin's list until it's restored or deleted. Admins are emailed on a group's first report and on an automatic hide; each admin action writes an audit line to the log. The owner sees "Hidden" on their card and a notice on the group page, never who reported it.
Rules: **never edit a migration that has run**; add `0002_...` and register it in `migrations/index.ts`, then update `types.ts` and the DB tests.

### Auth flow (own API, Stage 6)
1. **Sign up / sign in:** `SignupPage` / `LoginPage` → `useRegister` / `useLogin` → `register()` / `login()` → API validates (shared schemas; register also `checkCity`), hashes or verifies the password with argon2id, creates a `sessions` row holding only `sha256(token)`, and sets the token in an **httpOnly, SameSite=Lax** cookie (`sid`; `__Host-sid` + Secure in production). The response's `user` goes into `['session']` via `switchUser`, then the page goes to `?next=` (checked by `safeNextPath`) or home.
2. **Every request:** `loadSession` hashes the cookie token, looks up a non-expired session joined with its user (DB clock), and sets `req.user`. Under 15 days left → extended to 30 days and the cookie re-sent (sliding expiry). `requireAuth` → 401 without a user.
3. **CSRF:** SameSite=Lax cookie + `originCheck`: every non-GET request needs `Origin === APP_ORIGIN` (403 otherwise). The Vite proxy and the gateway (Caddy) keep it same-origin.
4. **Abuse limits:** login 30 / 15 min per IP (IPv6 /56) and 10 failed attempts / 15 min per email; register 10 / hour per IP → 429. One generic 401 message plus a dummy argon2 check for unknown emails, so neither text nor timing reveals which emails exist. Register does reveal it (409 `email_taken`): a deliberate trade-off for a clear sign-up message.
5. **Login rotates the session** (the old token is deleted). **Logout** deletes the row, so a copied cookie stops working. Expired sessions are cleaned at API start and every 6 h.
6. **Route guards** (`requireAuth` / `redirectIfAuth` in `App.tsx`) read `['session']` through `ensureQueryData`, so `/me` is called once. `requireAuth` sends a visitor to `/login?next=<the page>`; after signing in they come back there.
7. **Email flows (Stage 8):** links carry a 32-byte token; only `sha256(token)` is stored in `email_tokens` (verify 24 h, reset 1 h). `consume` is one atomic `UPDATE … WHERE unused AND unexpired AND purpose … RETURNING user_id`, so a link works once even under races, and issuing a new one deletes the older ones. Sign-up sends a verify email (a mail failure doesn't fail sign-up). Forgot-password replies 202 *before* looking anything up (same text and timing for every email). Reset sets the hash, deletes **all** the user's sessions and marks the email verified. Creating groups requires `email_verified` (`requireVerified`).
8. **Google sign-in (Stage 9):** the Google button is a plain link to `GET /api/auth/google?next=…`. The API makes `state` and a PKCE verifier (32 random bytes each), keeps them and the checked `next` in the 10-minute httpOnly `google_oauth` cookie (SameSite=Lax, so it survives Google's top-level redirect back), and redirects to Google (`openid email profile`, `prompt=select_account`). `/callback` clears the cookie, checks `state`, exchanges `code` + verifier for an ID token (arctic, server to server), checks `iss`/`aud`/`email_verified`, then `signInWithGoogle` picks the user: linked `sub` → same **verified** email (link) → same **unverified** email (Google proves ownership: password removed, sessions ended, email verified, profile reset to Google's name with no phone, location or picture, the old picture file deleted; pre-hijack defence) → new user without password. Then `startSession` and a redirect to `next` (checked again by `safeNextPath`) or `/`. Any failure redirects to `/login?error=<code>` (keeping `next`); the codes and messages are `OAUTH_ERROR_MESSAGES` in packages/shared.
9. **Avatars (Stage 10):** `PUT /api/users/me/avatar` → multer (memory, 5 MB) → `toAvatarWebp` (real format must be JPEG/PNG/WebP, ≤ 50 M pixels, 512×512 WebP, EXIF dropped) → `storage.put("avatars/<uid>/<uuid>.webp", Cache-Control: immutable)` → `setAvatarKey` (row lock, returns the old key) → delete the old object. A new key per upload = a new URL, so browsers may cache forever. Browsers read `/media/<key>`: Vite in development and Caddy in production proxy it to Garage's read-only website endpoint, which the API enables at startup (`PutBucketWebsite`).

### Home page filter flow (`GroupList` → `useGroupFilters` + `useGroups`)
- **The URL is the only source of truth:** `?query&topic&country&city&platform`. `useGroupFilters` reads it into `filters` (for the UI) and `apiParams` (unknown values dropped), and `setFilter` / `clearFilters` write it (`replace: true` + `preventScrollReset: true`, so a filter change keeps the scroll position; changing country clears city).
- Every URL change is also saved as the tab's **saved search** (`utils/savedSearch.ts`, sessionStorage). On a visit to `/` without params: a saved search is restored; a saved `""` (user cleared) stays empty; otherwise the detected location is applied once, **only with consent**.
- **Location, step by step** (detection sends the visitor's IP to ipapi.co, so nothing is sent before a yes):
  - *The question*: "Show groups near you?" (`askLocation` from `hooks/useLocationAnswer.ts`) in `components/LocationPrompt.tsx`: a small glass card at the top right under the navbar, a slim bar at the bottom on phones, fading in softly (`.animate-float-in`). It stays until this person answers, also while they search or filter.
  - *The answers*: yes → detect (`useUserLocation`) and set country/city: on a clean first visit as the preset, after filtering added to the current filters (a country picked by hand wins). No → nothing is sent. Either way the answer is saved (`utils/locationStorage.ts`).
  - *Per person*: a guest and each account are different people, even in the same browser. The answer, the cached location and the saved search all record their `owner` ("guest" or the user id) and are only used for that owner. `switchUser` deletes the answer and cached location on sign-in/out (`forgetLocationData`); an answer for another owner is ignored and deleted (Google sign-in is a full reload and skips `switchUser`).
  - *For 6 hours* (`LOCATION_MEMORY_MS`): the answer and the cached location expire after 6 h, and the saved search 6 h after that person's visit began. Then the question comes back.
  - *Stale saved search*: a saved search that belongs to someone else or is older than 6 h is **stale**: `useGroupFilters` drops it *and* the filters it left in the URL, then asks again. That is how a guest's detected location doesn't follow them into their account (sign-in returns to `/?country=…`), also after Google sign-in (full reload), and how the same tab is asked again after 6 h. `switchUser` deliberately doesn't delete the saved search: its owner is what marks those URL filters as the previous person's. A fresh tab has no saved search, so a shared link keeps its filters.
- `useGroups(apiParams)` = `useInfiniteQuery` keyed by the filters. The server filters and paginates; **Load more** calls `fetchNextPage`. `keepPreviousData` keeps old results visible while new filters load.
- **Ownership (Stage 7):** every group has exactly one owner (`groups.user_id`, NOT NULL, FK to users). Create/edit/delete go through the API, which takes the owner from the session and checks it inside the SQL. The UI only *shows* Edit/Delete to the owner.

## 4. UI conventions (Stage 11)
- **Build pages from `components/ui`.** Buttons are `Button`/`ButtonLink` (variants + sizes), form controls are the `Field` components, messages are `Notice`, confirmations are `ConfirmDialog`, results are `useToast()`. Don't restyle raw `<button>`/`<input>` in pages.
- **Forms:** react-hook-form + `zodResolver(sharedSchema)` (`formResolver` when selects start at `""`). Spread `{...register("x")}` into a Field and pass `error={errors.x?.message}`. Forms with `CountryCityFields` (or other shared field groups) wrap the `<form>` in `<FormProvider {...form}>`.
- **Accessibility:** every field has a linked label (`useId` in `Field`), errors are linked with `aria-describedby`, icon-only buttons have `aria-label`, toggles use `aria-pressed`, minimum text size 11–12px.
- **Colors** are `@theme` tokens in `index.css` (`accent`, `accent-strong`, `surface`, `surface-dark`, `raised-dark`, `line-dark`, `ink`, `ink-dark`, `canvas-dark`), used as `bg-accent`, `text-ink`, `border-line-dark`, ... Text is `text-ink dark:text-ink-dark` (`#1d1d1f` / `#f5f5f7`, never pure black/white); muted text is `text-gray-500 dark:text-gray-400` (about 4.8:1); the dark page background is `canvas-dark` (`#0b0b0c`). Dark mode uses the `dark:` variant (system preference; no manual toggle yet).
- **Surfaces:** no solid grey bands. Panels, bands, fields and filters are translucent glass (`glass` / `glassPanel` from `components/ui/glass.ts`) over the fixed page glow (`PageGlow`, in `MainLayout` and `AuthLayout`); pages inside the layouts have no background of their own.
- **Actions:** one blue (`primary`) action per screen; secondary actions are `outline` (or black). Labels are sentence case, not tiny spaced capitals.
- **Dropdowns** are `GlassSelect` (via `SelectField` in forms): never a raw `<select>`, whose list can't be styled in every browser.
- **Spacing:** page and section spacing uses the steps 16 / 24 / 40 / 64 px (`4` / `6` / `10` / `16`).
- **Motion:** opacity and translate only, 300 ms `ease-out` for hovers and selections, cards lift (`-translate-y-1`) instead of scaling; page changes fade (View Transitions), same-page links glide, cards reveal on scroll (`lib/motion.ts`); everything respects `prefers-reduced-motion`. Everything clickable shows the pointer cursor (`index.css` base layer).
- **Icons** come from `react-icons` (`fi` = Feather for UI, `fa`/`fa6`/`si` for brands), with `aria-hidden` when next to text.
- **Tab titles:** each page renders `<title>{pageTitle("…")}</title>`.
- **Languages (English, Italiano, Deutsch, Français):** components never hard-code visible text. Add it to `i18n/messages/en.ts` (grouped by area), translate it in `it.ts`, `de.ts`, `fr.ts` (TypeScript fails the build if one is missing), and render `t("area.key")` from `const { t } = useT()`. Placeholders: `"Hi {name}"` + `t(key, { name })`. Labels used on several pages (email, password, name, phone, country, city, "(optional)") live in `fields`. Google sign-in errors are translated by their `?error=` code (`auth.oauth`, checked against `OAuthErrorCode`). Errors: form-check messages come from `VALIDATION_MESSAGES` in `packages/shared/src/schemas/messages.ts` (the schemas and so the API keep English; `Field` translates them), and request errors are shown with `errorMessage(error)` from `useErrorText()`, never `error.message`. It shows our "no connection" sentence only for `NetworkError` (apiClient's wrapper around a failed `fetch()`, not any `TypeError`), and for an API error with `details` it shows their translated `VALIDATION_MESSAGES` (e.g. the API-only `cityFromList`) instead of the generic text. Counts: a `key_one` + `key_other` pair read with `tn("area.key", count)` (`Intl.PluralRules` picks the form per language; French uses the singular for 0 too). Translate only what people see: values sent to the API or stored in the DB (topics, country names, platform keys) stay English. Topics are shown with `t(`topics.${topic}`)` (the `topics` block in `en.ts` must cover every `Topic`). Country names are *not* translated: every language shows the English `COUNTRY_LIST` names (the browser's `Intl.DisplayNames` wording differs from ours, e.g. "Palestine" became "Palästinensische Autonomiegebiete"); platform names are brands and stay as they are. German and French run ~30% longer, so check new texts on a 390px phone; the navbar uses shorter labels than the footer for that reason. Only the visitor's own choice in the switcher is saved in `localStorage` (`locale`); a language detected from the browser is not, so the site follows a later change of the browser's language. `<html lang>` follows the current language. Switching uses `switchLocale()`: the latest choice wins, and if the language file is gone (a deploy since the page opened) it saves the choice and reloads. Every page is translated. Switchers: `LanguageMenu` in the navbar (from `sm` up), `LanguageSelect` in the phone menu and the footer.

## 5. External services
- Garage (self-hosted, Docker): avatar storage, mirrored to Cloudflare R2 by the `offsite` service.
- Cloudflare R2: off-site backups (database dumps + avatars). Resend: outgoing email (SMTP). Google: OAuth sign-in.
- ipapi.co (client-side IP geolocation, only after the visitor agrees on the home page; 5s timeout, fails silently)
- No font CDN: Inter is self-hosted since Stage 12 (`@fontsource-variable/inter`, files served with the build)

## 6. Production stack (Stage 13, `compose.prod.yml`; behind the server's edge since Stage 18)
```
browser ──https──▶ edge ──http──▶ gateway :80 ─┬─ /api/*   ─▶ api:3000 (node dist/index.js) ─┬─▶ postgres:5432
     (the server's, repo           (Caddyfile) ├─ /media/* ─▶ garage:3902 (website endpoint)  └─▶ garage:3900 (S3 API)
      aelshafey-server)                        └─ the rest ─▶ web:8080 (nginx, built React app)
```
- **No published ports.** The server's **edge** (a Caddy that belongs to the server, not to this project) owns 80/443, does HTTPS and sends `urconnections.aelshafey.com` to `urconnections-gateway:80`. It reaches our gateway over the Docker network `edge-urconnections` (external: created by hand on the server, and by `scripts/deploy.sh` if missing; by `npm run prod:up` locally), which nothing else of ours joins. Every other service is reachable only on the project's private Docker network, by service name. Project name `urconnections-prod`, so containers and volumes never mix with the dev ones.
- **Our side vs the edge's side**: the edge knows only the hostname → gateway; everything app-specific (paths, CSP and other headers, compression) is in our `Caddyfile`, so it changes with a normal deploy.
- **On your computer** `npm run prod:up` adds `--profile local-edge`: the `local-edge` service plays the server's edge on `https://localhost` (127.0.0.1 only), so the chain and its 2 proxy hops are the same as live.
- **Start order** (`depends_on` conditions): postgres healthy → `migrate` (`node dist/db/migrate.js latest`) exits 0 → api starts (also waits for garage healthy) → api + web healthy → gateway (→ local-edge on your computer). `backup` also waits for `migrate`, so its first dump already has the schema.
- **Secrets** come from `.env.prod` (gitignored, `npm run prod:env`); compose refuses to start when a required one is missing (`${VAR:?message}`). The API's `DATABASE_URL` is built from the `POSTGRES_*` values. Nothing secret is baked into an image (`.dockerignore` excludes every `.env`).
- **HTTPS** is the edge's job: Let's Encrypt certificates, HTTP → HTTPS redirect, HSTS (1 year, no includeSubDomains), dropping the `Server` header. The local edge uses Caddy's local CA for `localhost` (root certificate in the `local_edge_data` volume) and sends no HSTS (it would stick to `localhost` and break the dev server). helmet's HSTS is off so only the edge sets it.
- **Headers** (Caddyfile, the gateway): enforced CSP `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://ipapi.co; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`, plus nosniff, X-Frame-Options DENY, Referrer-Policy, Permissions-Policy; `Server` removed; zstd/gzip. Because of `script-src 'self'`, zod runs `jitless` in the browser (`packages/shared/src/zod.ts`).
- **Production cookies**: `__Host-sid` (Secure, HttpOnly, SameSite=Lax).
- **Client IP** (Stage 18): the edge writes the visitor's address into `X-Forwarded-For`, the gateway trusts it (`trusted_proxies static private_ranges`) and appends the edge's, and the API trusts exactly 2 hops (`trust proxy` 2 in `app.ts`, pinned by a test in `app.test.ts`), so rate limits and stored session IPs see the visitor, not a proxy, and a forged header changes nothing ([SERVER_SETUP.md](SERVER_SETUP.md) §5).
- **Images**: api 447 MB (node:24-bookworm-slim + 87 MB deps, 37 MB of it sharp's libvips; Debian because sharp/argon2 ship glibc binaries), web 91 MB. Both run as non-root users.
- **Container privileges** (S16): every service merges `x-hardening` (`cap_drop: [ALL]` + `no-new-privileges`) and adds back only what it needs: the two Caddys `NET_BIND_SERVICE`, postgres five capabilities for its start (chown + switch to the postgres user). A new service gets the block too; if it fails with "operation not permitted", add the one capability it needs, with a comment.
- **Backups**: `backups` volume, `urconnections-<UTC timestamp>.dump` (pg_dump custom format), kept 14 days; restore with `pg_restore --clean --if-exists -d urconnections <file>`. A restore into a scratch DB was tested in Stage 13. Off-site: the `offsite` service (profile `offsite`, set by `COMPOSE_PROFILES` in the server's `.env.prod`) copies them to Cloudflare R2 every 6 h; a restore from R2 was tested in Stage 14 ([SERVER_SETUP.md](SERVER_SETUP.md) §3). The same service mirrors the avatar bucket to R2 (`storage/`, removed pictures kept in `storage-removed/<time>/`); restore drill passed on the server (Stage 16).
- **Deploys** (Stage 15, from `main` since Stage 16): a push to `main` runs the CI checks, builds both images to GHCR (tagged with the commit) and runs `scripts/deploy.sh` on the server over a restricted SSH key. Work happens on `dev`; a PR dev → main is a release ([SERVER_SETUP.md](SERVER_SETUP.md) §4).
