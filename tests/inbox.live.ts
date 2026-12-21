import { expect, test } from '@playwright/test';
test('Ops inbox navigation, filters, safe unsupported rows and saved chat', async ({ page }) => {
  await page.goto('/');
  const awb = await page.getByLabel('Shipment AWB').inputValue();
  await page.getByRole('link', { name: 'Ops inbox' }).click();
  await expect(page.getByRole('heading', { name: 'Ops inbox' })).toBeVisible();
  await expect(page.locator('tbody tr')).toHaveCount(15);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.locator('.pages')).toContainText('16–30');
  await page.getByRole('combobox', { name: 'Status' }).selectOption('manual');
  await expect(page.locator('tbody tr').first()).toContainText('Unsupported');
  await expect(page.locator('tbody button,tbody a')).toHaveCount(0);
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
