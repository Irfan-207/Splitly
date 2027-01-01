import { localDate } from '../utils/financial'
import { migrateLegacySettlementGroups } from '../lib/balances'
import { create } from 'zustand'
import { readStoredValue, writeStoredValue } from '../services/browserStorage'
import { loadAppData, type AppData } from '../services/appDataService'
import { isSupabaseConfigured } from '../services/supabaseClient'
import type { Language } from '../i18n'
import { getErrorMessage } from '../utils/errors'
import type {
  AppNotification,
  AuthUser,
  ChatMessage,
  Expense,
  FriendRequest,
  Group,
  GroupInvitation,
  Person,
  Settlement,
  SheetType,
} from '../types'

type Updater<T> = T | ((previous: T) => T)
type AuthStatus = 'loading' | 'unauthenticated' | 'authenticated' | 'unconfigured'
type AppState = {
  expenses: Expense[]
  groups: Group[]
  settlements: Settlement[]
  isAuthenticated: boolean
  authStatus: AuthStatus
  authError: string
  passwordRecovery: boolean
  currentUser: AuthUser | null
  profiles: Person[]
  chatMessages: ChatMessage[]
  friendRequests: FriendRequest[]
  friends: string[]
  invitations: GroupInvitation[]
  notifications: AppNotification[]
  selectedGroupId: string
  editingExpenseId: string | null
  editingGroupId: string | null
  dark: boolean
  language: Language
  sheet: SheetType | null
  statementMonth: string
  toastMessage: string
  undoAction: (() => void) | null
  dataLoading: boolean
  dataLoaded: boolean
  dataError: string
  setExpenses: (value: Updater<Expense[]>) => void
  setGroups: (value: Updater<Group[]>) => void
  setSettlements: (value: Updater<Settlement[]>) => void
  setChatMessages: (value: Updater<ChatMessage[]>) => void
  setProfiles: (value: Updater<Person[]>) => void
  setFriendRequests: (value: Updater<FriendRequest[]>) => void
  setFriends: (value: Updater<string[]>) => void
  setInvitations: (value: Updater<GroupInvitation[]>) => void
  setNotifications: (value: Updater<AppNotification[]>) => void
  setAuthStatus: (value: AuthStatus) => void
  setAuthError: (value: string) => void
  setPasswordRecovery: (value: boolean) => void
  setSession: (user: AuthUser | null) => void
  setAppData: (data: AppData) => void
  clearUserData: () => void
  refreshData: (userId: string) => Promise<void>
  setDataError: (error: string) => void
  setSelectedGroupId: (value: Updater<string>) => void
  setDark: (value: Updater<boolean>) => void
  setLanguage: (value: Updater<Language>) => void
  setSheet: (value: SheetType | null) => void
  openExpenseEditor: (expenseId?: string) => void
  openGroupEditor: (groupId?: string) => void
  setStatementMonth: (value: Updater<string>) => void
  notify: (message: string, undo?: () => void) => void
  clearToast: () => void
  undoToast: () => void
}

function resolve<T>(value: Updater<T>, previous: T): T {
  return typeof value === 'function' ? (value as (previous: T) => T)(previous) : value
}

function emptyUserData() {
  return {
    expenses: [],
    groups: [],
    settlements: [],
    profiles: [],
    chatMessages: [],
    friendRequests: [],
    friends: [],
    invitations: [],
    notifications: [],
  }
}

let toastTimeout: number | undefined
let appDataRefreshGeneration = 0
let expenseMutationGeneration = 0

export const useAppStore = create<AppState>((set, get) => ({
  ...emptyUserData(),
  isAuthenticated: false,
  authStatus: isSupabaseConfigured ? 'loading' : 'unconfigured',
  authError: '',
  passwordRecovery: false,
  currentUser: null,
  selectedGroupId: '',
  editingExpenseId: null,
  editingGroupId: null,
  dark: readStoredValue('splitwise-theme-dark', false),
  language: readStoredValue('splitwise-language', 'en'),
  sheet: null,
  statementMonth: localDate().slice(0, 7),
  toastMessage: '',
  undoAction: null,
  dataLoading: false,
  dataLoaded: false,
  dataError: '',
  setExpenses: (value) => {
    expenseMutationGeneration += 1
    set((state) => ({ expenses: resolve(value, state.expenses) }))
  },
  setGroups: (value) => set((state) => ({ groups: resolve(value, state.groups) })),
  setSettlements: (value) =>
    set((state) => ({
      settlements: migrateLegacySettlementGroups(resolve(value, state.settlements), state.groups),
    })),
  setChatMessages: (value) =>
    set((state) => ({ chatMessages: resolve(value, state.chatMessages) })),
  setProfiles: (value) => set((state) => ({ profiles: resolve(value, state.profiles) })),
  setFriendRequests: (value) =>
    set((state) => ({ friendRequests: resolve(value, state.friendRequests) })),
  setFriends: (value) => set((state) => ({ friends: resolve(value, state.friends) })),
  setInvitations: (value) => set((state) => ({ invitations: resolve(value, state.invitations) })),
  setNotifications: (value) =>
    set((state) => ({ notifications: resolve(value, state.notifications) })),
  setAuthStatus: (authStatus) => set({ authStatus }),
  setAuthError: (authError) => set({ authError }),
  setPasswordRecovery: (passwordRecovery) => set({ passwordRecovery }),
  setSession: (currentUser) =>
    set((state) => {
      if (currentUser?.id !== state.currentUser?.id) {
        appDataRefreshGeneration += 1
        expenseMutationGeneration += 1
      }
      return {
        currentUser,
        isAuthenticated: currentUser !== null,
        authStatus: currentUser ? 'authenticated' : 'unauthenticated',
        authError: '',
        ...(currentUser?.id !== state.currentUser?.id ? emptyUserData() : {}),
        dataLoading: Boolean(currentUser) && currentUser?.id !== state.currentUser?.id,
        dataLoaded: currentUser?.id === state.currentUser?.id && state.dataLoaded,
        dataError: '',
      }
    }),
  setAppData: (data) => {
    appDataRefreshGeneration += 1
    expenseMutationGeneration += 1
    set({
      ...data,
      settlements: migrateLegacySettlementGroups(data.settlements, data.groups),
      dataLoading: false,
      dataLoaded: true,
      dataError: '',
    })
  },
  clearUserData: () => {
    appDataRefreshGeneration += 1
    expenseMutationGeneration += 1
    set({ ...emptyUserData(), dataLoading: false, dataLoaded: false, dataError: '' })
  },
  refreshData: async (userId) => {
    if (get().currentUser?.id !== userId) return
    const requestGeneration = ++appDataRefreshGeneration
    const mutationGeneration = expenseMutationGeneration
    set((state) => ({ dataLoading: state.dataLoaded ? state.dataLoading : true, dataError: '' }))
    try {
      const data = await loadAppData(userId)
      if (
        get().currentUser?.id !== userId ||
        requestGeneration !== appDataRefreshGeneration
      ) {
        return
      }
      if (mutationGeneration !== expenseMutationGeneration) {
        set({ dataLoading: false })
        return
      }
      set({
        ...data,
        settlements: migrateLegacySettlementGroups(data.settlements, data.groups),
        dataLoading: false,
        dataLoaded: true,
        dataError: '',
      })
    } catch (error) {
      const message = getErrorMessage(error, 'Unable to load your data')
      if (
        get().currentUser?.id === userId &&
        requestGeneration === appDataRefreshGeneration
      ) {
        set({ dataLoading: false, dataError: message })
      }
      throw error
    }
  },
  setDataError: (dataError) => set({ dataError }),
  setSelectedGroupId: (value) =>
    set((state) => ({ selectedGroupId: resolve(value, state.selectedGroupId) })),
  setDark: (value) =>
    set((state) => {
      const dark = resolve(value, state.dark)
      writeStoredValue('splitwise-theme-dark', dark)
      return { dark }
    }),
  setLanguage: (value) =>
    set((state) => {
      const language = resolve(value, state.language)
      writeStoredValue('splitwise-language', language)
      return { language }
    }),
  setSheet: (value) =>
    set((state) => ({
      sheet: value,
      editingExpenseId: value === 'expense' ? state.editingExpenseId : null,
      editingGroupId: value === 'group' ? state.editingGroupId : null,
    })),
  openExpenseEditor: (expenseId) => set({ sheet: 'expense', editingExpenseId: expenseId || null }),
  openGroupEditor: (groupId) => set({ sheet: 'group', editingGroupId: groupId || null }),
  setStatementMonth: (value) =>
    set((state) => ({ statementMonth: resolve(value, state.statementMonth) })),
  notify: (message, undo) => {
    if (toastTimeout) window.clearTimeout(toastTimeout)
    set({ toastMessage: message, undoAction: undo || null })
    toastTimeout = window.setTimeout(() => set({ toastMessage: '', undoAction: null }), 4000)
  },
  clearToast: () => {
    if (toastTimeout) window.clearTimeout(toastTimeout)
    set({ toastMessage: '', undoAction: null })
  },
  undoToast: () => {
    const undo = get().undoAction
    undo?.()
    if (toastTimeout) window.clearTimeout(toastTimeout)
    set({ toastMessage: '', undoAction: null })
  },
}))
