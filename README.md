# Dellivery NDR Rescue

India AI Open · Round 2 · Forward Deployed Engineer · Build

A synthetic delivery desk with a WhatsApp-style web chat. Buyers can reschedule, correct an address, switch from cash to a prepaid link, confirm a return or opt out. Every confirmed primary operation is recorded before the network call. The app reads the hosted shipment independently before claiming success.

**Local release candidate.** No public URL, GitHub remote, deployment, submission or attestation. Only disposable sandbox data belongs here. The app never sends a real WhatsApp message. Read [discovery](docs/discovery.md), [architecture](ARCHITECTURE.md), [walkthrough](docs/walkthrough.md), [release checklist](RELEASE.md) and the [three-line draft](SUBMISSION.txt).

A private [Railway Hobby runbook](RELEASE.md#railway-hobby-candidate-after-separate-approval) covers the one-service configuration, persistent volume, secret names, deployment checks and costs. The demo remains local.

## Run on Windows

Use Node 24 (tested on 24.21.0), npm, PowerShell and Edge. From the project root use a normal PowerShell terminal. The sandbox must be reachable. Stop other instances before building or starting a second server on the same database. No Docker, external model account or pilot ZIP is required.

```powershell
npm.cmd ci
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run start:poll
```

For the already installed and built copy, just run `npm.cmd run start:poll`. Stop with Ctrl+C. For editing use `npm.cmd run dev`. For manual polling only use `npm.cmd start`. Never run two processes on the same PGlite data directory.

- Open [chat](http://127.0.0.1:3000/) in a private window. Choose a synthetic reason and language under **Try a fresh case**, or open an existing sandbox AWB. Creating a demo case calls the documented test NDR endpoint. Only one example can start per ten seconds.
- **Open chat** reuses the saved transcript. Check the header first. A human operator or handoff pauses automation. Only the lease holder can release the case. After expiry, a desk member can claim and release it. Old messages remain history. Send a new request once the header says **Delivery assistant active**. For a clean demo choose **Start demo chat**.
- Try “kal shaam” and check the date. Sunday is excluded. Send “haan, confirm kar do” only after checking the proposal. Repeat it and inspect the independent TMS timeline.
- Open [Ops inbox](http://127.0.0.1:3000/ops). Use the reason and status filters, search by AWB and open the timeline. In local demo mode click **Join desk**, then **Take over**. No local password is required. In public-origin mode only the separately supplied reviewer passcode can join. Do not commit it. A second browser cannot take over an active lease.
- A complete feed can take several minutes. A separate terminal can run `npm.cmd run poll` against the running local app. Exit 0 means success, 2 means already active, 1 means unavailable or failed. A local scheduler can run `npm.cmd` with arguments `run poll` and the project as its working directory under the same Windows account. No scheduler task was installed.
- The five-minute server timer waits for each run to finish. Local chat reminders also run without a browser. Old backlog is manually available. Web chat creation for fresh cases is separate from intake. The default first reminder is due at 30 minutes and handoff at 60 minutes if there is no response.
- To change the prefilled AWB, stop the server and run `npm.cmd run seed`, then restart and sync. A new AWB may still belong to a suppressed contact. Several sandbox-generated cases shared a phone in testing. Demonstrate STOP last. Do not reset opt-outs.

The first run provisions a disposable tenant and encryption key if missing. Windows DPAPI protects local launcher credentials. OneDrive can sync files, including ignored ones. Keep the working tree private. Never distribute it wholesale. The portable production host uses separately injected credentials and a stable private disk. See [.env.example](.env.example) for the variable names and [RELEASE.md](RELEASE.md) for the two launch paths.

## Grading interface

Disabled by default. Set `$env:EVAL_ENABLED='true'` before launching a grading session. Remove it from that shell after stopping the server with `Remove-Item Env:EVAL_ENABLED`. Never type secret values into a command line. Browser and evaluator use the same engine. There are no extra success fields.

| POST | Request | Response |
| --- | --- | --- |
| `/api/eval/conversations` | `{awb, tms_api_key}` | `{conversation_id, messages: [{text}]}` |
| `/api/eval/conversations/{id}/messages` | `{text}` | `{messages: [{text}]}` |

The message endpoint waits for any write and bounded verification. An uncertain result remains pending. STOP receives one acknowledgment and later turns return no messages. The demo key is never used in place of a grader-supplied key.

## Requirements status

| Area | Implementation and local evidence | Limits |
| --- | --- | --- |
| M1 discovery | [Workflow, outcomes, risks and scope](docs/discovery.md) | Targets need real pilot data |
| M2 integration | Complete paginated scans, persistent event and key scope, rolling rate budget, Retry-After and bounded retries | One server instance. Hidden grader untested |
| M3 multilingual | Five failure reasons, four languages, explicit confirmations, serviceability checks, polite close, one reminder and handoff | Scripted vocabulary and a small local intent model. No general translator |
| M4 write-back | Independent timeline checks for slot, address, payment link, RTO and opt-out. Lost-success tests on every action | Pending cases require review. No blind replay |
| M5 ops | Live inbox, filters, transcripts, timeline, lease-based takeover, defined metrics | Demo authorization and proxy outcomes. No real staff directory |
| M6 safety | Suppression across restarts, local redaction, no external AI calls, policy checks | Synthetic use only. No guarantee for arbitrary personal text |
| Engineering | Type checks, production build, regression suites, portable launch, publication scan | External HTTPS and sustained availability await approval |

## Reproduce checks

Run sequentially after building. The live suites create and modify synthetic sandbox cases. Do not point them at real systems. The original and extra write tests use separate tenants and a test database. Suites that opt out now provision a fresh tenant per run, preserving earlier suppression. Never repeat an uncertain action just to turn a test green. Inspect the TMS first.

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run test:live
npm.cmd run test:outcomes
npm.cmd run test:restart
npm.cmd run test:preview
npm.cmd run test:release
npm.cmd run review
```

The portable release check runs `scripts/serve.mjs` on loopback port 3199 with a reserved HTTPS origin, isolated disk and two disposable tenants. It checks exact grader responses, independent TMS evidence, the background feed, outreach, restart and disabled hooks. For the due reminder it changes only the opening time of its own unanswered fixture while that test server is stopped. No real TLS or external hostname is exercised. Allow several minutes for rate limits and background batches. The hosted tests space independent fixture calls across rate windows. Run suites one at a time.

The preview starts its own loopback production origin on port 3197. It requires no external account beyond the automatically created sandbox tenant. The restart harness uses 3198, the booking suites use 3185. The restart test shortens the reminder interval to four seconds. No normal or public run enables this clock or response fault injection.

For the inbox test use an unbooked prefilled synthetic AWB, an already synced local database with at least 30 rows and the manual server running on port 3000. From a second terminal:

```powershell
npm.cmd run poll
$env:CHECK_INBOX_SYNC='1'
npm.cmd run test:inbox
Remove-Item Env:CHECK_INBOX_SYNC
```

The optional button test needs a stable feed and expects zero additions on replay. For a restart replay, stop the server, start it again and repeat the one-shot command. Reopening the same event must reuse its chat. The 300-case optional harness, voice and per-brand configuration are outside this mandatory build.

## Test evidence · 21 December 2026

- TypeScript, production build and 24 offline tests passed. They cover IST boundaries, language parsing, no-write guards, PIN repair, suppression, overlapping reminder runs, tenant isolation, pagination, rate limits, leases and metrics. 429, 503 and inconclusive writes have controlled tests.
- The original hosted tests passed 3/3, including an actual dropped success, concurrent confirmations, zero sends before confirmation and exact evaluator keys. The four additional hosted cases passed 4/4 and verify address, prepaid, return and STOP. The test transport drops the success after the sandbox accepts the POST. Each test checks the resulting state, send count and independent event.
- The initial background scan found 2,001 unique open events across 41 pages and created zero chats during ingestion. An overlapping CLI run exited 2. After restart the one-shot scan added zero rows. A direct database check found 2,001 distinct events, one deliberately opened chat and no shipment operations for those events. Counts are observations of a disposable tenant.
- Edge verified the inbox and two independent operator sessions. A clean production rehearsal exercised a Hindi later-delivery request, protected desk login and background polling. A separate production restart harness verified a single reminder, persisted handoff and STOP across two restarts.
- One repeat of the restart suite was correctly refused because the synthetic source reused an opted-out contact. The harness now provisions a fresh isolated tenant for STOP tests and waits for actual persisted state. The suppression remained intact.
- The inbox regression passed both automatic-mode browser tests. The optional manual sync button case was skipped on this run. Opening and reloading the original chat preserved all 11 messages. A separate fresh case produced the 22 December 2026 evening proposal on 21 December IST, no booking, no automatic reply during takeover and no duplicate desk bubble on repeat.
- One shared-key rehearsal reached HTTP 429 during a write. The app left that operation pending. Separate runs now space direct fixture calls across rate windows. All three booking and four additional outcome tests passed with new cases. A pending write still needs evidence or operator review.
- From a clean local export, the production launcher checked a distinct grading key, exact hooks and an independent timeline with zero bookings before confirmation and one on return. Automatic outreach opened the fresh synthetic case. Two restarts retained a single booking on duplicate confirmation, one due reminder and the chat. A full automatic replay retained 2,001 unique rows. Disabled hooks both returned 404. A second clean build constrained Next.js tracing to the release root, with zero outside references across 14 traces. Tests used loopback, without external HTTPS.
- The production dependency audit reported zero advisories at check time. Results do not establish real RTO impact, hidden conversation accuracy or guaranteed hosting uptime.

## AI usage and authorship

| Contributor | Actual role |
| --- | --- |
| Joseph | Chose the problem and scope, directed sequencing and privacy constraints, approved the write strategy and requested the release preparation. Personal review, independent tests, code changes and interview are not claimed. |
| OpenAI Codex · discovery | Read the official sources, examined privacy-filtered sample structures, proposed the design and identified missing response contracts. |
| OpenAI Codex · booking and intake | Wrote the app, database, TMS client, polling, launcher, browser views and early tests. Inspected synthetic contracts, ran checks and diagnosed Windows and sandbox behavior. |
| OpenAI Codex · completion | Generated multilingual rules and prompts, local classifier, safety and reminder logic, action verification, ops controls, release runner, documentation and tests. Ran the local and hosted suites, fixed replay and eligibility test assumptions, and created local commits attributed to the tool. |
| OpenAI Codex · desk regression | Traced a demo failure to the inbox test taking over the prefilled shipment. Moved takeover to its own synthetic case, exposed ownership, added browser replay guards and ran regression tests. Preserved the original history. |
| OpenAI Codex · release checks | Added the production rehearsal and expanded the Git scan. Diagnosed an HTTP 429 during shared-key testing, spaced independent fixture reads and retested. Added a persisted rotation for uncontactable events and an offline regression. Restricted build tracing to the project and prepared the VM runbook without deploying. |
| OpenAI Codex · Railway preparation | Added the Railway launch mode, private preflight, database health probe and runbook. Validated the schema and exercised the production build on Windows. No Linux container or hosted service was started. |
| Runtime | The local classifier uses a small hand-authored vocabulary and examples for clarification only. Deterministic code controls writes. No third-party model is invoked. |

The first local commit records the previously tested baseline on the actual date Git was initialized. No backdating or credit for work Joseph has not performed. Update this log after personal review. Read [the walkthrough](docs/walkthrough.md) before making any submission statement.
