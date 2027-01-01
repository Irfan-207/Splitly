import type { Language } from '../i18n'

export type Person = {
  id: string
  name: string
  username: string
  initials: string
  color: string
  avatarUrl?: string | null
}
export type AuthUser = { id: string; email: string; name: string }
export type Paisa = number
export type SplitMode = 'equal' | 'exact' | 'percentage'
export type ExpenseShare = { personId: string; amount: Paisa }
export type Expense = {
  id: string
  updatedAt?: string
  title: string
  amount: Paisa
  paidBy: string
  date: string
  groupId: string
  category: string
  participants: string[]
  shares?: ExpenseShare[]
  splitMode?: SplitMode
  percentages?: Record<string, string>
}
export type Group = {
  id: string
  name: string
  icon: string
  category: string
  memberIds: string[]
  createdBy?: string
}
export type Settlement = {
  id: string
  from: string
  to: string
  amount: Paisa
  method: string
  date: string
  groupId: string | null
  status: 'pending' | 'confirmed'
}
export type ChatMessage = {
  id: string
  groupId: string
  senderId: string
  text: string
  sentAt: string
}
export type FriendRequest = {
  id: string
  personId: string
  direction: 'incoming' | 'outgoing'
  status: 'pending' | 'accepted' | 'rejected'
}
export type GroupInvitation = {
  id: string
  groupId: string
  groupName: string
  invitedBy: string
  inviteeId: string
  inviterName: string
  status: 'pending' | 'accepted' | 'declined'
  createdAt: string
  direction: 'incoming' | 'outgoing'
}
export type AppNotification = {
  id: string
  month: string
  title: string
  message: string
  read: boolean
  createdAt: string
  kind?: 'statement' | 'group_invitation' | 'system'
  invitationId?: string | null
}
export type SheetType =
  | 'expense'
  | 'group'
  | 'settle'
  | 'members'
  | 'chat'
  | 'statement'
  | 'expense-summary'
  | 'notifications'
  | 'activity'
  | 'friends'
export type AppLanguage = Language
