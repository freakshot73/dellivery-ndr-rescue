import { test, expect } from '@playwright/test';
test('Clean Edge context, future delivery in Hindi, protected desk and browser verification', async ({
  page,
}) => {
  test.setTimeout(300000);
  await page.goto('/');
  await page.locator('.advanced summary').click();
  await page.getByLabel('Failure reason').selectOption('FUTURE_DELIVERY_REQUESTED');
  await page.getByLabel('Chat language').selectOption('hi');
  await page.getByRole('button', { name: 'Create fresh case →' }).click();
  await expect(page.locator('.thread')).toContainText('बाद में');
  const date = await page.locator('aside .outline').last().innerText();
  const message = page.getByLabel('Message', { exact: true });
  async function send(text: string) {
    await message.fill(text);
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(message).toHaveValue('');
  }
  const preference = page.locator('#conversation-language');
  await expect(preference).toHaveValue('auto');
  await send(date + ' सुबह');
  await expect(preference).toHaveValue('auto');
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
  await page.getByLabel('Status').selectOption('verified');
  await expect(page.locator('tbody')).toContainText('TMS · reattempt · verified');
  await page.getByRole('button', { name: /Rescue Priority Queue/ }).click();
  await expect(page.locator('.blank')).toContainText('No actionable cases');
});

test('Gujarati guided slot, ambiguity clears confirmation, mobile calendar and timeline', async ({
  page,
}) => {
  test.setTimeout(240000);
  // The previous case and background reader share this sandbox minute.
  await new Promise((resolve) => setTimeout(resolve, 61000));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.locator('.advanced summary').click();
  await page.getByLabel('Chat language').selectOption('gu');
  await page.getByRole('button', { name: 'Create fresh case →' }).click();
  await expect(page.locator('.thread')).toContainText('ડિલિવરી');
  const message = page.getByLabel('Message', { exact: true });
  const send = async (text: string) => {
    await message.fill(text);
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(message).toHaveValue('');
  };
  const dateButton = page.locator('aside .outline').last();
  const date = await dateButton.innerText();
  const picker = page.locator('#conversation-language');
  await expect(page.locator('.conversation').locator('select, button, input').first()).toHaveId(
    'conversation-language',
  );
  await expect(page.getByLabel('Which language would you like?')).toBeVisible();
  await expect(picker.locator('option')).toHaveCount(25);
  await expect(picker.locator('option[value="sa"]')).toContainText('संस्कृतम् · Sanskrit');
  const choose = async (code: string) => {
    const updated = page.waitForResponse(
      (r) => r.request().method() === 'PATCH' && r.url().endsWith('/api/chat'),
    );
    await picker.selectOption(code);
    expect((await updated).status()).toBe(200);
    await expect(picker).toHaveValue(code);
    await expect(picker).toBeEnabled();
  };
  await choose('sa');
  await expect(page.locator('.languageHelp')).toContainText('वितरण');
  await expect(page.locator('.thread article')).toHaveCount(1);
  await expect(page.getByLabel('Change language')).toBeVisible();
  await page.reload();
  await expect(picker).toHaveValue('sa');
  await send(date + ' सायम्');
  await expect(page.locator('.thread .agent').last()).toContainText(date + ' · सायम्');
  await message.fill('કદાચ');
  await choose('gu');
  await expect(message).toHaveValue('કદાચ');
  await expect(page.locator('.thread article')).toHaveCount(3);
  await expect(page.locator('aside')).toContainText('Awaiting confirmation');
  await expect(page.locator('aside')).toContainText(date + ' · સાંજે');
  await send('કદાચ');
  await expect(page.locator('aside')).toContainText('No write');
  await page.locator('.calendar summary').click();
  const menu = page.getByLabel('Calendar language');
  await expect(menu.locator('option')).toHaveCount(23);
  await menu.selectOption('gu');
  await expect(dateButton).toContainText(date);
  await dateButton.click();
  await page.locator('.slotChoices button').last().click();
  await expect(message).toHaveValue(date + ' evening');
  await expect(page.locator('aside')).toContainText('No write');
  await send(date + ' સાંજે');
  await expect(page.locator('.thread .agent').last()).toContainText(date + ' · સાંજે (evening) IST');
  const yes = page.getByRole('button', { name: /Fill YES/ });
  await yes.click();
  await expect(message).toHaveValue('YES');
  await expect(page.locator('aside')).toContainText('Awaiting confirmation');
  await send('કદાચ');
  await expect(yes).toHaveCount(0);
  await send('હા');
  await expect(page.locator('aside')).toContainText('No write');
  expect(await page.locator('body').evaluate((el) => el.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await send(date + ' સાંજે');
  await expect(yes).toBeVisible();
  await send('હા');
  await expect(page.locator('aside')).toContainText('Verified');
  await page.reload();
  await expect(page.locator('aside')).toContainText('Verified');
  await page.getByText('Open ops timeline →').click();
  await expect(page.locator('.event').filter({ hasText: 'REATTEMPT_SCHEDULED' })).toHaveCount(1);
});
