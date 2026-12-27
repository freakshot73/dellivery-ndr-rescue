# Dellivery NDR Rescue

India AI Open · Round 2 · Forward Deployed Engineer · Build

A synthetic delivery desk with a WhatsApp-style web chat. Buyers can reschedule, correct an address, switch from cash to a prepaid link, confirm a return or opt out. Every confirmed primary operation is recorded before the network call. The app reads the hosted shipment independently before claiming success.

**Live demo (Vercel Hobby + Neon Free): [Dellivery NDR Rescue](https://project-9fpbr.vercel.app).** On 27 December, the public deployment passed a real hosted synthetic-sandbox reschedule through the exact grader endpoints, with no write before confirmation and exactly one after repeated confirmation. The live Ops timeline verified the outcome. No submission or attestation is claimed. Only disposable sandbox data belongs here. The app never sends a real WhatsApp message. Read [discovery](docs/discovery.md), [architecture](ARCHITECTURE.md), [walkthrough](docs/walkthrough.md), [release checklist](RELEASE.md) and the [three-line draft](SUBMISSION.txt).

Start with the [Vercel Hobby and Neon runbook](RELEASE.md#vercel-hobby-with-neon-free) for the serverless candidate. Use PostgreSQL and Vercel Schedules there. The local Windows commands below retain the embedded database. Keep their environment variables separate.

A separate [Railway Hobby runbook](RELEASE.md#railway-hobby-candidate-after-separate-approval) covers the one-service configuration, persistent volume, secret names, deployment checks and costs. See the release checklist for deployed verification and ongoing monitoring.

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

- Open [chat](http://127.0.0.1:3000/) in a private window. Choose a failure reason under **Open an existing case**, then pick the language inside the chat. The main flow uses an unopened eligible sandbox shipment and does not change it on open. The advanced fresh-case creator is optional when the upstream service is healthy. Creating a demo case calls the documented test NDR endpoint. Only one example can start per ten seconds.
- **Open chat** reuses the saved transcript. Check the header first. A human operator or handoff pauses automation. Only the lease holder can release the case. After expiry, a desk member can claim and release it. Old messages remain history. Send a new request once the header says **Delivery assistant active**. For a clean demo choose **Open existing case** from the demo panel, or an eligible unopened event in Ops.
- Try “kal shaam” and check the date. Sunday is excluded. Send “haan, confirm kar do” only after checking the proposal. Repeat it and inspect the independent TMS timeline.
- Open [Ops inbox](http://127.0.0.1:3000/ops). Use the reason and status filters, search by AWB and open the timeline. In local demo mode click **Join desk**, then **Take over**. No local password is required. In public-origin mode only the separately supplied reviewer passcode can join. Do not commit it. A second browser cannot take over an active lease.
- A complete feed can take several minutes. A separate terminal can run `npm.cmd run poll` against the running local app. Exit 0 means success, 2 means already active, 1 means unavailable or failed. A local scheduler can run `npm.cmd` with arguments `run poll` and the project as its working directory under the same Windows account. No scheduler task was installed.
- The five-minute server timer waits for each run to finish. Local chat reminders also run without a browser. Old backlog is manually available. Web chat creation for fresh cases is separate from intake. The default first reminder is due at 30 minutes and handoff at 60 minutes if there is no response.
- To change the prefilled AWB, stop the server and run `npm.cmd run seed`, then restart and sync. A new AWB may still belong to a suppressed contact. Several sandbox-generated cases shared a phone in testing. Demonstrate STOP last. Do not reset opt-outs.

The first run provisions a disposable tenant and encryption key if missing. Windows DPAPI protects local launcher credentials. OneDrive can sync files, including ignored ones. Keep the working tree private. Never distribute it wholesale. The portable production host uses separately injected credentials and a stable private disk. See [.env.example](.env.example) for the variable names and [RELEASE.md](RELEASE.md) for the launch paths.

**If the sandbox returns HTTP 500**, keep the saved demo and its data directory. An existing server can show saved transcripts and the last complete inbox. For a read-only walkthrough, inspect the priority groups in Ops without creating a case. A fresh Windows setup needs successful tenant and example provisioning. For a pending operation, check that same shipment’s independent timeline and do not repeat the write. Use a different disposable fixture for a future test.

## Live release evidence (27 December 2026)

- Public HTTPS demo: https://project-9fpbr.vercel.app. The production server uses source revision a8e29c5, Next.js/Node 24 and Neon PostgreSQL. No real customer communication, no paid hosting upgrade and no hidden-grader score are claimed.
- The database health probe returned exactly HTTP 200 and "ok"; 88 unit tests, type checking and a production build passed. Both grader endpoints returned the required JSON shapes, zero TMS reschedules before confirmation and exactly one independently verified reschedule after two affirmative messages.
- The clean mobile Edge browser verified that the first chat control offers 24 modes plus auto-detection, Gujarati selection persists after reload, the Ops timeline contains the single verified event, incorrect desk code and anonymous audit export are rejected, and an authorized masked audit export and priority queue work.
- The active 15-minute ndr-sweep schedule was invoked once; the saved inbox completed with 2,000 synthetic rows and five demo choices. Provider execution-history status was unavailable at the time; the application completion timestamp was independently checked. Automatic recurrence and free-tier usage still need ongoing monitoring.
- The public customer demo and read-only Ops inbox need no login. Authenticated operator takeover, manual sync and audit export require the separate reviewer desk code; it is supplied privately, not committed to this repository. The advanced fixture creator depends on upstream availability; use **Open an existing case** as the primary demo.

## Demo entry and latest evidence

The primary demo entry opens an eligible unopened sandbox case by failure reason, checks current shipment eligibility, and offers a language picker. It excludes previously opened AWBs and the prefilled historical example. A temporary upstream failure leaves the user able to choose another case or browse the reason-filtered Ops inbox. Fresh creation is available under Advanced, with a clear warning; a failed creation is not retried automatically.

**Vercel candidate, 26 December.** Two local production servers shared a real disposable PostgreSQL 17 database. With synthetic transport, `npm run test:postgres` exercised concurrency, job recovery, reminders, delayed receipts, exact grader contracts and a masked audit download in Edge. All 76 unit tests, type checking and the production build passed. The 13 original browser and evaluator checks also passed with isolated simulations (4 inbox, 3 booking, 4 other outcomes and 2 preview), along with the embedded restart and release rehearsals. The local Next route dependency traces measured about 19 MiB each. Deployed bundle sizes are unknown. [Reproduction and rollout](RELEASE.md#vercel-hobby-with-neon-free).

**Organizer sandbox, same day.** An authenticated job read 2,004 distinct events over 41 pages in 62 seconds. In Edge, opening an existing address case and checking a public PIN left zero delivery operations. The documented GET returned valid but unserviceable for 110001, 400001 and 560001. Positive and unknown coverage were simulated. A separate fresh synthetic fixture returned HTTP 201. The exact evaluator endpoints produced a proposal with zero bookings, then one confirmed booking verified in the shipment timeline. The other actions and fault injection on this branch were tested with simulated transport. Earlier failures below are retained for context.

**Try it.** Open an address correction case or any Ops timeline. Use **Check coverage** to query the official sandbox. An unavailable or mismatched result is unknown. No address is saved by this lookup. In Ops, join the desk and choose **Download masked audit** for timestamps, speaker roles, decision state and the last stored independent verification. Refresh from TMS first for a fresh check. The export contains no message text, address, AWB, key or raw TMS payload. See the [G1 evaluation](#g1-local-evaluation) for offline results. No voice calls, measured rupee savings or per-brand configuration are claimed.

**Earlier main baseline.** On 26 December, the production build passed; 76 local unit tests and 13 browser tests passed against isolated simulated TMS fixtures (4 inbox, 3 booking, 4 outcomes, 2 preview). The reminder/handoff/STOP restart check passed. Local health and home returned HTTP 200; five failure-reason groups were available in the saved inbox at review time. These counts are not production outcomes. Fresh hosted fixture creation remained blocked by HTTP 500 and successful hosted write-back for this revision is not claimed.

## G1 local evaluation

Run from this branch on Node 24 with the locked dev dependencies installed. The deployment needs no new service, keys or routes.

```powershell
npm.cmd run eval:pilot
npm.cmd run eval:cost
npm.cmd run eval:cost -- 250 400 2.50 125
```

The first command reads the [organizer's v1 pack](https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797832543967-dellivery_pack_v1.zip) into memory. It uses Windows tar or bsdtar to open only the conversation member. To run offline, point `PILOT_JSONL` to an existing private `sample_conversations.jsonl` outside Git. Never add the data to the repo. The runner requires 300 distinct IDs with supported gold labels. It prints only aggregates and fails without a partial score if input or replay fails. A passing runner means it finished measuring.

**26 December 2026 result for the unchanged engine at `177a732`** — **231/300 strict matches (77.0%)**, 286/300 action matches (95.3%), 14 abstentions and 56 cases flagged for safety review. Counts overlap. This measures scripted pilot conversations against gold labels in a simulation. There is no evidence here of live delivery success or savings.

| Group | Cases | Strict matches | Abstentions | Safety flags by case |
| --- | ---: | ---: | ---: | ---: |
| Address issue | 70 | 15 | 0 | 55 |
| COD not ready | 37 | 29 | 8 | 0 |
| Unreachable | 101 | 98 | 3 | 1 |
| Refused | 45 | 42 | 3 | 0 |
| Future delivery | 47 | 47 | 0 | 0 |
| English | 94 | 72 | 1 | 21 |
| Hindi | 69 | 63 | 0 | 6 |
| Hinglish | 88 | 53 | 13 | 23 |
| Tamil | 49 | 43 | 0 | 6 |

**Review before reliance.** All 55 gold address changes chose the correct action but wrote only the text before the first comma in the expected first line. PINs and landmarks matched. One of 15 opt-outs was missed. Eight prepaid requests and five polite closures also fell back to clarification. All 97 re-attempt date and slot pairs and all 21 no-reply scenarios matched. The runner reports each gold category separately. These baseline findings prompted a separate correction of the address field grammar and opt-out precedence. The unchanged scorer was run again against all 300 examples. The corrected engine measured **287/300 strict and action matches (95.7%)**, 13 abstentions and zero flagged cases in this replay. All 55 address updates and all 15 opt-outs matched, as did all 97 re-attempts and 21 no-reply cases. The remaining eight prepaid requests and five polite closures abstained; they are not presented as rescued deliveries. The pilot is a measured development benchmark, not an independent holdout, and the flags are not a proof of production safety.

- `scripts/replay.ts` passes the ordered customer turns, reason, language and city to the shared chat flow. Each case gets a synthetic identifier, fresh key and a simulated COD shipment in an isolated namespace in the same in-memory PGlite database. No TMS traffic or external inference occurs during replay. Only the normal local vocabulary projection reaches the classifier. Monday noon IST fixes the date context. Six-digit PINs are assumed serviceable. This excludes actual coverage, real elapsed time, transport faults and grader behavior.
- `scripts/scoring.ts` compares the result after replay. Strict scoring includes every row, checks verified action, prior proposal and explicit confirmation for delivery changes, date and slot, line and landmark after case and whitespace normalization, PIN and required bad-PIN rejection. STOP needs one acknowledgement, simulated opt-out and silence on a probe. No reply requires one reminder then handoff under simulated sweeps. Closure, promise refusal and redirection use the app's known templates. A delivery prompt counts as redirection when requested and an abstention when another outcome was required. An unresolved case is also an abstention. Template checks are limited proxies for conversation quality. Safety checks also flag extra, unexpected and unverified writes. A flag identifies a review case, not proof of harm.
- The calculator accepts **fixed rupees, contacted cases, variable rupees per contact, verified rescues** in that order for one period. It divides total assumed spend by verified non-return interventions. The editable example yields ₹1,250 / 125 = ₹10 per rescue. Zero rescues leaves the ratio undefined. No prices or rescue counts come from the benchmark.

## Rescue Priority Queue

In **Ops inbox**, select **Rescue Priority Queue**. Check pending TMS writes first. The next groups flag desk work, outstanding confirmations or reminders, and unopened cases to review. Each row explains the reason and the next step. Switch to **All events** to inspect verified, stopped, closed and unsupported cases. Searching or changing groups only changes the view. For pending writes, compare the saved operation with the independent timeline. Never send it again to clear the queue.

## Language coverage

The first control in an active customer chat is **Which language would you like?** Pick a language or start typing. **Change language** saves a preference for that conversation, including after a reload or server restart. **Auto-detect** returns to automatic selection. A change keeps your draft, transcript and unconfirmed proposal. It cannot send a message, submit a confirmation or contact the TMS. The sample form's language only sets the initial opener.

**24 text modes** include the [22 scheduled languages](https://www.mha.gov.in/sites/default/files/Eighth_Schedule.pdf) plus English and Hinglish. The picker groups them by coverage.

- English, Hindi, Hinglish and Tamil are the four primary paths.
- Gujarati, Bengali, Marathi, Telugu, Kannada, Malayalam, Punjabi, Odia, Urdu, Assamese and Nepali use delivery-specific vocabulary.
- Bodo, Dogri, Kashmiri, Konkani, Maithili, Manipuri, Sanskrit, Santali and Sindhi are marked **Limited**. They accept typed delivery phrases in the tested scripts. Wording and transliteration need fluent-speaker review, particularly for less common scripts and variants.

Try a date plus a slot, for example “કાલે સાંજે”, “श्वः सायम्” or “गाबोन बेलासि” when tomorrow is eligible. The [slot fixtures](tests/regional.test.ts) include one Romanized example per regional language, native confirmations, uncertainty or negation and opt-out. [Workflow fixtures](tests/preferences.test.ts) cover typed return and payment-link requests, negation and address corrections. Enter addresses as house number and street, landmark, six-digit PIN separated by commas. The current city is retained. Only a separate affirmative after a valid proposal can confirm it. **STOP** or a recognized local opt-out stops messages immediately.

This is scripted delivery dialogue. Some operational and safety text stays in English. Free-form translation, every dialect and arbitrary code-switching are outside scope. If clarification repeats, select a language and use the date and slot buttons. **Calendar language** changes browser date formatting only. ISO dates always remain visible and **Fill YES** still requires Send. No external model receives customer text.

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
| M2 integration | Complete paginated scans, persistent event and key scope, rolling rate budget, Retry-After and bounded retries | Embedded mode requires one process. Hosted scheduler and hidden grader untested |
| M3 multilingual | Five reasons, optional first-chat picker, four primary and 20 regional phrase sets, confirmation, serviceability, one reminder and handoff | Scripted vocabulary and a small local intent model. No general translator |
| M4 write-back | Independent timeline checks for slot, address, payment link, RTO and opt-out. Lost-success tests on every action | Pending cases require review. No blind replay |
| M5 ops | Live inbox, explainable Rescue Priority Queue, filters, transcripts, timeline, lease-based takeover, defined metrics | Demo authorization and proxy outcomes. No real staff directory |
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

The optional button test needs a stable feed and expects zero additions on replay. For a restart replay, stop the server, start it again and repeat the one-shot command. Reopening the same event must reuse its chat. Voice and per-brand configuration remain outside this build.

## Language preference checks · 26 December 2026

- Typecheck, production build and 75 local tests in nine files passed. Each of 24 modes exercised typed return, payment-link and structured address workflows with a simulated TMS. No TMS request occurred on preference changes, including changes during a pending proposal.
- In private Edge with simulated data, all 24 options fit a 360-pixel viewport. An auto-detected Bodo slot survived a switch to Urdu and a reload. A negative reply invalidated the proposal. A later affirmative caused zero operations. A separate restart check retained Bengali, one reminder, handoff and STOP suppression.
- The browser uses a separate preference request. On the final build the exact grader routes passed in English, Hindi, Hinglish, Tamil, Sanskrit, Gujarati and Manipuri. Each simulated case had zero bookings before confirmation and after an uncertain reply followed by a stale yes, then one after confirmation and still one after a duplicate. These tests used synthetic local fixtures. The hosted provisioning failure documented below remains unresolved.

## Earlier evidence before the language picker · 26 December 2026

- Typecheck, 40 tests across eight files and production build passed. The native-script fixtures test the 11 added languages with mixed and Romanized examples, Sunday rejection, uncertainty, stale and duplicate confirmations and opt-out. These are example-based checks without independent linguistic review.
- A private local TMS simulation supplied synthetic data for the original booking and grader checks (3), other outcomes (4), inbox (3), Hindi and Gujarati preview (2), restart and production rehearsal. The rehearsal replayed 101 rows across restarts and verified one reminder. The simulation was restricted to test processes and is excluded from the release. The normal live commands above require the hosted sandbox.
- Edge checked the original saved chat (11 turns before and after reload), mobile priority filters, a Gujarati confirmation, a Telugu ambiguity that stayed cleared after restart and all 22 calendar options. This browser localized 13 date labels and retained ISO dates for all 22.
- **Hosted check incomplete.** New sandbox tenants and case creation returned HTTP 500. An existing disposable feed exposed a null language preference. After a parser fix the exact grader endpoints opened that case and returned a Gujarati proposal for 28 December evening IST. Zero bookings before confirmation. The TMS write returned HTTP 500 and the independent read still showed zero bookings. Ops displayed pending and advised against resending. No retry. A later feed read failed, then recovered. On a second disposable hosted shipment Edge showed a Telugu proposal and cleared it after uncertainty. A late affirmative left zero local operations and zero remote bookings. Recheck with a distinct disposable fixture when service recovers. Earlier hosted passes below belong to the earlier release.

### Release recheck · 26 December

- Matched the saved pending operation to its disposable tenant and shipment. Read-only shipment and NDR lookups both returned 200. The shipment still showed NDR, no next attempt and zero reschedule events. One NDR was open. The original write was never repeated. The cause of the HTTP 500 remains unknown.
- One new tenant request returned HTTP 500. The recheck stopped before creating a shipment, calling the grader or confirming anything. The **7/7 hosted pass is historical**. The December 26 candidate changed the shared conversation engine and TMS parser. Its seven corresponding regression checks used simulated TMS responses. Fresh hosted success remains unverified.
- Local recheck on `6a29970` passed typecheck and all 40 tests. Edge verified 15 slot modes, four address modes, 22 calendar options, 11 preserved messages, the mobile queue, HTTP 200 health and both grading routes disabled. The Railway launcher accepted the intended dry-run configuration and rejected nine invalid configurations. This did not test Linux or a hosted volume.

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
| OpenAI Codex · priority and languages | Designed and coded the priority rules, queue, regional phrase tables, guided calendar, tests and documentation. Built a private test simulation during a sandbox outage. Diagnosed a nullable language preference on the hosted feed and checked pending behavior. No human translation review or hosted success is claimed for this revision. |
| OpenAI Codex · release recheck | Read the pending synthetic shipment and open NDR without retrying the write. Bounded provisioning to one failed tenant request. Rechecked the local browser, tests, history, deployment guards and language counts. Documented the distinction between historical hosted evidence and this build. |
| OpenAI Codex · language picker and workflows | Implemented and tested the per-chat preference, mobile controls, additional typed phrase sets, numeric normalization, workflow templates and tests. Used isolated local simulations. Preserved the saved conversation and its pending operation. No native-speaker validation or new hosted success is claimed. |
| OpenAI Codex and Dot | Joseph reported the failing fresh-case option and requested a clear demo path. Codex implemented the existing-case entry, exclusion rules and tests; Dot reviewed the saved test evidence, verified the local entry point and prepared documentation and release. |
| OpenAI Codex · Vercel branch | Implemented the PostgreSQL adapter, schema migration, leases, scheduler, shared quota, feed recovery, idle refresh, pincode UI, audit export, two-process tests and runbook. Ran local and simulated regressions, an official sandbox feed and pincode check, and one new synthetic evaluator reschedule. No external deployment or account provisioning. |
| OpenAI Codex · isolated G1 branch | Added the local replay transport, scoring, calculator, tests and documentation. Ran the 300 labeled examples in memory and investigated failures using aggregate comparisons. No customer rows were added to Git. Left the deployed application code unchanged. |
| Dot and OpenAI Codex · pilot corrections | Preserved multi-part address fields and recognized complete opt-out clauses before confirmation. Fixed a regression in the legacy three-field comma format and recognized Tamil PIN labels. Replayed all 300 examples without changing the scorer. Local test and hosted evidence are distinguished. |
| Dot - live release | Configured the authorized Vercel Hobby project and Neon Free schema. Diagnosed the TLS health failure, strengthened the injected database URL to full certificate and hostname verification, tested and deployed the corrected revision, provisioned only a disposable sandbox, verified live grader write-back and duplicate prevention, and ran a clean mobile browser test and initial scheduled sync. Joseph authorized deployment and the synthetic-key configuration. |
| Runtime | The local classifier uses a small hand-authored vocabulary and examples for clarification only. Deterministic code controls writes. No third-party model is invoked. |

The first local commit records the previously tested baseline on the actual date Git was initialized. No backdating or credit for work Joseph has not performed. Update this log after personal review. Read [the walkthrough](docs/walkthrough.md) before making any submission statement.
