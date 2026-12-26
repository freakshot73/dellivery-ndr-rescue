# Architecture

One Next.js and TypeScript app supports two storage modes. Without DATABASE_URL, use a single process and durable PGlite disk. On Vercel, use shared PostgreSQL over verified TLS. Run the schema migration before traffic. The Node instrumentation timer is disabled on Vercel and whenever DATABASE_URL is set. No cloud file fallback.

```text
              Local timers or authenticated schedule
                  feed scan | reminder sweep
                             v
Hosted NDR feed → inbox → local chat ← browser / evaluator
                    |         |
                    |   conversation engine ← desk ownership
                    |         |
                    |   rules and confirmation
                    |         |
                    |   durable operation → hosted TMS
                    |         |                |
                    +---- ops timeline ← independent GET
```

## Three entry points

- `app/api/chat` accepts a sandbox AWB or an existing local conversation. `app/api/samples` creates an explicitly selected synthetic example. Its test-case POST has no automatic retries.
- `app/api/eval/conversations` uses the supplied key exclusively. It returns an opaque conversation ID and text messages. Its child route waits for the write and bounded reconciliation. Both are flag-gated. The demo inbox is scoped to the configured demo tenant.
- `app/api/inbox` exposes the minimal event projection plus workflow status. Opening a case revalidates the current event through the same engine. `app/api/desk` uses an HttpOnly, signed, same-site session and matching request origin. Public-origin mode requires a desk passcode. Local mode has a demo join button.

## Stored state

| Table | Identity and invariant |
| --- | --- |
| inbox | Tenant ID and source ndr_id. AWB, reason, attempted time and membership of last complete snapshot. |
| feed_runs | Last successful scan and sanitized failure per tenant. |
| chats | UUID, unique key fingerprint and NDR ID. Encrypted TMS credential, language, reason, masked turns, proposal, encrypted address draft, contact fingerprint, opt-out operation, reminder, handoff, owner and audit history. |
| operations | One primary resolution per chat. Unique operation token, pre-write event baseline, fixed payload, receipt, state and verification time. Non-slot payloads are encrypted. STOP uses its own persisted token so it still works after resolution. |
| budgets | Rolling timestamps and Retry-After deadline per key fingerprint. |
| runtime_locks | Resource name, random holder and expiry. Database time decides the winner. |
| feed_checkpoint | Last resumable page boundary by tenant, containing only event projections. |
| suppressed | Keyed contact fingerprints. Use the phone when available, otherwise AWB. |

A new failure on the same AWB can start a new conversation. A unique expression index replaced the earlier AWB constraint while preserving existing transcripts. Secrets use AES-GCM with a server-only key. Keep this key stable across restarts. A key rotation requires migration.

## Polling and timing

`lib/inbox.ts` follows the actual next_page until null. Zod drops customer details from the list. It stages the minimal rows in memory, checks for loops, invalid page numbers and incomplete totals, then publishes a full snapshot atomically. Older IDs stay available for deduplication. A disappearance alone does not establish delivery. Offset pagination can shift while reading. Retry a failed scan from page one.

In embedded mode one in-process guard covers CLI, timer and button. The one-shot CLI authenticates to the running server, avoiding concurrent database processes. `lib/budget.ts` serializes reservations. All app requests share 30 requests per rolling minute per key. Polling waits at 25. A 429 pauses that key. GETs allow four attempts with jittered backoff. Each network attempt has a ten-second timeout. Browser refresh reads local data. Ops timeline refresh also reads the shipment.

Intake alone never creates a chat or writes back. With embedded automatic polling on, a separate worker checks each minute for up to five still-uncontacted, supported failures from the last 30 minutes. A persisted check timestamp prioritizes untried events before the oldest retry. An unsupported reason remains in the inbox without consuming a worker slot. It rereads eligibility before starting local chats. Old backlog is manual. The server checks unanswered chats every 30 seconds. One reminder is due 30 minutes after opening and handoff 30 minutes later. These intervals are configurable in source, chosen for this pilot. Each transition uses a lock, reread and committed state. No external messages leave the app.

### Serverless scheduling and concurrency

- `lib/db.ts` uses a four-connection pool per runtime. The 330-second chat and worker leases outlive the 300-second function limit. Release compares the holder token. Chat saves compare revisions and the first operation is inserted in the same transaction. A crash after saving intent can leave a pending record, even if no send occurred. Reads are safe to repeat. A missing receipt never authorizes a second write.
- `lib/budget.ts` uses one short transaction and row lock per key fingerprint. It reserves before every call, using the database clock for expiry. Sleeps and network calls happen after commit. Async request deadlines defer long rate waits. A serverless scan checkpoints every ten pages, resumes within 45 minutes after deferral or interruption and discards invalid scans. No partial rows reach the queue. Pagination is still subject to changes at the source.
- `POST /api/jobs` checks the scheduler bearer credential, refuses non-production Vercel environments, claims a sweep lease and deduplicates authenticated execution IDs for a day. A direct invocation without an ID has a one-minute cooldown. Cron sweeps have a 255-second working budget. They process up to 50 due demo reminders or handoffs, read up to three pending demo shipments, scan the feed and revalidate up to ten eligible new chats. A 30-minute overlap from the last completed snapshot protects recent outreach across late scans. Existing eligible rows stay marked until handled or absent. Later sweeps revisit persisted work. Neither a precise wakeup nor a fixed processing latency is guaranteed.
- The demo scheduler never uses a grader key. Independent grader cases reconcile on confirmation or a later message. In Ops, manual serverless sync requires a signed desk session and a two-minute cooldown. Each visible active inbox checks its version every 30 seconds. The version changes on completed scans, errors, chat inserts or revision increments. A hidden or five-minute idle tab pauses refresh. The server remains responsible for scheduled work.
- `POST /api/serviceability` sends a six-digit PIN to the [official sandbox](https://d2fx6o52qv8n2b.cloudfront.net/) via `GET /v1/pincodes/{pincode}`. Only a matching response with both valid and serviceable true passes. Transport and schema failures stay unknown. `GET /api/desk/export` authorizes a signed operator session and demo tenant, then constructs an allowlisted, text-free JSON timeline from stored decisions. It does not dispatch or infer a courier action.

## From text to a write

1. `lib/dialogue.ts` selects a reason-specific opener in the preferred language and recognizes language changes. Deterministic patterns collect a slot, return, payment switch or address. Corrections replace the proposal. The current city is retained. The PIN must have six digits and pass the hosted serviceability check both before a proposal and before a write.
2. `lib/safety.ts` filters transcript inputs and blocks prohibited operator text. A tiny local multinomial naive Bayes classifier receives only allowlisted tokens after masking. It can select a slot clarification. Low confidence falls back to the reason prompt. It has no network access or action authority. No external model, API key, raw prompt log or paid service is required. Rules cover a limited vocabulary and cannot certify arbitrary free text as anonymous.
3. An explicit separate confirmation is required. The engine rechecks NDR identity and shipment state. Dates are today through day three in IST, excluding Sundays. STOP takes precedence even during takeover. It commits local suppression and one acknowledgment, then attempts the opt-out. An outage cannot re-enable chat.
4. Save the immutable payload and stable key before POST. Concurrent confirmations serialize. Never replay an uncertain write. On a missing receipt, 5xx or normal success, read up to three times. Require a single new matching timeline entry plus the evidence below. Duplicate turns and ops refresh can reconcile without another POST.
5. An unverified operation remains visible for review, including a crash between commit and send. This favors avoiding duplicate courier work over automatic recovery of unsent operations. The sandbox does not document how long keyed deduplication lasts.

| Action | Independent evidence from the hosted sandbox |
| --- | --- |
| reattempt | REATTEMPT_SCHEDULED status and event, exact next date and slot, echoed unique note |
| address | ADDRESS_UPDATED plus matching line1, landmark, city and PIN |
| payment-mode | PAYMENT_LINK_SENT plus PREPAID_PENDING. Funds have not been verified. |
| rto | RTO_CONFIRMED status and event with echoed unique reason |
| opt-out | CUSTOMER_OPTED_OUT and opted_out true |

## Language selection and typed delivery requests

The browser and grader use the same engine. A null or missing language preference falls back to Hinglish. For regional demo cases the server requests a documented English sandbox fixture, then applies the selected language locally. No regional codes or extra fields go to the TMS. The evaluator contract stays unchanged.

The first customer control can send a same-origin `PATCH /api/chat` containing only a conversation ID and language code. The server validates the allowlist and tenant under the conversation lock. It saves a preference and reply language in the existing chat JSON. No transcript turn, model invocation, TMS request or operation update occurs. The message composer keeps unsent text. The selected prompt is view-only. Automatic refresh discards stale reads across a local change. Choosing Auto-detect removes the override. Graders never need the picker.

`lib/regional.ts` matches normalized phrases for slots, returns, payment links, negatives, affirmative replies and STOP. The picker resolves shared words and pins the reply language. Some spelling and script variants require explicit selection. Native decimal digits are normalized for dates and structured addresses. The original masking and encryption rules still apply. The shared engine reuses the IST policy, PIN validation and independent write verification. Unclear input clears a proposal and asks for clarification. STOP takes precedence over ownership. Language changes do not release the desk or authorize a write.

## Reviewer demo entry

The home screen reads a small, reason-grouped projection of the saved inbox. Candidate selection excludes all AWBs with local chat history and the prefilled example, and requires a matching unique open NDR. On click the server revalidates the candidate, checks eligibility against the TMS, and rejects stale or already-open cases. The read and open do not perform a delivery write. A separate advanced sample creator uses the organizer fixture endpoint; an error is surfaced without automatic replay. Ops filters can still be opened directly.

## Rescue Priority Queue

`lib/inbox.ts` projects the latest actor and time, lease, proposal, reminder, suppression and operation status from stored records. It does not send transcripts or credentials to the list. `lib/priority.ts` ranks the filtered snapshot independently of the worker. Pending primary operations take precedence even if a person owns the case. Next come expired leases, handoffs and unanswered customer messages, then confirmations outstanding for 30 minutes, unanswered reminders past 30 minutes, overdue first reminders and supported unopened events. Each level sorts oldest relevant timestamp first, then by source event ID. The visible age column measures time since the failed attempt.

Stopped, closed and verified work stays out of this view. New feed rows are candidates until opening verifies shipment and contact eligibility. An active owner with no waiting customer is omitted. The view never contacts anyone, schedules reminders, changes ownership or retries a write. The two 30-minute thresholds match the worker cadence for unanswered chats. Outstanding confirmations are a review hint only.

## Ops and limits

A 15-minute lease identifies one operator session. Replies renew it. A lapsed owner keeps the bot paused until someone claims or releases. Takeover clears the outstanding proposal. Customer messages are saved while the bot is paused. The browser reuses a UUID on a failed send. The chat remembers the last 64 browser request IDs across restart and release. A fresh send after release can make a new proposal. The durable one-operation constraint is independent of this short replay history. STOP and closed conversations block replies. Operators have no direct TMS-write button.

Metrics include all saved demo conversations, regardless of filters. Contacted means a local opener exists. Resolved means a verified primary operation, including confirmed RTO. Rescued percentage divides verified non-return interventions by contacted cases. The median uses opener-to-verification durations for resolved cases. A stopped contact alone is not counted as resolved.

This is a synthetic demonstration. Only the external database path supports multiple app processes. Do not put real customers or real payment links in this build.