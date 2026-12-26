import { expect, test } from '@playwright/test';
import { dayInIndia, validDate } from '../lib/policy';
test('Ops inbox navigation, filters, reason filtering and saved chat', async ({ page }) => {
  await page.goto('/');
  const awb = await page.getByLabel('Shipment AWB').inputValue();
  await page.getByRole('link', { name: 'Ops inbox' }).click();
  await expect(page.getByRole('heading', { name: 'Ops inbox' })).toBeVisible();
  await expect(page.locator('tbody tr')).toHaveCount(15);
  await page.getByRole('button', { name: /Rescue Priority Queue/ }).click();
  await page.getByLabel('Priority group').selectOption('unopened');
  await expect(page.locator('.priorityReason').first()).toContainText('Check eligibility');
  await page.getByLabel('Search AWB').fill('no-such-synthetic-case');
  await expect(page.locator('.blank')).toContainText('No actionable cases');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await page.getByRole('button', { name: 'All events' }).click();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.locator('.pages')).toContainText('16–30');
  await page.getByRole('combobox', { name: 'Reason' }).selectOption('ADDRESS_ISSUE');
  await expect(page.locator('tbody tr').first()).toContainText('Address issue');
  await expect(page.locator('.metrics')).toContainText('Rescued');
  await page.getByLabel('Search AWB').fill('no-such-synthetic-case');
  await expect(page.getByText('No events match your filters.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await page.getByLabel('Search AWB').fill(awb);
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr')).toContainText('Customer unreachable');
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.locator('body').evaluate((el) => el.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.getByText(/^(Open|Resume) chat →$/).click();
  await expect(page.getByLabel('Message', { exact: true })).toBeVisible();
  await expect(page.locator('.thread')).toContainText('Namaste');
  await expect(page.locator('aside')).toContainText('No write');
  const before = page.url();
  await page.getByRole('link', { name: 'Ops inbox' }).click();
  await page.getByLabel('Search AWB').fill(awb);
  await page.getByText('Resume chat →').click();
  await expect(page.getByLabel('Message', { exact: true })).toBeVisible();
  expect(page.url() === before).toBe(true);
});

test('Cash unavailable opens an existing case after a fixture outage, with reason-filtered Ops', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  let creates = 0;
  await page.route('**/api/samples', (route) => {
    creates++;
    return route.fulfill({
      status: 503,
      json: { error: 'Case creation temporarily unavailable. Check Ops.' },
    });
  });
  await page.goto('/');
  const open = page.getByRole('button', { name: 'Open existing case →' });
  await expect(open).toBeInViewport();
  const prefill = await page.getByLabel('Shipment AWB').inputValue();
  await expect(page.getByLabel('Chat language')).toBeHidden();
  await page.getByLabel('Failure reason').selectOption('COD_NOT_READY');
  await expect(open).toBeEnabled();
  expect(creates).toBe(0);
  await page.locator('.advanced summary').click();
  await page.getByLabel('Chat language').selectOption('en');
  await page.getByRole('button', { name: 'Create fresh case →' }).click();
  await expect(page.locator('.samples').getByRole('alert')).toContainText(
    'temporarily unavailable',
  );
  await expect(open).toBeInViewport();
  expect(await page.locator('body').evaluate((el) => el.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  const link = page.getByRole('link', { name: /Browse cash unavailable/ });
  const target = await link.getAttribute('href');
  expect(target).toBe('/ops?reason=COD_NOT_READY&status=new');
  const ops = await page.context().newPage();
  await ops.goto(new URL(target!, page.url()).href);
  await expect(ops.getByLabel('Reason', { exact: true })).toHaveValue('COD_NOT_READY');
  await expect(ops.getByLabel('Status')).toHaveValue('new');
  await expect(ops.locator('tbody tr').first()).toContainText('COD not ready');
  await ops.close();
  await open.click();
  await expect(page.getByLabel('Which language would you like?')).toBeVisible();
  await expect(page.locator('aside')).toContainText('No write');
  const id = new URL(page.url()).searchParams.get('id');
  const info = await (await page.request.get('/api/chat?id=' + id)).json();
  expect(
    info.awb !== prefill &&
      info.reason === 'COD_NOT_READY' &&
      !info.operation &&
      info.messages.length === 1,
  ).toBe(true);
  expect(creates).toBe(1);
});

test('Optional full replay via the manual Sync feed control', async ({ page }) => {
  test.skip(
    process.env.CHECK_INBOX_SYNC !== '1',
    'Use manual server mode and CHECK_INBOX_SYNC=1 for a full read.',
  );
  test.setTimeout(300000);
  await page.goto('/ops');
  await expect(page.getByText(/Manual sync/)).toBeVisible();
  const reply = page.waitForResponse((r) => r.url().endsWith('/api/inbox/poll'), {
    timeout: 270000,
  });
  await page.getByRole('button', { name: 'Sync feed' }).click();
  await expect(page.getByRole('button', { name: 'Syncing…' })).toBeDisabled();
  const res = await reply;
  expect(res.status()).toBe(200);
  const summary = await res.json();
  expect(summary.state).toBe('done');
  expect(summary.pages).toBeGreaterThan(1);
  expect(summary.added).toBe(0);
  await expect(page.getByRole('button', { name: 'Sync feed' })).toBeEnabled();
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
});

test('Two private sessions: exclusive takeover, live operator reply, release and no write', async ({
  page,
  browser,
  baseURL,
}) => {
  await page.goto('/');
  // Never take over the prefilled shipment. It belongs to the person running the demo.
  await page.locator('.advanced summary').click();
  await page.getByRole('button', { name: 'Create fresh case →' }).click();
  const assistant = page.locator('.bar');
  await expect(assistant).toContainText('Delivery assistant active');
  const day = dayInIndia(1);
  const choice = validDate(day) ? day : dayInIndia(2);
  const words = validDate(day) ? 'kal shaam' : 'parso shaam';
  const input = page.getByLabel('Message', { exact: true });
  async function propose() {
    await input.fill(words);
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(input).toHaveValue('');
    await expect(page.locator('.thread .agent').last()).toContainText(
      choice + ' · shaam (evening)',
    );
    await expect(page.locator('.thread .agent').last()).toContainText('confirm');
  }
  await propose();
  await propose();
  await expect(page.locator('.thread article')).toHaveCount(3);
  await page.getByText('Open ops timeline →').click();
  await expect(page.locator('aside')).toContainText('No re-attempt slot');
  await expect(page.locator('.event').filter({ hasText: 'REATTEMPT_SCHEDULED' })).toHaveCount(0);
  const detail = page.url();
  const second = await browser.newContext({ baseURL });
  const other = await second.newPage();
  const customer = await second.newPage();
  const login = async (p: typeof page) => {
    const join = p.getByRole('button', { name: 'Join desk' });
    await expect(join).toBeVisible();
    if (await p.getByLabel('Desk code').count())
      await p.getByLabel('Desk code').fill(process.env.OPS_PASSCODE!);
    await join.click();
  };
  await login(page);
  await page.getByRole('button', { name: 'Take over' }).click();
  await expect(page.getByLabel('Operator message')).toBeVisible();
  try {
    await other.goto(detail);
    await login(other);
    await expect(other.getByText('Owned by another operator')).toBeVisible();
    await customer.goto(detail.replace('/ops?', '/?'));
    const box = customer.getByLabel('Message', { exact: true });
    await expect(customer.locator('.bar')).toContainText('Human operator · assistant paused');
    const sent = customer.waitForRequest(
      (r) => r.method() === 'POST' && r.url().endsWith('/api/chat'),
    );
    await box.fill('kal shaam');
    await customer.getByRole('button', { name: 'Send' }).click();
    await expect(box).toHaveValue('');
    await expect(customer.locator('aside')).toContainText('Operator active');
    const id = new URL(detail).searchParams.get('id');
    const retry = (await sent).postDataJSON();
    const saved = await (await customer.request.get('/api/chat?id=' + id)).json();
    expect(saved.operation === undefined && saved.proposal === undefined).toBe(true);
    expect(saved.messages.at(-1).who).toBe('customer');
    await expect(customer.locator('aside')).toContainText('assistant paused');
    const triage = await second.newPage();
    await triage.goto('/ops');
    await triage.getByRole('button', { name: /Rescue Priority Queue/ }).click();
    await triage.getByLabel('Priority group').selectOption('desk');
    await triage.getByLabel('Search AWB').fill(saved.awb);
    await expect(triage.locator('.priorityReason')).toContainText('Customer awaiting operator');
    await triage.close();
    const field = page.getByLabel('Operator message');
    await field.fill('I can offer a discount');
    await page.getByRole('button', { name: 'Send as operator' }).click();
    await expect(page.locator('.controls [role=alert]')).toBeVisible();
    await field.fill('I am checking the delivery details.');
    await page.getByRole('button', { name: 'Send as operator' }).click();
    await expect(customer.locator('.thread .ops').last()).toContainText('checking the delivery');
    await field.fill('I am checking the delivery details.');
    await page.getByRole('button', { name: 'Send as operator' }).click();
    await expect(field).toHaveValue('');
    await page.getByRole('button', { name: 'Release to assistant' }).click();
    await expect(customer.locator('.bar')).toContainText('Delivery assistant active');
    const replay = await (await customer.request.post('/api/chat', { data: retry })).json();
    expect(replay.messages.length).toBe(saved.messages.length + 1);
    expect(replay.messages.at(-1).who).toBe('ops');
    expect(!replay.operation && !replay.proposal).toBe(true);
    await customer.reload();
    await box.fill(words);
    await customer.getByRole('button', { name: 'Send' }).click();
    await expect(box).toHaveValue('');
    await expect(customer.locator('.thread .agent').last()).toContainText(
      choice + ' · shaam (evening)',
    );
    await expect(customer.locator('.thread .ops')).toHaveCount(1);
    const after = await (await customer.request.get('/api/chat?id=' + id + '&ops=1')).json();
    expect(after.proposal).toEqual({ date: choice, slot: 'evening' });
    expect(
      !after.operation &&
        after.remote.next === null &&
        !after.remote.timeline.some((e: { event: string }) => e.event === 'REATTEMPT_SCHEDULED'),
    ).toBe(true);
  } finally {
    const release = page.getByRole('button', { name: 'Release to assistant' });
    if (await release.isVisible()) await release.click();
    await expect(page.getByRole('button', { name: 'Take over' })).toBeVisible();
    await second.close();
  }
});
