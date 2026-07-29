import { expect, test } from '@playwright/test';

import { connectToServer, expandRunInputField } from './studio-helpers.js';

for (const variant of [
  {
    address: 'http://127.0.0.1:2124',
    assistantId: '11111111-1111-4111-8111-111111111111',
    name: 'Python',
    node: 'agent',
  },
  {
    address: 'http://127.0.0.1:2124/javascript',
    assistantId: '44444444-4444-4444-8444-444444444444',
    name: 'JavaScript',
    node: 'router',
  },
]) {
  test(`connects, discovers, and streams the ${variant.name} protocol variant`, async ({
    page,
  }) => {
    await page.goto('/');
    await connectToServer(page, variant.address);
    await expect(page.getByLabel('Select graph')).toHaveValue(variant.assistantId);
    await expect(page.getByText(variant.node, { exact: true })).toBeVisible();
    await expandRunInputField(page, 'Messages');
    await page.getByRole('textbox', { name: 'Message 1 content' }).fill('Compatibility run');
    await page.getByRole('button', { name: 'Submit' }).click();
    await page.getByRole('tab', { name: 'Trace' }).click();
    await expect(page.getByRole('heading', { name: 'Turns' })).toBeVisible();
  });
}
