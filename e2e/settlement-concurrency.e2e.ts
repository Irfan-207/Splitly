import { createClient } from '@supabase/supabase-js'
import { expect, test } from '@playwright/test'

// Use a disposable TEST Supabase project and two accepted friends.
const url = process.env.VITE_SUPABASE_URL
const anonKey = process.env.VITE_SUPABASE_ANON_KEY
const payerEmail = process.env.E2E_EMAIL
const payerPassword = process.env.E2E_PASSWORD
const receiverEmail = process.env.E2E_SETTLEMENT_RECEIVER_EMAIL
const receiverPassword = process.env.E2E_SETTLEMENT_RECEIVER_PASSWORD
const localSupabase = (() => {
  if (!url) return false
  try {
    return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname)
  } catch {
    return false
  }
})()

test.skip(
  !localSupabase ||
    process.env.E2E_SUPABASE_TEST_ONLY !== 'true' ||
    !anonKey ||
    !payerEmail ||
    !payerPassword ||
    !receiverEmail ||
    !receiverPassword,
  'Requires a local disposable Supabase instance and dedicated test credentials',
)

test('serializes competing settlement inserts and confirmation', async () => {
  const payer = createClient(url!, anonKey!, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const receiver = createClient(url!, anonKey!, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  let groupId = ''
  let failure: unknown

  try {
    const payerLogin = await payer.auth.signInWithPassword({
      email: payerEmail!,
      password: payerPassword!,
    })
    if (payerLogin.error) throw payerLogin.error
    const payerId = payerLogin.data.user?.id
    if (!payerId) throw new Error('Test payer sign-in returned no user')

    const receiverLogin = await receiver.auth.signInWithPassword({
      email: receiverEmail!,
      password: receiverPassword!,
    })
    if (receiverLogin.error) throw receiverLogin.error
    const receiverId = receiverLogin.data.user?.id
    if (!receiverId) throw new Error('Test receiver sign-in returned no user')

    const createdGroup = await payer.rpc('create_group', {
      p_name: `TEST ONLY Settlement Concurrency ${Date.now()}`,
      p_category: 'Other',
      p_icon: '👥',
      p_member_ids: [receiverId],
    })
    if (createdGroup.error) throw createdGroup.error
    if (typeof createdGroup.data !== 'string') {
      throw new Error('Test group creation returned no group ID')
    }
    groupId = createdGroup.data

    const amountPaisa = 1000
    const now = new Date()
    const today = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
    ].join('-')
    const savedExpense = await payer.rpc('save_expense', {
      p_expense_id: null,
      p_group_id: groupId,
      p_title: 'Settlement concurrency test debt',
      p_amount_paisa: amountPaisa,
      p_paid_by: receiverId,
      p_expense_date: today,
      p_category: 'Other',
      p_split_mode: 'exact',
      p_shares: [
        { personId: payerId, amount: amountPaisa },
        { personId: receiverId, amount: 0 },
      ],
      p_percentages: {},
    })
    if (savedExpense.error) throw savedExpense.error

    const makeSettlement = (id: string) => ({
      id,
      group_id: groupId,
      created_by: payerId,
      from_user_id: payerId,
      to_user_id: receiverId,
      amount_paisa: amountPaisa,
      method: 'Cash',
      settled_on: today,
    })

    const competingIds = [crypto.randomUUID(), crypto.randomUUID()]
    const concurrentCreates = await Promise.all(
      competingIds.map((id) => payer.from('settlements').insert(makeSettlement(id))),
    )
    expect(concurrentCreates.filter((result) => !result.error)).toHaveLength(1)
    expect(concurrentCreates.filter((result) => result.error)).toHaveLength(1)

    const acceptedIndex = concurrentCreates.findIndex((result) => !result.error)
    const canceled = await payer.rpc('delete_settlement', {
      p_settlement_id: competingIds[acceptedIndex],
    })
    if (canceled.error) throw canceled.error

    const pendingId = crypto.randomUUID()
    const pending = await payer.from('settlements').insert(makeSettlement(pendingId))
    if (pending.error) throw pending.error

    const [firstConfirmation, competingConfirmation, competingCreate] = await Promise.all([
      receiver.rpc('confirm_settlement', { p_settlement_id: pendingId }),
      receiver.rpc('confirm_settlement', { p_settlement_id: pendingId }),
      payer.from('settlements').insert(makeSettlement(crypto.randomUUID())),
    ])
    expect([firstConfirmation, competingConfirmation].filter((result) => !result.error)).toHaveLength(1)
    expect([firstConfirmation, competingConfirmation].filter((result) => result.error)).toHaveLength(1)
    expect(competingCreate.error).not.toBeNull()
  } catch (error) {
    failure = error
  }

  if (groupId) {
    try {
      const cleanup = await payer.from('groups').delete().eq('id', groupId)
      if (cleanup.error) throw cleanup.error
    } catch (error) {
      failure ??= error
    }
  }
  try {
    const signOutResults = await Promise.all([payer.auth.signOut(), receiver.auth.signOut()])
    const signOutError = signOutResults.find((result) => result.error)?.error
    failure ??= signOutError
  } catch (error) {
    failure ??= error
  }
  if (failure) throw failure
})
