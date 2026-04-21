import { test, expect } from '@playwright/test';

test('app loads and shows the drop zone', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Drop files to import')).toBeVisible();
});
