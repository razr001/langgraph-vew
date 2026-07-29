import { expect, test } from '@playwright/test';

import { connectToServer, expandRunInputField } from './studio-helpers.js';

test('completes the critical debugging journey in Simplified Chinese', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Switch language' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
  await connectToServer(page, 'http://127.0.0.1:2124', 'zh-CN');

  await expect(page.getByLabel('选择图谱')).toHaveValue('11111111-1111-4111-8111-111111111111');
  await expandRunInputField(page, 'Messages');
  await page.getByRole('textbox', { name: '消息 1 内容' }).fill('你好，智能体');
  await expandRunInputField(page, 'City');
  await page.getByRole('textbox', { name: 'City' }).fill('上海');
  await page.getByRole('button', { name: '提交' }).click();
  await expect(page.getByRole('button', { name: '暂停' })).toBeEnabled();
  await page.getByRole('button', { name: '暂停' }).click();
  await expect(page.getByRole('button', { name: '单步越过' })).toBeEnabled();
  await page.getByRole('button', { name: '单步越过' }).click();
  await expect(page.getByRole('button', { name: '继续' })).toBeEnabled();
  await page.getByRole('button', { name: '继续' }).click();

  await page.getByRole('tab').nth(1).click();
  await expect(page.getByRole('tab').nth(1)).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('tab').nth(2).click();
  await expect(page.getByText('检查点历史')).toBeVisible();
  await page.getByLabel('编辑后的状态（JSON）').fill('{"answer":"已编辑"}');
  await page.getByRole('button', { name: '预览变更' }).click();
  await page.getByRole('button', { name: '应用状态更新' }).click();
  await expect(page.getByText(/结果线程：/u)).toBeVisible();

  await page.getByRole('button', { name: '重放运行' }).click();
  await page.getByRole('button', { name: '确认重放' }).click();
  await page.getByRole('button', { name: '恢复运行' }).click();
  await page.getByRole('button', { name: '确认恢复' }).click();
  await page.getByRole('button', { name: '创建线程分支' }).click();
  await page.getByRole('button', { name: '确认分支' }).click();
  await expect(page.getByText('33333333-3333-4333-8333-333333333333').first()).toBeVisible();
});
