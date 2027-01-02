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
  let expenseId = ''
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

    const friendshipFilter =
      `and(requester_id.eq.${payerId},addressee_id.eq.${receiverId}),` +
      `and(requester_id.eq.${receiverId},addressee_id.eq.${payerId})`
    const { data: existingFriendship, error: friendshipError } = await payer
      .from('friendships')
      .select('id,requester_id,addressee_id,status')
      .or(friendshipFilter)
      .maybeSingle()
    if (friendshipError) throw friendshipError
    if (existingFriendship?.status === 'rejected') {
      throw new Error(
        'The dedicated E2E accounts have a rejected friend request; resolve it before running this test',
      )
    }

    let friendshipId = existingFriendship?.id
    let friendshipAddresseeId = existingFriendship?.addressee_id
    if (!existingFriendship) {
      const request = await payer.rpc('send_friend_request', {
        p_target_user: receiverId,
      })
      if (request.error) throw request.error
      if (typeof request.data !== 'string') {
        throw new Error('Friend request creation returned no friendship ID')
      }
      friendshipId = request.data
      friendshipAddresseeId = receiverId
    }

    if (existingFriendship?.status !== 'accepted') {
      if (!friendshipId || !friendshipAddresseeId) {
        throw new Error('Friend request is missing its ID or addressee')
      }
      if (friendshipAddresseeId !== payerId && friendshipAddresseeId !== receiverId) {
        throw new Error('Friend request has an unexpected addressee')
      }
      const addressee = friendshipAddresseeId === payerId ? payer : receiver
      const acceptance = await addressee.rpc('respond_friend_request', {
        p_request_id: friendshipId,
        p_accept: true,
      })
      if (acceptance.error) throw acceptance.error
    }

    if (!friendshipId) throw new Error('Friend request setup returned no friendship ID')
    const { data: acceptedFriendship, error: acceptedFriendshipError } = await payer
      .from('friendships')
      .select('status')
      .eq('id', friendshipId)
      .maybeSingle()
    if (acceptedFriendshipError) throw acceptedFriendshipError
    if (acceptedFriendship?.status !== 'accepted') {
      throw new Error('The dedicated E2E accounts must be accepted friends before group creation')
    }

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
      p_operation: 'create',
      p_expected_updated_at: null,
    })
    if (savedExpense.error) throw savedExpense.error
    if (
      typeof savedExpense.data !== 'object' ||
      savedExpense.data === null ||
      !('id' in savedExpense.data) ||
      typeof savedExpense.data.id !== 'string'
    ) {
      throw new Error('Test expense creation returned no expense ID')
    }
    expenseId = savedExpense.data.id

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
    expect(
      [firstConfirmation, competingConfirmation].filter((result) => !result.error),
    ).toHaveLength(1)
    expect(
      [firstConfirmation, competingConfirmation].filter((result) => result.error),
    ).toHaveLength(1)
    expect(competingCreate.error).not.toBeNull()
  } catch (error) {
    failure = error
  }

  if (groupId) {
    let settlements: { id: string }[] = []
    try {
      const { data, error } = await payer.from('settlements').select('id').eq('group_id', groupId)

      if (error) throw error
      settlements = data ?? []
    } catch (error) {
      failure ??= error
    }

    for (const settlement of settlements) {
      try {
        const { error } = await payer.rpc('delete_settlement', {
          p_settlement_id: settlement.id,
        })
        if (error) throw error
      } catch (error) {
        failure ??= error
      }
    }

    if (expenseId) {
      try {
        const { error: expenseError } = await payer.rpc('delete_expense', {
          p_expense_id: expenseId,
        })
        if (expenseError) throw expenseError
      } catch (error) {
        failure ??= error
      }
    }

    try {
      const { error: groupError } = await payer.rpc('delete_group', {
        p_group_id: groupId,
      })
      if (groupError) throw groupError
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
