export type Slot = 'morning' | 'afternoon' | 'evening';
export type Choice = { date: string; slot: Slot };
export const greeting =
  'Namaste! Delivery ke waqt aapse contact nahi ho paaya. Aaj, kal ya parso — subah, dopahar ya shaam, kab delivery chahiye?';

export function dayInIndia(offset: number, now = new Date()) {
  // IST is UTC+05:30 year round. Use UTC methods even on a non-Indian host.
  return new Date(now.getTime() + 330 * 60000 + offset * 86400000).toISOString().slice(0, 10);
}

export function validDate(date: string, now = new Date()) {
  return (
    [0, 1, 2, 3].some((i) => dayInIndia(i, now) === date) &&
    new Date(date + 'T00:00:00Z').getUTCDay() !== 0
  );
}

export function options(now = new Date()) {
  return [0, 1, 2, 3].map((i) => dayInIndia(i, now)).filter((d) => validDate(d, now));
}

export function describe(c: Choice) {
  const label = { morning: 'subah', afternoon: 'dopahar', evening: 'shaam' }[c.slot];
  return c.date + ' · ' + label + ' (' + c.slot + ')';
}

export type Decision =
  | { kind: 'ask' | 'stop'; reply: string }
  | { kind: 'propose' | 'confirm'; choice: Choice; reply: string };

export function decide(input: string, proposal?: Choice, now = new Date()): Decision {
  const text = input
    .trim()
    .toLowerCase()
    .replace(/[.,!?]+$/g, '')
    .replace(/\s+/g, ' ');
  if (/\bstop\b/.test(text)) return { kind: 'stop', reply: '' };
  if (
    !input.includes('?') &&
    /^(?:(?:haan|han|ha|yes|ok|okay|theek hai|sahi hai)[, ]*)?(?:confirm(?: kar do| kardo)?|kar do|kardo|sahi hai|theek hai)?$/.test(
      text,
    ) &&
    text
  ) {
    if (proposal && validDate(proposal.date, now))
      return { kind: 'confirm', choice: proposal, reply: '' };
    return { kind: 'ask', reply: 'Pehle valid date aur slot chuniye. ' + options(now).join(', ') };
  }
  const days = [
    ...text.matchAll(/\b(aaj|today|kal|tomorrow|parso|parson|\d{4}-\d{2}-\d{2})\b/g),
  ].map((m) => m[0]);
  const slots = [
    ...text.matchAll(/\b(subah|morning|dopahar|dophar|afternoon|shaam|sham|evening)\b/g),
  ].map((m) => m[0]);
  const offsets: Record<string, number> = {
    aaj: 0,
    today: 0,
    kal: 1,
    tomorrow: 1,
    parso: 2,
    parson: 2,
  };
  if (
    days.length !== 1 ||
    slots.length !== 1 ||
    /\b(mat|cancel|nahi chahiye|refund|discount)\b/.test(text)
  ) {
    return {
      kind: 'ask',
      reply:
        'Ek date aur slot saath mein bataiye, jaise “kal shaam”. Sirf delivery reschedule kar sakte hain.',
    };
  }
  const date = days[0] in offsets ? dayInIndia(offsets[days[0]], now) : days[0];
  if (!options(now).includes(date))
    return {
      kind: 'ask',
      reply:
        'Is din delivery nahi ho sakti. Sunday chhodkar in dates mein se chuniye: ' +
        options(now).join(', '),
    };
  const slot = /subah|morning/.test(slots[0])
    ? 'morning'
    : /sham|shaam|evening/.test(slots[0])
      ? 'evening'
      : 'afternoon';
  const choice: Choice = { date, slot };
  return {
    kind: 'propose',
    choice,
    reply:
      'Kya ' +
      describe(choice) +
      ' ke liye delivery schedule kar doon? “Haan, confirm kar do” likhiye ya naya din aur slot bataiye.',
  };
}
