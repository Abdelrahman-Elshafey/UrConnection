# Code Audit — UrConnections

> First pass: commit `86180e9`. Second pass (re-audit after the bug-fix pass): added B22–B30, S5–S11, and sections O (over-engineering), P (performance, measured), and A (accessibility).
> **Paths:** since Stage 1 the frontend is under `web/`, so `src/…` here means `web/src/…`.
> Each item has an ID so plans and commits can reference it ("fixes B4").
> Status: `[ ]` open · `[~]` partly done (see note) · `[x]` done · `[—]` won't fix (owner decision). Update this file when you fix something.
> Severity: **H** = user-visible bug or security/data risk · **M** = wrong behavior in edge cases or a rule violation · **L** = cleanliness.

## B — Bugs / correctness

| ID | Sev | Status | Where | Problem | Suggested fix |
|---|---|---|---|---|---|
| B1 | L | [x] | `index.html` | `<link href="/src/style.css">` points to a file that doesn't exist (404 in dev). | Remove the tag. CSS is imported in `main.jsx`. |
| B2 | H | [x] | `MainLayout.jsx` footer | Footer is `bg-black` in light mode, but the "Explore"/"Account" `<h4>`s are `text-black`, so they're invisible. There's also a stray `sm:text-` class. | Use `text-white` for the headings, or redesign the footer per the style guide (`#f5f5f7` light / `#1d1d1f` dark). |
| B3 | H | [x] | `MainLayout.jsx` nav | "Sign In", "Profile", and "Sign Out" have `hidden sm:block`, so on mobile a logged-out user has no Sign In in the nav. The Create Group button text is `text-[8px]` on mobile. | Add a mobile menu, or keep the auth links visible at a small size. |
| B4 | H | [x] | `GroupCard.jsx` | The delete (X) button shows on **every** card for everyone, including logged-out users on the home page. Only RLS prevents deletion, and non-owners just get an `alert` error. | Render delete only when `group.user_id === session.user.id`. Better: show it only on the profile page via a prop. Replace `window.confirm`. |
| B5 | M | [x] | `lib/groupSchema.js` | The messages don't match the limits: `min(20)` says "min 50" and `max(200)` says "max 500". `min(1)` is redundant before `min(20)`. | Align the numbers and messages. Consider showing field error messages: CreateGroupForm only shows red borders and never shows `errors.*.message`. |
| B6 | M | [x] | `AuthPage.jsx` | `clearFilterCache()` is called in the render body, which is a side effect during render and runs on every keystroke re-render. | Move it into an effect, or (better) into the sign-in/sign-out success path. |
| B7 | M | [x] | `services/auth.service.js` `signOut` | `localStorage.clear()` and `sessionStorage.clear()` wipe **all** storage, including the IP location cache. The clearing also happens before the `error` check. | Remove only app keys (`uc_filter_cache`, …). Supabase already clears its own session key. Also clear the query cache (`queryClient.clear()` or remove `['session']`). |
| B8 | M | [x] | `features/auth/hooks/useUser.js` | Every component that calls `useUser()` registers its own `onAuthStateChange` listener. MainLayout, ProfilePage, and CreateGroupForm make 2–3 listeners at once. | Subscribe once at app level (an `AuthListener` component in `main.jsx` or `RootLayout`), and keep `useUser` as a pure `useQuery`. |
| B9 | M | [x] | `App.jsx` loaders | `requireAuth`/`redirectIfAuth` call `getSession()` directly, bypassing the `['session']` cache. This violates auth rule #2/#3. | `queryClient.ensureQueryData({ queryKey: ['session'], queryFn: getSession })`. Export `queryClient` from a module. |
| B10 | M | [x] | `AuthPage.jsx` signup | Always `navigate('/')` after `signUp`, even when email confirmation is required (`data.session === null`), so the user lands "logged out" with no message. | Check `data.session`. If it's null, show a "check your email" state. |
| B11 | M | [x] | `AuthPage.jsx` signup | Country/City are **free-text** inputs at signup but dropdowns from `COUNTRIES_CITIES` in Profile, so stored values may not match the lists. | Reuse the same country→city select component (see D4). |
| B12 | M | [x] | `GroupList.jsx` filtering | `group.title.toLowerCase()` and `group.description.toLowerCase()` crash if either is null. Filtering isn't memoized and runs on every render. | Use `(group.title ?? "")`. Move the logic to a pure `filterGroups(groups, filters)` util with `useMemo`, or filter server-side (see P2). |
| B13 | L | [x] | `GroupList.jsx` | The location-preset effect mutates `prev` directly inside `setSearchParams` (`prev.set(...)`). The two init effects plus `hasInitialized` ref are fragile and need `eslint-disable`. | Extract a `useGroupFilters()` hook that owns URL params, cache restore, and the geo preset in a single, well-tested flow. |
| B14 | L | [x] | `GroupList.jsx` error state | "Retry Connection" calls `window.location.reload()`. | Use `refetch()` from the query. |
| B15 | M | [x] | `useCreateGroup` / `useDeleteGroup` | They don't invalidate or remove `['group', id]`, so a deleted group's detail page can still show from cache. | `queryClient.removeQueries({ queryKey: ['group', id] })` on delete. Use a query-key factory (see D7). |
| B16 | L | [x] | `GroupCard.jsx` | `[city, country]?.join(", ")` renders ", Egypt" when city is empty (GroupDetail correctly uses `.filter(Boolean)`). `line-clamp-2` combined with `truncate` conflict. | Use `.filter(Boolean).join(", ")`. Drop `truncate`. |
| B17 | L | [x] | `RootLayout` + `MainLayout` | `<ScrollToTop/>` renders twice. | Keep it in `RootLayout` only. React Router's `<ScrollRestoration/>` is an alternative. |
| B18 | L | [x] | `FilterBar.jsx` | The sticky bar uses `top-[61px]`, a magic number coupled to the nav height. | Use a CSS variable for nav height, or wrap both in one sticky header. |
| B19 | L | [x] | `CreateGroupForm.jsx` | The `useEffect`s that reset `city`/`meeting_link` on change also fire on mount. `date: new Date().toISOString()` and `user_id` come from the client. | Reset in the `onChange` handler instead. Make `date` a DB default (`created_at default now()`) and `user_id default auth.uid()`, enforced by RLS. |
| B20 | M | [x] | `services/storage.service.js` | Deletes existing avatar files **before** uploading the new one, so if the upload fails the user loses their avatar. The comment says "≤200KB" but `maxSizeMB: 1`. The README claims WebP, but the original type is kept. | Upload first, then delete the other files. Fix the comment, or actually convert (`fileType: 'image/webp'`, ext `webp`). |
| B21 | L | [x] | `AuthPage.jsx` `handleOAuth` | Leftover `console.log("couldn't fetch")`. | Remove it. |
| B22 | M | [x] | `ProfilePage.jsx` `populateForm` effect | The edit form is **reset mid-edit** whenever the session object changes. `populateForm` depends on `user`, and the effect re-runs whenever `isEditing` is true. Repro: click Edit, type a new name, then upload an avatar. The `USER_UPDATED` event replaces the session and wipes the typed name. The hourly `TOKEN_REFRESHED` does the same. | Call `reset(...)` once in the "Edit Profile" click handler. Delete the `useCallback` and the effect. |
| B23 | M | [x] | `GroupList.jsx` cache-restore effect | The sessionStorage filter cache is **merged over explicit URL params**. Repro: filter by Egypt, then within 60s open a shared link `/?topic=Math`. Egypt gets added, and a cached topic overrides `Math`. | Restore the cache only when the URL has no filter params. Better: fold it into one initial-filters function (see O1). |
| B24 | L | [x] | `GroupCard.jsx`, `GroupDetail.jsx` platform badge | The badge has both `bg-white dark:bg-black border-gray-100` **and** `platformInfo.color` (`bg-green-100 … border-green-200`). Conflicting Tailwind utilities resolve by stylesheet order, not class order, so the badge color is effectively random per platform. | Drop the generic bg/border classes from the badge, and keep only `platformInfo.color`. |
| B25 | L | [x] | `MainLayout.jsx` nav avatar | `text-contain` isn't a Tailwind class, so the initial letter has no size set inside the 24px circle. | Use `text-[11px] font-bold`. It goes away when the shared `Avatar` (D6) lands. |
| B26 | L | [x] | `GroupDetail.jsx` | `break-all` splits normal words mid-letter. `platformInfo.label \|\| "Direct Link"` is dead code because `getPlatform` always returns a label. | Use `break-words`. Remove the fallback. |
| B27 | L | [x] | `ProfilePage.jsx` success toast | The `setTimeout` is never cleared. Saving twice within 3s hides the second toast early. | Keep the timer id in a ref and clear it. Later, replace it with a shared `Toast` (Phase 2). |
| B28 | L | [x] | sign-out | Only `['session']` is reset. User-scoped caches (`['groups','user',id]`) stay in memory for the next person on the same tab. | On `SIGNED_OUT` in `useAuthListener`, call `queryClient.removeQueries({ queryKey: ['groups','user'] })`, or `queryClient.clear()` and then set the session to null. |
| B29 | L | [x] | `GroupList.jsx` | If the user clicks "Clear all" and later returns to `/`, the geo preset re-applies, because the cache was cleared and the `hasInitialized` ref resets on remount. The user's "Global" choice is forgotten. | Part of O1: remember "user cleared filters" in the same storage entry. |
| B30 | L | [x] | `MainLayout.jsx` footer | "Categories" links to `/` (nowhere specific), "Register" opens `/login` in **sign-in** mode, and the navbar links to `/profile` twice (avatar + text). | Fix while rebuilding the navbar/footer in Stage 11 (signup gets its own route when AuthPage is split, O3). |
| B31 | H | [x] | `api/src/db/pool.ts` | No `"error"` listener on the pg pool. When Postgres closes idle connections (restart, deploy, Docker update), the pool emits `error`, and an unhandled `error` event ends the Node process. | `pool.on("error", …)` logs it; the next query opens a new connection. |
| B32 | M | [x] | `shared/schemas/group.ts` | `meeting_link` had no length limit in zod while the DB allows 500, so a long valid link failed the DB CHECK as a **500**. `country`/`city` only had to be non-empty: any text (no length limit at all in the DB) was stored, and such groups can never be found through the filters. | `meeting_link.max(500)`, `country` must be in `COUNTRY_LIST`, `city` ≤ 100, and the API checks the city belongs to the country (`checkCity` in `api/src/lib/places.ts`, API only, to keep the city lists out of the web bundle) on group create/edit, register and profile edits. Profile `country` must be in the list too (or empty). |
| B33 | M | [x] | `GroupList.tsx` | Any query error replaced the whole page with an error box: a failed "Load more" threw away the loaded groups and the filter bar. | The full error box only when there is no data, in place of the cards (filters stay); otherwise the message shows by "Load more". |
| B34 | L | [x] | `GroupDetail.tsx`, `EditGroupPage.tsx` | Every error (500, network) showed "Not found". | Only a 404 (`isNotFound`) shows Not Found; other errors are thrown to the route's `RouteError` (Reload). |
| B35 | M | [x] | `App.tsx` loaders, `useSignIn`, Google routes | Signing in always went to `/`: a visitor sent from `/create` to `/login` had to find the page again. | `/login?next=<path>` from `requireAuth` and the navbar; `safeNextPath` (web and API) accepts only same-site paths (no open redirect); login ↔ signup links keep it. Google: `/api/auth/google?next=` keeps it in the OAuth cookie and redirects there after the callback (and keeps it on `/login?error=`). |
| B36 | L | [x] | `CreateGroupPage.tsx` | An unverified user could fill in the whole form and only then got the 403. | A notice on top and a disabled submit (`GroupFormFrame` `blockedMessage`). |
| B37 | L | [x] | `useSignIn`, `useResetPassword` | Signing in (or resetting the password) didn't drop `groupKeys.mine()`, so the next person on the tab could briefly see the previous user's groups. | `switchUser()` sets the session and removes the previous user's data; used by sign-in, sign-out and reset. |
| B38 | L | [x] | `ConfirmDialog.tsx` | The backdrop check (`e.target === e.currentTarget`) also matched clicks on the dialog's own padding, because the padding belonged to the `<dialog>` element: a click in the empty space between the text and the buttons closed "Delete this group?". | The padding moved to an inner `<div>`; only a real backdrop click reaches the `<dialog>` itself. |
| B39 | L | [x] | `auth.service.ts` `logout`, `useSignIn` | The saved home search was cleared in two places, and on sign-out only after a *successful* request, while `useSignOut` forgets the user even when the request fails (offline). A service also reached into a feature's storage helper. | `switchUser()` clears it, so every change of user (sign-in, sign-out, reset) does it once, whatever the request's outcome. |
| B41 | M | [x] | `utils/locationConsent.ts` | A "yes" to the location question was kept in localStorage forever, so the question never came back. | Expire the answer (and the cached location) after 6 h. **2026-11-30.** |
| B42 | M | [x] | `useGroupFilters`, `switchUser` | The location answer and the detected location were shared by everyone using the browser: a guest's location followed them into their account (sign-in returns to `/?country=…` via `next`; Google sign-in reloads and skips `switchUser`), and after 6 h the old location came back from the URL and the saved search. | Answer, cached location and saved search record their owner ("guest" / user id) and expire after 6 h; a stale saved search is dropped with the filters it left in the URL. **2026-11-30**, checked in headless Chrome (19 cases). |
| B43 | L | [x] | `useGroupFilters` | The location question hid on the first search or filter click (it was tied to an empty URL) and never came back. | It stays until answered; a later "yes" adds the location to the current filters. **2026-11-30.** |
| B44 | L | [x] | `lib/motion.ts` | The scroll-reveal stagger sometimes started in the middle of a row: IntersectionObserver batches are not in reading order. | Sort each batch by position, stagger by column per row. **2026-11-30.** |
| B40 | L | [x] | `api/src/db/connectionHelp.ts` | The "database doesn't exist" hint printed `host:` with an empty port for a `DATABASE_URL` without one. | Falls back to 5432 like the other messages. |

## S — Security / privacy

| ID | Sev | Status | Problem | Action |
|---|---|---|---|---|
| S1 | M | [x] | `.env` was committed in early history (`9dd4e7f`, `47743ca`) before being untracked. It holds the Supabase URL and publishable key, which are meant to be public. If anything else was ever in it (service key?), it's leaked. | Check the old contents with `git show 9dd4e7f:.env` locally. Rotate keys if anything secret was there. |
| S2 | M | [x] | RLS policies aren't versioned. Security depends entirely on dashboard config (groups insert/delete ownership, storage folder ownership). | Add `supabase/migrations` or at least a `docs/SUPABASE.md` describing the policies. Verify that `groups` insert enforces `user_id = auth.uid()`. **v2 (2026-10-26):** Supabase is no longer used; ownership lives in the API's SQL (`WHERE id AND user_id`) and is tested in `groups.write.db.test.ts`. |
| S3 | L | [x] | Client-side IP geolocation sends every visitor's IP to a third party (ipapi.co), and the result is cached in localStorage forever. | Mention it in a privacy note, or ask for consent. Add a TTL to the cache. **2026-11-29:** the home page now asks first ("Show groups near you?", naming ipapi.co); nothing is sent before a yes, and "no" also deletes the cached location. **2026-11-30:** answers last 6 h per person (B41, B42). The question no longer names ipapi.co (owner's choice: a shorter card), so the site should say it somewhere else, e.g. a privacy note (see the 2026-11-30 notes). |
| S4 | L | [x] | `meeting_link` is rendered as `href` from user input. zod `z.url()` plus the platform regex protects the create path, but nothing protects data inserted another way. | Enforce a check constraint or validation in the DB as well. **v2 (2026-10-26):** the DB CHECK `meeting_link ~* '^https?://…'` (≤ 500 chars) plus the API's zod validation. |
| S5 | H | [x] | **Avatar upload into a public bucket.** `accept="image/*"` allows SVG. The file extension comes from the user-controlled `file.name`, and the MIME check is client-side only. Anyone with the anon key can upload an SVG or HTML file with script into `Users-Pics/<their id>/`, and it's then served publicly from the Supabase storage domain (phishing or XSS on that origin). | In the Supabase bucket settings, set **allowed MIME types** to `image/jpeg, image/png, image/webp` and a **file size limit** (for example 2 MB). Client-side, always convert to WebP and save under the fixed path `<uid>/avatar.webp` (see O6). |
| S6 | M | [x] | **All validation is client-only.** Title ≤20, description 20–200, topic/platform enums, and the meeting-link domain check live only in zod. A direct REST insert with the anon key and a user JWT bypasses all of them (huge text, `http:`/`data:` links, fake platforms). | Add Postgres `CHECK` constraints (lengths, `platform in (...)`, `meeting_link ~ '^https://'`), plus an RLS `WITH CHECK (user_id = auth.uid())`. Replaces S4. **v2 (2026-10-26):** the API validates every write with the shared schemas, and migration 0001 has CHECKs for lengths, topics, platforms and links. |
| S7 | M | [—] | **Invite links are publicly scrapeable.** `groups` is readable by anon with `select('*')`, including `meeting_link` and the creator's `user_id`. Bots can harvest every WhatsApp/Telegram invite. There's also no rate limit, report button, or moderation on group creation (spam or scam links). | Decide product-wise. Options: require sign-in to reveal `meeting_link` (a view or RPC for anon exposing safe columns only), a per-user creation limit (an RLS check on a count, or an edge function), and a "report group" flag. **2026-11-29 (owner decision):** at most 10 new groups per user per 24 hours (`GROUPS_PER_DAY`, counted in the DB, 429 `group_limit`). Invite links stay public. |
| S8 | M | [x] | **No security headers.** `vercel.json` only has the SPA rewrite: no CSP, `frame-ancestors` (clickjacking), `Referrer-Policy`, `X-Content-Type-Options`, or `Permissions-Policy`. The Supabase session lives in localStorage, so any XSS means token theft, and a CSP is the main mitigation. | Add a `headers` block in `vercel.json`. The CSP must allow `'self'`, `*.supabase.co` (connect, img), `ipapi.co` (connect), `fonts.googleapis.com` / `fonts.gstatic.com` (or self-host the font, P7), and Vercel Analytics (`/_vercel/insights`, `va.vercel-scripts.com`). Start with `Content-Security-Policy-Report-Only`. |
| S9 | M | [x] | **`npm audit`: 13 vulnerabilities (10 high).** Runtime: `react-router` 7.14.0. Most advisories target SSR or framework mode, which this SPA doesn't use, but the version is behind. Build-time only: `vite` 8.0.4, `postcss`, `nanoid`, `source-map-js`. `ws` comes via `@supabase/realtime-js` and is Node-only, so it isn't in the browser bundle. | Run `npm audit fix` (patch/minor within the same majors), then `npm run build` and a smoke test. Move `@tailwindcss/vite` to devDependencies. |
| S10 | L | [x] | Password strength rules (8+, upper, lower, number, symbol) exist only in the zod schema. | Mirror them in Supabase **Auth → Password requirements** and enable leaked-password protection. Keep zod for UX only. **v2 (2026-10-26):** the API enforces `passwordSchema` on register and reset. |
| S11 | L | [x] | `user_metadata` is writable by the user themselves (`updateUser`). It's fine for profile display, but must never drive authorization, and `avatar_url` can be set to any URL. The phone number is copied into every JWT. | Keep roles/permissions out of `user_metadata`. If profiles ever become visible to others, move them to a `profiles` table with RLS. **v2 (2026-10-26):** there is no `user_metadata`; the profile is the `users` table, editable only through `PATCH /api/users/me` (zod-validated, session user only). |
| S12 | M | [x] | **Third-party code loaded at runtime.** `browser-image-compression` with `useWebWorker: true` downloads its worker code from `cdn.jsdelivr.net` on every avatar upload. That's an unpinned supply-chain dependency, and a CSP would block it. | `useWebWorker: false`. A 512px avatar compresses fast enough on the main thread. |
| S13 | L | [x] | `useUserLocation` ran on every home visit, also when the URL already had filters or a saved search: the visitor's IP went to ipapi.co for nothing. | The lookup is enabled only when its result will be used (no URL filters and nothing saved). |
| S14 | M | [x] | **The server's front door belonged to this project.** `compose.prod.yml` ran the Caddy that owned ports 80/443 for the whole VPS, with the certificates in this project's volume. Another project on the server would have needed a site in UrConnection's Caddyfile (one project's deploy could break the others), or would have had to publish ports of its own (Docker bypasses ufw). | Stage 18: the front door is a separate **edge** stack owned by no project (repo `aelshafey-server`). This stack publishes no ports; its `gateway` joins only `edge-urconnections`, a network shared with the edge alone (one per project, so projects can't reach each other). The gateway trusts the edge's `X-Forwarded-For`, and the API trusts exactly 2 hops (pinned by a test). |
| S15 | M | [x] | **GitHub Actions referenced by movable tags** (`actions/checkout@v5`, `docker/build-push-action@v6`, …). A tag can be moved to other code; `deploy.yml` can push images to GHCR and holds the SSH deploy key, so a hijacked action tag would run with both. | Every action pinned to the commit of the release its tag pointed to (no behaviour change), the version in a comment; checked with `git ls-remote --tags`. Update = replace the hash with a newer release's commit. (2026-12-03 review.) |
| S16 | L | [x] | **Containers ran with Docker's default privileges.** No `security_opt: [no-new-privileges:true]`, no `cap_drop: [ALL]`. A taken-over process could use setuid programs or capabilities it never needs. | Every service in `compose.prod.yml` merges the `x-hardening` block (`<<: *hardening`): no capabilities and no new privileges. Added back only what was shown to be needed: `gateway` + `local-edge` `NET_BIND_SERVICE` (Caddy's binary carries that file capability, and without it the kernel refuses to start it), `postgres` `CHOWN, DAC_OVERRIDE, FOWNER, SETGID, SETUID` (start only: the running server has none). Tested with `npm run prod:up` (`security/container-hardening`, notes below). |
| S17 | L | [~] | **`recovery-codes.txt` lives in the project folder.** Ignored by git, but it was part of the Docker build context of every local `npm run prod:up` (the Dockerfiles copy only named folders, so it never reached an image; CI builds from a clean checkout without it). | `.dockerignore` now excludes it (a future `COPY . .` can't bake it in). **Owner:** move account recovery codes into a password manager, out of any project folder. |

## D — Duplication / missing abstractions

| ID | Status | What is duplicated | Proposed abstraction |
|---|---|---|---|
| D1 | [x] | The spinner (`w-12 h-12 border-[3px] border-[#0071e3]/20 border-t-[#0071e3] rounded-full animate-spin`) appears ~8 times. | `components/ui/Spinner.jsx` (size prop) + `FullPageLoader`. |
| D2 | [x] | The back button with chevron SVG ("Return to Explore", "Back to Explore", "Cancel and Return") appears 3 times. | `components/ui/BackLink.jsx`. |
| D3 | [x] | Input/select/textarea class strings, about 20 copies across AuthPage, CreateGroupForm, and ProfilePage, plus label classes and error `<p>`s. | `components/ui/form/{TextField,SelectField,TextAreaField,FieldLabel,FieldError}.jsx` that work with `register`. |
| D4 | [x] | The country→city linked selects (CreateGroupForm, ProfilePage, FilterBar) and the "reset city when country changes" logic. | `LocationSelects` component + `getCitiesFor(country)` helper. |
| D5 | [x] | `TOPICS` is defined in both `CreateGroupForm` and `FilterBar` (with "All"). | `lib/topics.js` exporting `TOPICS`. FilterBar prepends "All". |
| D6 | [x] | Avatar/initials logic exists in both `MainLayout` and `ProfileAvatar`. `user?.user_metadata?.x` is repeated everywhere. | `components/ui/Avatar.jsx` + `lib/user.js` `getProfile(user)` → `{displayName, initials, avatarUrl, phone, country, city}`. |
| D7 | [x] | Query keys are string literals scattered across hooks. | `features/groups/api/queryKeys.js` (`groupKeys.all`, `.list(filters)`, `.byUser(id)`, `.detail(id)`) and `authKeys.session`. |
| D8 | [x] | Platform badges (`React.createElement(platformInfo.icon …)`) appear in both GroupCard and GroupDetail. | `PlatformBadge` component (`const Icon = info.icon; <Icon/>`). |
| D9 | [x] | The sign-out handler is duplicated in MainLayout and ProfilePage. | `useSignOut()` mutation hook: signs out, clears the cache, navigates. |
| D10 | [x] | Primary CTA pill (`bg-[#0071e3] text-white rounded-full font-bold hover:brightness-110 active:scale-95 …`) appears 6+ times. | `components/ui/Button.jsx` with `variant` (primary / dark / ghost / danger) and `size`. |
| D11 | [x] | Hard-coded palette hex values everywhere. | Tailwind v4 `@theme` tokens in `index.css` (`--color-accent`, `--color-surface`, `--color-surface-dark`, …). |
| D12 | [x] | The page hero headline pattern ("Your **Profile.**", "Launch your **Community.**", "Find your **Connections.**"). | `PageHero` component (`title`, `accent`, `subtitle`). |
| D13 | [x] | `[city, country].filter(Boolean).join(", ")` (3×) and the owner check `user.id === group.user_id` (3×). | `formatLocation(place)` and `isOwner(user, group)` helpers (Stage 11). |
| D14 | [x] | Hand-written SVG paths (chevron, pencil, arrow, ✕, map pin) ~12×, although `react-icons` is already a dependency. | Use icons from `react-icons` (Stage 11). |
| D15 | [x] | `useCreateGroup` / `useUpdateGroup` had identical `onSuccess` (cache detail + invalidate lists). | `hooks/groupCache.ts` → `storeSavedGroup()`. |
| D16 | [x] | `Omit<GroupListParams, "cursor" \| "limit">` written 3×; `isTopic` defined in a web hook while `isCountry`/`isPlatformKey` live in shared. | Shared `GroupFilters` type and `isTopic()`. |
| D17 | [x] | API rate-limiter setup (headers, IP key, JSON 429) copied in auth, Google and users routes. | `api/src/lib/rateLimit.ts`: `limitRequests({ limit, windowMs, key })`, `byIp` / `byUser` / `byEmail`. |
| D18 | [x] | `req.user!` 9× and the "account deleted meanwhile → 401" error 4× in API routes. | `signedInUser(req)` (typed, throws 401) and `unauthenticated()` in `session.middleware.ts`. |

## R — Violations of `.agents/rules`

| ID | Status | Rule | Current state |
|---|---|---|---|
| R1 | [x] | No direct supabase calls outside services/api | `useUser` now goes through `auth.service`. `useGroup.js` still calls `supabase` directly. |
| R2 | [x] | Select only needed columns | `groupsApi.getGroups`, `getUserGroups`, and `useGroup` use `select('*')`. |
| R3 | [x] | Loaders + `ensureQueryData` | Auth loaders now use `ensureQueryData` (B9). There's still no data prefetch for `/groups/:id`. |
| R4 | [x] | `errorElement` on routes | None. There's also no 404 route. |
| R5 | [x] | Lazy loading / code-splitting | None. `countries.js` (large) and every page ship in the main chunk. |
| R6 | [x] | Supabase TS types | The project is JS. The rules mention `auth.service.ts` / `createClient<Database>`. Decide: migrate to TS, or use JSDoc + generated types. **v2 (2026-10-26):** the whole repo is TypeScript (Stage 11); DB types are hand-written in `api/src/db/types.ts`. |
| R7 | [ ] | Theme toggle (style guide §5) | Only system preference, no manual override. |
| R8 | [ ] | Social proof, member count on cards (style guide §5–6) | Not implemented. There's no members concept in the data model. |

## O — Over-engineering / simplification

Code that is more complex than the problem needs. Simplifying these removes whole classes of bugs (B13, B22, B23, B29 all come from O1/O4).

| ID | Status | Where | What's over-built | Simpler version |
|---|---|---|---|---|
| O1 | [x] | `GroupList.jsx` + `useFilterCache.js` + `useUserLocation` | Filter state has **three sources of truth**: URL params, a sessionStorage cache with a 60-second TTL, and an async geo preset. Two `useEffect`s, a `hasInitialized` ref, two `eslint-disable`s, and a cache write on every change tie them together. | Keep the **URL as the only source of truth**. One `useGroupFilters()` hook: `filters = parse(searchParams)`, and `setFilter(key, value)`. To keep filters when the user clicks the logo, store the last search string in sessionStorage (no TTL) and have the nav/logo `Link` go to `/` + that string. Apply the geo preset only when there's no URL search **and** no stored search. |
| O2 | [x] | `useUserLocation.js` | Double caching: localStorage **plus** React Query with `staleTime: Infinity`, `refetchOnMount: false`, and `refetchOnWindowFocus: false`. With `staleTime: Infinity` the last two flags do nothing. | Keep React Query and use `staleTime: Infinity, retry: 1` only. Keep localStorage as the cross-visit cache, and give it a TTL (S3). |
| O3 | [x] | `AuthPage.jsx` | One form and one schema serve two modes. An `isLogin` boolean lives **both** in React state and inside the form values, and a `superRefine` if/else chain branches on it. The page is 340+ lines. | `LoginForm` + `SignupForm`, each with its own small schema (`loginSchema`, and `signupSchema` with `.refine` for the password match). The page only toggles between them. Use zod 4's `z.email()`; `z.string().email` and `z.ZodIssueCode` are deprecated in v4. |
| O4 | [x] | `ProfilePage.jsx` | `populateForm` in a `useCallback`, an effect that populates on edit, and an effect that resets the city using `watch()`. This causes B22 and the L4 warning. | `startEditing = () => { reset(fromUser(user)); setIsEditing(true) }`. Reset the city in the country select's `onChange` (same pattern as CreateGroupForm). Both effects go away. |
| O5 | [x] | small wrappers | `getRedirectUrl()` wraps a single env read. `mutationFn: (x) => updateProfile(x)` and `({userId, file}) => uploadAvatar(userId, file)` are pass-through arrows. The `image/` type check is duplicated in `ProfileAvatar` and `compressImage`. | Use `const REDIRECT_URL = import.meta.env…` and `mutationFn: updateProfile`. Do validation in one place. |
| O6 | [x] | `storage.service.js` | The extension varies with the uploaded file name, so both upload and remove need a `list()` + filter + `remove()` round-trip (3–4 network calls). | Always convert to WebP and save to the fixed path `<uid>/avatar.webp` with `upsert: true`. Upload is then 1 call and remove is 1 call. This also fixes S5's extension issue and makes the README's WebP claim true. |
| O7 | [x] | `lib/countries.js` | 118 `.sort()` calls at module load, and the data is re-sorted again for `COUNTRY_LIST`. | Store the data pre-sorted (a one-off script), or as JSON. No runtime work. |
| O8 | [x] | `FilterBar.jsx` props | Ten props (5 values + 5 callbacks), plus a local `search` copy synced by an effect (L3). | `<FilterBar filters={filters} onChange={setFilter} />`. Make the search input uncontrolled with `defaultValue` and `key={filters.query}`. |
| O9 | [x] | `GroupCard.jsx` | Every card calls `useDeleteGroup()`, creating one mutation observer per card even when `canDelete` is false (always on the home page). | Pass `onDelete` from the parent (ProfilePage owns the mutation), or render a tiny `<DeleteGroupButton id>` only when `canDelete`. |
| O10 | [x] | `GroupCard` / `GroupDetail` | `React.createElement(platformInfo.icon, {...})` plus `import React` just for it. `platforms.js` also has an unused `import React`. | Use `const Icon = platformInfo.icon; <Icon className=… />`, and drop the React imports (D8). |
| O11 | [x] | `web/src/lib/platforms.ts` | An "unknown platform" fallback (`UNKNOWN_PLATFORM`, `UnknownPlatformView`, `getPlatform(string \| null \| undefined)`) left from v1. The DB CHECK and the response schema guarantee a valid key, so it could never run. | `getPlatform(key: PlatformKey)` is a plain lookup; `PlatformBadge` takes a `PlatformKey`. |
| O12 | [x] | `api/src/db/types.ts` | Unused `User` (same name as the shared `User`), `UserUpdate`, `GroupRow` exports. | Removed; only the insert shapes used by seed and tests remain. |
| O13 | [x] | `packages/shared/src/index.ts` | The package's public API exported 9 names nothing imports: `EDITABLE_GROUP_FIELDS` (a list no code read; `updateGroupSchema` picks its fields itself), `PLATFORM_MAP`, `passwordSchema`, `userSchema`, `OAUTH_ERROR_MESSAGES` (used only inside the package) and the types `ProfileInput`, `SignupInput`, `ForgotPasswordInput`, `ResetPasswordInput`. | `index.ts` exports only what web or api import; the unused list and types are deleted. |
| O14 | [x] | `web/src/vite-env.d.ts` | The file only held `/// <reference types="vite/client" />`, which `tsconfig.app.json` already loads (`"types": ["vite/client"]`). | Deleted; the how-to for a future `VITE_*` variable moved into `tsconfig.app.json`. |

## M — Modernization (newer React / React Router / TanStack / TypeScript features)

Found in the 2026-10-13 review: places where the libraries we already use now offer a simpler built-in way.

| ID | Status | Where | Before | Now |
|---|---|---|---|---|
| M1 | [x] | `ScrollToTop.jsx` | Effect calling `window.scrollTo(0, 0)` on every path change. | React Router's `<ScrollRestoration />` in `RootLayout` (also restores the position on Back). File deleted. |
| M2 | [x] | 17 imports | `react-router-dom`, which in v7 only re-exports `react-router`. | Import from `react-router`; one dependency fewer. |
| M3 | [x] | `useGroup`, `useMyGroups` | `enabled: !!id` plus `getGroupById(id!)`. | TanStack Query `skipToken`: no `!`, no separate flag to keep in sync. |
| M4 | [x] | every page | One tab title ("UrConnections") for all pages. | React 19 `<title>` inside each page (`lib/pageTitle.ts`); React hoists it into `<head>`. |
| M5 | [x] | `GroupDetail` ×2, `ProfilePage` | `<button onClick={() => navigate(...)}>` for plain navigation. | `<Link>`: real links (new tab, middle-click, announced as links). |
| M6 | [x] | `App.jsx` | `@vercel/analytics` `<Analytics/>`. | Removed: v2 is self-hosted, the Vercel endpoint doesn't exist there. |
| M7 | [x] | UI kit (Stage 11) | `forwardRef` would be needed for inputs used with react-hook-form's `register`. | React 19 passes `ref` as a normal prop: plain function components. |

## P — Performance (measured)

Production build: **one 766 KB JS chunk (237 KB gzip)**, plus 50 KB CSS (9.4 KB gzip). Every route ships on first load.
Per-package breakdown (gzip), measured with a temporary chunk-split build:

| Package | gzip | Needed on home (`/`)? |
|---|---|---|
| react-dom | 58.7 KB | yes |
| @supabase/* | 47.3 KB | yes |
| react-router | 30.5 KB | yes |
| app code | 13.9 KB | partly |
| **zod** | **15.8 KB** | **no**: only the forms (create, auth, profile) |
| **browser-image-compression** | **19.7 KB** | **no**: only the avatar upload |
| countries data | 13.9 KB | yes (FilterBar), could be deferred |
| @tanstack/react-query | 10.5 KB | yes (devtools are correctly excluded) |
| react-icons (used icons only) | 11.0 KB | yes |
| **react-hook-form + resolvers** | **10.4 KB** | **no** |

| ID | Status | Issue | Fix | Expected gain |
|---|---|---|---|---|
| P1 | [x] | No code splitting (R5). | `React.lazy` (or RR7 `lazy:` route property) for `/create`, `/profile`, `/login`, `/groups/:id`. | About **46 KB gzip (~20%) off the home page** (zod + RHF + image compression). Smaller first parse on mobile. |
| P2 | [x] | `browser-image-compression` is imported statically by `storage.service`. | `const { default: imageCompression } = await import("browser-image-compression")` inside `uploadAvatar`. | 19.7 KB gzip leaves even the profile chunk until someone actually uploads. |
| P3 | [x] | React Query defaults: `staleTime: 0` + `refetchOnWindowFocus: true`. **The entire `groups` table is re-downloaded on every tab focus and every return to `/`.** | Set `staleTime: 60_000` (and `refetchOnWindowFocus: false`) as defaults in `lib/queryClient.js`. Mutations already invalidate. | Removes most redundant Supabase requests. |
| P4 | [x] | `getGroups()` fetches **all rows, all columns**, and filters on the client (R2, B12). This scales linearly with the table, both in payload and in render time. | Short term: explicit column list. Medium term: server-side filters (`.eq` / `.ilike`) + `.range()` pagination, keyed by `groupKeys.list(filters)` with `placeholderData: keepPreviousData`. Add DB indexes on `(country, city)`, `topic`, `platform`. | Constant payload per page instead of the whole table. |
| P5 | [x] | `index.css`: `* { transition-colors duration-300 }` puts a transition on **every element**. That's extra style work on every hover and re-render, and colors visibly "fade in" on first paint. | Delete the global rule. Elements that need it already have `transition-*` classes. | Cheaper style recalc, no flash on load. |
| P6 | [x] | `transition-all` on cards and buttons (GroupCard has `hover:scale-105 transition-all` + shadow change), and `backdrop-blur-2xl` on **two** stacked sticky bars. | Use `transition-transform` / `transition-colors` explicitly, and `blur-md` or a single blurred header. | Smoother scrolling on low-end phones. |
| P7 | [x] | Inter is loaded via a CSS `@import` from Google Fonts. That's a render-blocking chain (CSS → font CSS → font files) and a third-party request (privacy, plus CSP S8). | Self-host it with `@fontsource-variable/inter` (one variable woff2 file, `font-display: swap`), or at minimum `<link rel="preconnect">` + `<link>` in `index.html`. | Faster first text paint, no third-party font request. |
| P8 | [x] | `GroupList` recomputes the filter and lowercases every field on every render (including while the location is being detected). | Pure `filterGroups()` + `useMemo([groups, filters])`. This disappears if P4 moves filtering to the server. | Minor now, matters as the table grows. |
| P9 | [x] | Avatar `<img>`s have no `width`/`height`/`loading`/`decoding` attributes. | Add `width height loading="lazy" decoding="async"`, which matters in the group grids. | No layout shift. |
| P10 | [ ] | Search uses `ILIKE '%text%'` on title and description, which no B-tree index can serve: every search reads the whole table. | A `pg_trgm` GIN index in a new migration, once there are thousands of groups. | Search stays fast as the table grows. |
| P11 | [ ] | `groups_topic_idx` (7 values) and `groups_platform_idx` (22) rarely help a "newest first, 25 rows" query (the planner walks the primary key backwards), but cost work on every write. | Check with `EXPLAIN ANALYZE` on real data; drop them in a migration if unused. | Slightly cheaper writes. |

## A — Accessibility

| ID | Status | Issue | Fix |
|---|---|---|---|
| A1 | [x] | No `<label>` in any form is linked to its input (no `htmlFor`/`id`). Screen readers don't announce field names, and clicking a label doesn't focus the field. | The shared form components (D3) should generate the `id` with `useId()` and wire `htmlFor`, `aria-invalid`, and `aria-describedby` to the error text. |
| A2 | [x] | FilterBar's search input and its 3 selects have no labels at all. The password show/hide buttons have no `aria-label`. | Add `aria-label`s ("Search groups", "Country", "City", "Platform", "Show password"). |
| A3 | [x] | Text at `text-[8px]` / `text-[10px]` on mobile (GroupCard description and location, footer links) is below readable size. | Use a 12px minimum for body text and 11px for uppercase micro-labels. |
| A4 | [x] | Topic pills don't expose the selected state. | Add `aria-pressed={currentTopic === topic}`. |

## L — Lint (`npm run lint`: 0 problems after Phase 0)

| ID | Status | Where | Issue |
|---|---|---|---|
| L1 | [x] | `CreateGroupForm.jsx` | `selectedTitle`, `selectedDescription` unused. |
| L2 | [x] | `GroupCard.jsx` | `date` destructured but unused. |
| L3 | [x] | `FilterBar.jsx` | `setState` inside an effect (`setSearch(currentSearch)`). Use `key={currentSearch}` on the input wrapper, or make it uncontrolled with `defaultValue`. |
| L4 | [x] | `ProfilePage.jsx` (CreateGroupForm done) | React Compiler skips them because of RHF `watch()`. Use `useWatch({ control, name })` instead. |

## H — Hygiene

| ID | Status | Item |
|---|---|---|
| H1 | [x] | Unused deps: `react-country-state-city`, `autoprefixer`, `postcss` (Tailwind v4 Vite plugin doesn't need them). |
| H2 | [x] | Unused assets: `src/assets/hero.png`, `react.svg`, `vite.svg`, `public/icons.svg`. |
| H3 | [x] | `.VSCodeCounter/` is tracked in git. Untrack it and add it to `.gitignore`. |
| H4 | [x] | Folder typo `src/GenealComponents` → `src/app/layouts` (or `src/components/layout`). Done in Stage 11 (`components/layout`). |
| H5 | [x] | `useFilterCache.js` isn't a hook but lives in `hooks/` with a `use` prefix. Rename to `lib/filterCache.js` or `features/groups/utils/filterCache.js`. |
| H6 | [x] | README is inaccurate: says "MERN stack" and "Lucide React", and the WebP claim is false. Rewrite it with setup steps and env vars. README rewritten for v2. |
| H7 | [x] | `.gitignore` has duplicated `.env` lines. |
| H8 | [x] | `.agents/rules/style-guide.md` contains leftover e-commerce/hardware-brand text that contradicts the app's domain. Trim it to what applies. **2026-10-26:** rewritten for UrConnections (same design rules; the e-commerce/hardware text is gone; the theme toggle and social proof stay as "planned", R7/R8). |
| H9 | [~] | No tests. Vitest + React Testing Library would be the natural fit with Vite. The best first targets are the pure utils: `filterGroups`, `findMatchingCountry`, `groupSchema`. **2026-11-29:** those v1 utils are gone. Now: API unit tests (Vitest + Supertest, `npm test`), DB tests against Postgres (`npm run test:db`, also in CI), web tests for the translations, `apiClient` and (2026-11-30) the location storage helpers `locationConsent` / `savedSearch`. Still missing: React component tests (React Testing Library). |
| H10 | [x] | `useUserLocation.js` has a redundant alias `'Czechia': 'Czechia'` and misplaced comments on `refetchOnMount`/`retry`. |
| H11 | [x] | Comments describing a future that already happened: "(later) the API", "Stage 4 wraps this pool", "rate limiting later", "comes in Stage 14", "verification emails arrive in Stage 8", "Avatars move to the API in Stage 10", garage.toml "for DEVELOPMENT" (production mounts it too), the seed's "60 groups" (it makes 200). Rewritten to describe the code as it is. |
| H12 | [x] | `docs/REFACTOR_ROADMAP.md` (superseded by MASTER_PLAN.md since Stage 0) and links to the deleted `docs/SUPABASE.md`. | The roadmap is deleted; both files stay readable in the `v1-supabase` tag, and the links point there. `.gitignore` lost the Vite-template entries this repo never produces (yarn/pnpm/lerna logs, `dist-ssr`, `.env.production`). |

### Notes on partly-done items (bug-fix pass, after `86180e9`)
- **B4**: Delete now shows only with `canDelete` (passed by ProfilePage only). It still uses `window.confirm`; replace it with a `ConfirmDialog` in Phase 2.
- **B13**: The `prev` mutation is fixed. Extracting `useGroupFilters()` is still open (Phase 3).
- **B19**: Field resets moved to `onChange`, and validation messages are now shown. Still open: make `date`/`user_id` DB defaults (needs a Supabase change).
- **B7/B8/B9**: There's now a single `useAuthListener()` in `RootLayout`. Loaders use `queryClient.ensureQueryData(sessionQueryOptions)` (`src/lib/queryClient.js`), and AuthPage primes `['session']` after password login.

### Notes on Phase 0 (quick wins + remaining bugs)
- **B22/O4/L4**: The form is populated only in the `startEditing` click handler. The city resets in the country select's `onChange`. Both effects and the `useCallback` are gone.
- **B27**: The toast state is the timestamp of the last save. An effect owns the 3s timer, so it restarts on every save and is cleared on unmount. A ref-based timer was rejected because the React Compiler lint (`react-hooks/refs`) flags refs reached via `handleSubmit(...)`.
- **B23**: The filter cache restore is skipped when the URL already has params. The full O1 rewrite is still Phase 4.
- **B28**: `useAuthListener` removes `['groups','user']` queries on `SIGNED_OUT`.
- **S9**: `npm audit fix` brought react-router to 7.18.4, vite to 8.3.4, and tailwind to 4.3.3, with 0 vulnerabilities. `@tailwindcss/vite` moved to devDependencies.
- **O5**: The image-type check now lives only in `storage.service` (`compressImage` throws), and ProfileAvatar shows the error. `getRedirectUrl()` became a constant. Mutation hooks pass the service functions directly (except `uploadAvatar`, which takes two args).
- **O2 (partial)**: The redundant `refetchOnMount`/`refetchOnWindowFocus`/`retry` options were removed (`fetchLocation` never throws). Still open: a TTL on the localStorage entry (with S3).
- **P5 side effect**: Hover color changes on elements that had no `transition-*` class of their own now switch instantly instead of fading over 300ms. Add `transition-colors` where the fade is wanted.

### Notes on Phase 1 (security). Runbook: [SUPABASE.md](https://github.com/Abdelrahman-Elshafey/UrConnection/blob/v1-supabase/docs/SUPABASE.md) (in the `v1-supabase` tag)
- **S1**: Checked without printing values. The old commits only ever held the Supabase URL, the publishable key, and the redirect URL, all public by design. No rotation needed.
- **S2/S6 `[~]`**: `supabase/migrations/20261008000100_groups_rls_and_checks.sql` is written: RLS (public read, owner-only writes), `user_id`/`date` defaults, and `NOT VALID` CHECK constraints. **Pending: the owner runs it.** Then validate the constraints, and drop `date`/`user_id` from the client insert (finishes B19).
- **S5 `[~]`**: Client side done. The picker and the service accept only JPEG/PNG/WebP, and the extension comes from the MIME type, not the file name. Bucket MIME/size limits and owner-folder storage policies are in `20261008000200_avatar_bucket_hardening.sql`, **pending run**. The fixed-path WebP simplification (O6) is still Phase 2.
- **S7 `[—]`**: Owner decision: invite links stay public, and there are no creation limits for now. (2026-11-29: a limit of 10 new groups per user per day was added.)
- **S3**: Owner decision: keep IP geolocation, with a 7-day TTL on the cached location (old entries without a timestamp count as expired). (2026-11-29: owner decision to ask the visitor before detecting.)
- **S8 `[~]`**: `vercel.json` enforces X-Frame-Options, nosniff, Referrer-Policy, and Permissions-Policy. The CSP ships **Report-Only**. Switch it to enforcing after a clean production check (SUPABASE.md §6).
- **S10 `[~]`**: Dashboard checklist in SUPABASE.md §5. **Pending: the owner applies it.**

### Notes on Stage 2 (typed data layer, see MASTER_PLAN.md)
- **R1/R2**: `useGroup` now goes through `groupsApi.getGroupById`. Every query selects an explicit column list (`GROUP_COLUMNS`).
- **D7**: `features/groups/api/queryKeys.ts` (`groupKeys.all / list / byUser / byUserRoot / detail`). The detail key moved under `['groups', …]`.
- **O7**: Countries are stored pre-sorted (since Stage 12 split into `countryNames.ts` + `cities.ts`), with `getCities()` / `isCountry()` helpers.
- **H5**: `hooks/useFilterCache.js` became `features/groups/utils/filterCache.ts`.
- **O3 `[~]`**: Separate shared `loginSchema` / `signupSchema` (AuthPage picks one per submit via `authResolver`). Splitting AuthPage into LoginForm/SignupForm components is Stage 11.
- New: shared schemas tightened validation (`topic`/`platform` are enums, `meeting_link` must be http(s), title/description trimmed), matching the DB CHECK constraints.

### Notes on Stage 3 (Docker + API skeleton)
- **H9 `[~]`**: Vitest + Supertest are set up for the API (6 tests), and `npm test` runs every workspace's tests. CI runs them on every push and PR. There are no web tests yet.
- **Bundle**: 244 KB gzip (was 236.7). Adding the API made npm move every workspace to zod 4.6.5, one shared copy. Stage 12's route splitting removes zod from the home page.

### Notes on Stage 4 (v2 database schema)
- **S6 (v2)**: The v2 schema enforces the group rules in Postgres from day one (lengths, topic/platform lists, http(s)-only links, non-empty location). DB tests prove each CHECK rejects bad data, and that the shared lists match the DB lists.
- **S2 (v2)**: The schema is versioned in `api/src/db/migrations/`. Ownership rules (who may change which row) move into the API in Stages 6–7 instead of RLS.
- **Tooling**: `kysely-codegen` was dropped (it pulls in vulnerable `braces`/`micromatch`). Types are hand-written and covered by the DB tests. `npm audit`: 0 vulnerabilities.

### Notes on Stage 5 (groups read API)
- **O1 / B13 / B29**: `useGroupFilters` makes the URL the single source of truth. The 60s filter cache is replaced by a saved-search bookmark, where `""` means "cleared", so the location preset doesn't return.
- **P4 / P8**: Filtering, search and pagination run in Postgres (indexes from migration 0001). The client no longer downloads the whole table or filters it on every render.
- **Security**: Search input is passed as a SQL parameter, with LIKE wildcards escaped. Every query param is zod-validated (400 with details). Malformed ids → 404 (never a 500 from a failed uuid cast). The API selects explicit columns only.

### Notes on Stage 6 (own authentication)
- **D9**: One `useSignOut()` mutation (logout → clear the user cache → go home) is used by MainLayout and ProfilePage.
- **S10 (v2)**: The password policy is enforced by the API with the same `passwordSchema` the form uses, so it can't be bypassed.
- **S8 (v2)**: The API adds CSRF protection itself (Origin check + SameSite cookie). helmet sets the API's security headers.
- **Bug caught by a test**: `register` spread the whole validated body, including the plain-text `password`, into the users insert (TypeScript doesn't flag extra fields in spread objects). Postgres rejected it only because no `password` column exists. Fixed by taking `password` out explicitly; tests check that the stored hash never contains the password.
- **Known trade-off**: Register answers 409 `email_taken`, revealing that an account exists. Stage 8 (email verification) can change this to a uniform "check your email" response.

### Notes on Stage 7 (group writes + ownership)
- **B4**: Edit/Delete only render for the owner (`user.id === group.user_id`, checked by the card and the detail page). The API enforces ownership in SQL and answers 404 to everyone else. Still open: `window.confirm` → ConfirmDialog (Stage 11).
- **B19 (v2)**: The client no longer sends `user_id` or `date`. The owner comes from the session, and `created_at`/`id` are database defaults.
- **Rule (owner decision)**: After creation only title, description, topic, country and city can change. `meeting_link` and `platform` are fixed: `updateGroupSchema` is strict (400 if sent), `updateOwned` can't write those columns, and the edit form shows them read-only.
- **IDOR protection**: Writes use `WHERE id = $1 AND user_id = $me`, and a non-owner gets 404 (never 403), so group ids can't be probed. Tested with two real users.

### Notes on Stage 8 (email verification + password reset)
- **Account enumeration**: Forgot-password responds identically, and *before* doing any work, so neither text nor timing reveals whether an email exists. Login already did the same. Register keeps its 409 `email_taken` as a deliberate UX trade-off.
- **One-time links**: Tokens are stored hashed, expire (24 h / 1 h), are purpose-bound (a verify link can't reset a password), and are consumed atomically. A new link cancels older ones.
- **Reset hygiene**: A password reset ends every session of the account.
- **Link scanners**: The verify page needs a click (POST) rather than verifying on page load, so mail security scanners can't use the token up.
- **Production TODO (Stage 14)**: Set `SMTP_URL` / `MAIL_FROM` to a real provider and add SPF/DKIM for the domain. **Done in Stage 14**: Resend over SMTPS, DKIM + SPF + DMARC on `aelshafey.com`.

### Notes on Stage 9 (Google sign-in)
- **Own OAuth flow**: The Supabase redirect (`VITE_AUTH_REDIRECT_URL`) is gone. The API runs the authorization-code flow with `state` (login CSRF) and PKCE (stolen codes are useless) via `arctic`, and only the API holds the client secret.
- **ID token trust**: It comes straight from Google's token endpoint over TLS, so the signature isn't re-checked (allowed by OIDC Core §3.1.3.7). `aud` must equal our client id, `iss` must be Google, and `email_verified` must be true.
- **Account linking**: Lookup is by Google `sub`, never by email alone. A verified local account with the same email is linked. An *unverified* one is treated as a possible pre-hijack: its password is removed and its sessions ended, and Google's proof of ownership wins. Tested in `google.db.test.ts`.
- **Production TODO (Stage 14/16)**: Add `https://<domain>/api/auth/google/callback` as an authorized redirect URI in the Google Cloud console, and publish the OAuth consent screen.

### Notes on Stage 10 (avatars on our API + Garage)
- **S5 (closed)**: The API decides what an image is by decoding it (sharp). Only JPEG, PNG and WebP are allowed, so SVG is rejected even though sharp can read it. The upload is re-encoded to a 512×512 WebP, so the stored bytes are always ours (no polyglots, no EXIF/GPS). The input is capped at 5 MB (multer) and 50 M pixels (decompression bombs). Tested with an SVG and an HTML page renamed to `.png`.
- **O6 (closed)**: Always WebP, one object per upload (`avatars/<uid>/<uuid>.webp`). Replace = put new, swap the key in one locked transaction, delete old. Remove = 1 call.
- **P2 (closed)**: `browser-image-compression` is gone (the server converts). The `@supabase/supabase-js` client and `web/.env` variables went too, since nothing in the web app uses them now. Home bundle: **248 → 180 KB gzip**, already under Stage 12's 190 KB target.
- **Storage choice**: MinIO's community repo was archived in April 2026 and no longer publishes images. Garage (free, AGPL, self-hosted) was chosen for the S3 API. It runs behind a `Storage` interface, so plain files or a hosted S3 (R2/B2) would be one new implementation.
- **Production TODO (Stage 13/14)**: Generate a real Garage `rpc_secret` and access key (never the dev values), and add a Caddy route `/media/*` → Garage `:3902` with `Host: <bucket>.web.<root_domain>`. Include the Garage volume in backups. **Stage 13/14**: secrets and the `/media` route are done. **Stage 16**: the avatars are mirrored to R2 by the `offsite` service.

### Notes on the 2026-10-13 review (start of Stage 11)
- **Verdict**: The API and shared package are lean. Its interfaces (`Storage`, `Mailer`, `GoogleOAuth`) each exist so tests run without real services, so none were cut. Nearly all the repetition is in the React components (D1–D14), which is what the Stage 11 UI kit is for.
- **Done before the UI kit**: M1–M6, O8 (FilterBar takes `filters` / `onChange` / `onSearch` instead of 10 props), D15–D18. Home bundle 179.6 → 179.3 KB gzip.
- **Stage 11 then closed**: D1–D4, D6, D8, D10–D14, M7, O3, O9, B4, B30, A1–A4 (see the Stage 11 notes).

### Notes on Stage 11 (TypeScript frontend + UI kit)
- **All TypeScript**: Every `.jsx` file is now `.tsx`, `allowJs` is off, and there's no `any`. `GenealComponents/` became `components/layout/` (Navbar and Footer split out of MainLayout).
- **UI kit** (`web/src/components/ui`): Button/ButtonLink (D10), Spinner/PageSpinner (D1), BackLink (D2), Field components (D3, A1), CountryCityFields via `useFormContext` (D4), Avatar (D6), PlatformBadge (D8), PageHero (D12), Notice, NotFound, ConfirmDialog on the native `<dialog>` and a Toast system (B4: no more `alert`/`confirm`). Icons come from `react-icons` (D14). `lib/format.ts` holds the shared helpers (D13). Colors are `@theme` tokens (D11).
- **React 19**: `ref` is a plain prop, so the fields take react-hook-form's `register` ref without `forwardRef` (M7). `use(Context)` in `useToast`. `<title>` per page.
- **O3**: `AuthPage` (one form, two schemas, a hidden `isLogin` field, manual loading state) became `LoginPage` + `SignupPage` on `/login` and `/signup`, using `useLogin` / `useRegister` mutations like every other form.
- **O9**: Cards take `onDelete`. The page owns one `DeleteGroupDialog` (confirm + mutation + toast).
- **Create vs edit**: These are separate forms now (each `useForm` typed from its own schema), sharing `GroupFormFields` + `GroupFormFrame`. The old shared component needed a mode switch across two schemas. `formResolver` types the create form's empty selects (`""`) without loosening the schema.
- **Found while testing in a real browser** (headless Chrome over the DevTools protocol): unknown groups showed a spinner for seconds, because TanStack Query retried the 404 three times. `queryClient` now never retries 4xx. React Router also warned about a missing `HydrateFallback`; the root route now has `hydrateFallbackElement`.
- **Small visual changes** from consolidating: auth pages use the shared left-aligned layout; buttons, inputs and spinners share one size scale; footer and card text is at least 12px (A3).
- **Not done**: A mobile nav menu. On small screens the navbar shows the avatar (→ profile, which has Sign Out) and Create Group, and the footer has every account link. **Done 2026-11-17**, see "Notes on the mobile menu" below.

### Notes on Stage 12 (frontend performance)
- **P1/R5 code splitting**: every page except the home page is an RR7 `lazy` route (its own chunk, 0.3–2.7 KB gzip each). Home now loads `index` + one shared vendor chunk = **166.3 KB gzip** (was 179.0; target ≤ 190). The audit's 46 KB estimate assumed zod would leave the home page, but `apiClient` validates every response with zod, so it stays (23.9 KB). What left: react-hook-form + resolvers (≈ 10.6 KB) and all non-home pages. Per-package gzip on home, measured with a temporary one-chunk-per-package build: react-dom 59.4 · react-router 31.9 · zod 23.9 · countries 13.7 · react-icons 11.1 · TanStack Query 10.8 · app ≈ 14.
- **R4 errors**: `RouteError` as `errorElement` on the root route (full page) and on a pathless route inside `MainLayout` (navbar stays). A lazy chunk that fails to download (a deploy while the tab was open) shows "A new version is available" with a Reload button (`isChunkLoadError`).
- **R3 prefetch**: `/groups/:groupId` has a loader that starts `GET /api/groups/:id` in parallel with the GroupDetail chunk (`groupDetailQuery` shared with `useGroup`).
- **P7**: Inter is self-hosted with `@fontsource-variable/inter` (one variable woff2 per alphabet, `unicode-range`, `font-display: swap`). No request to Google any more. This was the biggest single win.
- **P6**: `transition-all` → `transition` (colors, opacity, shadow, transform; no layout properties) everywhere; both sticky bars `backdrop-blur-2xl` → `backdrop-blur-md` with 80% instead of 70% background.
- **P9**: avatar `<img>` has `width`/`height`, `loading="lazy"`, `decoding="async"`.
- **Also**: a thin page-loading bar (`useNavigation`, shown after 150 ms), because a lazy page keeps the old page on screen while its chunk downloads.
- **Lighthouse (mobile, production build via `vite preview` + local API, 3 runs each)**: home 81–88 → **96** (FCP 2.9 → 2.1 s, LCP 3.2–3.8 → 2.3 s, CLS 0.002, TBT ≤ 20 ms); group detail 89 → **95** (FCP 2.9 → 2.2 s, LCP 3.0 → 2.4–2.5 s).
- **Checked in headless Chrome**: home, detail via card click (loads only its chunk), /login, /signup, /profile redirect when signed out, sign-in then profile / create / edit, unknown URL and unknown group → Not Found, a 404 on the CreateGroupPage chunk → "new version" page with the navbar still shown. No console errors. Remaining third-party request: ipapi.co (location).
- **City lists on demand** (follow-up in the same stage): `packages/shared` now has `countryNames.ts` (the 118 names, in `index.ts`) and `cities.ts` (all city lists, its own entry `@urconnections/shared/cities`, *not* re-exported from `index.ts`, because a static import anywhere would pull it back into the main bundle). The web loads it with `import()` through `useCities` (`lib/cities.ts`) only once a country is set; while it loads, a select offers just its current city, so deep links and the edit form never show a blank city. Location detection imports it only when ipapi returned a country. Home JS: **166.3 → 151.3 KB gzip**; the cities chunk is 13.8 KB. Lighthouse home is unchanged (96, LCP 2.4 s): a first visit still fetches the chunk in the background after location detection, but it's off the critical path.
- **Not done / option for later**: zod/mini or skipping response validation (−≈ 20 KB). Not needed for the target.

### Notes on Stage 13 (production Docker images)
- **S8 done for v2**: the CSP is now **enforced** by Caddy (v1's was Report-Only), with nosniff, X-Frame-Options, Referrer-Policy and Permissions-Policy, and no Supabase/Vercel/Google Fonts sources any more. `img-src` and `script-src` are `'self'` only. HSTS waits for Stage 14 (real domain): **done**, see Stage 14 notes.
- **Found by the enforced CSP**: zod 4 probes `new Function` to speed up validation; the browser reported each probe as a violation. Fix: `packages/shared/src/zod.ts` sets `jitless` (browser only) and every shared schema imports `z` from it (ESLint `no-restricted-imports`). Setting it in `web/src/main.tsx` didn't work: the schemas live in the shared vendor chunk, which runs before main's own code.
- **API build**: esbuild bundle (`api/build.js`), because plain Node can't run our TS (extension-less imports, parameter properties, TS-source shared package). Native deps (argon2, sharp) stay external and are installed in the image; both were checked inside the container.
- **Found while testing**: the first backup ran before `migrate` had created the tables (backup waited only for Postgres). `backup` now waits for `migrate`; a restore into a scratch database matched the live data (users, groups, migrations).
- **Docker health checks** call `/api/health` every 10 s; those requests are no longer logged (pino-http `autoLogging.ignore`).
- **Checked end to end on `https://localhost`** in headless Chrome: sign-up → verification email (prod API → dev Mailpit) → verify → create a group → avatar upload served from `/media` → lazy detail page. `__Host-sid` cookie Secure/HttpOnly/Lax, HTTP → HTTPS redirect, missing asset → 404, CSRF still rejects writes without Origin, errors without details. No console errors, no CSP violations.

### Notes on Stage 14 (VPS, staging, off-site backups)
- **S8 completed**: `Strict-Transport-Security: max-age=31536000` from Caddy, for every host except `localhost` (it would force HTTPS on the dev server). No `includeSubDomains`/`preload`, so other projects under `aelshafey.com` stay free. helmet's own HSTS is off (`app.ts`): API responses carried two differing headers. A test checks the API sends none.
- **Backups off-site**: the `offsite` service copies every dump to a Cloudflare R2 bucket (another company than the VPS host) with a key limited to that bucket; restore from the R2 copy into a scratch database matched the live data. **Open**: the key can delete objects (R2 bucket lock would stop a server intruder wiping them), and avatars (Garage volume) are not backed up (**done in Stage 16**: mirrored to R2 by the same service).
- **Email**: Resend (SMTPS, send-only key), DKIM + SPF + DMARC (`p=none`). **Monitoring**: UptimeRobot on `/api/health` (checks the DB too).
- **Found**: single-file bind mounts (Caddyfile, backup scripts) keep the old file after `git pull`; `dc restart <service>` is needed (documented in SERVER_SETUP.md §8).

### Notes on the 2026-10-26 review (after Stage 15)
- **Scope**: every file in `api/`, `web/`, `packages/shared/`, plus Docker, Caddy, CI and deploy. The security-critical code (sessions, OAuth, ownership, uploads, CSRF) held up; fixes were B31–B37, S13, O11, O12.
- **Stale statuses closed**: S2, S4, S6, S10, S11 (Supabase items, superseded by the v2 API + DB CHECKs), R6, H4, H6.
- **Still open**: H9 (the web and shared packages have no tests yet), P10/P11 (for when there is real traffic), no mobile nav menu (done 2026-11-17).
- **Tests added**: a too-long link, an unknown country and a city outside its country are refused with 400 (group create, group PATCH, register, profile PATCH); Google sign-in returns to `next` and never to another site; `safeNextPath` unit tests. API: 74 unit + 122 DB tests.
- Home bundle unchanged (146 KB gzip measured with `gzip -9`).

### Notes on the 2026-10-27 review (after the Stage 16 launch)
- **Scope**: every source file in `api/`, `web/`, `packages/shared/`, plus Docker, Caddy, CI/CD, scripts and every doc. No security problem found; the paths checked on 2026-10-26 (sessions, OAuth, ownership, uploads, CSRF, open redirects) are unchanged.
- **Fixed**: B38 (dialog closed on a click inside it), B39 (saved search cleared in one place, also when sign-out fails offline), B40, O13 (shared exports), O14 and H12 (unneeded files), H11 (stale comments).
- **Looked at and kept**: the interfaces that exist for tests (`Storage`, `Mailer`, `GoogleOAuth`, the repositories), `formResolver`, `useSetUser` next to `switchUser` (same user vs another user), the three toast files (React fast refresh). Each pays for itself.
- **Still open**: H9 (no web or shared tests), P10/P11 (for when there is real traffic), R7 (theme toggle), R8 (social proof), no mobile nav menu (done 2026-11-17), scheduled base-image rebuilds (MASTER_PLAN §5).
- Home bundle unchanged: index 78.0 + vendor 71.2 = 149.2 KB (`gzip -9`, i.e. 145.7 KiB; the "146" of the previous review was KiB).

### Notes on the mobile menu (2026-11-17)
- **What**: below `sm` (640px) the navbar shows the logo, Create Group and a ☰ button. ☰ opens `MobileMenu`, a panel that slides in from the right with the profile card (signed in), All Groups, Create Group, Sign In + Register (signed out), the language switch and Sign Out. From `sm` up the navbar is unchanged and the menu can't be opened. Closes the B3 follow-up.
- **How**: a native `<dialog>` opened with `showModal()`, like `ConfirmDialog`: focus moves in and stays, Escape closes, the page behind is inert, it is drawn above the sticky navbar, and focus returns to ☰. It also closes on a backdrop tap, a link tap, Sign Out, and when the window grows past `sm` (`matchMedia`). The slide is CSS only (`starting:` + `transition-discrete`), off with `prefers-reduced-motion`. `html:has(dialog[open])` stops the page scrolling behind any open modal dialog (ConfirmDialog too).
- **Language switch** in the menu is `LanguageSelect variant="menu"` (a labelled native select), not the UI kit's `SelectField`: importing `Field.tsx` from the navbar would move it out of its lazy chunk into the home bundle (+0.7 KB gzip).
- **Home bundle**: index 79.6 → 80.5 KB + vendor 76.1 KB gzip (Vite's figure) = 156.6 KB, under the 190 KB target.
- **Checked in headless Chrome** at 390px, signed in and out, light and dark: open / Escape / backdrop / ✕ / link / Sign Out / language switch / resize to desktop all close or work, focus returns to ☰, no console errors; no horizontal scroll at 360px in German and French.

### Notes on the 2026-11-30 review (location per person, new logo; `feat/location-expiry-logo`)
- **Scope**: every file the branch changes: the location flow (`useGroupFilters`, `useUserLocation`, `utils/locationConsent.ts`, `utils/savedSearch.ts`, `switchUser`, `LocationPrompt`), the scroll reveal (`lib/motion.ts`), the logo (`ui/Logo.tsx`, `public/*.svg`) and the docs.
- **Fixed**: B41–B44. In the review itself: the detected location of a previous person stayed in localStorage until the new one answered (now deleted as soon as there is no valid answer); the "add the location to the URL" code existed twice (`withLocation`); a misplaced doc comment in `useUserLocation`.
- **Checked in headless Chrome** (a script driving Chrome through the DevTools protocol, ipapi.co faked): guest → navbar Sign In → account, sign-out on a filtered page, Google-style sign-in, 7 h later, shared link in a new tab, question kept while filtering, yes after filtering, own country kept, cleanup after a Google-style sign-in. 19 cases, all pass.
- **Open, small**:
  - The question no longer says the location comes from the IP address via ipapi.co (S3). Name the service in a privacy note or a small "ⓘ" on the card.
  - On phones the bottom bar can cover the last lines of the page (Load more, footer links) until it is answered: add bottom padding to the page while it shows.
  - ~~H9: tests for `savedSearch.ts` and `locationConsent.ts` (now `locationStorage.ts`)~~ done: 19 unit tests (22 after the storage merge) over a Map-backed storage (`web/src/test/memoryStorage.ts`); checked by breaking the owner check and the 6 h check on purpose, both caught.
- **Maintainability suggestions**: ~~split the location logic out of `useGroupFilters`~~ done: `useLocationAnswer` (the question, the answer, detection) and `useGroupFilters` (what it does to the URL), behaviour unchanged (the 19 browser cases pass). ~~one storage module~~ done: `utils/locationStorage.ts` holds the answer and the cached location (`useUserLocation` no longer touches localStorage); the saved search stays in `savedSearch.ts` (it is the search bookmark, not location data) and shares the owner and 6 h rules. ~~one forget function~~ done: `forgetLocationData(queryClient)`, the only thing `switchUser` imports for it. ~~explicit stale state~~ done: `savedSearch.ts` `lookup()` returns `none | stale | valid`; blocked storage is now "none" instead of "stale". Still open: squash the branch when merging.

### Notes on Stage 18 (the server's front door moves out; `stage-18-edge`)
- **Fixed**: S14. The VPS and `aelshafey.com` are the owner's, not this project's: the Caddy on 80/443 now lives in its own repo (`aelshafey-server`: `compose.yml`, a Caddyfile with an `https_defaults` snippet, one site file per hostname, folder-mounted so `git pull` + `caddy reload` works). This project keeps everything app-specific (routes, CSP and other headers, compression) in its `gateway` on plain HTTP `:80`; HSTS and the HTTP → HTTPS redirect moved to the edge, together with the certificates (copied from the old volume at cutover, not re-issued).
- **Owner decisions**: one Docker network **per project** (`edge-urconnections`), not one shared `edge` network: with several projects on the server, a hacked project must not reach the others, and the gateway's "trust private IPs" then means only the edge (cost: adding a project = one network in the edge's `compose.yml`, joined live with `docker network connect`). `npm run prod:up` runs a `local-edge` stand-in (profile, 127.0.0.1 only), so the local chain matches the server's. The server-wide runbook (domain, SSH, firewall, Docker) moved to the edge repo; `SERVER_SETUP.md` here covers only running the app.
- **Found while planning**: the plan expected the old `caddy` container to stop when the service left `compose.prod.yml`. It doesn't: `docker compose up` leaves it running as an "orphan" (with a warning), still holding 80/443. Used on purpose: the new version deploys with no downtime while the old Caddy keeps serving, and the cutover is one short manual step (stop it, start the edge). Also: the edge adds its own `Server: Caddy` header, so `-Server` has to be at the edge too, not only in the gateway.
- **Found in the pre-push review**: (1) between the release deploy and the switch, a restart of the old `caddy` (crash, reboot, a Docker update) would load the *new* Caddyfile and serve no HTTPS, so that window must stay minutes long (CUTOVER.md says so, and what to do). (2) A release before `edge-urconnections` existed would fail at `up`: `deploy.sh` now creates it if missing, before anything changes. (3) The edge can't start if any network in its `compose.yml` is missing, which would take every site down: recovery and "never prune networks" are in its README. (4) A broken edge config only fails the reload, but the next reboot would load it: the edge repo got a CI check (`caddy validate` + `docker compose config`) to run before every `git pull` on the server. (5) `deploy.sh` ended with a **global** `docker image prune -af --filter until=168h`: on a shared server, every UrConnections deploy deleted other projects' unused images too (their instant rollbacks). Now it removes only older `urconnections-*` images and keeps the current and previous commit's (tested with fake tags: another project's image untouched); server-wide cleanup is the server's job (edge repo README). Another project already on the server reaches the internet through its own Cloudflare Tunnel (no ports, outbound only), so the cutover doesn't touch it; the edge repo documents both ways in.
- **Checked locally** (`npm run prod:up`): health, CSP, no `Server`, `http://` → 308, no published ports except the local edge's on 127.0.0.1, only the edge and gateway on `edge-urconnections`; a sign-up with a forged `X-Forwarded-For: 6.6.6.6` stored the address the local edge saw. The new unit test fails with `trust proxy` 1 (checked by setting it back on purpose).
- **Local note**: `npm test` run from Git Bash on the owner's PC fails to load every test file (`Cannot read properties of undefined (reading 'config')`) on a clean `origin/dev` too; from PowerShell, or with `npm exec vitest`, all tests pass. A local environment quirk, not this change.

### Notes on the 2026-12-03 review (after the Stage 18 cutover; `docs/after-edge-cutover`)
- **Scope**: this repo, the server's repo `aelshafey-server`, and the other projects' docs where they describe the shared server: contradictions between their docs, collisions between projects, unused files and dependencies, and security compared with the practices of another project on the same server.
- **Cutover result** (2026-12-03): see MASTER_PLAN Stage 18; the edge serves the same certificate, the client IP is right, the other project was untouched. Before it, an update + reboot showed every container of both projects coming back by itself.
- **Fixed here**: S15 (actions pinned), S17 partly (`.dockerignore`). **Open**: S16 (container hardening, needs its own test run; done right after, see the next notes), S17 (the owner moves the file).
- **Checked, nothing found**: no unused dependency (`@types/*` are used by TypeScript implicitly, `concurrently` by the scripts), no unimported module or unreferenced public file, every root file has a job. No current-state doc here describes the old setup (MASTER_PLAN's Stage 13–16 rows are history).
- **Between projects** (tracked in aelshafey-server `docs/PROJECTS.md` §5, the only place that names them all): two other projects use the same dev Postgres port (5434) on the owner's PC; one project's server plan predates the edge (its own Caddy site block, backups in this project's job, 1 proxy hop instead of 2); another project's docs still say this project's Caddy owns 80/443. `npm run stop:dev` stops any Node process on 3000/5173/4173, which can be another project's dev server.
- **Noted, no change**: IPv6. Docker publishes the edge on `[::]` too, but there is no AAAA record; a visitor reaching the server over IPv6 would arrive through Docker's userland proxy, so the edge would see a Docker address and those visitors would share one rate-limit counter. Add an AAAA record only together with Docker IPv6 (`"ipv6": true` + `"ip6tables": true`).
- **Noted, no change**: `postgres:18-alpine` and `caddy:2.11-alpine` follow patch/minor releases when pulled again (a rebuilt server may run a newer 18.x). Pinning `postgres:18.x` exactly (as another project on the server does) is an option; it then needs a deliberate bump for security patches.

### Notes on S16 (container hardening; `security/container-hardening`)
- **What changed**: one YAML anchor (`x-hardening`) merged into all 9 services, so a new service is hardened by copying the pattern, and `cap_add` lists stay short and commented per service.
- **Found while testing**: with every capability dropped, `caddy` (gateway and local edge) fails with `exec /usr/bin/caddy: operation not permitted`. The image sets the file capability `cap_net_bind_service=ep` on the binary, and the kernel refuses to run a binary whose file capabilities it can't grant. Adding back `NET_BIND_SERVICE` fixes it, and binding ports below 1024 is all that capability allows.
- **Checked locally** (`npm run prod:up`, every container recreated, all healthy): `docker inspect` shows `CapDrop [ALL]` + `no-new-privileges` on all 9; `/proc/1/status` gives `CapEff 0` and `NoNewPrivs 1` for api, web, backup and postgres (its server runs with none after switching user), and only `NET_BIND_SERVICE` for both Caddys (garage has no shell to look inside). Health, a sign-up, an avatar upload (sharp → Garage) served back through `/media` with 200 `image/webp`, then deleted; `npm run prod:backup` wrote a dump; `offsite` (run once with `--profile offsite`, no R2 keys locally) listed Garage's avatars and `/backups` with `CapEff 0`; a **fresh** `postgres:18-alpine` volume initialised with the same five capabilities. No "denied" / "not permitted" in any log. Test user and avatar removed afterwards.
- **On the server**: nothing to do by hand. The next release's `deploy.sh` recreates every container with the new settings (a few seconds, like any release). If one doesn't come up healthy, the deploy fails and the previous release can be re-run as usual.
