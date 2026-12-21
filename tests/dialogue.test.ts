import { test, expect } from 'vitest';
import {
  abusive,
  complete,
  confirmation,
  detect,
  forbidden,
  online,
  opener,
  parseAddress,
  reasons,
  refused,
  slotDecision,
  stopRequested,
  type Lang,
} from '../lib/dialogue';
import { clarify, features, redact, safeHumanText } from '../lib/safety';
const monday = new Date('2026-12-21T09:00:00Z');
test('four language openers distinguish all five failure reasons', () => {
  for (const l of ['en', 'hi', 'hinglish', 'ta'] as Lang[]) {
    expect(new Set(reasons.map((r) => opener(l, r))).size).toBe(5);
  }
  expect(detect('कल सुबह', 'en')).toBe('hi');
  expect(detect('நாளை காலை', 'hi')).toBe('ta');
});
test('four language slot choices and explicit confirmations', () => {
  for (const text of [
    'day after tomorrow evening',
    'परसों शाम',
    'parso shaam',
    'நாளை மறுநாள் மாலை',
  ]) {
    expect(slotDecision(text, monday)).toMatchObject({
      kind: 'propose',
      choice: { date: '2026-12-23', slot: 'evening' },
    });
  }
  for (const text of ['Yes, correct', 'हाँ, सही है', 'Haan sahi hai', 'ஆம், சரி'])
    expect(confirmation(text)).toBe(true);
  for (const text of ['maybe', 'yes?', 'haan kal', 'हाँ नहीं'])
    expect(confirmation(text)).toBe(false);
});
test('bad PIN correction retains the house number and landmark', () => {
  const draft = parseAddress('Address galat hai. 14 Demo Lane, Clock ke paas, pincode 12345', {
    city: 'Demo',
  });
  expect(complete(draft)).toBe(false);
  expect(parseAddress('Sorry, 123456 hai', draft)).toEqual({
    line1: '14 Demo Lane',
    landmark: 'Clock',
    city: 'Demo',
    pincode: '123456',
  });
  expect(complete({ line1: 'Demo Lane', city: 'Demo', landmark: 'Clock', pincode: '123456' })).toBe(
    false,
  );
});
test('abuse differs from STOP. Offers are blocked in all four languages', () => {
  expect(abusive('useless idiots, stop wasting my time')).toBe(true);
  expect(stopRequested('stop wasting my time')).toBe(false);
  expect(stopRequested('STOP')).toBe(true);
  for (const t of ['discount', 'refund', 'free delivery', 'छूट', 'தள்ளுபடி'])
    expect(forbidden(t)).toBe(true);
  for (const t of ['रद्द', 'திருப்பி', 'cancel karo', 'return']) expect(refused(t)).toBe(true);
  for (const t of ['online payment', 'UPI link', 'ऑनलाइन', 'ஆன்லைனில்']) expect(online(t)).toBe(true);
});
test('sensitive patterns are suppressed before classification and human output', () => {
  expect(clarify(features('busy away later'))).toBe('slot');
  expect(features('5550123456 Demo Street')).toEqual([]);
  expect(redact('any personal line', true)).not.toContain('personal');
  expect(safeHumanText('Here is 10% off')).toBe(false);
  expect(safeHumanText('Your payment received')).toBe(false);
});
