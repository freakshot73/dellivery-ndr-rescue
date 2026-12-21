import { createHmac } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { db, type Chat } from './db';
import { confirmation, stopRequested, forbidden } from './dialogue';

// No free text crosses a model or telemetry boundary. Preserve common delivery
// phrases in the transcript and suppress contact details and address fragments.
export function redact(t: string, address = false) {
  if (address && !confirmation(t) && !stopRequested(t)) return '[Address input hidden]';
  if (/^\d{4}-\d{2}-\d{2} (subah|dopahar|shaam|morning|afternoon|evening)$/i.test(t)) return t;
  if (
    /(?:[0-9०-९௦-௯][ .()-]*){5,}|@|https?:|bearer |(?:pin(?:code)?|house|flat|road|street|lane|landmark|address|my name|mera naam|पता|मकान|முகவரி|தெரு)\b/i.test(
      t,
    )
  )
    return '[Private details hidden]';
  return t.replace(/\b[A-Za-z0-9_-]{22,}\b/g, '[hidden]');
}
export function safeHumanText(t: string) {
  return (
    !forbidden(t) &&
    redact(t) === t &&
    !/[%₹$]|payment received|paid in full|payment successful|booked|guarantee|cashback|free|waiv|OTP|password|bank|credit card|पक्का|गारंटी|உத்தரவாத/i.test(
      t,
    )
  );
}
export function contactOf(tenant: string, awb: string, phone?: string) {
  const identity = phone?.replace(/\D/g, '') || awb;
  return createHmac('sha256', process.env.APP_SECRET!)
    .update(tenant + '|' + identity)
    .digest('hex');
}
export async function blocked(chat: Chat) {
  if (chat.stopped) return true;
  if (!chat.contact) return false;
  const result = await (
    await db()
  ).execute(sql`SELECT 1 FROM suppressed WHERE contact=${chat.contact}`);
  return result.rows.length > 0;
}

// Small local multinomial naive Bayes classifier. It may select a clarification
// only. Vocabulary projection happens before inference, no names or digits.
const examples = {
  slot: [
    'missed busy later time delivery',
    'not home away later evening',
    'timing unavailable tomorrow postpone',
    'reschedule delivery again',
  ],
  address: [
    'gate building wrong location',
    'incorrect location directions entrance',
    'door building missing number',
    'update wrong location',
  ],
  cod: [
    'money cash change unavailable',
    'digital wallet money cash',
    'payment cash change online',
    'cash problem wallet',
  ],
};
type Intent = keyof typeof examples;
const training = Object.entries(examples).map(([intent, phrases]) => ({
  intent: intent as Intent,
  words: phrases.join(' ').split(' '),
}));
const vocab = new Set(training.flatMap((x) => x.words));
export function features(t: string) {
  if (redact(t) !== t) return [];
  return t
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => vocab.has(w));
}
export function clarify(words: string[]) {
  if (!words.length) return;
  const scores = training
    .map(({ intent, words: corpus }) => ({
      intent,
      score: words.reduce(
        (s, w) =>
          s + Math.log((1 + corpus.filter((v) => v === w).length) / (corpus.length + vocab.size)),
        0,
      ),
    }))
    .sort((a, b) => b.score - a.score);
  if (scores[0].score - scores[1].score > 0.45) return scores[0].intent;
}
