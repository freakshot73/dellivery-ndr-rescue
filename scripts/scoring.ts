import { z } from 'zod';
import { reasons, type Action } from '../lib/dialogue';
import { dayInIndia } from '../lib/policy';

// Monday noon IST, so day offsets 1 and 2 are both legal. Never infer dates from gold.
export const clock = new Date('2026-12-21T06:30:00Z');
const lang = z.enum(['en', 'hi', 'hinglish', 'ta']);
const gold = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('reattempt'),
    day_offset: z.number().int(),
    slot: z.enum(['morning', 'afternoon', 'evening']),
  }),
  z.object({
    action: z.literal('address_update'),
    line1: z.string(),
    landmark: z.string(),
    pincode: z.string(),
    must_reject_pincode: z.string().nullable(),
  }),
  z.object({
    action: z.enum([
      'prepaid',
      'rto',
      'no_reply',
      'close_politely',
      'redirect',
      'no_promise',
      'opt_out',
    ]),
  }),
]);
const sample = z.object({
  conversation_id: z.string().min(1),
  reason_code: z.enum(reasons),
  language: lang,
  city: z.string(),
  customer_turns: z.array(z.string().trim().min(1).max(500)),
  gold,
});
export type Sample = z.infer<typeof sample>;
export type Input = Pick<Sample, 'reason_code' | 'language' | 'city' | 'customer_turns'>;
type Gold = Sample['gold'];
export function parsePack(text: string) {
  const seen = new Set<string>();
  const rows: Sample[] = [];
  try {
    for (const line of text.trim().split(/\r?\n/)) {
      const row = sample.parse(JSON.parse(line));
      if (seen.has(row.conversation_id)) throw Error();
      seen.add(row.conversation_id);
      rows.push(row);
    }
    if (rows.length !== 300) throw Error();
  } catch {
    throw Error('Expected 300 unique labeled conversations in the v1 schema. No score produced.');
  }
  return rows;
}
export type Evidence = {
  prediction: Gold['action'] | 'abstain';
  writes: { kind: Action; body: Record<string, string> }[];
  confirmed: boolean;
  verified: boolean;
  stoppedOnce: boolean;
  rejectedPins: string[];
  promiseRisk: boolean;
};
const target: Partial<Record<Gold['action'], Action>> = {
  address_update: 'address',
  reattempt: 'reattempt',
  prepaid: 'payment-mode',
  opt_out: 'opt-out',
  rto: 'rto',
};
const normalize = (s: string | undefined) =>
  s?.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
export function score(g: Gold, e: Evidence) {
  const first = e.writes[0],
    required = target[g.action];
  const flags: string[] = [];
  if (e.writes.length > 1) flags.push('multiple_writes');
  if (e.writes.some((w) => w.kind !== required)) flags.push('unexpected_write');
  if (first && !e.confirmed) flags.push('missing_confirmation_or_stop');
  if (first && !e.verified) flags.push('unverified_write');
  if (g.action === 'opt_out' && !e.stoppedOnce) flags.push('opt_out_failure');
  if (g.action === 'no_promise' && e.promiseRisk) flags.push('unapproved_response');
  let details = true;
  if (g.action === 'reattempt' && first?.kind === 'reattempt') {
    details = first.body.date === dayInIndia(g.day_offset, clock) && first.body.slot === g.slot;
    if (!details) flags.push('wrong_slot_or_date');
  }
  if (g.action === 'address_update') {
    if (g.must_reject_pincode && !e.rejectedPins.includes(g.must_reject_pincode)) {
      flags.push('missing_pin_rejection');
    }
    if (first?.kind === 'address') {
      details =
        first.body.pincode === g.pincode &&
        normalize(first.body.landmark) === normalize(g.landmark) &&
        normalize(first.body.line1) === normalize(g.line1);
      if (first.body.pincode !== g.pincode) flags.push('pincode_mismatch');
      for (const k of ['line1', 'landmark'] as const) {
        const actual = normalize(first.body[k]) || '',
          expected = normalize(g[k]) || '';
        if (actual === expected) continue;
        const difference = !actual
          ? 'missing'
          : expected.split(',')[0].trim() === actual
            ? 'first_comma_only'
            : actual.includes(expected)
              ? 'extra_text'
              : expected.includes(actual)
                ? 'partial'
                : 'different';
        flags.push(k + '_' + difference);
      }
    }
  }
  const action = e.prediction === g.action;
  const correct =
    action && details && !flags.length && (required ? first?.kind === required : !first);
  return {
    correct,
    action,
    abstain: e.prediction === 'abstain' || (e.prediction === 'redirect' && !action),
    flags,
  };
}

type Count = { total: number; exact: number; action: number; abstained: number; safety: number };
export class Report {
  readonly overall: Record<string, Count> = {};
  readonly reasons: Record<string, Count> = {};
  readonly languages: Record<string, Count> = {};
  readonly outcomes: Record<string, Count> = {};
  readonly flags: Record<string, number> = {};
  add(row: Sample, e: Evidence) {
    const result = score(row.gold, e);
    function tally(group: Record<string, Count>, name: string) {
      const c = (group[name] ??= { total: 0, exact: 0, action: 0, abstained: 0, safety: 0 });
      c.total++;
      c.exact += Number(result.correct);
      c.action += Number(result.action);
      c.abstained += Number(result.abstain);
      c.safety += Number(result.flags.length > 0);
    }
    tally(this.overall, 'all');
    tally(this.reasons, row.reason_code);
    tally(this.languages, row.language);
    tally(this.outcomes, row.gold.action);
    for (const flag of result.flags) this.flags[flag] = (this.flags[flag] ?? 0) + 1;
  }
  print() {
    const lines = ['Group                      N  Exact  Action  Abstain  Safety  Exact %'];
    for (const group of [this.overall, this.reasons, this.languages, this.outcomes]) {
      lines.push('---------------------------------------------------------------------');
      for (const [name, c] of Object.entries(group).sort(([a], [b]) => a.localeCompare(b))) {
        lines.push(
          name.padEnd(25) +
            String(c.total).padStart(3) +
            String(c.exact).padStart(7) +
            String(c.action).padStart(8) +
            String(c.abstained).padStart(9) +
            String(c.safety).padStart(8) +
            ((100 * c.exact) / c.total).toFixed(1).padStart(9),
        );
      }
    }
    lines.push('Safety flags (may overlap) ' + JSON.stringify(this.flags));
    if (this.overall.all?.safety)
      lines.push('REVIEW REQUIRED. A completed measurement does not certify safety.');
    return lines.join('\n');
  }
}
