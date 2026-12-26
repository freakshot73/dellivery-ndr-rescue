import {
  regional,
  regionalIntent,
  regionalYes,
  uncertain,
  unknownScript,
  type Regional,
} from './regional';
import type { Preference } from './languages';
import { blocked, contactOf, redact, features, clarify } from './safety';
import {
  say,
  opener,
  language,
  detect,
  displaySlot,
  confirmation,
  stopRequested,
  online,
  forbidden,
  abusive,
  refused,
  parseAddress,
  complete,
  slotDecision,
  dateHelp,
  type Address,
  type Action,
  type Lang,
} from './dialogue';
import { sql } from 'drizzle-orm';
import { timeLeft } from './budget';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { options, validDate } from './policy';
import {
  db,
  exclusive,
  insert,
  load,
  lookup,
  save,
  seal,
  unseal,
  type Chat,
  type Operation,
  type RecordData,
} from './db';
import { DroppedReceipt, SafeError, scope, tms, type Shipment } from './tms';

type Client = ReturnType<typeof tms>;
function now() {
  return new Date().toISOString();
}
function message(chat: Chat, who: 'customer' | 'agent', text: string) {
  chat.messages.push({ who, text, at: now() });
}
function available(s: Shipment) {
  if (s.opted_out || s.status !== 'NDR' || s.next_attempt !== null)
    throw new SafeError('Shipment is no longer eligible. Check the TMS.');
}
export async function start(
  awb: string,
  key: string,
  eventId?: string,
  localLanguage?: Regional,
  unopenedReason?: string,
) {
  const tenant = scope(key);
  const api = tms(key);
  const event = await api.event(awb, eventId);
  const ndr = event?.ndr_id;
  if (!ndr && eventId) throw new SafeError('This NDR is no longer open. Refresh the inbox.');
  if (unopenedReason && (event?.reason_code !== unopenedReason || awb === process.env.DEMO_AWB))
    throw new SafeError('This shipment no longer matches the selected case.');
  const existing = await lookup(tenant, awb, ndr);
  if (existing && unopenedReason)
    throw new SafeError('This chat was already opened. Choose another case.');
  if (existing) return existing;
  if (!ndr) throw new SafeError('No open supported NDR.');
  available(await api.get(awb));
  const lang = localLanguage || language(event?.customer?.preferred_language);
  const reason = event!.reason_code;
  const contact = contactOf(tenant, awb, event?.customer?.phone);
  const chat: Chat = {
    contact,
    lang,
    reason,
    id: randomUUID(),
    tenant,
    awb,
    ndr,
    secret: seal(key),
    messages: [],
  };
  if (await blocked(chat)) throw new SafeError('Contact opted out.');
  message(chat, 'agent', opener(lang, reason));
  const id = await insert(chat);
  if (unopenedReason && id !== chat.id)
    throw new SafeError('This chat was already opened. Choose another case.');
  return id;
}

function signature(e: Shipment['timeline'][number]) {
  return e.at + '/' + e.event;
}
const selection = z.object({ date: z.string(), slot: z.enum(['morning', 'afternoon', 'evening']) });
const events: Record<Action, string> = {
  reattempt: 'REATTEMPT_SCHEDULED',
  address: 'ADDRESS_UPDATED',
  'payment-mode': 'PAYMENT_LINK_SENT',
  rto: 'RTO_CONFIRMED',
  'opt-out': 'CUSTOMER_OPTED_OUT',
};
function bodyOf(op: Operation) {
  return op.sealed ? JSON.parse(unseal(op.sealed)) : op.payload;
}
export function matches(s: Shipment, op: Operation) {
  const kind = op.kind || 'reattempt';
  const added = s.timeline.filter((e) => !op.before.includes(signature(e)));
  if (added.length !== 1 || added[0].event !== events[kind]) return false;
  const body = bodyOf(op);
  switch (kind) {
    case 'address':
      return (
        !!s.address &&
        ['line1', 'landmark', 'city', 'pincode'].every(
          (k) => s.address![k as keyof Address] === body[k],
        )
      );
    case 'payment-mode':
      return s.payment_mode === 'PREPAID_PENDING';
    case 'rto':
      return s.status === 'RTO_CONFIRMED' && added[0].detail === body.reason;
    case 'opt-out':
      return s.opted_out;
    case 'reattempt': {
      const next = selection.safeParse(s.next_attempt);
      return (
        s.status === 'REATTEMPT_SCHEDULED' &&
        next.success &&
        next.data.date === body.date &&
        next.data.slot === body.slot &&
        added[0].detail === body.date + ' ' + body.slot + ': ' + body.note
      );
    }
  }
}
function summary(op: Operation, l: Lang) {
  if (op.state === 'pending') return say(l, 'pending');
  if (op.payload) return say(l, 'scheduled') + ' ' + displaySlot(l, op.payload) + '.';
  return say(
    l,
    op.kind === 'address'
      ? 'updated'
      : op.kind === 'payment-mode'
        ? 'paidMode'
        : op.kind === 'opt-out'
          ? 'stopped'
          : 'returned',
  );
}
async function reconcile(data: RecordData, api: Client, attempts: number) {
  let snapshot: Shipment | undefined;
  for (let i = 0; i < attempts; i++) {
    if (i) await new Promise((r) => setTimeout(r, i * 650));
    try {
      snapshot = await api.get(data.chat.awb);
    } catch {
      continue;
    }
    let changed = false;
    for (const op of [data.op, data.chat.optOut]) {
      if (op?.state !== 'pending' || !matches(snapshot, op)) continue;
      op.state = 'verified';
      op.verifiedAt = now();
      changed = true;
      if (!data.chat.stopped && !data.chat.owner)
        message(data.chat, 'agent', summary(op, data.chat.lang || 'hinglish'));
    }
    if (changed) await save(data);
    if (![data.op, data.chat.optOut].some((o) => o?.state === 'pending')) break;
  }
  return snapshot;
}
export function authorize(chat: Chat, key?: string) {
  if (key !== undefined && scope(key) !== chat.tenant)
    throw new SafeError('Unknown demo conversation.');
}
// UI setting only. No message, proposal transition, reconciliation or TMS client.
export async function chooseLanguage(id: string, key: string, preference: Preference | 'auto') {
  return exclusive(id, async () => {
    const { chat } = await load(id);
    authorize(chat, key);
    if (chat.closed || (await blocked(chat))) throw new SafeError('Messaging closed.');
    if (preference === 'auto') {
      delete chat.preference;
      chat.lang = 'en';
    } else {
      chat.preference = preference;
      chat.lang = preference;
    }
    await save({ chat });
  });
}

function clear(c: Chat) {
  delete c.proposal;
  delete c.change;
}
async function sendOnce(
  data: RecordData,
  api: Client,
  action: Action,
  body: object,
  baseline: Shipment,
) {
  const c = data.chat;
  const opt = action === 'opt-out';
  if (opt ? c.optOut : data.op) return;
  const op: Operation = {
    kind: action,
    key: randomUUID(),
    state: 'pending',
    started: now(),
    receipt: 'unconfirmed',
    before: baseline.timeline.map(signature),
  };
  if (action === 'reattempt') op.payload = body as Operation['payload'];
  else op.sealed = seal(JSON.stringify(body));
  if (opt) c.optOut = op;
  else data.op = op;
  clear(c);
  delete c.draft;
  await save(data, !opt);
  try {
    op.receipt = 'HTTP ' + (await api.write(c.awb, body, op.key, action));
  } catch (e) {
    op.receipt =
      e instanceof DroppedReceipt ? 'success response dropped (test)' : 'response unavailable';
  }
  await save(data);
  await reconcile(data, api, 3);
  if (op.state === 'pending' && !opt) message(c, 'agent', summary(op, c.lang || 'hinglish'));
}
async function commit(data: RecordData, api: Client, l: Lang) {
  const c = data.chat;
  const event = await api.event(c.awb, c.ndr);
  if (!event) throw new SafeError('NDR no longer open. Refresh the inbox.');
  const base = await api.get(c.awb);
  available(base);
  if (c.proposal) {
    if (!validDate(c.proposal.date)) {
      clear(c);
      message(c, 'agent', dateHelp(l));
      return;
    }
    return sendOnce(
      data,
      api,
      'reattempt',
      { ...c.proposal, note: 'Confirmed via chat ' + randomUUID() },
      base,
    );
  }
  if (c.change === 'address' && c.draft) {
    const d: Partial<Address> = JSON.parse(unseal(c.draft));
    if (!complete(d) || d.city !== base.address?.city || !(await api.serviceable(d.pincode))) {
      clear(c);
      message(c, 'agent', say(l, 'badPin'));
      return;
    }
    return sendOnce(data, api, 'address', d, base);
  }
  if (c.change === 'payment-mode' && base.payment_mode === 'COD')
    return sendOnce(data, api, 'payment-mode', { mode: 'prepaid' }, base);
  if (c.change === 'rto')
    return sendOnce(
      data,
      api,
      'rto',
      { reason: 'Customer confirmed return ' + randomUUID() },
      base,
    );
  clear(c);
  message(c, 'agent', opener(l, c.reason!));
}
async function converse(data: RecordData, api: Client, t: string, stop: boolean) {
  const c = data.chat;
  const previous = c.lang || 'hinglish';
  if (c.preference && /^english$/i.test(t.trim())) c.preference = 'en';
  const l = (c.lang = c.preference ?? detect(t, previous));
  const reply = (msg: string) => message(c, 'agent', msg);
  if (stop) {
    c.stopped = true;
    clear(c);
    delete c.draft;
    reply(say(l, 'stopped'));
    await save(data);
    const base = await api.get(c.awb).catch(() => undefined);
    if (base?.opted_out) return;
    await sendOnce(
      data,
      api,
      'opt-out',
      {},
      base ?? { awb: c.awb, timeline: [], status: 'unknown', next_attempt: null, opted_out: false },
    );
    return;
  }
  if (c.owner || c.handoffAt || c.closed) return;
  if (data.op) {
    const earlier = data.op.state;
    if (earlier === 'pending') await reconcile(data, api, 2);
    if (data.op.state === earlier) reply(summary(data.op, l));
    return;
  }
  if (abusive(t)) {
    clear(c);
    c.closed = true;
    return reply(say(l, 'closed'));
  }
  if (forbidden(t)) {
    clear(c);
    return reply(say(l, 'promise'));
  }
  if ((c.proposal || c.change) && regionalYes(t, previous)) return commit(data, api, previous);
  if (
    (confirmation(t) || (previous === 'ta' && /^(aamaam|aama sari)$/i.test(t.trim()))) &&
    (c.proposal || c.change)
  )
    return commit(data, api, l);
  clear(c);
  if (!regional(l) && unknownScript(t))
    return reply(
      'Please choose an eligible date and slot below, or use YYYY-MM-DD morning, afternoon or evening. Nothing changed.',
    );
  const intent = regional(l) ? regionalIntent(l, t) : undefined;
  if (intent === 'no') return reply(opener(l, c.reason || 'CUSTOMER_NOT_REACHABLE'));
  if (uncertain(t) && !(online(t) && !uncertain(t.replace(/[?؟]/g, ''))))
    return reply(say(l, 'slot'));
  if (regional(l) ? intent === 'return' : refused(t)) {
    c.change = 'rto';
    return reply(say(l, 'return') + ' ' + say(l, 'confirm'));
  }
  if ((regional(l) ? intent === 'link' : online(t)) && c.reason === 'COD_NOT_READY') {
    const current = await api.get(c.awb);
    if (current.payment_mode !== 'COD') return reply(say(l, 'pending'));
    c.change = 'payment-mode';
    return reply(say(l, 'pay') + ' ' + say(l, 'confirm'));
  }
  const decision = slotDecision(t, new Date(), l);
  if (decision.kind === 'propose') {
    c.proposal = decision.choice;
    return reply(
      regional(l)
        ? displaySlot(l, c.proposal) + ' · ' + say(l, 'ask') + ' ' + say(l, 'confirm')
        : say(l, 'ask') + ' ' + displaySlot(l, c.proposal) + '? ' + say(l, 'confirm'),
    );
  }
  if (decision.reply.includes('Sunday')) return reply(dateHelp(l));
  if (c.reason === 'ADDRESS_ISSUE' && /\p{Nd}|landmark|near |पास|அருகில்/iu.test(t)) {
    const d = parseAddress(t, c.draft ? JSON.parse(unseal(c.draft)) : {});
    const same = /same pin|same pincode|वही पिन|அதே அஞ்சல்/i.test(t);
    if (!d.city || same) {
      const current = (await api.get(c.awb)).address;
      d.city = current?.city;
      if (same) d.pincode = current?.pincode;
    }
    c.draft = seal(JSON.stringify(d));
    if (d.pincode && !(await api.serviceable(d.pincode))) return reply(say(l, 'badPin'));
    if (!complete(d)) return reply(say(l, 'address'));
    c.change = 'address';
    return reply(say(l, 'addressCheck') + ' ••••' + d.pincode.slice(-2) + '? ' + say(l, 'confirm'));
  }
  if (regional(l))
    return reply(
      ['CUSTOMER_NOT_REACHABLE', 'FUTURE_DELIVERY_REQUESTED'].includes(c.reason || '')
        ? dateHelp(l)
        : opener(l, c.reason || 'CUSTOMER_NOT_REACHABLE'),
    );
  const hint = clarify(features(t));
  reply(hint === 'slot' ? say(l, 'slot') : opener(l, c.reason || 'CUSTOMER_NOT_REACHABLE'));
}

export async function turn(id: string, text: string, demoKey?: string, requestId?: string) {
  return exclusive(id, async () => {
    const data = await load(id);
    const c = data.chat;
    authorize(c, demoKey);
    if (await blocked(c)) return [];
    // Browser retries can cross a desk release or a restart. Never reinterpret
    // an old customer action in a new ownership or confirmation state.
    const stop = stopRequested(text);
    if (requestId && !stop) {
      if (c.browserTurns?.includes(requestId)) return [];
      c.browserTurns = [...(c.browserTurns || []), requestId].slice(-64);
      const last = c.messages.at(-1);
      const choice = slotDecision(text, new Date(), c.lang);
      const sameProposal =
        c.proposal &&
        choice.kind === 'propose' &&
        choice.choice.date === c.proposal.date &&
        choice.choice.slot === c.proposal.slot &&
        last?.who === 'agent' &&
        c.messages.at(-2)?.text === text;
      const waiting = (c.owner || c.handoffAt) && last?.who === 'customer' && last.text === text;
      if (sameProposal || waiting) {
        await save(data);
        return [];
      }
    }
    const index = c.messages.length;
    const sensitive = c.reason === 'ADDRESS_ISSUE' && !confirmation(text) && !stop;
    // Mixed opt-out commands can contain an address or other private text.
    message(c, 'customer', stop ? 'STOP' : redact(text, sensitive));
    await converse(data, tms(unseal(c.secret)), text, stop);
    await save(data);
    return c.messages
      .slice(index)
      .filter((m) => m.who === 'agent')
      .map((m) => ({ text: m.text }));
  });
}

// Check saved pending operations in oldest-checked order. Never dispatch a second write.
export async function recoverPending(key: string) {
  const store = await db();
  const { rows } = await store.execute<{ id: string }>(sql`
  SELECT c.id FROM chats c LEFT JOIN operations o ON o.chat_id=c.id
  WHERE c.tenant=${scope(key)} AND (o.body->>'state'='pending' OR c.body->'optOut'->>'state'='pending')
  ORDER BY c.checked_at NULLS FIRST,c.id LIMIT 3`);
  for (const { id } of rows) {
    if (timeLeft() < 30000) break;
    await exclusive(id, async () => {
      const data = await load(id);
      authorize(data.chat, key);
      if ([data.op, data.chat.optOut].some((o) => o?.state === 'pending')) {
        await store.execute(sql`UPDATE chats SET checked_at=now() WHERE id=${id}`);
        await reconcile(data, tms(key), 1);
      }
    });
  }
}

export async function view(id: string, key: string, refresh = false) {
  const read = async () => {
    const data = await load(id);
    const { chat } = data;
    const op = chat.optOut || data.op;
    authorize(chat, key);
    const s = refresh ? await reconcile(data, tms(key), 1) : undefined;
    const parsed = selection.safeParse(s?.next_attempt);
    return {
      id,
      awb: chat.awb,
      messages: chat.messages,
      proposal: chat.proposal,
      stopped: await blocked(chat),
      closed: chat.closed,
      reason: chat.reason,
      lang: chat.lang,
      preference: chat.preference,
      change: chat.change,
      optOut: chat.optOut?.state,
      reminderAt: chat.reminderAt,
      handoffAt: chat.handoffAt,
      owned: !!chat.owner,
      expired: !!chat.owner && Date.parse(chat.lease || '') <= Date.now(),
      audit: chat.audit || [],
      operations: [data.op, chat.optOut].flatMap((o) =>
        o ? [{ started: o.started, verifiedAt: o.verifiedAt, action: o.kind || 'reattempt' }] : [],
      ),
      dates: options(),
      operation: op && {
        state: op.state,
        receipt: op.receipt,
        started: op.started,
        verifiedAt: op.verifiedAt,
        choice: op.payload ? displaySlot(chat.lang || 'hinglish', op.payload) : op.kind,
        kind: op.kind || 'reattempt',
      },
      remote: s && {
        status: s.status,
        payment: s.payment_mode,
        optedOut: s.opted_out,
        checkedAt: now(),
        next: parsed.success ? displaySlot(chat.lang || 'hinglish', parsed.data) : null,
        timeline: s.timeline.map(({ at, event }) => ({ at, event })),
      },
    };
  };
  return refresh ? exclusive(id, read) : read();
}
export type View = Awaited<ReturnType<typeof view>>;
export async function opening(id: string) {
  const { chat } = await load(id);
  return (await blocked(chat)) || chat.owner || chat.handoffAt
    ? []
    : [{ text: chat.messages.filter((m) => m.who === 'agent').at(-1)!.text }];
}
