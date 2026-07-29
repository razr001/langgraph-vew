import { expect, test } from '@playwright/test';

test('connects, renders a graph, streams a run, and switches locale', async ({ page }) => {
  await page.goto('/');
  const address = page.getByRole('textbox', { name: 'LangGraph server address' });
  await address.fill('http://127.0.0.1:1');
  await address.press('Enter');
  await expect(page.getByRole('alert')).toContainText('The server could not be reached.');
  await address.fill('http://127.0.0.1:2124');
  await address.press('Enter');
  await expect(
    page.getByLabel('Server navigation').getByText('Connected', { exact: true }),
  ).toBeVisible();

  await expect(page.getByLabel('Select graph')).toHaveValue('11111111-1111-4111-8111-111111111111');
  await expect(page.getByText('agent', { exact: true })).toBeVisible();
  const messageField = page.getByRole('button', { name: /Messages, Required/i });
  const cityField = page.getByRole('button', { name: /City, Optional/i });
  await expect(messageField).toHaveAttribute('aria-expanded', 'false');
  await expect(cityField).toHaveAttribute('aria-expanded', 'false');
  await messageField.click();
  const messageInput = page.getByRole('textbox', { name: 'Message 1 content' });
  const messageLegend = page.locator('legend').filter({ hasText: /^Messages$/u });
  const roleSelect = page.getByRole('combobox', { name: 'Message 1 role' });
  expect(await messageInput.evaluate((element) => getComputedStyle(element).paddingTop)).toBe(
    '8px',
  );
  expect(await messageInput.evaluate((element) => getComputedStyle(element).paddingLeft)).toBe(
    '12px',
  );
  expect(await roleSelect.evaluate((element) => getComputedStyle(element).paddingRight)).toBe(
    '36px',
  );
  expect(await roleSelect.evaluate((element) => getComputedStyle(element).appearance)).toBe('none');
  const legendBox = await messageLegend.boundingBox();
  const roleBox = await roleSelect.boundingBox();
  expect(legendBox).not.toBeNull();
  expect(roleBox).not.toBeNull();
  expect(
    (roleBox?.y ?? 0) - ((legendBox?.y ?? 0) + (legendBox?.height ?? 0)),
  ).toBeGreaterThanOrEqual(8);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('.react-flow__minimap')).toBeHidden();
  await expect(page.getByRole('region', { name: 'Input' })).not.toHaveCSS('overflow-x', 'scroll');
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByRole('textbox', { name: 'Message 1 content' }).fill('Hello agent');
  await cityField.click();
  await expect(messageField).toHaveAttribute('aria-expanded', 'false');
  await expect(cityField).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('textbox', { name: 'City' }).fill('Shanghai');
  await page.getByRole('button', { name: 'View raw JSON' }).click();
  await expect(page.getByRole('textbox', { name: 'Graph input (JSON)' })).toHaveValue(
    /"city": "Shanghai"/u,
  );
  await page.getByRole('button', { name: 'View form' }).click();
  await page.getByRole('button', { name: 'Submit' }).click();
  await expect(page.getByRole('button', { name: 'Pause' })).toBeEnabled();
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(page.getByRole('button', { name: 'Step over' })).toBeEnabled();
  await page.getByRole('button', { name: 'Step over' }).click();
  await expect(page.getByRole('button', { name: 'Continue' })).toBeEnabled();
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page.getByRole('tab', { name: 'Interact' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  const interaction = page.getByRole('tabpanel', { name: 'Interact' });
  await expect(interaction.getByText('Hello agent', { exact: true })).toBeVisible();
  await expect(interaction.getByText('Fixture assistant response', { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Trace' }).click();
  await expect(page.getByRole('heading', { name: 'Turns' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Weather agent' })).toBeVisible();
  const traceView = page.getByRole('tabpanel', { name: 'Trace' });
  const traceDetails = traceView.getByRole('tablist', { name: 'Trace detail sections' });
  for (const section of ['Input', 'Output', 'Attributes']) {
    const tab = traceDetails.getByRole('tab', { name: section });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    await expect(traceView.getByRole('tabpanel', { name: section })).toBeVisible();
    await expect(traceView.getByRole('tabpanel')).toHaveCount(1);
  }
  await page.getByRole('tab', { name: 'State' }).click();
  await expect(page.getByText('Checkpoint history')).toBeVisible();
  await page.getByLabel('Edited state (JSON)').fill('{"answer":42}');
  await page.getByRole('button', { name: 'Preview changes' }).click();
  await expect(page.getByRole('alert')).toContainText(
    'JSON does not match the graph state schema.',
  );
  await page
    .getByLabel('Edited state (JSON)')
    .fill('{"answer":"edited","messages":[{"content":"nested state"}]}');
  await page.getByRole('button', { name: 'Preview changes' }).click();
  const messagesState = page.getByRole('button', { name: 'messages', exact: true });
  await expect(messagesState).toHaveAttribute('aria-expanded', 'true');
  const firstMessageState = page.getByRole('button', { name: '[0]' });
  await expect(firstMessageState).toHaveAttribute('aria-expanded', 'false');
  await firstMessageState.click();
  await expect(page.getByText('"nested state"', { exact: true })).toBeVisible();
  await messagesState.click();
  await expect(firstMessageState).toBeHidden();
  await page.getByRole('button', { name: 'Apply state update' }).click();
  await expect(page.getByText(/Resulting thread:/u)).toBeVisible();

  await page.getByRole('button', { name: 'Replay run' }).click();
  await page.getByRole('button', { name: 'Confirm replay' }).click();
  await page.getByRole('button', { name: 'Resume run' }).click();
  await page.getByRole('button', { name: 'Confirm resume' }).click();
  await page.getByRole('button', { name: 'Fork thread' }).click();
  await page.getByRole('button', { name: 'Confirm fork' }).click();
  await expect(
    page.getByText('Resulting thread: 33333333-3333-4333-8333-333333333333'),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Switch language' }).click();
  await expect(page.getByText('检查点历史')).toBeVisible();
  await expect(page.getByRole('button', { name: '恢复运行' })).toBeVisible();
  await expect(page.getByRole('button', { name: '重放运行' })).toBeVisible();
  await expect(page.getByRole('button', { name: '创建线程分支' })).toBeVisible();
});

test('supports keyboard focus and reduced-motion preference', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.locator(':focus')).toBeVisible();
  expect(await page.locator('html').getAttribute('lang')).toBe('en');
});

test('switches between historical threads and restores their Interact and Trace details', async ({
  page,
}) => {
  await page.goto('/');
  const address = page.getByRole('textbox', { name: 'LangGraph server address' });
  await address.fill('http://127.0.0.1:2124');
  await address.press('Enter');
  await expect(
    page.getByLabel('Server navigation').getByText('Connected', { exact: true }),
  ).toBeVisible();

  await page.getByRole('button', { name: /Messages, Required/i }).click();
  await page.getByRole('textbox', { name: 'Message 1 content' }).fill('Current question');
  await page.getByRole('button', { name: 'Submit' }).click();
  await expect(page.getByText('Fixture assistant response', { exact: true })).toBeVisible();

  await page.getByText('Thread 22222222-2222-4222-8222-222222222222', { exact: true }).click();
  const historicalThread = page.getByRole('button', {
    name: /66666666-6666-4666-8666-666666666666/u,
  });
  await expect(historicalThread).toBeVisible();
  await historicalThread.click();

  const interaction = page.getByRole('tabpanel', { name: 'Interact' });
  await expect(interaction.getByText('Historical weather question', { exact: true })).toBeVisible();
  await expect(
    interaction.getByText('Historical assistant response', { exact: true }),
  ).toBeVisible();

  await page.getByRole('tab', { name: 'Trace' }).click();
  await expect(page.getByRole('heading', { name: 'Turns' })).toBeVisible();
  await expect(page.getByText('search', { exact: true }).first()).toBeVisible();
  const historicalTrace = page.getByRole('tabpanel', { name: 'Trace' });
  await expect(historicalTrace.getByRole('tab', { name: 'Feedback' })).toHaveCount(0);
  await expect(historicalTrace.getByRole('tab', { name: 'Input' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(historicalTrace.getByRole('tabpanel', { name: 'Input' })).toContainText(
    'Historical weather question',
  );
  await page.getByRole('tab', { name: 'Output' }).click();
  await expect(historicalTrace.getByRole('tabpanel', { name: 'Output' })).toContainText(
    'Historical assistant response',
  );
  await expect(historicalTrace.getByRole('tabpanel')).toHaveCount(1);

  await page.getByRole('tab', { name: 'State' }).click();
  await expect(page.getByText('checkpoint-historical', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Edited state (JSON)')).toHaveValue(
    /Historical assistant response/u,
  );
});
