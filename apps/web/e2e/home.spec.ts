import { expect, test } from '@playwright/test'

test('sign-in page shows the title', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Planificator de sesiune' })).toBeVisible()
})
