import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppData } from '../src/services/appDataService'
import type { Expense } from '../src/types'

const { loadAppDataMock } = vi.hoisted(() => ({ loadAppDataMock: vi.fn() }))

vi.mock('../src/services/appDataService', () => ({ loadAppData: loadAppDataMock }))
vi.mock('../src/services/browserStorage', () => ({
  readStoredValue: (_key: string, fallback: unknown) => fallback,
  writeStoredValue: vi.fn(),
}))
vi.mock('../src/services/supabaseClient', () => ({ isSupabaseConfigured: false }))

import { useAppStore } from '../src/store/appStore'

const userId = 'user-1'
const expense: Expense = {
  id: 'expense-1',
  updatedAt: '2027-01-01T12:00:00.000Z',
  title: 'Dinner',
  amount: 1000,
  paidBy: userId,
  date: '2027-01-01',
  groupId: 'group-1',
  category: 'Food',
  participants: [userId],
  shares: [{ personId: userId, amount: 1000 }],
}

function appData(expenses: Expense[]): AppData {
  return {
    groups: [],
    expenses,
    settlements: [],
    profiles: [],
    friends: [],
    friendRequests: [],
    invitations: [],
    notifications: [],
    chatMessages: [],
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((complete) => {
    resolve = complete
  })
  return { promise, resolve }
}

describe('app store refresh ordering', () => {
  beforeEach(() => {
    loadAppDataMock.mockReset()
    useAppStore.getState().setSession(null)
    useAppStore.getState().clearUserData()
    useAppStore.getState().setSession({ id: userId, email: 'user@test.invalid', name: 'User' })
  })

  it('does not restore expenses from a refresh that began before a local deletion', async () => {
    useAppStore.getState().setExpenses([expense])
    const request = deferred<AppData>()
    loadAppDataMock.mockReturnValue(request.promise)

    const refresh = useAppStore.getState().refreshData(userId)
    useAppStore.getState().setExpenses((current) =>
      current.filter((item) => item.id !== expense.id),
    )
    request.resolve(appData([expense]))
    await refresh

    expect(useAppStore.getState().expenses).toEqual([])
  })

  it('still applies a current refresh when no expense mutation intervenes', async () => {
    loadAppDataMock.mockResolvedValue(appData([expense]))

    await useAppStore.getState().refreshData(userId)

    expect(useAppStore.getState().expenses).toEqual([expense])
  })
})
