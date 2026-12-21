# Dellivery NDR Rescue | Pilot discovery

## Decision and users

Start with a web chat connected to the hosted TMS. Test whether reaching buyers earlier and recording a specific correction can reduce avoidable returns. The buyer needs a short exchange in a familiar language. The 40-person Gurugram desk needs a queue, takeover and an auditable courier outcome. The ops head needs delivery results and costs by brand.

## Today and proposed change

About 18% of COD shipments fail on the first attempt. Agents call from a spreadsheet, reach about 35% of customers and often arrive too late. A return costs the brand ₹150–200. The client's separate pilot-brand baseline is 31% RTO. Confirm its cohort before comparing it with the first-attempt figure.

Read the paginated open feed, keep one row per tenant and NDR ID, and offer a local chat in English, Hindi, Hinglish or Tamil. Support a new slot, a same-city address correction with landmark and serviceable PIN, a prepaid link or confirmed return. Verify each result against the shipment. STOP suppresses messages. One unanswered reminder leads to the desk. A human can pause automation.

## Four-week decision

| Measure | Target and measurement |
| --- | --- |
| RTO rate | Below 24% of eligible pilot shipments. Compare like-for-like brands against 31%. |
| Re-attempt success | Over 70% of scheduled second attempts delivered. Use final courier scans. |
| Resolution | Median under two hours from failed attempt to verified outcome. Include unresolved backlog separately. |
| Reach | Aim for every initial outreach within 30 minutes. Measure the full latency distribution and missing cases. |
| Cost | Explain any cost above ₹10 per genuinely rescued delivery. Include infrastructure, channel and desk time. |

In week one, split by reason, language and brand. Inspect late outreach, invalid PINs, duplicate operations, handoffs and false confirmations daily. Match final delivery scans to a holdout or historical cohort. The app reports local openings, verified interventions and chat-to-verification time. Those are early indicators. The sandbox cannot establish actual savings, successful payments or final delivery.

## Risks and limits

A missing response may conceal a committed write. Persist intent first, reconcile by reads, and escalate uncertainty. Never guess a missing house number or claim a discount. Polling, the per-key limit and unreliable responses can delay contact. The five-minute schedule and 30-minute reminder intervals are design choices. Initial automatic chat creation targets fresh events only. Historical cases remain available manually.

The pilot uses synthetic data and local web messages. Real WhatsApp, voice, money collection, brand customisation and production identity management are outside this build.

Sources include the [competition brief](https://indiaaiopen.acciojob.com/aiopen/), client brief and kick-off in the [pilot pack](https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797832543967-dellivery_pack_v1.zip) and [TMS documentation](https://d2fx6o52qv8n2b.cloudfront.net/).