# Release boundary and private rehearsal

There is no deployed endpoint, GitHub remote, purchased service or submission. The local production process and private Edge rehearsal have been tested. External routing, DNS, TLS, uptime, production capacity and hidden graders have not.

## Repository and calendar

The [official brief and FAQ](https://indiaaiopen.acciojob.com/aiopen/) require a new public GitHub repository created after unlock. The FAQ says “Start a fresh repo after the brief unlocks. Commits should be spread across the 5 days.” Spread is checklist guidance. There is no stated daily count or automatic rejection threshold. The [public rules](https://acciojob.com/aiopen/rules) explicitly say “We read the commit history.” Keep real times, authors and work. Never pad or backdate. A local repository alone does not meet the public link requirement.

Use **26 December 2026, 11:59 PM IST** as the conservative working deadline. The public rules give 26 December and the signed-in dashboard gives 27 December at 11:59 PM IST. Clarify with the organizer before relying on the extra day.

## Review first

1. Review `PUBLIC_FILES.txt`, the actual commits with `git log --oneline --all` and each diff. Run `npm.cmd run review`. The checker compares every reachable tree and the current index to that exact path list. It checks for forbidden file classes, binaries, common credentials, local paths and matches against the Windows-protected credentials. It scans built static assets and text test output for matching keys. It prints counts only. Review the code and history manually as well. Pattern checks cannot prove there are no secrets.
2. Keep the repository local until Joseph approves publication. Never upload the whole directory. Exclude .local, .next, dependencies, test outputs, personal settings, pilot files, DPAPI blobs, database, environment files other than the blank example, and external service tokens. Publish only the reviewed commit history whose paths are allowlisted. If a secret is found, revoke it and re-review clean history before any push.
3. In a second private test environment, use the source files and lockfile. Run `npm.cmd ci`, `npm.cmd run build`, `npm.cmd run test:preview`. This test uses the production launcher, genuine disposable TMS data and a private Edge context. It creates no public route. Use the README to rerun isolated tests. No pilot ZIP is required.

## Preferred route independent of the developer PC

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

## Exact origin setup after approval

Choose one path. Keep the release directory on persistent local storage outside synced folders. Use one process only. Install Node 24, npm and, for the Windows wrapper, Windows PowerShell. Build using `npm ci` and `npm run build` in the reviewed project. Run under a dedicated account. Store secrets using that host's secret mechanism, never in Git, URLs, screenshots, shell arguments or access logs.

- **Windows wrapper** — Configure `PUBLIC_ORIGIN` to the exact approved HTTPS origin without a trailing slash. Set `OPS_PASSCODE` to a unique high-entropy value of at least 16 characters. Set `EVAL_ENABLED=true` and `PORT=3000`. Run `npm.cmd run host`. The launcher creates a dedicated disposable sandbox tenant if missing, supplies the TMS key and tenant ID, persists a 32-byte encryption secret under Windows DPAPI and uses `.local/host/pg`. Keep the account, directory and key stable. The production entry point underneath is the one exercised in preview. The actual host wrapper with a public origin is unverified.
- **Portable Node** — Supply the same environment plus `DEMO_TMS_KEY`, `DEMO_TENANT_ID` from a dedicated sandbox tenant, `APP_SECRET` as 64 random hex digits and `NDR_DATA_DIR` as an absolute durable private directory. Use `npm run serve`. Supply values through protected environment injection. The host runs `scripts/serve.mjs` and listens only at `127.0.0.1:3000`. No external database, paid LLM, or cron subscription is needed. The server starts its own polling, fresh chat and reminder jobs. Neither a browser nor a CLI loop is needed.

Keep all test flags off. Configure an OS supervisor for restart on reboot and crash, one instance, automatic recovery and no sleep. Back up the encrypted secrets and a consistent stopped database snapshot. Leave capacity for the full feed. The local scheduler CLI is for the local server, not a public unauthenticated job.

## External actions requiring approval

1. Confirm the host, domain, stable hostname and who may see the demo. For the VM use private access to the origin or a restricted reverse proxy first. Only for the tunnel fallback, install a private connector and point the approved hostname at `http://127.0.0.1:3000`. Keep connector credentials in the service manager. Protect this test phase with restricted access, disable caching and request-body logging, and keep the origin private. Test through the protected hostname before public access.
2. Verify a restart retains one transcript and one operation, the inbox completes more than one page without a browser and the single reminder survives restart. Test the desk credential, a fresh case and both hooks using a temporary synthetic key. Release the access restriction only with approval. Keep operator mutations protected. Check a clean unauthenticated incognito window without a challenge, login, stale assets or interstitial on the app and evaluator routes. Give reviewers the desk code privately through an approved channel. Do not put it in the three-line summary or public repo.
3. Monitor HTTPS availability and last successful sync through **31 January 2027 inclusive**. Keep the host awake and its network, keys and proxy valid. Inspect failed or pending writes. Verify after a reboot. If an always-on host or domain is unavailable, the public-link prerequisite remains open.
4. After separate approval create the public GitHub repository and push only the reviewed history. Confirm an anonymous clone builds and both links work. The dashboard requests commits over the build days. Existing commits reflect real work only. Continue genuine review, tests or fixes during the remaining days. Never fabricate dates or authorship.
5. Joseph must review, understand and be able to explain the code and AI assistance. Check the dashboard's solo-work wording before personally attesting. If an attestation would be inaccurate, seek organizer clarification. Submit once only after checking both URLs and the three lines. Use the earlier deadline above. Links lock on submission.
