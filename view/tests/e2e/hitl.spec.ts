import { expect, test, type Page } from '@playwright/test';

import { connectToServer, expandRunInputField } from './studio-helpers.js';

async function startInterrupt(page: Page, marker: string) {
  await expandRunInputField(page, 'Messages');
  await page.getByRole('textbox', { name: 'Message 1 content' }).fill(marker);
  await page.getByRole('button', { name: 'Submit' }).click();
  await expect(
    page
      .getByRole('heading', {
        name: /Provide a value to resume execution for/u,
      })
      .first(),
  ).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await connectToServer(page, 'http://127.0.0.1:2124');
});

test('shows state and resumes after the first thread state is stale', async ({ page }) => {
  await startInterrupt(page, 'interrupt-generic');

  await expect(page.getByRole('heading', { name: 'Current state' })).toBeVisible();
  const editor = page.getByRole('textbox', { name: 'Resume value 1 (JSON)' });
  await expect(editor).toHaveValue('""');
  await editor.fill('{"status":"continue"}');
  await page.getByRole('button', { name: 'Resume' }).click();

  await expect(
    page.getByRole('heading', { name: /Provide a value to resume execution for/u }),
  ).toHaveCount(0);
  await page.getByRole('tab', { name: 'Trace' }).click();
  await expect(page.getByRole('heading', { name: 'Turns' })).toBeVisible();
});

test('keeps the interrupt open when the resume value is invalid JSON', async ({ page }) => {
  await startInterrupt(page, 'interrupt-generic');

  await page.getByRole('textbox', { name: 'Resume value 1 (JSON)' }).fill('{');
  await page.getByRole('button', { name: 'Resume' }).click();

  await expect(page.getByRole('alert')).toContainText('Enter a valid JSON resume value.');
  await expect(
    page.getByRole('heading', { name: /Provide a value to resume execution for/u }),
  ).toBeVisible();
});

test('maps simultaneous interrupt IDs to independent JSON values', async ({ page }) => {
  await startInterrupt(page, 'interrupt-parallel');

  const editors = page.getByRole('textbox', { name: /Resume value \d+ \(JSON\)/u });
  await expect(editors).toHaveCount(2);
  await editors.nth(0).fill('"answer-a"');
  await editors.nth(1).fill('{"answer":"b"}');
  await page.getByRole('button', { name: 'Resume' }).click();

  await expect(
    page.getByRole('heading', { name: /Provide a value to resume execution for/u }),
  ).toHaveCount(0);
});

test('restores an active interrupt after refresh', async ({ page }) => {
  await startInterrupt(page, 'interrupt-generic');
  await page.reload();
  await connectToServer(page, 'http://127.0.0.1:2124');

  await expect(
    page.getByRole('heading', { name: /Provide a value to resume execution for/u }),
  ).toBeVisible();
  await expect(page.locator('.react-flow__node[data-id="agent"]')).toHaveClass(
    /graph-node-interrupted/u,
  );
});

test('offers the generic interrupt journey in Simplified Chinese', async ({ page }) => {
  await startInterrupt(page, 'interrupt-generic');
  await page.getByRole('button', { name: 'Switch language' }).click();

  await expect(page.getByRole('heading', { name: '当前状态' })).toBeVisible();
  await page.getByRole('textbox', { name: '恢复值 1（JSON）' }).fill('true');
  await page.getByRole('button', { name: '恢复运行' }).click();
  await expect(page.getByRole('heading', { name: '当前状态' })).toBeHidden();
});
