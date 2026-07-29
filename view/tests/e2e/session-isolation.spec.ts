import { expect, test } from '@playwright/test';

import { connectToServer, expandRunInputField } from './studio-helpers.js';

test('drops late run events when the active server is replaced', async ({ page }) => {
  await page.goto('/');
  await connectToServer(page, 'http://127.0.0.1:2124');
  await expandRunInputField(page, 'Messages');
  await page.getByRole('textbox', { name: 'Message 1 content' }).fill('Old server run');
  await page.getByRole('button', { name: 'Submit' }).click();
  await expect(page.getByRole('button', { name: 'Pause' })).toBeEnabled();

  await connectToServer(page, 'http://127.0.0.1:2124');
  await expect(page.getByText('Send a message to see the interaction trace.')).toBeVisible();
  await page.waitForTimeout(700);

  await expect(page.getByText('run.completed')).toHaveCount(0);
  await expect(page.getByText('Send a message to see the interaction trace.')).toBeVisible();
});
