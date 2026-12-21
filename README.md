# Dellivery NDR Rescue

Open NDR inbox and first working flow for the India AI Open FDE Build track. A customer with an open CUSTOMER_NOT_REACHABLE event chooses a delivery slot in Hinglish. The app asks for confirmation, makes at most one scheduling request and checks the shipment independently.

Local Windows build for disposable sandbox data only. No model call, real messaging, deployment or submission.

## Run on this PC

Use Windows PowerShell, Node 24 (tested with 24.21.0), npm and Microsoft Edge for browser tests. Internet access to the official sandbox is required. No Docker or external database setup is needed.

```powershell
Set-Location -LiteralPath 'C:\path\to\Dellivery-NDR-Rescue'
npm.cmd ci
npm.cmd run build
npm.cmd start
```

Dependencies and a build are already present on Joseph's PC. For a normal restart, just run `npm.cmd start` from the project. Stop it with Ctrl+C. For editing, run `npm.cmd run dev` instead. Use only one local app process at a time.

1. Open [the local app](http://127.0.0.1:3000). Click **Open chat** on the prefilled synthetic AWB.
2. Try **Haan, kal shaam aa jaana**. If tomorrow is Sunday, choose **parso shaam**. You can also click an eligible date and add **subah**, **dopahar** or **shaam**.
3. Confirm that the reply shows the right date and slot. Click **Open ops timeline** and check that no booking is visible. Return via **Chat**.
4. Type **Haan, confirm kar do**. Check **Ops** again and compare the write status, latest TMS slot and timeline. Try sending the same confirmation again. An existing operation cannot launch another write.
5. If the status is pending, use **Refresh from TMS**. This makes a read. A temporary failure, a mismatched event or an uncertain booking is never permission to send again.

For another unbooked case, stop the server and run the following. This creates a disposable NDR, changes the prefilled AWB and preserves earlier transcripts. Open the home page without an old conversation query string.

```powershell
npm.cmd run seed
npm.cmd start
```

## Ops inbox and automatic polling

Open [Ops inbox](http://127.0.0.1:3000/ops). The table shows the last complete open feed. Search by AWB, filter by reason or workflow status and page through the results. Age is measured from the delivery attempt. Open or resume chat on a customer-unreachable row. Unsupported rows remain visible for manual review. The inbox never contacts anyone. Opening a supported case saves a local chat. Only explicitly confirming a slot can request a synthetic booking.

Choose one server mode from the project directory. Stop a running server before switching modes. After a code change, build again first.

| Command | Behavior |
| --- | --- |
| `npm.cmd run start:poll` | Starts one local Next server. The server scans at startup, then five minutes after each scan finishes. It runs with the browser closed while the process and PC are active. |
| `npm.cmd start` | Same app with automatic polling off. Use **Sync feed** or the command below to refresh. |
| `npm.cmd run poll` | Runs one scan via the running server and exits. Use a second terminal or local scheduler. It never starts another database process. |

For Windows Task Scheduler, use the same Windows account, set **Start in** to the project directory and run `npm.cmd` with arguments `run poll`. Keep the local server running. If you change `PORT`, use the same value for both commands. No task has been installed. The client authenticates locally using a token derived from the Windows-protected app secret. It sends no credential on the command line. Exit 0 means success, 2 means another scan already owns this tenant, and 1 indicates failure or an unavailable server. The client stops waiting after ten minutes. Check the inbox before starting another run.

A full scan can take several minutes. The browser refreshes the local list every five seconds. Closing the page does not stop the server timer. A failed scan leaves the previous snapshot and an error in the inbox. The source provides open events, so an entry falling out of a complete snapshot does not prove delivery.

### Repeat the restart check

1. Run `npm.cmd run start:poll` and leave the browser closed until the scan finishes. Visit `/ops` and check the last completion time. A second terminal running `npm.cmd run poll` during an active scan should report a busy exit.
2. In another terminal in this folder, run `npm.cmd run test:inbox`. Edge opens the prefilled demo AWB from the queue, then reopens the same conversation. The test expects an unbooked demo AWB in the synced feed and at least 30 rows. If needed, stop the server, run `npm.cmd run seed`, and repeat step 1.
3. Restart with `npm.cmd start`. From the second terminal, run `npm.cmd run poll`. On an unchanged feed, the new count should be zero. Run `npm.cmd run test:inbox` again and check the same chat opens. For a full manual button replay, use the following while manual mode is running and the feed is stable.

```powershell
$env:CHECK_INBOX_SYNC='1'
npm.cmd run test:inbox
Remove-Item Env:CHECK_INBOX_SYNC
```

## Requirements status

| Area | Implemented locally | Remaining |
| --- | --- | --- |
| M1 Discovery | Source review, documented scope and risks | Final discovery note |
| M2 TMS | Authenticated open-feed polling, durable deduplication, pagination, shared rate budget, read retries and protected re-attempt | Other actions and live deployment verification |
| M3 Conversation | Hinglish unreachable flow with separate confirmation | Other languages, reasons, reminders and escalation |
| M4 Timeline | Verified re-attempt and independent shipment read | Other outcomes |
| M5 Ops | Searchable, filterable inbox, age and status, transcript and timeline | Human takeover and metrics |
| M6 Safety | Minimal queue data, local STOP suppression and restricted credentials | TMS opt-out, broader safety and deployment controls |

All results are local against a synthetic hosted sandbox. No claim of live-link assessment completion.

## Tests

Stop any running development server before building. The offline suite needs no tenant. The live suite starts its own production server on 127.0.0.1:3185 with the grader flag enabled, uses a separate database and disposable regression tenant and schedules real **synthetic sandbox** shipments. Do not run it with real data. It needs Edge and a current build.

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run test:live
```

Each live run uses three fresh synthetic cases. The loss test discards a successful response inside the transport for one designated AWB. The normal launcher turns this off. The observer writes only the word "send" for each test re-attempt attempt. The tests compare counter deltas with fresh GETs against the hosted TMS. A real upstream outage or a noncommitting 5xx may cause a live test to fail. Inspect the outcome before using a new test case. There is no automatic POST replay.

### Inbox and regression evidence · 21 December 2026

- The production build, type check and all 14 offline tests passed. Controlled tests cover tenant isolation, distinct source events for one AWB, nonsequential pagination, overlap, stale snapshots, 429 Retry-After, four attempts on 503 and the rolling quota. The 429 and 503 assertions are simulated.
- With no browser open, the startup scan found 2,001 distinct events and zero linked chats. The observed mix was 758 supported cases and 1,243 for manual review. A concurrent CLI invocation returned 2.
- Edge tested navigation, pagination, manual review restrictions, no-match recovery, mobile width and chat reuse. It opened exactly one local chat. After a process restart, the CLI completed 41 pages, 2,001 unique rows and zero additions, with exit 0. The sorted event-to-chat associations had the same fingerprint before and after restart, replay and reopening the chat.
- Three original hosted regression tests passed in 12.5 seconds on an isolated tenant. They cover the ordinary and dropped-response journeys and both exact grader routes with concurrent confirmations.
- Both Edge inbox tests passed in 1.1 minutes with the optional manual sync enabled. The first manual run checked an unrelated empty page alert. The rerun checked the inbox error region and confirmed a completed replay with zero additions. A direct database count after shutdown found 2,001 stored events, 2,001 distinct tenant/event pairs, one linked chat and zero linked write operations. Source, static assets and test output had no direct matches for either disposable API key.

### Earlier booking results · 21 December 2026

- TypeScript and production build succeeded. Eight offline tests passed, including IST midnight, Sunday, date bounds, confirmation, disabled routes and ambiguous 500 recovery with an in-memory database.
- Two complete live runs passed, three tests each. The final run took 7.7 seconds. Two Edge journeys per run verified zero sends before confirmation, one afterward, one after repeating confirmation, persisted transcript and independent TMS reads. One journey discarded the successful HTTP response. The grader test checked exact response keys and concurrent confirmations.
- Reopening the stopped test database after both runs found six verified operations with six distinct keys and six transcripts, including two injected losses. A separate manual browser run verified HTTP 200 and a new REATTEMPT_SCHEDULED entry.
- The disposable key was absent from project source and static browser assets in a direct scan. No actual customer records were used. The tests do not establish the sandbox's idempotency retention period or a universal exactly-once guarantee.

## Local credentials and grader

The launcher provisions a disposable tenant if missing. Windows DPAPI protects the tenant, demo AWB and app encryption secret for this Windows account in `.local/`. The server encrypts stored conversation credentials using AES-GCM. Transcripts are stored locally as entered. Use synthetic text only. This is a OneDrive path, so local files can sync. Never share this directory wholesale or open a running database from another device. Git ignores local state, dependencies, build output, environment files, test output, ZIPs and JSONL. Keep the pilot pack outside the repo.

The app binds to loopback. There are no test logins. Do not expose this local server to the internet. Both hooks return 404 by default. To enable for a local grading session, set `$env:EVAL_ENABLED='true'` before `npm.cmd start`. After stopping it, run `Remove-Item Env:EVAL_ENABLED` to clear that shell variable. Never include credentials in shell history.

| POST | Request fields | Response fields |
| --- | --- | --- |
| `/api/eval/conversations` | `{awb, tms_api_key}` | `{conversation_id, messages: [{text}]}` |
| `/api/eval/conversations/{id}/messages` | `{text}` | `{messages: [{text}]}` |

The second route waits for the write and bounded verification. Unclear results get a pending reply. Use [ARCHITECTURE.md](ARCHITECTURE.md) to trace each step.

## Scope and exercise

Each inbox row refers to a source NDR. Only the customer-unreachable reason opens a chat. STOP silences the local conversation. TMS opt-out, reminders, other reasons and languages, full ops takeover, analytics, production access control, and deployment remain future work.

**Joseph's exercise** — In `lib/policy.ts`, add `savera` to the slot recognition pattern and to the morning mapping. In `tests/reattempt.test.ts`, add a Friday case where `kal savera` proposes Saturday morning. Run `npm.cmd test` and explain why adding the word to only the first pattern would select the wrong slot. Explain why neither pattern can trigger the POST.

## AI usage log

| Date | Contributor | Work and verification |
| --- | --- | --- |
| 21 Dec 2026 | Joseph | Selected the first journey, approved the recovery strategy and set privacy, scope and verification requirements. Personal review and walkthrough practice remain to be done. |
| 21 Dec 2026 | OpenAI Codex | Read the brief and sample structures, proposed the design, generated this slice's application code, launcher, tests and documentation, diagnosed environment issues, ran browser and hosted checks, and recorded results. Chose embedded PostgreSQL for local use and added an opaque note reference after checking the sandbox timeline. No runtime LLM. |
| 21 Dec 2026 | Joseph | Directed the polling and inbox scope, including replay, rate limits, synthetic data boundaries and browser checks. |
| 21 Dec 2026 | OpenAI Codex | Implemented the event identity migration, shared quota, polling, scheduler command, inbox UI and tests. Verified live pagination, restart replay, browser navigation and the earlier booking and grader flow. Chose five minutes between scans and a five-request interactive reserve. Joseph's independent review remains pending. |