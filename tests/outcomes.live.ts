import { test, expect } from '@playwright/test';
import { readFileSync, existsSync } from 'node:fs';
const root = 'https://d2fx6o52qv8n2b.cloudfront.net';
const key = process.env.DEMO_TMS_KEY!;
const sends = () =>
  existsSync('.local/test-sends.txt')
    ? readFileSync('.local/test-sends.txt', 'utf8').trim().split('\n').length
    : 0;
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function request(path: string, body?: object) {
  for (let i = 0; i < 4; i++) {
    const res = await fetch(root + path, {
      method: body ? 'POST' : 'GET',
      redirect: 'error',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.ok) return res.json();
    if (body || (res.status < 500 && res.status !== 429))
      throw new Error('Fixture HTTP ' + res.status);
    await pause(
      res.status === 429 ? (Number(res.headers.get('retry-after')) || 60) * 1000 : 500 * 2 ** i,
    );
  }
  throw new Error('Fixture read unavailable');
}
const cases = [
  ['ADDRESS_ISSUE', 'hi', 'ADDRESS_UPDATED', 'हाँ, सही है'],
  ['COD_NOT_READY', 'ta', 'PAYMENT_LINK_SENT', 'ஆம், சரி'],
  ['CUSTOMER_REFUSED', 'en', 'RTO_CONFIRMED', 'Yes, correct'],
  ['CUSTOMER_NOT_REACHABLE', 'hinglish', 'CUSTOMER_OPTED_OUT', 'STOP'],
];
for (const [reason, language, event, confirm] of cases) {
  test('Hosted loss + duplicate ' + event, async ({ baseURL, page }) => {
    test.setTimeout(240000);
    // Leave room for direct fixture calls outside the app's limiter.
    if (reason === 'CUSTOMER_REFUSED') await pause(61000);
    const before = sends();
    const fixture = await request('/v1/sandbox/ndr', {
      reason_code: reason,
      language,
      customer_name: 'Demo QA',
    });
    const awb = fixture.awb;
    const pin = String(fixture.address.pincode);
    const url = baseURL + '/api/eval/conversations';
    async function post(path: string, body: object) {
      const r = await fetch(url + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(165000),
      });
      expect(r.status).toBe(200);
      const data = await r.json();
      expect(Object.keys(data).sort()).toEqual(
        path ? ['messages'] : ['conversation_id', 'messages'],
      );
      for (const m of data.messages) {
        expect(Object.keys(m)).toEqual(['text']);
        expect(typeof m.text).toBe('string');
      }
      return data;
    }
    const c = await post('', { awb, tms_api_key: key });
    const first = c.messages[0].text;
    expect(first).toMatch(
      language === 'hi'
        ? /पता/
        : language === 'ta'
          ? /கட்டண/
          : language === 'en'
            ? /declined/
            : /Namaste/,
    );
    const turn = async (text: string) =>
      (await post('/' + c.conversation_id + '/messages', { text })).messages;
    if (reason === 'ADDRESS_ISSUE') {
      const bad = await turn(
        'पता गलत है। Flat 7B, Block 3, 42 QA Street, Demo Clock के पास, पिनकोड 12345',
      );
      expect(bad[0].text).toContain('पिनकोड');
      const ask = await turn('माफ़ कीजिए, ' + pin + ' है');
      expect(ask[0].text.includes('पुष्टि')).toBe(true);
      expect(ask[0].text.includes(pin)).toBe(false);
    }
    if (reason === 'COD_NOT_READY')
      expect((await turn('ஆன்லைனில் செலுத்தலாமா?'))[0].text).toContain('ஆம்');
    if (reason === 'CUSTOMER_REFUSED')
      expect((await turn('I never ordered this. Cancel it.'))[0].text).toContain('confirm');
    expect(sends() - before).toBe(0);
    const response = confirm === 'STOP' ? 'हाँ, messages बंद करो' : confirm;
    const [a, b] = await Promise.all([turn(response), turn(response)]);
    if (confirm === 'STOP') expect(a.length + b.length).toBe(1);
    else
      for (const messages of [a, b])
        expect(messages[0].text).toMatch(
          language === 'hi' ? /अपडेट/ : language === 'ta' ? /செலுத்தப்படவில்லை/ : /confirmed/,
        );
    const snapshot = await request('/v1/shipments/' + awb);
    expect(snapshot.timeline.filter((e: { event: string }) => e.event === event).length).toBe(1);
    if (reason === 'ADDRESS_ISSUE')
      expect(
        snapshot.address.line1 === 'Flat 7B, Block 3, 42 QA Street' &&
          snapshot.address.landmark === 'Demo Clock' &&
          String(snapshot.address.pincode) === pin,
      ).toBe(true);
    if (reason === 'COD_NOT_READY') expect(snapshot.payment_mode).toBe('PREPAID_PENDING');
    if (confirm === 'STOP') {
      expect(snapshot.opted_out).toBe(true);
      expect(await turn('kal shaam')).toEqual([]);
    }
    expect(sends() - before).toBe(1);
    await page.goto('/ops?id=' + c.conversation_id);
    await expect(page.locator('aside')).toContainText('success response dropped (test)', {
      timeout: 100000,
    });
    await expect(page.locator('.event').filter({ hasText: event })).toHaveCount(1);
    expect((await page.locator('body').innerText()).includes('42 QA Street')).toBe(false);
  });
}
