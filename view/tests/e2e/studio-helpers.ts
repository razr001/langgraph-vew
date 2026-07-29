import { expect, type Page } from '@playwright/test';

export async function connectToServer(page: Page, address: string, locale: 'en' | 'zh-CN' = 'en') {
  const labels =
    locale === 'zh-CN'
      ? { address: 'LangGraph 服务器地址', connected: '已连接', navigation: '服务器导航' }
      : {
          address: 'LangGraph server address',
          connected: 'Connected',
          navigation: 'Server navigation',
        };
  const addressBar = page.getByRole('textbox', { name: labels.address });
  await addressBar.fill(address);
  await addressBar.press('Enter');
  await expect(
    page.getByLabel(labels.navigation).getByText(labels.connected, { exact: true }),
  ).toBeVisible();
}

export async function expandRunInputField(page: Page, fieldName: string) {
  const field = page.locator('button[aria-expanded]').filter({ hasText: fieldName });
  if ((await field.getAttribute('aria-expanded')) === 'false') {
    await field.click();
  }
}
