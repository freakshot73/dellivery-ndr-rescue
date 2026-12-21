# Dellivery NDR Rescue

## Open events and the ops inbox

```text
Node startup timer ───────┐
CLI or UI → /api/inbox/poll ─→ poll → GET /v1/ndr → publish complete snapshot
                                                            ↓
Ops inbox ← GET /api/inbox ← inbox rows joined to chats and operations
Open chat → POST /api/inbox → openEvent → start → shared conversation engine
```

The server's optional timer lives in `instrumentation.ts`. The timer, local CLI and manual button share one poll function and one in-process guard per tenant. The CLI calls the loopback server to avoid concurrent PGlite writers. The guard is released on completion or failure. A server crash drops only in-flight progress. The previous committed snapshot survives.

A scan starts at `GET /v1/ndr?status=open&page=1&per_page=50`. The paginated response omits row status in the observed sandbox. The filter supplies that scope. Zod discards customer, address and item fields. Follow the actual `next_page` until null. Repeated page numbers, wrong page numbers, an incomplete total or inconsistent AWBs for one ID abort the scan. Stage minimal rows in memory. On success, one transaction retires the prior open set, inserts unseen events and marks the current IDs present. This keeps deduplication history when a row disappears and returns. No closure or rescue is inferred. The snapshot assumes source event metadata is immutable. A changing offset-paginated feed can shift between requests, so the next run always starts at page one.

The key for queue membership is the provisioned tenant ID plus `ndr_id`. Local credentials scope chat access by key fingerprint. A unique expression index on tenant fingerprint and the saved NDR ID replaces the old unique AWB constraint without replacing earlier transcripts. Key rotation and multiple app processes are outside this local setup. Before opening a case and again before a confirmed write, the engine checks that the AWB still has the expected open NDR. The polling path makes GETs only. It cannot create a chat, turn, booking or external customer message.

## Confirmed booking

```text
Browser / and /ops  →  /api/chat             ┐
                                             ├→ lib/engine.ts → lib/policy.ts
Grader               →  /api/eval/...        ┘       │
                                             ┌───────┴─────────┐
                                       lib/db.ts          lib/tms.ts
                                       PostgreSQL        hosted sandbox
```

## Follow a single message

1. `start` uses `GET /v1/ndr?awb=...` to find exactly one open customer-unreachable NDR. It checks `GET /v1/shipments/{awb}` for eligibility. The page displays the saved opening. The grader supplies its own key.
2. `decide` in the policy module recognizes a day and slot. It calculates IST calendar days, permits today through day three and rejects Sundays. A correction replaces the pending selection. An ambiguous message clears it. A standalone affirmative requires a current proposal. STOP suppresses local replies.
3. `turn` serializes turns per conversation. It reads a fresh shipment before writing, validates the date again and saves the confirmation, immutable request, fresh operation key and timeline baseline in one transaction. A unique operation per chat prevents two writers winning the insert.
4. Only the code path after that insert calls `POST /v1/shipments/{awb}/reattempt`, carrying the saved Idempotency-Key, date, slot and note. A separate random note reference links the operation to the event without revealing the key. Neither API callers nor message text determine the TMS URL.
5. `reconcile` reads the shipment up to three times. The observed sandbox contract provides a scheduled status, a next_attempt with date and slot, and timeline entries with at, event and detail. `matches` requires the expected status, exact next slot and a single new REATTEMPT_SCHEDULED entry whose detail matches the date, slot and unique note. HTTP success alone is insufficient.
6. On missing evidence, leave the operation pending. An ops refresh or a repeated confirmation reads again without replay. This includes crashes between the database commit and network send. The cost is that an unsent operation might require manual review. The app does not infer non-commit from a missing event.
7. Ops loads the durable transcript, write receipt and a fresh sanitized projection of the shipment. “Verified” records what the app observed at verification time. The independent read shows the current TMS state. A scheduled re-attempt is not proof of successful delivery.

## Data model and limits

| Store | Key | Contents |
| --- | --- | --- |
| chats | UUID, unique tenant fingerprint and NDR ID | NDR ID, encrypted credential, turns with timestamps, proposal, local stop flag |
| operations | Chat ID primary key, unique token | Stable idempotency key, request body, event baseline, receipt and verification state |
| inbox | Tenant and source NDR ID | AWB, reason, attempted time, open-snapshot membership |
| feed_runs | Tenant | Last completed sync and sanitized error |
| budgets | Key fingerprint | Request timestamps and shared pause deadline |

Drizzle runs parameterized SQL against disk-backed PGlite. Tables and indexes are initialized on first use. A single process owns each database and the local lock and rate-limit state. Separate databases hold demo and live-test data. Use a shared PostgreSQL service and distributed request budget before scaling.

The [official hosted sandbox](https://d2fx6o52qv8n2b.cloudfront.net/) is the only remote TMS. The app reserves up to 30 requests per minute per key over a rolling minute. The budget survives restart. Feed requests wait once 25 slots are in use, leaving up to five for interactive requests. GETs use up to four attempts with exponential backoff and jitter. A 429 pauses that key according to Retry-After. The test observer and the independent test reader are separate from this limiter. The single-AWB path rejects ambiguous, paginated matches.

The API docs describe keyed writes but do not specify retention or replay responses. The observed timeline detail format could change. A changed format keeps the operation pending. Keeping the original payload and key supports investigation without automatic replay.