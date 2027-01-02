import type {
  AppNotification,
  ChatMessage,
  Expense,
  ExpenseShare,
  FriendRequest,
  Group,
  GroupInvitation,
  Person,
  Settlement,
} from '../types'
import { requireSupabaseClient } from './supabaseClient'

type ProfileRow = { id: string; username: string; display_name: string; avatar_url: string | null }
type GroupRow = { id: string; name: string; category: string; icon: string; created_by: string }
type MembershipRow = { group_id: string; user_id: string }
type FriendshipRow = {
  id: string
  requester_id: string
  addressee_id: string
  status: FriendRequest['status']
}
type ExpenseRow = {
  id: string
  updated_at: string
  group_id: string
  title: string
  amount_paisa: number | string
  paid_by: string
  expense_date: string
  category: string
  split_mode: Expense['splitMode']
}
type ParticipantRow = {
  expense_id: string
  user_id: string
  share_paisa: number | string
  percentage_bps: number | null
}
type SettlementRow = {
  id: string
  group_id: string
  from_user_id: string
  to_user_id: string
  amount_paisa: number | string
  method: string
  settled_on: string
  status: Settlement['status']
}
type InvitationRow = {
  id: string
  group_id: string
  invited_by: string
  invitee_id: string
  status: GroupInvitation['status']
  created_at: string
}
type NotificationRow = {
  id: string
  month: string
  title: string
  message: string
  is_read: boolean
  created_at: string
  kind: AppNotification['kind']
  invitation_id: string | null
}
type ChatMessageRow = {
  id: string
  group_id: string
  sender_id: string
  body: string
  sent_at: string
}

export type AppData = {
  groups: Group[]
  expenses: Expense[]
  settlements: Settlement[]
  profiles: Person[]
  friends: string[]
  friendRequests: FriendRequest[]
  invitations: GroupInvitation[]
  notifications: AppNotification[]
  chatMessages: ChatMessage[]
}

function ensureData<T>(data: T | null, error: Error | null): T {
  if (error) throw error
  if (data === null) throw new Error('Supabase returned no data')
  return data
}

function paisaValue(value: number | string, allowZero: boolean): number {
  const amount = Number(value)
  if (!Number.isSafeInteger(amount) || (allowZero ? amount < 0 : amount <= 0)) {
    throw new RangeError('Supabase returned an invalid paisa amount')
  }
  return amount
}

function personColor(id: string): string {
  const colors = ['#dcecdf', '#eadcf1', '#f6dfcd', '#d4e6f3', '#dfe8f6', '#f5e7c4']
  const hash = [...id].reduce((value, char) => value + char.charCodeAt(0), 0)
  return colors[hash % colors.length]
}

function profileToPerson(profile: ProfileRow): Person {
  const initials = profile.display_name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] || '')
    .join('')
    .toUpperCase()
  return {
    id: profile.id,
    name: profile.display_name,
    username: profile.username,
    initials: initials || '?',
    color: personColor(profile.id),
    avatarUrl: profile.avatar_url,
  }
}

function percentageString(basisPoints: number): string {
  return (basisPoints / 100).toFixed(2).replace(/\.?0+$/, '')
}

export async function loadAppData(userId: string): Promise<AppData> {
  const client = requireSupabaseClient()
  const memberResult = await client
    .from('group_members')
    .select('group_id,user_id')
    .eq('user_id', userId)
  const ownMemberships = ensureData(memberResult.data, memberResult.error) as MembershipRow[]
  const groupIds = [...new Set(ownMemberships.map((row) => row.group_id))]

  const [
    groupResult,
    membershipsResult,
    friendshipResult,
    expenseResult,
    settlementResult,
    invitationResult,
    notificationResult,
    chatResult,
  ] = await Promise.all([
    groupIds.length
      ? client.from('groups').select('id,name,category,icon,created_by').in('id', groupIds)
      : Promise.resolve({ data: [], error: null }),
    groupIds.length
      ? client.from('group_members').select('group_id,user_id').in('group_id', groupIds)
      : Promise.resolve({ data: [], error: null }),
    client
      .from('friendships')
      .select('id,requester_id,addressee_id,status')
      .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`),
    groupIds.length
      ? client
          .from('expenses')
          .select('id,updated_at,group_id,title,amount_paisa,paid_by,expense_date,category,split_mode')
          .in('group_id', groupIds)
          .order('expense_date', { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    groupIds.length
      ? client
          .from('settlements')
          .select('id,group_id,from_user_id,to_user_id,amount_paisa,method,settled_on,status')
          .in('group_id', groupIds)
          .order('settled_on', { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    client
      .from('invitations')
      .select('id,group_id,invited_by,invitee_id,status,created_at')
      .not('invitee_id', 'is', null)
      .or(`invited_by.eq.${userId},invitee_id.eq.${userId}`)
      .order('created_at', { ascending: false }),
    client
      .from('notifications')
      .select('id,month,title,message,is_read,created_at,kind,invitation_id')
      .eq('recipient_id', userId)
      .order('created_at', { ascending: false }),
    groupIds.length
      ? client
          .from('chat_messages')
          .select('id,group_id,sender_id,body,sent_at')
          .in('group_id', groupIds)
          .order('sent_at')
      : Promise.resolve({ data: [], error: null }),
  ])
  const groups = ensureData(groupResult.data, groupResult.error) as GroupRow[]
  const memberships = ensureData(membershipsResult.data, membershipsResult.error) as MembershipRow[]
  const friendships = ensureData(friendshipResult.data, friendshipResult.error) as FriendshipRow[]
  const expenseRows = ensureData(expenseResult.data, expenseResult.error) as ExpenseRow[]
  const settlementRows = ensureData(
    settlementResult.data,
    settlementResult.error,
  ) as SettlementRow[]
  const invitations = ensureData(invitationResult.data, invitationResult.error) as InvitationRow[]
  const notificationRows = ensureData(
    notificationResult.data,
    notificationResult.error,
  ) as NotificationRow[]
  const chatRows = ensureData(chatResult.data, chatResult.error) as ChatMessageRow[]
  const invitationOnlyGroupIds = [
    ...new Set(
      invitations
        .map((invitation) => invitation.group_id)
        .filter((groupId) => !groupIds.includes(groupId)),
    ),
  ]
  const invitationGroupResult = invitationOnlyGroupIds.length
    ? await client
        .from('groups')
        .select('id,name,category,icon,created_by')
        .in('id', invitationOnlyGroupIds)
    : { data: [], error: null }
  const invitationGroups = ensureData(
    invitationGroupResult.data,
    invitationGroupResult.error,
  ) as GroupRow[]

  const expenseIds = expenseRows.map((row) => row.id)
  const participantResult = expenseIds.length
    ? await client
        .from('expense_participants')
        .select('expense_id,user_id,share_paisa,percentage_bps')
        .in('expense_id', expenseIds)
    : { data: [], error: null }
  const participantRows = ensureData(
    participantResult.data,
    participantResult.error,
  ) as ParticipantRow[]
  const profilesNeeded = new Set<string>([userId])
  memberships.forEach((row) => profilesNeeded.add(row.user_id))
  friendships.forEach((row) =>
    profilesNeeded.add(row.requester_id === userId ? row.addressee_id : row.requester_id),
  )
  expenseRows.forEach((row) => profilesNeeded.add(row.paid_by))
  participantRows.forEach((row) => profilesNeeded.add(row.user_id))
  settlementRows.forEach((row) => {
    profilesNeeded.add(row.from_user_id)
    profilesNeeded.add(row.to_user_id)
  })
  invitations.forEach((row) => {
    profilesNeeded.add(row.invited_by)
    profilesNeeded.add(row.invitee_id)
  })
  const profileResult = await client
    .from('profiles')
    .select('id,username,display_name,avatar_url')
    .in('id', [...profilesNeeded])
  const profileRows = ensureData(profileResult.data, profileResult.error) as ProfileRow[]
  const profileMap = new Map(profileRows.map((row) => [row.id, profileToPerson(row)]))
  const groupNames = new Map(
    [...groups, ...invitationGroups].map((group) => [group.id, group.name]),
  )
  const participantsByExpense = new Map<string, ParticipantRow[]>()
  participantRows.forEach((row) =>
    participantsByExpense.set(row.expense_id, [
      ...(participantsByExpense.get(row.expense_id) || []),
      row,
    ]),
  )

  const loadedGroups: Group[] = groups.map((group) => ({
    id: group.id,
    name: group.name,
    category: group.category,
    icon: group.icon,
    createdBy: group.created_by,
    memberIds: memberships.filter((row) => row.group_id === group.id).map((row) => row.user_id),
  }))
  const loadedExpenses: Expense[] = expenseRows.map((row) => {
    const shares: ExpenseShare[] = (participantsByExpense.get(row.id) || []).map((participant) => ({
      personId: participant.user_id,
      amount: paisaValue(participant.share_paisa, true),
    }))
    const percentageRows = (participantsByExpense.get(row.id) || []).filter(
      (participant) => participant.percentage_bps !== null,
    )
    return {
      id: row.id,
      updatedAt: row.updated_at,
      title: row.title,
      amount: paisaValue(row.amount_paisa, false),
      paidBy: row.paid_by,
      date: row.expense_date,
      groupId: row.group_id,
      category: row.category,
      participants: shares.map((share) => share.personId),
      shares,
      splitMode: row.split_mode,
      percentages: percentageRows.length
        ? Object.fromEntries(
            percentageRows.map((row) => [
              row.user_id,
              percentageString(row.percentage_bps as number),
            ]),
          )
        : undefined,
    }
  })
  const loadedFriendRequests: FriendRequest[] = friendships.map((row) => ({
    id: row.id,
    personId: row.requester_id === userId ? row.addressee_id : row.requester_id,
    direction: row.requester_id === userId ? 'outgoing' : 'incoming',
    status: row.status,
  }))
  const loadedInvitations: GroupInvitation[] = invitations.map((row) => ({
    id: row.id,
    groupId: row.group_id,
    groupName: groupNames.get(row.group_id) || 'Group invitation',
    invitedBy: row.invited_by,
    inviteeId: row.invitee_id,
    inviterName: profileMap.get(row.invited_by)?.name || 'A Splitly user',
    status: row.status,
    createdAt: row.created_at,
    direction: row.invitee_id === userId ? 'incoming' : 'outgoing',
  }))
  const loadedNotifications: AppNotification[] = notificationRows.map((row) => ({
    id: row.id,
    month: row.month,
    title: row.title,
    message: row.message,
    read: row.is_read,
    createdAt: row.created_at,
    kind: row.kind,
    invitationId: row.invitation_id,
  }))

  return {
    groups: loadedGroups,
    expenses: loadedExpenses,
    settlements: settlementRows.map((row) => ({
      id: row.id,
      groupId: row.group_id,
      from: row.from_user_id,
      to: row.to_user_id,
      amount: paisaValue(row.amount_paisa, false),
      method: row.method,
      date: row.settled_on,
      status: row.status,
    })),
    profiles: profileRows.map(profileToPerson),
    friends: friendships
      .filter((row) => row.status === 'accepted')
      .map((row) => (row.requester_id === userId ? row.addressee_id : row.requester_id)),
    friendRequests: loadedFriendRequests,
    invitations: loadedInvitations,
    notifications: loadedNotifications,
    chatMessages: chatRows.map((row) => ({
      id: row.id,
      groupId: row.group_id,
      senderId: row.sender_id,
      text: row.body,
      sentAt: row.sent_at,
    })),
  }
}

export async function createGroup(
  input: Pick<Group, 'name' | 'category' | 'icon'> & { memberIds?: string[] },
): Promise<string> {
  const { data, error } = await requireSupabaseClient().rpc('create_group', {
    p_name: input.name,
    p_category: input.category,
    p_icon: input.icon,
    p_member_ids: input.memberIds || [],
  })
  if (error) throw error
  if (typeof data !== 'string') throw new Error('Supabase did not return the new group ID')
  return data
}

export async function updateGroup(
  group: Pick<Group, 'id' | 'name' | 'category' | 'icon'>,
): Promise<void> {
  const { error } = await requireSupabaseClient()
    .from('groups')
    .update({ name: group.name.trim(), category: group.category, icon: group.icon })
    .eq('id', group.id)
  if (error) throw error
}

export async function deleteGroup(groupId: string): Promise<void> {
  const { error } = await requireSupabaseClient().rpc('delete_group', {
    p_group_id: groupId,
  })
  if (error) throw error
}

export async function createGroupInvitation(groupId: string, inviteeId: string): Promise<string> {
  const { data, error } = await requireSupabaseClient().rpc('create_group_invitation', {
    p_group_id: groupId,
    p_invitee_id: inviteeId,
  })
  if (error) throw error
  if (typeof data !== 'string') throw new Error('Supabase did not return the invitation ID')
  return data
}

export async function respondToGroupInvitation(
  invitationId: string,
  accept: boolean,
): Promise<void> {
  const { error } = await requireSupabaseClient().rpc('respond_group_invitation', {
    p_invitation_id: invitationId,
    p_accept: accept,
  })
  if (error) throw error
}

export async function saveExpense(
  expense: Expense,
  operation: 'create' | 'update' | 'restore',
  expectedUpdatedAt?: string,
): Promise<string> {
  const { data, error } = await requireSupabaseClient().rpc('save_expense', {
    p_expense_id: expense.id,
    p_group_id: expense.groupId,
    p_title: expense.title,
    p_amount_paisa: expense.amount,
    p_paid_by: expense.paidBy,
    p_expense_date: expense.date,
    p_category: expense.category,
    p_split_mode: expense.splitMode || 'equal',
    p_shares: expense.shares || [],
    p_percentages: expense.splitMode === 'percentage' ? expense.percentages || {} : {},
    p_operation: operation,
    p_expected_updated_at: expectedUpdatedAt ?? null,
  })
  if (error) throw error
  if (
    typeof data !== 'object' ||
    data === null ||
    !('updated_at' in data) ||
    typeof data.updated_at !== 'string'
  ) {
    throw new Error('Supabase did not return the saved expense version')
  }
  return data.updated_at
}

export async function deleteExpense(expenseId: string): Promise<void> {
  const { error } = await requireSupabaseClient().rpc('delete_expense', { p_expense_id: expenseId })
  if (error) throw error
}

export async function createSettlement(
  settlement: Settlement,
  currentUserId: string,
): Promise<void> {
  const { error } = await requireSupabaseClient().from('settlements').insert({
    id: settlement.id,
    group_id: settlement.groupId,
    created_by: currentUserId,
    from_user_id: settlement.from,
    to_user_id: settlement.to,
    amount_paisa: settlement.amount,
    method: settlement.method,
    settled_on: settlement.date,
  })
  if (error) throw error
}

export async function deleteSettlement(settlementId: string): Promise<void> {
  const { error } = await requireSupabaseClient().rpc('delete_settlement', {
    p_settlement_id: settlementId,
  })
  if (error) throw error
}

export async function confirmSettlement(settlementId: string): Promise<void> {
  const { error } = await requireSupabaseClient().rpc('confirm_settlement', {
    p_settlement_id: settlementId,
  })
  if (error) throw error
}

export async function sendFriendRequest(personId: string): Promise<string> {
  const { data, error } = await requireSupabaseClient().rpc('send_friend_request', {
    p_target_user: personId,
  })
  if (error) throw error
  if (typeof data !== 'string') throw new Error('Supabase did not return the friend request ID')
  return data
}

export async function respondToFriendRequest(requestId: string, accept: boolean): Promise<void> {
  const { error } = await requireSupabaseClient().rpc('respond_friend_request', {
    p_request_id: requestId,
    p_accept: accept,
  })
  if (error) throw error
}

export async function searchProfiles(query: string): Promise<Person[]> {
  const { data, error } = await requireSupabaseClient().rpc('search_profiles', {
    p_search_text: query,
  })
  const rows = ensureData(data, error) as ProfileRow[]
  return rows.map(profileToPerson)
}

export async function sendGroupMessage(message: ChatMessage): Promise<ChatMessage> {
  const { data, error } = await requireSupabaseClient()
    .from('chat_messages')
    .insert({
      id: message.id,
      group_id: message.groupId,
      sender_id: message.senderId,
      body: message.text,
      sent_at: message.sentAt,
    })
    .select('id,group_id,sender_id,body,sent_at')
    .single()
  const row = ensureData(data, error) as ChatMessageRow
  return {
    id: row.id,
    groupId: row.group_id,
    senderId: row.sender_id,
    text: row.body,
    sentAt: row.sent_at,
  }
}

export async function markNotificationsRead(
  userId: string,
  notificationId?: string,
): Promise<void> {
  let query = requireSupabaseClient()
    .from('notifications')
    .update({ is_read: true })
    .eq('recipient_id', userId)
    .eq('is_read', false)
  if (notificationId) query = query.eq('id', notificationId)
  const { error } = await query
  if (error) throw error
}

export async function ensureStatementNotification(month: string): Promise<void> {
  const { error } = await requireSupabaseClient().rpc('ensure_statement_notification', {
    p_month: month,
  })
  if (error) throw error
}

export async function updateOwnProfile(
  userId: string,
  displayName: string,
  username: string,
): Promise<void> {
  const { error } = await requireSupabaseClient()
    .from('profiles')
    .update({ display_name: displayName.trim(), username: username.trim().toLowerCase() })
    .eq('id', userId)
  if (error) throw error
}

export const PROFILE_PHOTO_MAX_BYTES = 5 * 1024 * 1024

export async function removeProfilePhoto(userId: string): Promise<void> {
  const client = requireSupabaseClient()
  const path = `${userId}/avatar`
  const { error: removeError } = await client.storage.from('profile-photos').remove([path])
  if (removeError) throw removeError

  const { error: profileError } = await client
    .from('profiles')
    .update({ avatar_url: null })
    .eq('id', userId)
  if (profileError) throw profileError
}

export async function uploadProfilePhoto(userId: string, file: File): Promise<string> {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp']
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Choose a JPG, PNG, or WebP image')
  }
  if (file.size > PROFILE_PHOTO_MAX_BYTES) {
    throw new Error('Profile photos must be 5 MB or smaller')
  }

  const client = requireSupabaseClient()
  const path = `${userId}/avatar`
  const { error: uploadError } = await client.storage.from('profile-photos').upload(path, file, {
    cacheControl: '3600',
    contentType: file.type,
    upsert: true,
  })
  if (uploadError) throw uploadError

  const publicUrl = client.storage.from('profile-photos').getPublicUrl(path).data.publicUrl
  const avatarUrl = `${publicUrl}?v=${Date.now()}`
  const { error } = await client.from('profiles').update({ avatar_url: avatarUrl }).eq('id', userId)
  if (error) throw error
  return avatarUrl
}
