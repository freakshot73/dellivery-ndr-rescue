# Release boundary and private rehearsal

The public Vercel Hobby demo is https://project-9fpbr.vercel.app, using the reviewed source revision `a8e29c5` with Neon Free. The local production tests, public HTTPS and database health, synthetic grader write-back, duplicate-confirmation protection, and independent clean mobile browser checks passed on 27 December. The initial ndr-sweep invocation populated 2,000 synthetic inbox rows. No paid upgrade, formal submission, uptime guarantee, measured production capacity or hidden grader result is claimed. See README for the exact verified evidence.

## Repository and calendar

The [official brief and FAQ](https://indiaaiopen.acciojob.com/aiopen/) require a new public GitHub repository created after unlock. The FAQ says “Start a fresh repo after the brief unlocks. Commits should be spread across the 5 days.” Spread is checklist guidance. There is no stated daily count or automatic rejection threshold. The [public rules](https://acciojob.com/aiopen/rules) explicitly say “We read the commit history.” Keep real times, authors and work. Never pad or backdate. A local repository alone does not meet the public link requirement.

The public rules originally listed 26 December. The organizer reconfirmed the extended deadline of **27 December 2026, 11:59 PM IST**; the signed-in dashboard is the source for the submission window.

## Review first

1. Review `PUBLIC_FILES.txt`, the actual commits with `git log --oneline --all` and each diff. Run `npm.cmd run review`. The checker compares every reachable tree and the current index to that exact path list. It checks for forbidden file classes, binaries, common credentials, local paths and matches against the Windows-protected credentials. It scans built static assets and text test output for matching keys. It prints counts only. Review the code and history manually as well. Pattern checks cannot prove there are no secrets.
2. Keep this branch local until Joseph approves the reviewed changes. Never upload the whole directory. Exclude .local, .next, dependencies, test outputs, personal settings, pilot files, DPAPI blobs, database, environment files other than the blank example, and external service tokens. Publish only the reviewed commit history whose paths are allowlisted. If a secret is found, revoke it and re-review clean history before any push.
3. In a second private test environment, use the source files and lockfile. Run `npm.cmd ci`, `npm.cmd run build`, `npm.cmd run test:preview`. This test uses the production launcher, genuine disposable TMS data and a private Edge context. It creates no public route. Use the README to rerun isolated tests. No pilot ZIP is required.

## Vercel Hobby with Neon Free

The private branch uses the Next.js Node runtime and external PostgreSQL. No browser, laptop, writable function directory or permanent Node timer is required. Do not enable the Windows or Railway launch scripts on Vercel. Keep the existing container build as a separate fallback.

### Private tests

Use Node 24, Edge and an isolated disposable PostgreSQL 17 server on loopback. Start with a clean checkout. Leave `DATABASE_URL` unset. Provide `TEST_DATABASE_URL` privately as a PostgreSQL URL using 127.0.0.1 with no query parameters. The test role needs permission to create a schema in that test database. Never point the harness at a project database or a forwarded cloud connection.

```powershell
npm.cmd ci
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run test:postgres
npm.cmd run review
```

The PostgreSQL test starts two production servers on loopback ports 3215 and 3216. It runs the schema twice in a random namespace, uses a test-only synthetic transport, manipulates only its own due times and quota windows, restarts both processes, then removes its own schema. The normal app never imports that transport. The check covers grader JSON, delayed evidence, overlap, duplicate runs, persisted rate pauses, feed continuation, outreach, reminder, handoff, stale lease recovery and mobile Ops. This does not exercise Neon TLS, PgBouncer, actual Vercel delivery or provider metering.

### Rollout after approval

1. Confirm eligibility for personal non-commercial Hobby use and access to **Schedules** beta on the intended team. Check unused team quotas. If unavailable, stop here. Legacy Hobby Cron cannot maintain this cadence. No paid add-ons, trial upgrades or payment details are required by this plan.
2. Use a dedicated Neon Free project. Pick nearby supported app and database regions, minimum 0.25 CU, five-minute suspend. Set `DATABASE_URL` privately to the **direct** connection with [verified TLS](https://neon.com/docs/connect/connect-securely) using `sslmode=verify-full`. Run `npm.cmd run db:migrate` once before traffic. The shared schema is rerunnable under a transaction lock. Clear the variable from the local shell. Set the **pooled** URL with the same verified TLS mode in the deployment secret manager. The native Neon integration may inject sslmode=require; the Vercel runtime strengthens this to verify-full and rejects other TLS modes. [Transaction pooling](https://neon.com/docs/connect/connection-pooling) rules out relying on session locks. Use separate preview storage and credentials. Never import a Windows data directory.
3. Deploy only the reviewed tracked tree after authorization. Use the Next.js preset, Node 24.x, Fluid compute, `npm ci`, `npm run build`, default Next output, system environment variables enabled. Do not deploy the parent folder or copy any ignored files. Do not import a repository in a way that immediately publishes production before private validation. Use a protected Preview deployment with [Standard Protection](https://vercel.com/docs/deployment-protection). The production domain is public under that setting.
4. Configure server-only `DATABASE_URL`, stable `APP_SECRET` (32 random bytes encoded as 64 hex characters), separate random `OPS_PASSCODE` and `CRON_SECRET` (each at least 16 characters), `DEMO_TMS_KEY` and matching `DEMO_TENANT_ID` for disposable organizer data. Set `PUBLIC_ORIGIN` to the exact current HTTPS origin without a trailing slash. Use a stable preview alias and redeploy after setting the origin. Optional `DEMO_AWB` can be a fresh synthetic example. Keep `NDR_TEST_*`, `TEST_DATABASE_URL`, `NDR_DATA_DIR` and `NDR_POLL_ENABLED` unset. Start with `EVAL_ENABLED=false`. No `NEXT_PUBLIC_` secrets.
5. Verify `/api/health`, both evaluator 404s, cross-origin rejection and desk authentication. Open the synthetic AWB, join the desk from its Ops timeline and run **Sync feed**. Preview jobs are refused, so use that authenticated manual path. Verify an unopened case, language selection, PIN, confirmation, the timeline and a reload. Rehearse the exact grader shapes privately with `EVAL_ENABLED=true` and an isolated key. Check independent event counts. A pending result calls for a read, never another POST.
6. Only after separate launch approval, configure the production database and secrets, production origin and evaluator flag. Use the stable production domain. Check `ndr-sweep` is enabled only in production. [Path schedules](https://vercel.com/docs/schedules/handle-runs) send a bearer token from `CRON_SECRET`. Rotations require redeploy. Run once in the scheduler dashboard for the initial snapshot. Check a subsequent automatic run with no browser open and verify persisted data after a cold start. Verify a due reminder, handoff and STOP. Open the public link incognito, test both hooks with a new synthetic case and check independent evidence. Give the desk code privately to reviewers. Do not include it in Git or a URL.
7. Monitor scheduler history, last completed feed, pending operations, database size, CPU, transfer and remaining allowance through **31 January 2027**. Avoid frequent DB health probes that prevent suspension. If unstable, pause the schedule, retain the database and roll back to a verified PostgreSQL deployment. The embedded fallback needs its own durable container and separate data. Never run two pollers on one key or assume the Windows data follows a rollback.

### Free-tier budget, estimates only

- [Schedules limits](https://vercel.com/docs/schedules/limits) give 5,000 runs per Hobby team per billing period including manual runs. One 15-minute static schedule uses 2,976 in 31 days. The 15-minute jitter window, [late or skipped runs](https://vercel.com/docs/schedules/concepts) and outages can delay both polling and reminders. No exact-minute guarantee. With 41 pages per scan expect 122,016 TMS feed reads per 31 days before retries or chats.
- A local hosted-feed rehearsal took 62 seconds. At that duration, 2 GB times 2,976 runs would use about 103 GB-hours out of 360. The [Hobby plan](https://vercel.com/docs/plans/hobby) includes 4 CPU-hours and a million invocations. Allow less than 4.84 active CPU seconds per tick before other traffic. [Function limits](https://vercel.com/docs/functions/limitations) include 300 seconds per invocation. Wall time is not CPU time.
- [Neon Free](https://neon.com/docs/introduction/plans) includes 100 CU-hours, 1 GB storage and 5 GB public network transfer per project monthly. At minimum compute, 62 seconds plus 300 seconds awake per tick models about 74.8 CU-hours per 31 days. Continuous activity at 0.25 CU would use 186. The observed inbox JSON was about 744 KB before compression. A version check skips unchanged rows, and hidden or idle tabs pause refresh. Load, autoscaling, actual transfer, deployment access and uptime remain unverified. Check usage after initial testing and daily thereafter. Budget exhaustion can suspend the link.

## Railway Hobby candidate after separate approval

This route needs one paid service and one volume. A Railway-generated HTTPS domain is sufficient. No custom domain, laptop tunnel, separate Postgres service or cron service is required. These are instructions for a future release. No Railway account, service or domain was configured.

### Settings

1. After budget and source review, create one empty service in one region. Connect only the reviewed revision after the project variables and volume are ready. Keep automatic deploys and preview environments off during evaluation. Use the repository root and [Railpack for Node](https://railpack.com/languages/node/). Set `RAILPACK_NODE_VERSION=24` and `RAILPACK_NODE_NPM_INSTALL=npm ci --include=dev` in the service variables. Build from the lockfile on Linux. Never upload the Windows working directory, `.next`, `.local` or `node_modules`.
2. Attach one persistent [volume](https://docs.railway.com/volumes) at `/data`. Set `NDR_DATA_DIR=/data`. The database is `/data/pg`. Railway supplies `RAILWAY_VOLUME_MOUNT_PATH`, `RAILWAY_ENVIRONMENT_ID` and `PORT`. Leave them provider-managed. Volume access is runtime-only. No migration or data seeding during build or pre-deploy. Check the mount and service UID if access fails. Volumes are root-mounted. Review Railway's permissions guidance before any privilege change. Never fall back to ephemeral storage.
3. Supply **only via protected runtime variables** a new stable `APP_SECRET` (64 hex digits), a strong `OPS_PASSCODE` (16 or more characters) and the matched `DEMO_TMS_KEY` and `DEMO_TENANT_ID` of a dedicated disposable sandbox. Back up the encryption secret privately with the volume recovery plan. Do not reuse local secrets, put values in Git or send them in chat. Leave demo AWB and test overrides unset.
4. Initially keep public networking off, `EVAL_ENABLED=false` and use a reserved HTTPS origin such as `https://release.invalid` for `PUBLIC_ORIGIN`. This blocks browser desk actions until the actual origin is configured. Check the effective [config as code](https://docs.railway.com/config-as-code/reference) in deployment details. The root `railway.json` runs `npm run build` and `node scripts/serve.mjs --railway`. Confirm a single instance, [Serverless off](https://docs.railway.com/deployments/serverless), [Always restart](https://docs.railway.com/deployments/restart-policy), 30 seconds of drain time and [HTTP health checks](https://docs.railway.com/deployments/healthchecks) at `/api/health` with a 300-second startup timeout. The Railway launcher checks the volume path and access and binds to [0.0.0.0 on the assigned port](https://docs.railway.com/networking/troubleshooting/application-failed-to-respond). Other launchers remain on loopback.
5. Verify the private deployment through a trusted service shell before exposing it. Check `/api/health` returns 200 and that `/api/inbox` has automatic polling and an advancing completion timestamp. Inspect only counts and flags. Restart once and confirm the same saved chat and one operation on a disposable fixture. Health checks query the local database and return 503 when unavailable. A passing check cannot certify sandbox connectivity, disk durability or worker freshness.
6. **Only after approval to expose the app**, use Settings → Networking → [Generate Domain](https://docs.railway.com/networking/public-networking) for the service port. Set `PUBLIC_ORIGIN` to the exact generated HTTPS origin without a trailing slash and `EVAL_ENABLED=true` for grading. Apply the variables, verify secure desk login, both evaluator hooks and an incognito demo from a second network. Provide the desk code privately. Log no request bodies. Do not change the domain once submitted.

### Operation and cost

The same Next production server runs polling, outreach and reminders without an open browser. The scheduler shares the server lifetime. Restarting resumes work from the volume. Keep it awake through **31 January 2027 inclusive**. Watch last sync, pending writes, memory, storage and spend. Check the single reminder after restart. Back up the volume before updates. [Railway's volume restrictions](https://docs.railway.com/volumes/reference) preclude replicas and cause brief downtime on redeploy. Schedule maintenance outside grading.

[Hobby pricing](https://docs.railway.com/pricing/plans) has a USD 5 monthly minimum with USD 5 included usage, plus overages. Budget for each billing cycle through January. Published container rates are USD 10 per GB-month of RAM, USD 20 per vCPU-month, USD 0.15 per GB-month of used volume and USD 0.05 per GB egress. Example only, averaging 0.5 GB RAM and 0.05 vCPU for a month is about USD 6 before storage and traffic. The default Hobby volume is 5 GB. Start with headroom for at least 2 GB RAM and 1 vCPU, then measure the Linux service. A Windows test process peaked at about 1.26 GiB working set and its synthetic database used about 39 MiB. These observations do not establish Linux requirements or a cost ceiling. Set alerts and check that account limits will not suspend evaluation.

### Portability evidence

[PGlite Node FS](https://pglite.dev/docs/filesystems) selects persistent Node storage for a regular directory on both platforms. The installed package supplies WASM and data files. No separate Linux Postgres binary or Windows vault is used by the portable launcher. Keep runtime dependencies available for reads. Next may use ephemeral cache space. Only `/data` needs durable writes. A private Windows Node 24 test reopened PGlite with write permission limited to a temporary data directory. The built app served both pages and a 200 health response under the same restriction, and returned a minimal 503 with an unusable database path.

After building, run `npm run test:release` in an isolated copy. It validates the Railway listener choice without binding externally, rejects a missing or mismatched mount and a missing port, and exercises the same production server on loopback with disposable tenants. It never contacts Railway. Linux execution, real mount permissions, public routing, HTTPS, resource charges, platform restarts and continued uptime require a separate approved deployment.

## Alternative existing Linux VM

Use one existing always-on Linux VM with persistent local disk, an approved hostname and Node 24. A single VM runs the app, embedded PostgreSQL storage and in-process jobs. This requires no personal laptop, external scheduler or second database service. Use an existing allocation if available. An example paid alternative is an ordinary [DigitalOcean Droplet](https://docs.digitalocean.com/products/droplets/details/pricing/). Billing continues while powered off. Do not provision anything without budget approval. Avoid [Render Free](https://render.com/docs/free) because it spins down and loses local changes. [Persistent disks on Render](https://render.com/docs/disks) require paid compute and its [web service binding rules](https://render.com/docs/web-services#port-binding) would require another configuration.

After approval, prepare a private VM with enough memory to build and run Next.js and room for data and a backup. Use a dedicated unprivileged account named `rescue`. Copy only the reviewed tracked files to `/srv/rescue`. Run `npm ci --include=dev`, `npm run typecheck`, `npm test`, `npm run build` and `npm run test:release` from there as that account before adding deployment secrets. The rehearsal uses temporary sandbox keys, loopback and its own ignored database. Keep the app directory writable by this account for runtime caches. Keep `/var/lib/rescue` on the persistent disk with private permissions, outside the source tree. Use the portable environment below with `NDR_DATA_DIR=/var/lib/rescue`. Set the service environment via a root-only file or equivalent host secret injection. This example assumes Node 24 at `/usr/bin/node`.

```ini
[Unit]
Description=Dellivery synthetic desk
After=network-online.target
Wants=network-online.target
RequiresMountsFor=/var/lib/rescue

[Service]
User=rescue
WorkingDirectory=/srv/rescue
EnvironmentFile=/etc/rescue.env
ExecStart=/usr/bin/node scripts/serve.mjs
Restart=always
RestartSec=5
UMask=0077
TimeoutStopSec=45

[Install]
WantedBy=multi-user.target
```

Install it as `rescue.service`, reload systemd and enable it at boot. Verify the loopback pages and an automatic sync before routing traffic. Do not open port 3000 to the internet. For the private rehearsal, restrict the proxy to approved testers. After explicit publication approval the [Caddy HTTPS](https://caddyserver.com/docs/quick-starts/https) and [reverse proxy](https://caddyserver.com/docs/quick-starts/reverse-proxy) configuration is as small as this example. Replace the reserved hostname with the approved DNS name. Point its DNS to the VM, allow HTTP and HTTPS to Caddy, and keep the configured public origin identical to the HTTPS URL.

```caddyfile
rescue.example.org {
    reverse_proxy 127.0.0.1:3000
}
```

With one replica, updates interrupt service. Stop cleanly for a consistent private backup, keep the data and encryption secret together across upgrades, and test recovery before sharing links. Keep the server, volume, DNS, TLS, account and monitoring active through **31 January 2027 inclusive**. A fresh VM boot, DNS and external HTTPS remain untested.

## Fallback only

A named Cloudflare Tunnel on a machine that can actually stay online is a fallback. A personal PC that sleeps cannot satisfy the availability requirement. The [official tunnel prerequisites](https://developers.cloudflare.com/tunnel/get-started/) include an account, domain and connected host. [Publishing an application](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/routing-to-tunnel/) does not require a paid Access plan. This option assumes the host, power, connectivity and domain already exist. It does not promise free infrastructure or uptime. No account was connected.

Cloudflare documents a [125-second proxy read limit](https://developers.cloudflare.com/fundamentals/reference/connection-limits/). Public manual feed sync returns an acknowledgment and continues on the origin. Grader actions always await writes and reconciliation. Rate limits or long outages could still exceed the proxy deadline. Never replay a timed-out booking. Do not use a temporary Quick Tunnel or depend on a sleeping host.

## Self-managed origin setup after approval

Choose one path. Keep the release directory on persistent local storage outside synced folders. Use one process only. Install Node 24, npm and, for the Windows wrapper, Windows PowerShell. Build using `npm ci` and `npm run build` in the reviewed project. Run under a dedicated account. Store secrets using that host's secret mechanism, never in Git, URLs, screenshots, shell arguments or access logs.

- **Windows wrapper** — Configure `PUBLIC_ORIGIN` to the exact approved HTTPS origin without a trailing slash. Set `OPS_PASSCODE` to a unique high-entropy value of at least 16 characters. Set `EVAL_ENABLED=true` and `PORT=3000`. Run `npm.cmd run host`. The launcher creates a dedicated disposable sandbox tenant if missing, supplies the TMS key and tenant ID, persists a 32-byte encryption secret under Windows DPAPI and uses `.local/host/pg`. Keep the account, directory and key stable. The production entry point underneath is the one exercised in preview. The actual host wrapper with a public origin is unverified.
- **Portable Node** — Supply the same environment plus `DEMO_TMS_KEY`, `DEMO_TENANT_ID` from a dedicated sandbox tenant, `APP_SECRET` as 64 random hex digits and `NDR_DATA_DIR` as an absolute durable private directory. Use `npm run serve`. Supply values through protected environment injection. The host runs `scripts/serve.mjs` and listens only at `127.0.0.1:3000`. No external database, paid LLM, or cron subscription is needed. The server starts its own polling, fresh chat and reminder jobs. Neither a browser nor a CLI loop is needed.

Keep all test flags off. Configure an OS supervisor for restart on reboot and crash, one instance, automatic recovery and no sleep. Back up the encrypted secrets and a consistent stopped database snapshot. Leave capacity for the full feed. The local scheduler CLI is for the local server, not a public unauthenticated job.

## External actions requiring approval

1. Confirm the host, stable hostname and who may see the demo. For Railway follow the managed domain steps above. For the VM use private access to the origin or a restricted reverse proxy first. Only for the tunnel fallback, install a private connector and point the approved hostname at `http://127.0.0.1:3000`. Keep connector credentials in the service manager. Protect this test phase with restricted access, disable caching and request-body logging, and keep the origin private. Test through the protected hostname before public access.
2. Verify a restart retains one transcript and one operation, the inbox completes more than one page without a browser and the single reminder survives restart. Test the desk credential, a fresh case and both hooks using a temporary synthetic key. Release the access restriction only with approval. Keep operator mutations protected. Check a clean unauthenticated incognito window without a challenge, login, stale assets or interstitial on the app and evaluator routes. Give reviewers the desk code privately through an approved channel. Do not put it in the three-line summary or public repo.
3. Monitor HTTPS availability and last successful sync through **31 January 2027 inclusive**. Keep the host awake and its network, keys and proxy valid. Inspect failed or pending writes. Verify after a reboot. If an always-on service or a stable hostname is unavailable, the public-link prerequisite remains open.
4. After separate approval update the existing repository with only reviewed history. Confirm an anonymous clone builds and both links work. The dashboard requests commits over the build days. Existing commits reflect real work only. Continue genuine review, tests or fixes during the remaining days. Never fabricate dates or authorship.
5. Joseph must review, understand and be able to explain the code and AI assistance. Check the dashboard's solo-work wording before personally attesting. If an attestation would be inaccurate, seek organizer clarification. Submit once only after checking both URLs and the three lines. Use the earlier deadline above. Links lock on submission.
