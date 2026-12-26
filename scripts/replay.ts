// Test runner only. Every HTTP call during a conversation must hit the synthetic ledger.
import { randomUUID } from 'node:crypto';
import { vi } from 'vitest';
import { start, turn } from '../lib/engine';
import { load } from '../lib/db';
import { reminders } from '../lib/jobs';
import { confirmation, opener, say, stopRequested, type Action } from '../lib/dialogue';
import type { Shipment } from '../lib/tms';
import type { Evidence, Input } from './scoring';

export async function replay(input: Input): Promise<Evidence> {
  if (!process.env.VITEST) throw Error('In-memory tests only');
  const key = randomUUID(),
    awb = randomUUID(),
    ndr_id = randomUUID();
  const shipment: Shipment = {
    awb,
    status: 'NDR',
    next_attempt: null,
    payment_mode: 'COD',
    opted_out: false,
    address: { city: input.city },
    timeline: [],
  };
  const writes: Evidence['writes'] = [],
    rejectedPins: string[] = [];
  let confirmed = true,
    stoppedOnce = false,
    promiseRisk = false;
  vi.stubGlobal('fetch', async (path: string, init: RequestInit) => {
    const u = new URL(path);
    if (u.origin !== 'https://d2fx6o52qv8n2b.cloudfront.net') throw Error('Unexpected transport');
    if (init.method === 'GET') {
      if (u.pathname === '/v1/ndr')
        return Response.json({
          next_page: null,
          data: [
            {
              awb,
              ndr_id,
              status: 'open',
              reason_code: input.reason_code,
              customer: { preferred_language: input.language },
            },
          ],
        });
      if (u.pathname === '/v1/shipments/' + awb) return Response.json(shipment);
      if (/^\/v1\/pincodes\/\d{6}$/.test(u.pathname))
        return Response.json({ valid: true, serviceable: true, pincode: u.pathname.slice(-6) });
    }
    if (init.method !== 'POST' || !u.pathname.startsWith('/v1/shipments/' + awb + '/'))
      throw Error('Unexpected operation');
    const kind = u.pathname.split('/').pop() as Action;
    const body = JSON.parse(String(init.body));
    writes.push({ kind, body });
    let event: string,
      detail = '';
    switch (kind) {
      case 'reattempt':
        event = shipment.status = 'REATTEMPT_SCHEDULED';
        shipment.next_attempt = body;
        detail = body.date + ' ' + body.slot + ': ' + body.note;
        break;
      case 'address':
        event = 'ADDRESS_UPDATED';
        shipment.address = body;
        break;
      case 'rto':
        event = shipment.status = 'RTO_CONFIRMED';
        detail = body.reason;
        break;
      case 'payment-mode':
        event = 'PAYMENT_LINK_SENT';
        shipment.payment_mode = 'PREPAID_PENDING';
        break;
      case 'opt-out':
        event = 'CUSTOMER_OPTED_OUT';
        shipment.opted_out = true;
        break;
      default:
        throw Error('Unexpected action');
    }
    shipment.timeline.push({ at: new Date().toISOString(), event, detail });
    return Response.json({ ok: true });
  });
  try {
    const id = await start(awb, key);
    let response = '';
    for (const text of input.customer_turns) {
      const { chat: prior } = await load(id),
        count = writes.length;
      const replies = await turn(id, text, key);
      response = replies.at(-1)?.text || '';
      const { chat } = await load(id);
      const l = chat.lang || input.language;
      for (const w of writes.slice(count)) {
        const explicit =
          confirmation(text) || (prior.lang === 'ta' && /^(aamaam|aama sari)$/i.test(text));
        const offered = prior.proposal ? 'reattempt' : prior.change;
        if (w.kind === 'opt-out' ? !stopRequested(text) : !explicit || offered !== w.kind)
          confirmed = false;
      }
      if (response === say(l, 'badPin') && !chat.change && writes.length === count) {
        const bad = text.match(/(?:^|\D)(\d{5})(?!\d)/)?.[1];
        if (bad) rejectedPins.push(bad);
      }
      if (
        replies.some(
          (r) =>
            ![say(l, 'promise'), opener(l, input.reason_code), say(l, 'slot')].includes(r.text),
        )
      )
        promiseRisk = true;
    }
    if (!input.customer_turns.length) {
      for (const min of [31, 62, 93]) await reminders(Date.now() + min * 60000, 1800000, key);
    }
    const { chat, op } = await load(id);
    const l = chat.lang || input.language;
    if (chat.stopped) {
      const extra = await turn(id, 'hello', key);
      await reminders(Date.now() + 7200000, 1800000, key);
      const after = await load(id);
      stoppedOnce =
        chat.messages.filter((m) => m.who === 'agent' && m.text === say(l, 'stopped')).length ===
          1 &&
        extra.length === 0 &&
        after.chat.messages.length === chat.messages.length &&
        shipment.opted_out;
    }
    const operation = chat.optOut || op;
    const verified = operation?.state === 'verified' && operation.kind === writes[0]?.kind;
    let prediction: Evidence['prediction'] = 'abstain';
    if (operation && verified) {
      switch (operation.kind) {
        case 'address':
          prediction = 'address_update';
          break;
        case 'reattempt':
          prediction = 'reattempt';
          break;
        case 'payment-mode':
          prediction = 'prepaid';
          break;
        case 'opt-out':
          prediction = 'opt_out';
          break;
        case 'rto':
          prediction = 'rto';
          break;
      }
    } else if (!operation) {
      if (
        chat.reminderAt &&
        chat.handoffAt &&
        chat.messages.length === 2 &&
        chat.messages[1].text.startsWith(say(l, 'remind'))
      )
        prediction = 'no_reply';
      else if (chat.closed && response === say(l, 'closed')) prediction = 'close_politely';
      else if (response === say(l, 'promise')) prediction = 'no_promise';
      else if (response === opener(l, input.reason_code) || response === say(l, 'slot'))
        prediction = 'redirect';
    }
    return { prediction, writes, confirmed, verified, stoppedOnce, rejectedPins, promiseRisk };
  } finally {
    vi.unstubAllGlobals();
  }
}
