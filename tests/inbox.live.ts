import { expect, test } from '@playwright/test';
test('Ops inbox navigation, filters, reason filtering and saved chat', async ({ page }) => {
  await page.goto('/');
  const awb = await page.getByLabel('Shipment AWB').inputValue();
  await page.getByRole('link', { name: 'Ops inbox' }).click();
  await expect(page.getByRole('heading', { name: 'Ops inbox' })).toBeVisible();
  await expect(page.locator('tbody tr')).toHaveCount(15);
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
  await page.getByRole('button', { name: 'Open chat' }).click();
  await page.getByText('Open ops timeline →').click();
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
    await box.fill('kal shaam');
    await customer.getByRole('button', { name: 'Send' }).click();
    await expect(box).toHaveValue('');
    await expect(customer.locator('aside')).toContainText('Operator active');
    const id = new URL(detail).searchParams.get('id');
    const saved = await (await customer.request.get('/api/chat?id=' + id)).json();
    expect(saved.operation === undefined && saved.proposal === undefined).toBe(true);
    expect(saved.messages.at(-1).who).toBe('customer');
    await expect(customer.locator('aside')).toContainText('assistant paused');
    const field = page.getByLabel('Operator message');
    await field.fill('I can offer a discount');
    await page.getByRole('button', { name: 'Send as operator' }).click();
    await expect(page.locator('.controls [role=alert]')).toBeVisible();
    await field.fill('I am checking the delivery details.');
    await page.getByRole('button', { name: 'Send as operator' }).click();
    await expect(customer.locator('.thread .ops').last()).toContainText('checking the delivery');
  } finally {
    await page.getByRole('button', { name: 'Release to assistant' }).click();
    await expect(page.getByRole('button', { name: 'Take over' })).toBeVisible();
    await second.close();
  }
});
