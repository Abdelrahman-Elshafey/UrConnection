# Deploying UrConnections on the server

> **Runbook and learning notes** for running UrConnections on the production server, with the exact commands and *why* each one exists.
> **The server is not UrConnections'.** The OVH VPS (`15.235.241.21`) and the domain `aelshafey.com` belong to the owner and host several independent projects. How the server itself is built (domain, DNS, SSH, firewall, updates, Docker) and its front door (the **edge**: the one Caddy on ports 80/443 that does HTTPS and sends each hostname to its project) live in the server's own repo, **[aelshafey-server](https://github.com/Abdelrahman-Elshafey/aelshafey-server)** (its `docs/SERVER_SETUP.md`). Until Stage 18 (December 2026) this file held all of it, and this project's Caddy was the front door for the whole server. Which projects run there, and the names, ports and buckets each one has taken: that repo's `docs/PROJECTS.md` (this repo names no other project).
> Live at **https://urconnections.aelshafey.com**.

## 0. Where the app sits

```
Visitor opens https://urconnections.aelshafey.com
   ▼ DNS, firewall, the edge (HTTPS, HSTS)                       repo aelshafey-server
   ▼ Docker network edge-urconnections (only the edge and our gateway)
   ▼ gateway (our Caddy, plain HTTP :80): routes + security headers   Caddyfile
        ├─ /api/*   → api:3000 → postgres
        ├─ /media/* → garage:3902 (avatars)
        └─ the rest → web:8080
```

| Piece | Value | Why |
|---|---|---|
| DNS record | `urconnections` → `15.235.241.21` (Cloudflare, grey cloud) | Set once in the server's DNS; visitors reach the server directly, so the API sees real client IPs |
| Folder | `~/apps/urconnections` (this repo, detached at the deployed commit) | Each project has its own folder and stack |
| Compose project | `urconnections-prod` (`compose.prod.yml`) | Containers and volumes never mix with other stacks |
| Published ports | **none** | Only the edge publishes ports on the server. Docker bypasses ufw, so a port published here would be open to the internet |
| Edge network | `edge-urconnections`, external, created by hand (`scripts/deploy.sh` also creates it if missing); our gateway joins it as `urconnections-gateway` | Shared only with the edge, so other projects can't reach us (and we can't reach them) |
| Edge site | `caddy/sites/urconnections.caddy` in aelshafey-server | The edge's only knowledge of us: this hostname → `urconnections-gateway:80` |

---

## 1. Deploy the app (first install)

**Before:** the server is set up and its edge runs (aelshafey-server, `docs/SERVER_SETUP.md`); the network exists (`docker network create edge-urconnections`); the edge has the site file above.

**1. Code** (public repo, so no key is needed to clone). Never copy files to the server by hand: a hand-copied `compose.prod.yml` once arrived with Windows line endings (CRLF) and blocked `git switch` ("local changes would be overwritten").
```bash
mkdir -p ~/apps && cd ~/apps
git clone https://github.com/Abdelrahman-Elshafey/UrConnection.git urconnections
cd urconnections
```

**2. `.env.prod`, created on the server.** The secrets are generated *there* with `openssl` (the OS's secure random generator) and never travel over the network. Node isn't installed on the server, so this replaces `npm run prod:env`:
```bash
umask 077   # new files readable by ubuntu only (-rw-------)
perl -pe 's/__RANDOM_HEX_(\d+)__/my $h=`openssl rand -hex $1`; chomp $h; $h/ge' .env.prod.example > .env.prod
sed -i \
  -e 's|^APP_ORIGIN=.*|APP_ORIGIN=https://urconnections.aelshafey.com|' \
  -e 's|^MAIL_FROM=.*|MAIL_FROM=UrConnections <no-reply@aelshafey.com>|' \
  .env.prod
```
Then set the mail provider (§2), the off-site backup bucket (§3) and `IMAGE_PREFIX` (§4). `HTTP_PORT`/`HTTPS_PORT` are only for the local edge on your computer and are ignored here. Never regenerate `.env.prod` on a running server: the database was created with the old password, and the API would be locked out.

**3. Start** the images CI built for the current `main` (nothing is built on the server). From then on every push to `main` deploys by itself (§4). Not `scripts/deploy.sh` the first time: it starts with a backup through the running `backup` container, which doesn't exist yet.
```bash
git checkout --detach origin/main
echo "IMAGE_TAG=$(git rev-parse HEAD)" >> .env.prod      # deploy.sh keeps it current from then on
docker compose -f compose.prod.yml --env-file .env.prod up -d --wait
```
Start order (from `depends_on`): postgres + garage healthy → `migrate` applies the migrations and exits → api + backup start → the gateway starts once web and api are healthy. The edge reaches it as soon as it runs; no certificate step here (the edge has them).

**Check** (from any computer):
```bash
curl https://urconnections.aelshafey.com/api/health      # {"ok":true,"db":"up"}
curl -sI https://urconnections.aelshafey.com/ | grep -iE "content-security|strict-transport"   # CSP from our gateway, HSTS from the edge
```
On the server, `docker ps` shows no published ports for any `urconnections-prod-*` container (only the edge's `0.0.0.0:80`/`443`).

**Day-to-day** (in `~/apps/urconnections`; `dc` is a shorthand for `docker compose -f compose.prod.yml --env-file .env.prod`). It's a shell function, not a program (`apt install dc` would install an unrelated calculator). Define it once, so every SSH session has it:
```bash
echo 'dc() { docker compose -f ~/apps/urconnections/compose.prod.yml --env-file ~/apps/urconnections/.env.prod "$@"; }' >> ~/.bashrc
source ~/.bashrc
```
```bash
dc ps                       # status of every service
dc logs -f api              # follow one service's logs (Ctrl+C to stop)
dc exec backup sh /backup.sh once    # a database backup right now
dc restart gateway                   # after a hand change to the Caddyfile (deploy.sh does it on deploys)
```

> **Trap: single-file mounts keep the old file.** The gateway's `Caddyfile`, `backup.sh` and `offsite.sh` are mounted as single files. `git` replaces a file by writing a new one and renaming it, but a single-file mount stays tied to the old file, so the container keeps the old version (even `caddy reload` reads the old one). `scripts/deploy.sh` restarts each service whose mounted file changed in the deploy. Check what a container really sees: `dc exec gateway cat /etc/caddy/Caddyfile`.

---

## 2. Email — Resend

**Provider: [Resend](https://resend.com/pricing)**, free plan: 3,000 emails/month, **100/day**, 3 domains, SMTP included, logs kept 30 days. When the limit is reached it stops sending (no bill). Chosen (2026-10-19) because the app only sends verification and reset emails (a handful a day), the API's rate limits stop bots from burning the quota, and SMTP means no code change. Backup option if 100/day is ever too little: Brevo (300/day free). SendGrid's free plan ended in May 2025.

**DNS records on `aelshafey.com`** (added in Cloudflare, values copied from Resend → Domains):

| Record | Name | What it does |
|---|---|---|
| TXT (**DKIM**) | `resend._domainkey` | Public key for the signature Resend puts on every email: receivers check the mail really comes from this domain and wasn't changed (same idea as the SSH key) |
| CNAME | `send` → `send.forge.rmta.net` | Points to Resend's records for the bounce address: **SPF** (which servers may send) and **MX** (where bounces go). Resend can change its servers without DNS changes here. |
| TXT (**DMARC**) | `_dmarc` = `v=DMARC1; p=none;` | What receivers do when a mail fails SPF/DKIM (`none` = only report). Added 2026-10-22. |

Mail goes out **from** `no-reply@aelshafey.com`; the technical bounce part uses `send.aelshafey.com`, which keeps the main domain's reputation separate.

**API key**: a key with **sending access only** (if it leaks, it can only send mail). For Resend's SMTP the username is `resend` and the password is the key. It was typed on the server, never shown or sent anywhere else:
```bash
cd ~/apps/urconnections
read -rsp "Resend API key: " KEY; echo      # -s: nothing is shown while typing
sed -i "s|^SMTP_URL=.*|SMTP_URL=smtps://resend:${KEY}@smtp.resend.com:465|" .env.prod; unset KEY
grep -c '^SMTP_URL=smtps://resend:re_' .env.prod   # 1 = OK
```
`smtps://…:465` = TLS from the first byte, so the mail and the key are encrypted on the way. Apply with `dc up -d --wait` (recreates only `api` and `migrate`, the services that read `SMTP_URL`).

**Check the login without sending anything:**
```bash
dc exec -T api node -e 'require("nodemailer").createTransport(process.env.SMTP_URL).verify().then(()=>console.log("OK"),e=>console.log("FAILED",e.message))'
```
Failed sends are logged by the API (`dc logs api | grep "email failed"`) and listed in Resend's dashboard (Emails).

### Before Resend: the Mailpit placeholder (removed)

Until 2026-10-19 a **Mailpit** container caught every email, so nothing reached real users (sign-up still worked: the API logs the mail error and the user can press "resend"). It is kept here as a pattern for testing a server without a mail provider. It was started by hand, outside `compose.prod.yml`:
```bash
docker run -d --name mailpit --restart unless-stopped \
  --network urconnections-prod_default --network-alias mailpit \
  -p 127.0.0.1:8025:8025 axllent/mailpit:v1
```
- `--network ... --network-alias mailpit`: joins the stack's private network under the name `mailpit`, so `SMTP_URL=smtp://mailpit:1025` reaches it.
- `-p 127.0.0.1:8025:8025`: the inbox listens on the server's **localhost only**, so it isn't reachable from the internet (Docker bypasses ufw, so binding to 127.0.0.1 is what protects it).
- Before `docker compose down`, stop it first (`docker rm -f mailpit`): Compose can't remove a network that still has a container attached.

**Reading the inbox: an SSH tunnel.** `-L` forwards a port on your PC through the encrypted SSH connection to a port on the server. `18025` is used locally because the dev Mailpit already uses 8025 on the PC:
```powershell
ssh -N -L 18025:127.0.0.1:8025 ubuntu@15.235.241.21    # leave it running; Ctrl+C closes the tunnel
```
Then open http://localhost:18025 on the PC.

Removed with `docker rm -f mailpit && docker image rm axllent/mailpit:v1` once Resend worked.

**Google sign-in** (optional, also open): create OAuth credentials with the redirect URI `https://urconnections.aelshafey.com/api/auth/google/callback`, then fill `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` in `.env.prod`.

## 3. Backups and monitoring

A backup that only lives on the same server dies with it (OVH's Strasbourg data center burned down in 2021). So there are two layers:

| Layer | Where | How often | Kept |
|---|---|---|---|
| `backup` service (`docker/backup/backup.sh`) | `backups` volume on the server | every 24 h (+ `dc exec backup sh /backup.sh once`) | 14 days (`BACKUP_KEEP_DAYS`) |
| `offsite` service (`docker/backup/offsite.sh`) | **Cloudflare R2** bucket `urconnections-backups` | every 6 h, only new files | 30 days (`OFFSITE_KEEP_DAYS`) |

**R2 setup (2026-10-20):** Cloudflare → R2 → bucket `urconnections-backups` (private). Key: *Account API token* with **Object Read & Write on this bucket only**, so a stolen key can't reach anything else in the account. The five `OFFSITE_*` values plus `COMPOSE_PROFILES=offsite` go at the end of `.env.prod` on the server (the profile is what makes Compose start `offsite`; without it the service is skipped, which keeps `npm run prod:up` on the PC working without a bucket). Check without showing the secrets:
```bash
awk -F= '/^(OFFSITE_|COMPOSE_PROFILES)/ {print $1, (length($2) ? "set" : "EMPTY")}' .env.prod
dc exec offsite sh /offsite.sh once     # → "offsite: copied to r2:urconnections-backups (N dumps there)"
```
rclone's `Config file ... not found` notice is expected: the remote is built from `RCLONE_CONFIG_R2_*` variables instead of a file.

**Restore drill (done 2026-10-20, passed).** Always restore **from R2**, the copy you'd depend on if the server were gone, into a scratch database so the live site isn't touched:
```bash
FILE=$(dc exec -T offsite rclone lsf r2:urconnections-backups --include 'urconnections-*.dump' 2>/dev/null | sort | tail -1)
dc exec -T postgres createdb -U urconnections restore_test
dc exec -T offsite rclone cat "r2:urconnections-backups/$FILE" 2>/dev/null \
  | dc exec -T postgres pg_restore -U urconnections -d restore_test --no-owner --exit-on-error
for db in urconnections restore_test; do
  dc exec -T postgres psql -U urconnections -d $db -tAc "select '$db', (select count(*) from users), (select count(*) from groups), (select count(*) from kysely_migration)" </dev/null
done
dc exec -T postgres dropdb -U urconnections restore_test
```
The pipe streams the dump from one container into the other without a temporary file. Both lines matched (users, groups, sessions, migrations, the `citext` extension, triggers). For a **real** restore onto a new server: deploy the stack, stop `api`, then `pg_restore --clean --if-exists -d urconnections` instead of the scratch database.

> **Trap found:** inside a script fed to `bash -s` (or a `while read` loop), `docker exec -T` reads the rest of the script from stdin and swallows it: the commands after it silently never run. `</dev/null` on the `exec` line prevents it.

**Uptime monitoring (UptimeRobot, set up 2026-10-22)**: an HTTP(s) monitor calls `https://urconnections.aelshafey.com/api/health` every 5 minutes and emails when it fails. The endpoint also checks the database, so "up" means the whole chain (DNS → the edge → our gateway → API → Postgres) works.

**Avatars off-site (Stage 16).** The same `offsite` service mirrors the storage bucket (Garage, through its S3 API as the rclone remote `garage`) to `storage/` in the R2 bucket, every 6 hours, after the dumps. A picture that disappears from Garage (replaced, deleted, or the whole server lost) is not deleted in R2: `rclone sync --backup-dir` moves it to `storage-removed/<UTC time>/`, kept `OFFSITE_KEEP_DAYS` (pruned by that folder's time, not the file's age). Nothing new goes in `.env.prod`: it reuses `S3_*` and `OFFSITE_*`. The first deploy with this change recreates `offsite` with the new settings. Then check, and run the restore drill (into a temporary folder, so live storage is never touched):
```bash
dc exec offsite sh /offsite.sh once
# → offsite: copied to r2:urconnections-backups (N dumps there)
# → offsite: storage mirrored to r2:urconnections-backups/storage (N files)
dc exec -T offsite sh -c 'mkdir -p /tmp/restore && rclone copy r2:$OFFSITE_S3_BUCKET/storage /tmp/restore && rclone check /tmp/restore garage:$STORAGE_BUCKET && rm -rf /tmp/restore' </dev/null
# → "0 differences found", "N matching files"
```
**Real restore** (new server, or a lost volume): deploy the stack, then `dc exec -T offsite sh -c 'rclone copy r2:$OFFSITE_S3_BUCKET/storage garage:$STORAGE_BUCKET' </dev/null`. One removed picture: find it with `rclone lsf -R r2:$OFFSITE_S3_BUCKET/storage-removed` and copy that folder back the same way. Avatar URLs contain the storage key, so restored pictures show again with no database change.
Tested 2026-10-26 against the dev Garage (a local folder standing in for R2): mirror, a removed picture moved to `storage-removed/`, an old removal folder pruned, the picture restored with the same content. **Restore drill on the server passed 2026-10-27**: 1 avatar mirrored, restored from R2, `0 differences found, 1 matching files`.
> `mkdir -p /tmp/restore` matters when storage is empty: `rclone copy` of nothing creates no folder, and `rclone check` then fails with "directory not found" (seen on the first run, before anyone had uploaded a picture).

---

## 4. Automatic deploys (Stage 15; from `main` since Stage 16)

Every push to `main` is deployed by GitHub Actions (until the Stage 16 launch it was `dev`; now work goes to `dev`, and a PR dev → main is a release) ([deploy.yml](../.github/workflows/deploy.yml)): checks → build the `api` and `web` images → push them to **GHCR** (`ghcr.io/abdelrahman-elshafey/urconnections-{api,web}:<commit>`, public like the repo) → SSH to the server → [scripts/deploy.sh](../scripts/deploy.sh) → smoke test of `/api/health` from outside. The server never builds anything any more; it downloads the images CI built and tested.

**The deploy key.** GitHub logs in with its own SSH key, created for this alone (never your personal key). The private half is the `DEPLOY_SSH_KEY` secret of the GitHub environment `staging` (only the deploy job can read it); no copy is kept anywhere else. The public half is the second line of `~/.ssh/authorized_keys`:
```
command="sh /home/ubuntu/apps/urconnections/scripts/deploy.sh",restrict ssh-ed25519 AAAA… github-actions-deploy@urconnections
```
- `command="…"` (a **forced command**): whatever the client asks to run, the server runs `deploy.sh` instead and hands it the request as `$SSH_ORIGINAL_COMMAND`. `deploy.sh` accepts only a 40-character commit id.
- `restrict`: no terminal, no tunnels, no forwarding. Tested: `id` was refused, and so was a tunnel ("administratively prohibited").
- If the key ever leaks: delete that line, then create a new key and replace the secret. The attacker could only have redeployed a commit from the repo.

**`staging` environment** (repo Settings → Environments): secret `DEPLOY_SSH_KEY`, variables `DEPLOY_HOST` (the server IP) and `DEPLOY_KNOWN_HOSTS` (the server's host-key line from the PC's trusted `known_hosts`, so GitHub refuses an impostor server).

**What `deploy.sh` does** (also usable by hand: `sh scripts/deploy.sh <commit>`): checks out the commit (detached, hand edits discarded; `.env.prod` is gitignored and untouched) → backup → pulls the images → writes `IMAGE_TAG=<commit>` into `.env.prod` → `up -d --wait` (migrations first) → restarts services whose single-file mount changed (the gateway's Caddyfile, the backup scripts) → removes our own older images (keeps this commit's and the previous one's; never other projects' images, the server is shared).

**After renaming the GitHub account** (done 2026-10-26: BoudiHamed → Abdelrahman-Elshafey). Repo links redirect, but image names don't: GHCR moves the images to `ghcr.io/<new name>/…`, and pulls from the old name fail with `denied`. Update, on the server: `IMAGE_PREFIX=ghcr.io/<new name>/` in `.env.prod`, and `git remote set-url origin https://github.com/<new name>/UrConnection.git`. Then re-run the failed Deploy job. SECURITY: the old name is free for anyone to register. Someone who took it could publish images under your commit ids, so never leave `IMAGE_PREFIX` on the old name.

**Rollback**: GitHub → Actions → an older green "Deploy" run → **Re-run jobs**. Its images are still in GHCR, so the server goes back to that commit. Migrations are not undone, so a migration has to stay compatible with the previous version of the code.

---

## 5. Behind the edge: the client IP (Stage 18)

Two proxies sit in front of the API, the edge and our gateway, and the per-IP rate limits must still count the **visitor**, not a proxy:

```
visitor 203.0.113.7 ──▶ edge ──▶ gateway ──▶ api
X-Forwarded-For:       "203.0.113.7"   "203.0.113.7, <edge IP>"     req.ip = 203.0.113.7
```

1. **The edge trusts nobody**: it discards any `X-Forwarded-For` a visitor sends and writes the address the connection really came from.
2. **Our gateway trusts the edge** (`Caddyfile`, global option `servers { trusted_proxies static private_ranges }`). Without it, it would replace the header with the edge's address, and every visitor would share one rate-limit counter. "Private ranges" is safe because on `edge-urconnections` the only other container is the edge.
3. **The API trusts exactly 2 hops** (`app.set("trust proxy", 2)` in `api/src/app.ts`): it takes the address the edge wrote and ignores anything further left, which a visitor could have forged. The test "client IP behind the edge and the gateway" in `api/src/app.test.ts` pins this: 1 would make every visitor look like the edge, 3 would let a visitor choose their own address.

**Verify** after a change anywhere in this chain: sign in from your own connection, then compare the IP stored for that session with your real one (`curl -s https://ifconfig.me` on your PC):
```bash
dc exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc "select ip, created_at from sessions order by created_at desc limit 3"' </dev/null
```

**On your computer** (`npm run prod:up`): the `local-edge` service (profile `local-edge`, `docker/local-edge/Caddyfile`) stands in for the server's edge on `https://localhost` (127.0.0.1 only), with Caddy's local certificate authority instead of Let's Encrypt. Same chain, same 2 hops, so cookies and rate limits behave as on the server. Checked 2026-12-03: a sign-up with a forged `X-Forwarded-For: 6.6.6.6` stored the address the local edge saw, not the forged one. **On the server** (2026-12-03, after the cutover): the session of a new sign-in stored the owner's real IP, the same one `ifconfig.me` showed.

## 6. Admins (reports, Stage 17)

Admins review reported groups at `/admin` (hide, restore, delete) and get an email when a group is reported for the first time or hidden by reports. **There is no button or API that makes someone an admin**: it's one column in the database (`users.is_admin`), set by hand here, so nobody can promote themselves through the site.

Make an account an admin (sign up on the site first, with a verified email):
```bash
read -rp "Account email: " EMAIL
dc exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -v email="$1" -f -' sh "$EMAIL" <<'SQL'
update users set is_admin = true where email = :'email' returning email, is_admin;
SQL
```
`:'email'` makes psql quote the value itself (no SQL injection, whatever is typed). The output must show one row; none means no account has that email. It works at once: the API reads `is_admin` with the session on every request, so just reload the site and the **Admin** link appears.

List the admins, or take the role away (also immediate):
```bash
dc exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc "select email from users where is_admin"' </dev/null
read -rp "Account email: " EMAIL
dc exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -v email="$1" -f -' sh "$EMAIL" <<'SQL'
update users set is_admin = false where email = :'email' returning email, is_admin;
SQL
```
**Audit trail**: every admin action writes a log line with `"audit":true` (who, what, which group): `dc logs api | grep '"audit":true'`. Docker keeps logs only up to its size cap (server `daemon.json`), so this is recent history, not an archive.

## 7. Privacy contact

The privacy page (`/privacy`, text in `web/src/features/legal/privacyText.ts`) names the owner and gives an email address for questions about personal data, as GDPR requires. **Owner's choice (2026-12-08): the owner's own Gmail** (`CONTACT_EMAIL` in that file). It's public on the site, so expect some spam there.

If you'd rather hide it later: **Cloudflare Email Routing** (free; the domain's DNS is already at Cloudflare) can receive mail for an address such as `privacy@aelshafey.com` and forward it to your inbox. Cloudflare dashboard → `aelshafey.com` → Email → Email Routing: confirm your inbox as the destination, create the address, accept the MX/TXT records it offers (they only receive mail; Resend sends from `send.aelshafey.com`), send a test mail. Then change `CONTACT_EMAIL` and the page's `UPDATED` date.

**Keep the page true.** When the site stores something new or uses a new service, change `privacyText.ts` (all four languages) and its `UPDATED` date in the same PR.

## Learning resources

The general server and networking resources (Linux, SSH, DNS, HTTPS, Docker) are listed in the server's repo (aelshafey-server, `docs/SERVER_SETUP.md`). For this app: [Docker Compose networking](https://docs.docker.com/compose/how-tos/networking/), [Caddy reverse_proxy and trusted proxies](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy#defaults), [Express "trust proxy"](https://expressjs.com/en/guide/behind-proxies.html).
