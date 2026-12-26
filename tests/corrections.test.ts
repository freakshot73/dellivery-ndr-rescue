import { test, expect, vi } from 'vitest';
import { randomBytes } from 'node:crypto';
import { parseAddress, complete, stopRequested } from '../lib/dialogue';
import { replay } from '../scripts/replay';

test('house, unit, building, street and locality stay together before or after explicit landmark', () => {
  const line = 'House 9, Unit B-14, Tower C, East Street, Sector 2';
  for (const address of [
    line + ', near Test Clock, PIN 110001',
    'landmark: Test Clock, ' + line + ', 110001',
    line + ', Test Clock ke paas, pincode 110001',
    line + ', Test Clock के पास, पिनकोड ११०००१',
    line + ', Test Clock அருகில், ௧௧௦௦௦௧',
  ]) {
    expect(parseAddress(address)).toEqual({
      line1: line,
      landmark: 'Test Clock',
      pincode: '110001',
    });
  }
});
test('Tamil postal-code field labels are excluded from complete address lines', () => {
  const line = 'Flat 5, New Street';
  for (const label of ['பின்கோடு', 'அஞ்சல் குறியீடு', 'பின்குறியீடு', 'அஞ்சல் எண்']) {
    expect(parseAddress(line + ', near Clock, ' + label + ' 110001')).toEqual({
      line1: line,
      landmark: 'Clock',
      pincode: '110001',
    });
  }
});
test('new drafts never borrow missing fields and unresolved conflicts stay incomplete', () => {
  const prior = { line1: '9A, Old Street', landmark: 'Clock', city: 'Example', pincode: '110001' };
  for (const s of [
    'Unit 8, Tower A, West Road, 110001',
    '12 West Road, landmark: New',
    'Unit 10, near Library, 110001, 110002',
    'Unit 10, near Clock, near Library, 110001',
  ]) {
    expect(complete(parseAddress(s, prior))).toBe(false);
  }
  expect(parseAddress('PIN 110002', prior)).toEqual({ ...prior, pincode: '110002' });
  expect(parseAddress('landmark: Gate 9', prior)).toEqual({ ...prior, landmark: 'Gate 9' });
});
test('explicit stop clauses win across languages, including a conflicting confirmation', () => {
  for (const s of [
    'please stop texting me',
    'STOP kar do',
    'SMS bhejna band karo',
    'stop लिखना बंद करो',
    'messages बंद करो',
    'हाँ, संदेश बंद करें',
    'confirm, please unsubscribe me',
    'செய்திகளை நிறுத்துங்கள்',
    'stop pannunga',
    'messages band kar dijiye',
    'STOP करना है',
    'સંદેશ બંધ કરો',
  ]) {
    expect(stopRequested(s)).toBe(true);
  }
  for (const s of [
    'stop wasting my time',
    'please stop delivery',
    'stop karna nahi hai',
    'do not stop messaging me',
    '12 Bus Stop Road, near Bus Stop, PIN 110001',
    'stop?',
    'stop mat karo',
    'cancel my parcel',
    'வேண்டாம்',
  ]) {
    expect(stopRequested(s)).toBe(false);
  }
});
test('replay changes only the confirmed complete address, or only the opt-out on conflict', async () => {
  vi.stubEnv('APP_SECRET', randomBytes(32).toString('hex'));
  vi.stubEnv('NDR_TEST_RUN', '0');
  const run = (...customer_turns: string[]) =>
    replay({ city: 'Test', reason_code: 'ADDRESS_ISSUE', language: 'hinglish', customer_turns });
  const line = '9B, Unit 5, Building Three, Central Lane';
  const draft = line + ', near Clock, PIN 12345';
  try {
    expect((await run(draft, 'yes')).writes).toHaveLength(0);
    expect((await run(draft, 'PIN 110001')).writes).toHaveLength(0);
    const result = await run(draft, 'PIN 110001', 'haan', 'haan');
    expect(result.writes).toEqual([
      {
        kind: 'address',
        body: { line1: line, landmark: 'Clock', city: 'Test', pincode: '110001' },
      },
    ]);
    expect(result.verified && result.confirmed).toBe(true);
    const stop = await run(draft, 'PIN 110001', 'haan, messages बंद करो', 'haan');
    expect(stop.writes.map((w) => w.kind)).toEqual(['opt-out']);
    expect(stop.stoppedOnce).toBe(true);
  } finally {
    vi.unstubAllEnvs();
  }
}, 30000);
