import { expect, test, type Page } from '@playwright/test';

import { connectToServer, expandRunInputField } from './studio-helpers.js';

async function startReview(page: Page, marker: string) {
  await expandRunInputField(page, 'Messages');
  await page.getByRole('textbox', { name: 'Message 1 content' }).fill(marker);
  await page.getByRole('button', { name: 'Submit' }).click();
  await expect(page.getByText('Human review required')).toBeVisible();
}

async function submitReview(page: Page) {
  await page.getByRole('button', { name: 'Submit review' }).click();
  await expect(page.getByText('Human review required')).toBeHidden();
}

async function expectTraceReady(page: Page) {
  await page.getByRole('tab', { name: 'Trace' }).click();
  await expect(page.getByRole('heading', { name: 'Turns' })).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await connectToServer(page, 'http://127.0.0.1:2124');
});

test('submits an edited Python tool action', async ({ page }) => {
  await startReview(page, 'hitl-edit');
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Edited arguments (JSON)').fill('{"query":"SELECT 2"}');
  await submitReview(page);
  await expect(page.getByText('Review submitted. The graph is continuing.')).toBeVisible();
  await expectTraceReady(page);
});

test('submits a rejection and multiple ordered actions', async ({ page }) => {
  await startReview(page, 'hitl-reject');
  await page.getByRole('button', { name: 'Reject' }).click();
  await page.getByLabel('Rejection reason').fill('Unsafe operation');
  await submitReview(page);
});

test('requires decisions for every action in a Python review', async ({ page }) => {
  await startReview(page, 'hitl-multiple');
  const approvals = page.getByRole('button', { name: 'Approve' });
  await approvals.nth(0).click();
  await approvals.nth(1).click();
  await submitReview(page);
});

test('maps simultaneous interrupt IDs to independent responses', async ({ page }) => {
  await startReview(page, 'hitl-parallel');
  const responses = page.getByLabel('Response value (JSON)');
  await expect(responses).toHaveCount(2);
  await responses.nth(0).fill('"answer-a"');
  await responses.nth(1).fill('"answer-b"');
  await submitReview(page);
});

test('preserves a stale review for reconciliation', async ({ page }) => {
  await startReview(page, 'hitl-approve');
  await page.route('**/review-responses/stream', async (route) => {
    await route.fulfill({
      status: 409,
      contentType: 'application/json',
      body: JSON.stringify({ error: { code: 'REVIEW_STALE', recoverable: true } }),
    });
  });
  await page.getByRole('button', { name: 'Approve' }).click();
  await page.getByRole('button', { name: 'Submit review' }).click();
  await expect(page.getByRole('alert')).toContainText('The graph has moved to another checkpoint.');
  await expect(page.getByText('Human review required')).toBeVisible();
  await page.unroute('**/review-responses/stream');
  await page.getByRole('button', { name: 'Submit review' }).click();
  await expect(page.getByText('Human review required')).toBeHidden();
});

test('restores after refresh and handles a second interrupt after resume', async ({ page }) => {
  await startReview(page, 'hitl-chain');
  await page.reload();
  await connectToServer(page, 'http://127.0.0.1:2124');
  await expect(page.getByText('Human review required')).toBeVisible();
  await page.getByRole('button', { name: 'Approve' }).click();
  await page.getByRole('button', { name: 'Submit review' }).click();
  await expect(page.getByLabel('Response value (JSON)')).toBeVisible();
  await page.getByLabel('Response value (JSON)').fill('"continue"');
  await submitReview(page);
  await expectTraceReady(page);
});

test('offers the review journey in Simplified Chinese', async ({ page }) => {
  await startReview(page, 'hitl-approve');
  await page.getByRole('button', { name: 'Switch language' }).click();
  await expect(page.getByText('需要人工审核')).toBeVisible();
  await page.getByRole('button', { name: '批准' }).click();
  await page.getByRole('button', { name: '提交审核' }).click();
  await expect(page.getByText('需要人工审核')).toBeHidden();
});

test('normalizes JavaScript review payloads and resumes the same thread', async ({ page }) => {
  await connectToServer(page, 'http://127.0.0.1:2124/javascript');

  await startReview(page, 'hitl-respond');
  await page.getByRole('button', { name: 'Respond' }).click();
  await page.getByLabel('Human response').fill('Continue');
  await submitReview(page);
  await expectTraceReady(page);
  await expect(page.getByText(/22222222-2222-4222-8222-222222222222/u).first()).toBeVisible();
});
