import { createClient } from '@supabase/supabase-js'
import { expect, test } from '@playwright/test'

// Use a TEST Supabase project. The account needs an existing group.
const email = process.env.E2E_EMAIL
const password = process.env.E2E_PASSWORD
const supabaseUrl = process.env.VITE_SUPABASE_URL
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY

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

test('does not recreate an expense deleted while its editor is open', async ({ page }) => {
  test.skip(
    !email || !password || !supabaseUrl || !supabaseAnonKey,
    'Set test Supabase credentials to run the stale expense scenario',
  )

  const client = createClient(supabaseUrl!, supabaseAnonKey!, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  let expenseId: string | null = null
  let failure: unknown
  let failed = false

  try {
    const login = await client.auth.signInWithPassword({ email: email!, password: password! })
    if (login.error) throw login.error
    const userId = login.data.user?.id || null
    if (!userId) throw new Error('Test sign-in returned no user')

    const membership = await client
      .from('group_members')
      .select('group_id')
      .eq('user_id', userId)
      .limit(1)
      .maybeSingle()
    if (membership.error) throw membership.error
    if (!membership.data) throw new Error('Test account needs an existing group')

    const title = `E2E stale expense ${Date.now()}`
    await page.goto('/')
    await page.locator('#auth-email').fill(email!)
    await page.locator('#auth-password').fill(password!)
    await page.getByRole('button', { name: 'Log in', exact: true }).click()
    await page.goto(`/groups/${membership.data.group_id}`)
    await page.getByRole('button', { name: /add expense/i }).click()
    await page.locator('#expense-title').fill(title)
    await page.locator('#expense-amount').fill('100')
    await page.getByRole('button', { name: 'Save expense' }).click()
    await expect(page.getByText(title).first()).toBeVisible()

    const saved = await client
      .from('expenses')
      .select('id')
      .eq('group_id', membership.data.group_id)
      .eq('title', title)
      .single()
    if (saved.error) throw saved.error
    expenseId = saved.data.id

    await page.getByRole('button', { name: `Edit ${title}` }).click()
    const deleted = await client.rpc('delete_expense', { p_expense_id: expenseId })
    if (deleted.error) throw deleted.error

    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByRole('alert').last()).toContainText(/no longer exists|Expense not found/i)

    const remaining = await client.from('expenses').select('id').eq('id', expenseId).maybeSingle()
    if (remaining.error) throw remaining.error
    expect(remaining.data).toBeNull()
  } catch (error) {
    failed = true
    failure = error
  }

  if (expenseId) {
    try {
      const existing = await client.from('expenses').select('id').eq('id', expenseId).maybeSingle()
      if (existing.error) throw existing.error
      if (existing.data) {
        const cleanup = await client.rpc('delete_expense', { p_expense_id: expenseId })
        if (cleanup.error) throw cleanup.error
      }
    } catch (error) {
      if (!failed) {
        failed = true
        failure = error
      }
    }
  }
  const signOut = await client.auth.signOut()
  if (!failed && signOut.error) {
    failed = true
    failure = signOut.error
  }
  if (failed) throw failure
})
