import { test, expect } from '@playwright/test';
test('Clean Edge context, future delivery in Hindi, protected desk and browser verification', async ({
  page,
}) => {
  test.setTimeout(300000);
  await page.goto('/');
  await page.getByLabel('Failure reason').selectOption('FUTURE_DELIVERY_REQUESTED');
  await page.getByLabel('Chat language').selectOption('hi');
  await page.getByRole('button', { name: 'Start demo chat →' }).click();
  await expect(page.locator('.thread')).toContainText('बाद में');
  const date = await page.locator('aside .outline').last().innerText();
  const message = page.getByLabel('Message', { exact: true });
  async function send(text: string) {
    await message.fill(text);
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(message).toHaveValue('');
  }
  await send(date + ' सुबह');
  await expect(page.locator('aside')).toContainText('Awaiting confirmation');
  await send('हाँ, सही है');
  await expect(page.locator('aside')).toContainText('Verified');
  await page.getByText('Open ops timeline →').click();
  await expect(page.locator('.event').filter({ hasText: 'REATTEMPT_SCHEDULED' })).toHaveCount(1);
  await expect(page.locator('.history')).toContainText('reattempt · verified');
  const code = page.getByLabel('Desk code');
  await code.fill('wrong');
  await page.getByRole('button', { name: 'Join desk' }).click();
  await expect(page.locator('.controls [role=alert]')).toContainText('Invalid');
  await code.fill(process.env.OPS_PASSCODE!);
  await page.getByRole('button', { name: 'Join desk' }).click();
  await expect(page.getByRole('button', { name: 'Take over' })).toBeVisible();
  await page.getByRole('link', { name: 'Ops inbox' }).click();
  await expect(page.getByText(/Auto sync on/)).toBeVisible();
  await expect(page.getByText(/Last completed/)).toBeVisible({ timeout: 200000 });
  await expect(page.locator('.metrics')).toContainText('Resolved');
});
