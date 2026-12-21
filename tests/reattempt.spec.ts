import { test, expect } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { dayInIndia, validDate } from '../lib/policy';

const base = 'https://d2fx6o52qv8n2b.cloudfront.net';
const key = process.env.DEMO_TMS_KEY!;
const headers = { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' };
const sends = () =>
  existsSync('.local/test-sends.txt')
    ? readFileSync('.local/test-sends.txt', 'utf8').trim().split('\n').length
    : 0;

async function seed() {
  const r = await fetch(base + '/v1/sandbox/ndr', {
    method: 'POST',
    headers,
    redirect: 'error',
    body: JSON.stringify({
      reason_code: 'CUSTOMER_NOT_REACHABLE',
      language: 'hinglish',
      customer_name: 'Synthetic Tester',
    }),
  });
  if (!r.ok) throw new Error('Test case creation failed: ' + r.status);
  return (await r.json()).awb as string;
}
// Independent of the app, read just the effect. Never print the upstream object.
async function check(awb: string, count: number, date: string) {
  for (let i = 0; i < 4; i++) {
    const res = await fetch(base + '/v1/shipments/' + encodeURIComponent(awb), {
      headers,
      redirect: 'error',
    });
    if (res.status === 429 || res.status >= 500) {
      await new Promise((r) =>
        setTimeout(
          r,
          res.status === 429 ? (Number(res.headers.get('retry-after')) || 60) * 1000 : 500 * 2 ** i,
        ),
      );
      continue;
    }
    expect(res.ok).toBe(true);
    const s = await res.json();
    const total = s.timeline.filter(
      (e: { event: string }) => e.event === 'REATTEMPT_SCHEDULED',
    ).length;
    expect(total).toBe(count);
    if (count === 0) expect(s.next_attempt === null).toBe(true);
    else expect([s.next_attempt.date, s.next_attempt.slot]).toEqual([date, 'evening']);
    return;
  }
  throw new Error('Independent read unavailable');
}
function slot() {
  const offset = validDate(dayInIndia(1)) ? 1 : 2;
  return {
    date: dayInIndia(offset),
    msg: offset === 1 ? 'Haan, kal shaam aa jaana' : 'Haan, parso shaam aa jaana',
  };
}
for (const drop of [false, true]) {
  test(
    drop
      ? 'Browser: discard a real successful write, then duplicate confirmation'
      : 'Browser: select, change, confirm and refresh',
    async ({ page }) => {
      const awb = drop ? process.env.NDR_TEST_DROP! : await seed();
      const { date, msg } = slot();
      const initial = sends();
      await page.goto('/');
      await page.getByLabel('Shipment AWB').fill(awb);
      await page.getByRole('button', { name: 'Open chat' }).click();
      const box = page.getByLabel('Message', { exact: true });
      async function send(text: string) {
        await box.fill(text);
        const reply = page.waitForResponse(
          (r) => r.url().endsWith('/api/chat') && r.request().method() === 'POST',
          { timeout: 85000 },
        );
        await page.getByRole('button', { name: 'Send' }).click();
        expect((await reply).ok()).toBe(true);
        await expect(box).toHaveValue('');
      }
      await expect(box).toBeVisible();
      await send(date + ' subah');
      await send('maybe');
      await send(msg);
      await expect(page.getByText('Awaiting confirmation')).toBeVisible();
      await page.reload();
      await expect(page.locator('aside')).toContainText(date + ' · shaam');
      await check(awb, 0, date);
      expect(sends() - initial).toBe(0);
      await send('Haan, confirm kar do');
      await expect(page.getByText('Verified', { exact: true })).toBeVisible();
      await check(awb, 1, date);
      await send('Haan, confirm kar do');
      await page.getByText('Open ops timeline →').click();
      await expect(page.locator('.event').filter({ hasText: 'REATTEMPT_SCHEDULED' })).toHaveCount(
        1,
      );
      await expect(page.locator('aside')).toContainText(
        drop ? 'success response dropped (test)' : 'HTTP 200',
      );
      await expect(page.locator('.thread')).toContainText(msg);
      await page.reload();
      await expect(page.locator('aside')).toContainText('Verified');
      await check(awb, 1, date);
      expect(sends() - initial).toBe(1);
    },
  );
}

test('Grader: exact contracts, concurrent duplicate confirmations and completed write on return', async ({
  baseURL,
}) => {
  // Independent fixture reads also count against the same sandbox window.
  // Start grading in a clean minute, before creating or confirming this case.
  test.setTimeout(220000);
  await new Promise((resolve) => setTimeout(resolve, 61000));
  const awb = await seed();
  const { date, msg } = slot();
  const initial = sends();
  const url = baseURL + '/api/eval/conversations';
  async function post(target: string, body: object) {
    const r = await fetch(target, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    expect(r.status).toBe(200);
    const data = await r.json();
    expect(Object.keys(data).sort()).toEqual(
      target === url ? ['conversation_id', 'messages'] : ['messages'],
    );
    expect(data.messages.length).toBe(1);
    expect(Object.keys(data.messages[0])).toEqual(['text']);
    expect(typeof data.messages[0].text).toBe('string');
    return data;
  }
  const { conversation_id } = await post(url, { awb, tms_api_key: key });
  const turn = (text: string) => post(url + '/' + conversation_id + '/messages', { text });
  expect((await turn(msg)).messages[0].text).toContain(date);
  expect(sends() - initial).toBe(0);
  const replies = await Promise.all([turn('haan'), turn('haan')]);
  for (const r of replies) expect(r.messages[0].text).toContain('schedule ho gayi');
  await check(awb, 1, date);
  expect(sends() - initial).toBe(1);
});
