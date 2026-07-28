import { expect, test } from '@playwright/test';

import { connectToServer } from './studio-helpers.js';

test('renders and searches a 1,000-node graph within browser interaction budgets', async ({
  page,
}) => {
  await page.goto('/');
  const renderStartedAt = Date.now();
  await connectToServer(page, 'http://127.0.0.1:2124/large');
  await expect(page.locator('[data-node-count="1000"]')).toBeVisible({ timeout: 5_000 });
  expect(Date.now() - renderStartedAt).toBeLessThan(2_500);

  const searchStartedAt = Date.now();
  await page.getByRole('searchbox', { name: 'Search graph' }).fill('node-0');
  await expect(page.locator('.react-flow__node.graph-node-match')).toHaveCount(1);
  expect(Date.now() - searchStartedAt).toBeLessThan(500);
});
