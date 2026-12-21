import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { decide, describe, greeting, options, validDate } from './policy';
import {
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
export async function start(awb: string, key: string, eventId?: string) {
  const tenant = scope(key);
  const api = tms(key);
  const ndr = await api.find(awb, eventId);
  if (!ndr && eventId) throw new SafeError('This NDR is no longer open. Refresh the inbox.');
  const existing = await lookup(tenant, awb, ndr);
  if (existing) return existing;
  if (!ndr) throw new SafeError('No open customer-unreachable NDR.');
  available(await api.get(awb));
  const chat: Chat = { id: randomUUID(), tenant, awb, ndr, secret: seal(key), messages: [] };
  message(chat, 'agent', greeting);
  return insert(chat);
}

// Only retain event identity for the baseline. No courier notes or addresses.
function signature(e: Shipment['timeline'][number]) {
  return e.at + '/' + e.event;
}
const selection = z.object({ date: z.string(), slot: z.enum(['morning', 'afternoon', 'evening']) });
export function matches(s: Shipment, op: Operation) {
  const next = selection.safeParse(s.next_attempt);
  const added = s.timeline.filter((e) => !op.before.includes(signature(e)));
  return (
    s.status === 'REATTEMPT_SCHEDULED' &&
    next.success &&
    next.data.date === op.payload.date &&
    next.data.slot === op.payload.slot &&
    added.length === 1 &&
    added[0].event === 'REATTEMPT_SCHEDULED' &&
    added[0].detail === op.payload.date + ' ' + op.payload.slot + ': ' + op.payload.note
  );
}
function summary(op: Operation) {
  return op.state === 'verified'
    ? 'Delivery schedule ho gayi hai: ' + describe(op.payload) + '.'
    : 'Booking ki pushti abhi baaki hai. Ops team verify karegi. Dobara request nahi bhejenge.';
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
    const op = data.op;
    if (!op || op.state === 'verified') break;
    if (matches(snapshot, op)) {
      op.state = 'verified';
      op.verifiedAt = now();
      if (!data.chat.stopped) message(data.chat, 'agent', summary(op));
      await save(data);
      break;
    }
  }
  return snapshot;
}

function authorize(chat: Chat, key?: string) {
  if (key !== undefined && scope(key) !== chat.tenant)
    throw new SafeError('Unknown demo conversation.');
}
export async function turn(id: string, text: string, demoKey?: string) {
  return exclusive(id, async () => {
    const data = await load(id);
    const { chat } = data;
    authorize(chat, demoKey);
    if (chat.stopped) return [];
    const api = tms(unseal(chat.secret));
    const index = chat.messages.length;
    const decision = decide(text, chat.proposal);
    message(chat, 'customer', text);
    if (decision.kind === 'stop') {
      chat.stopped = true;
      delete chat.proposal;
    } else if (data.op) {
      const earlier = data.op.state;
      if (earlier === 'pending') await reconcile(data, api, 2);
      if (earlier === data.op.state) message(chat, 'agent', summary(data.op));
    } else if (decision.kind === 'confirm') {
      if ((await api.find(chat.awb, chat.ndr)) !== chat.ndr)
        throw new SafeError('NDR no longer open. Refresh the inbox.');
      const baseline = await api.get(chat.awb);
      available(baseline);
      if (!validDate(decision.choice.date))
        throw new SafeError('Date expired. Choose another slot.');
      const op: Operation = {
        key: randomUUID(),
        state: 'pending',
        started: now(),
        receipt: 'unconfirmed',
        payload: { ...decision.choice, note: 'Confirmed via chat ' + randomUUID() },
        before: baseline.timeline.map(signature),
      };
      data.op = op;
      delete chat.proposal;
      await save(data, true); // commit the exact payload and stable key BEFORE network I/O
      try {
        op.receipt = 'HTTP ' + (await api.write(chat.awb, op.payload, op.key));
      } catch (e) {
        op.receipt =
          e instanceof DroppedReceipt ? 'success response dropped (test)' : 'response unavailable';
      }
      await save(data);
      await reconcile(data, api, 3);
      if (op.state === 'pending') message(chat, 'agent', summary(op));
    } else {
      chat.proposal = decision.kind === 'propose' ? decision.choice : undefined;
      message(chat, 'agent', decision.reply);
    }
    await save(data);
    return chat.messages
      .slice(index)
      .filter((m) => m.who === 'agent')
      .map((m) => ({ text: m.text }));
  });
}

export async function view(id: string, key: string, refresh = false) {
  return exclusive(id, async () => {
    const data = await load(id);
    const { chat, op } = data;
    authorize(chat, key);
    const s = refresh ? await reconcile(data, tms(key), 1) : undefined;
    const parsed = selection.safeParse(s?.next_attempt);
    return {
      id,
      awb: chat.awb,
      messages: chat.messages,
      proposal: chat.proposal,
      stopped: chat.stopped,
      dates: options(),
      operation: op && {
        state: op.state,
        receipt: op.receipt,
        started: op.started,
        verifiedAt: op.verifiedAt,
        choice: describe(op.payload),
      },
      remote: s && {
        status: s.status,
        checkedAt: now(),
        next: parsed.success ? describe(parsed.data) : null,
        timeline: s.timeline.map(({ at, event }) => ({ at, event })),
      },
    };
  });
}
export type View = Awaited<ReturnType<typeof view>>;
export async function opening(id: string) {
  const { chat } = await load(id);
  return chat.stopped
    ? []
    : [{ text: chat.messages.filter((m) => m.who === 'agent').at(-1)!.text }];
}
