import { expect, test } from '@playwright/test';

import { connectToServer } from './studio-helpers.js';

test('renders LangGraph nodes and branches with Studio visual semantics', async ({ page }) => {
  const consoleProblems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') {
      consoleProblems.push(message.text());
    }
  });
  await page.goto('/');
  await connectToServer(page, 'http://127.0.0.1:2124');

  await expect(page.locator('.langgraph-node-terminal')).toHaveCount(2);
  await expect(page.locator('.langgraph-node-agent')).toHaveText('agent');
  await expect(page.locator('.langgraph-node-tool')).toHaveText('tools');
  await expect(page.locator('.graph-edge-conditional')).toHaveCount(2);
  await expect(page.locator('.graph-edge-tool')).toHaveCount(1);
  await expect(page.locator('.react-flow__minimap')).toBeHidden();
  const search = page.getByRole('searchbox', { name: 'Search graph' });
  expect(await search.evaluate((element) => getComputedStyle(element).paddingLeft)).toBe('32px');
  expect(consoleProblems).toEqual([]);
});
