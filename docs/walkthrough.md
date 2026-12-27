# Joseph’s walkthrough and repeatable checks

Use synthetic examples only. These are preparation notes, not a record of anyone completing the interview. Open the live demo at https://project-9fpbr.vercel.app. Use an unopened case and a privately supplied reviewer desk code where authentication is needed. The live deployment already passed an independent synthetic reschedule and repeated-confirmation check; rehearse the sequence personally before the one-attempt walkthrough.

## Five-minute demo

1. Open the home page in a private window. Pick **Customer unreachable**, click **Open existing case**, then choose **Hinglish** in the chat. Try “Haan, kal shaam aa jaana”. If tomorrow is Sunday choose “parso shaam”. Read the exact proposed date. The initial haan must not commit anything.
2. Open the ops timeline. Check the saved transcript and the independent shipment timeline. Return via Chat, then type “Haan, confirm kar do”. Repeat it. Verify one new REATTEMPT_SCHEDULED entry and the same next slot. Explain that the write receipt and independent evidence are separate.
3. Start a new cash-unavailable case in Tamil. Enter “ஆன்லைனில் செலுத்தலாமா?” and then “ஆம், சரி”. Show PAYMENT_LINK_SENT and PREPAID_PENDING. No money was collected by this app.
4. Try an address case in English. Use “42 Test Lane, near Demo Clock, pincode 12345”. The five-digit PIN must be rejected. Send “42 Test Lane, near Demo Clock, same PIN” to reuse the synthetic shipment's PIN. Only a serviceable PIN can proceed. Reply “Yes, correct”. Verify ADDRESS_UPDATED. The desk sees a masked transcript.
5. Try a refused shipment in English. Send “I never ordered this. Cancel it.” Check the return question before “Yes, correct”. Verify RTO_CONFIRMED. For a separate later-delivery example choose Hindi, click a valid date, add “सुबह”, then send “हाँ, सही है”.
6. On a fresh case open Ops in another window. Join the desk and take over. Send a slot from the customer page. The assistant stays silent. Send “I am checking the delivery details.” from the desk and wait up to four seconds. Release ownership. Test STOP on a disposable case and confirm the session closes and the TMS shows opt-out.

The optional Advanced fresh-case creator has a ten-second cooldown and can fail while the organizer sandbox is unavailable; use the existing-case route instead. The sandbox quota can delay reads, especially during a sync. The full restart test shortens the reminder interval to four seconds without changing normal operation.

## Verify the Vercel candidate

Open an existing **Address correction** case. Enter a public six-digit PIN in **Check coverage**. Compare the result to the independent timeline. The check alone cannot create a proposal or an operation. An unavailable check leaves coverage unknown. Do not promise a serviceable PIN. The sandbox marked three valid city PINs unserviceable in the release check.

Join the desk on a verified or pending timeline and select **Download masked audit**. Explain why a timestamp and speaker role are present but the message text and shipment number are absent. A confirmed case may still be pending. Only matching independent TMS evidence changes the export to verified.

Trace `npm run test:postgres` in `scripts/postgres-check.mjs`. Find the two simultaneous confirmations and the check of the transport send count. Then find the delayed case. Before the simulated restart its receipt was lost. After the restart the timeline became visible. Explain why reading that event was safe while sending a second booking would risk duplication. Contrast a due reminder with the later sweep that actually delivers it.

## Two-minute queue and language check

1. Open **Ops inbox → Rescue Priority Queue**. Choose **Check TMS**. If empty, explain that there are no matching pending operations. On a pending case read the independent timeline and stop there. Never press confirm again to force a success.
2. Choose **Unopened** and filter by customer unreachable. Open an eligible synthetic case or open an existing unopened case from the home page and select Gujarati in the first chat control. Leave the prefilled historical chat alone. If the sandbox cannot read or create a case, run `npm.cmd test` and explain the fixture results separately.
3. In **Which language would you like?**, select Sanskrit. Send an eligible ISO date plus “सायम्”. Check the exact evening proposal. Change language to Gujarati. Refresh and verify the language, proposal and message count survived. No booking has been submitted. On a separate fresh case you can skip the picker and type directly.
4. Pick one displayed ISO date, append “સાંજે” and send. Check that the reply gives the same date and evening IST. Reply “કદાચ”, then “હા”. The first reply meant maybe, so the later yes must do nothing. Check **No write**. To try again, send the full date and slot. Only on a fresh disposable case, explicitly confirm the new proposal. Check the independent event before claiming success.
5. Change **Calendar language**. Explain that the browser formats labels while the server validates the ISO date. Try the slot buttons and observe that nothing sends until you tap Send.

**Language exercise.** Run `npm.cmd test -- tests/preferences.test.ts tests/regional.test.ts`. Follow one typed refusal through the confirmation question, a negative response and a later yes. Explain why no operation exists until the customer requests a return again and explicitly confirms. The regional examples are scripted and need speaker review.

**Review exercise.** In `tests/priority.test.ts`, add a fourth pending event with ID `d` and the same time as `a` in the tie test. Predict the sequence and update the expected array before running `npm.cmd test -- tests/priority.test.ts tests/regional.test.ts`. Explain why a pending write outranks an expired lease and why a late yes after uncertainty cannot book anything.

**Debugging example.** A syntactically valid grader request returned 400 on a hosted case. Inspecting field types alone showed that the sandbox sent a null preferred language. An optional string accepted a missing field but rejected null. The parser now accepts both, and a regression proves the default and later language switch. A subsequent HTTP 500 on the write is a separate upstream failure. No evidence means pending.

## Explain the code in plain language

- **How does it start?** The server reads all the open pages and saves one row per source event. A separate worker opens fresh local chats. The browser can close without stopping either job.
- **What does AI decide?** A small local classifier can recognize a need for clarification from a restricted vocabulary. Language templates, validation, customer confirmation and shipment state control actual actions. No external model sees customer data.
- **Why save before calling the courier?** A network timeout cannot tell us whether the courier accepted the action. Save the instruction and key, send once, and ask the shipment what actually changed. If uncertain, show pending and stop sending. That can delay a genuine booking, but avoids duplicate courier instructions.
- **What broke in testing?** Retaining historical chats changed the ordering of two failures on one AWB. A test expected the first row to be the current case. The fix was to verify both NDR IDs and their own conversations, preserving history. A repeat restart test also failed to open a fresh AWB. Comparing contact fingerprints showed that three sandbox examples shared the already opted-out phone. The test now creates a separate disposable tenant for each STOP suite, and the app continues suppressing the old contact. Another integration lesson was that a prepaid switch still has shipment status NDR. Check payment mode and the specific event instead.
- **What if a wrong booking is reported?** Stop automated follow-ups, take ownership, compare the confirmed date and IST slot with the exact TMS entry, and check whether there is more than one event. Do not issue a compensating booking blindly. Escalate correction to the courier desk. Tell the customer what is known. Save a sanitized regression case and monitor for the same failure.
- **What would week one measure?** Time to first contact, no replies, failed PIN checks, opt-out compliance, duplicate outcomes, manual review rates and actual delivery scans by language, reason and brand. A booked slot is a proxy, not a delivered parcel.

## Reproduce the desk incident in two minutes

An earlier browser test took over the same prefilled shipment a person could open. The two desk replies were actual stored operator messages. Matching the takeover audit times to the messages explained why there was no proposal. The test now uses its own shipment.

Choose a **fresh** unreachable case in Hinglish. Send “kal shaam” twice, or “parso shaam” on Saturday. Check for one proposal and no TMS reschedule. Take over in Ops. Send a different slot from Chat and check the header, saved customer message and absence of a bot reply. Release, wait for the assistant header and send the new slot again. Explain why the request during takeover was never replayed automatically. Stop before confirmation to keep the shipment unchanged.

## One change to own

Teach the slot parser the word “savera”. Update both token recognition and the morning mapping in `lib/policy.ts`. Add a test with a fixed Friday clock for “kal savera”, then run `npm.cmd test`. Explain why a slot match alone never reaches the TMS write. Record only edits and tests you actually performed in the README.
