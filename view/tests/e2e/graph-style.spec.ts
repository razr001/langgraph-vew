import { expect, test } from '@playwright/test';

import { connectToServer, expandRunInputField } from './studio-helpers.js';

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
  const graphSelect = page.getByRole('combobox', { name: 'Select graph' });
  expect(await search.evaluate((element) => getComputedStyle(element).paddingLeft)).toBe('32px');
  const selectBox = await graphSelect.boundingBox();
  const searchBox = await search.boundingBox();
  expect(selectBox).not.toBeNull();
  expect(searchBox).not.toBeNull();
  expect((selectBox?.x ?? 0) + (selectBox?.width ?? 0)).toBeLessThanOrEqual(searchBox?.x ?? 0);
  expect(consoleProblems).toEqual([]);
});

test('moves the current-node highlight to the end node when a run completes', async ({ page }) => {
  await page.goto('/');
  await connectToServer(page, 'http://127.0.0.1:2124');

  await expandRunInputField(page, 'Messages');
  await page.getByRole('textbox', { name: 'Message 1 content' }).fill('Complete the run');
  await page.getByRole('button', { name: 'Submit' }).click();
  await expect(page.getByText('Fixture assistant response', { exact: true })).toBeVisible();

  const endNode = page.locator('.react-flow__node[data-id="__end__"]');
  await expect(endNode).toHaveClass(/graph-node-completed/u);
  await expect(endNode.locator('.langgraph-node')).toHaveCSS('border-width', '2px');
  await expect(page.locator('.react-flow__node.graph-node-running')).toHaveCount(0);
});
