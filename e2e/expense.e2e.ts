import { expect, test } from '@playwright/test'

// Use a TEST Supabase project. The account needs an existing group.
const email = process.env.E2E_EMAIL
const password = process.env.E2E_PASSWORD

test('log in, add an expense, and keep it after reload', async ({ page }) => {
  test.skip(!email || !password, 'Set E2E_EMAIL and E2E_PASSWORD')
  const title = `E2E ${Date.now()}`

  await page.goto('/')
  await page.locator('#auth-email').fill(email!)
  await page.locator('#auth-password').fill(password!)
  await page.getByRole('button', { name: 'Log in', exact: true }).click()

  await page.getByRole('button', { name: /add expense/i }).first().click()
  await page.locator('#expense-title').fill(title)
  await page.locator('#expense-amount').fill('100')
  await page.getByRole('button', { name: 'Save expense' }).click()
  await expect(page.getByText(title).first()).toBeVisible()

  await page.reload()
  await expect(page.getByText(title).first()).toBeVisible()
})
