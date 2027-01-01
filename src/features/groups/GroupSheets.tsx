import { useState, type FormEvent } from 'react'
import { motion } from 'framer-motion'
import { Send, UserPlus, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { t } from '../../i18n'
import { Avatar } from '../../components/common/Avatar'
import { useAppStore } from '../../store/appStore'
import type { ChatMessage } from '../../types'
import { getErrorMessage } from '../../utils/errors'
import { translateContent } from '../../utils/format'
import {
  createGroup,
  createGroupInvitation,
  deleteGroup as deleteGroupRecord,
  sendGroupMessage,
  updateGroup,
} from '../../services/appDataService'

export function GroupSheet() {
  const navigate = useNavigate()
  const groups = useAppStore((state) => state.groups)
  const editingGroupId = useAppStore((state) => state.editingGroupId)
  const editingGroup = groups.find((group) => group.id === editingGroupId)
  const setGroups = useAppStore((state) => state.setGroups)
  const setExpenses = useAppStore((state) => state.setExpenses)
  const setSettlements = useAppStore((state) => state.setSettlements)
  const profiles = useAppStore((state) => state.profiles)
  const friends = useAppStore((state) => state.friends)
  const language = useAppStore((state) => state.language)
  const setSheet = useAppStore((state) => state.setSheet)
  const notify = useAppStore((state) => state.notify)
  const refreshData = useAppStore((state) => state.refreshData)
  const currentUser = useAppStore((state) => state.currentUser)
  const [name, setName] = useState(() => editingGroup?.name || '')
  const [category, setCategory] = useState(() => editingGroup?.category || 'Trip')
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const close = () => setSheet(null)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim()) {
      setError(language === 'bn' ? 'গ্রুপের নাম দিন' : 'Enter a group name')
      return
    }
    if (!currentUser) return
    setBusy(true)
    setError('')
    try {
      if (editingGroup) {
        await updateGroup({
          ...editingGroup,
          name: name.trim(),
          category,
          icon: category === 'Home' ? '🏠' : category === 'Trip' ? '✈️' : '👥',
        })
        setGroups((previous) =>
          previous.map((group) =>
            group.id === editingGroup.id
              ? {
                  ...group,
                  name: name.trim(),
                  category,
                  icon: category === 'Home' ? '🏠' : category === 'Trip' ? '✈️' : '👥',
                }
              : group,
          ),
        )
      } else {
        const groupId = await createGroup({
          name: name.trim(),
          category,
          icon: category === 'Home' ? '🏠' : category === 'Trip' ? '✈️' : '👥',
          memberIds: selectedMemberIds,
        })
        setGroups((previous) => [
          {
            id: groupId,
            name: name.trim(),
            category,
            icon: category === 'Home' ? '🏠' : category === 'Trip' ? '✈️' : '👥',
            createdBy: currentUser.id,
            memberIds: [currentUser.id, ...selectedMemberIds],
          },
          ...previous,
        ])
      }
      notify(
        editingGroup
          ? language === 'bn'
            ? 'গ্রুপ আপডেট হয়েছে'
            : 'Group updated'
          : t(language, 'groupCreated'),
      )
      close()
      void refreshData(currentUser.id).catch((refreshError) => {
        const message = getErrorMessage(refreshError, '')
        notify(
          message ? `Saved, but refresh failed: ${message}` : 'Saved, but could not refresh data',
        )
      })
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Unable to create the group'))
    } finally {
      setBusy(false)
    }
  }

  const removeGroup = async () => {
    if (!editingGroup || !currentUser || busy) return
    setBusy(true)
    setError('')
    try {
      await deleteGroupRecord(editingGroup.id)
      setGroups((previous) => previous.filter((group) => group.id !== editingGroup.id))
      setExpenses((previous) => previous.filter((expense) => expense.groupId !== editingGroup.id))
      setSettlements((previous) =>
        previous.filter((settlement) => settlement.groupId !== editingGroup.id),
      )
      notify(language === 'bn' ? 'গ্রুপ মুছে ফেলা হয়েছে' : 'Group deleted')
      close()
      navigate('/groups')
      void refreshData(currentUser.id).catch((refreshError) => {
        const message = getErrorMessage(refreshError, '')
        notify(
          message
            ? `Deleted, but refresh failed: ${message}`
            : 'Deleted, but could not refresh data',
        )
      })
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Unable to delete the group'))
    } finally {
      setBusy(false)
    }
  }

  const availableFriends = friends
    .map((id) => profiles.find((person) => person.id === id))
    .filter((person) => person !== undefined)
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="sheet">
        <div className="drag" />
        <div className="sheet-header">
          <h2>
            {editingGroup
              ? language === 'bn'
                ? 'গ্রুপ সম্পাদনা'
                : 'Edit group'
              : t(language, 'createGroup')}
          </h2>
          <button
            className="icon-button"
            onClick={close}
            aria-label={t(language, 'close')}
            disabled={busy}
          >
            <X size={19} />
          </button>
        </div>
        <form onSubmit={submit}>
          <div className="field">
            <label htmlFor="group-name">{t(language, 'groupName')}</label>
            <input
              id="group-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={100}
              placeholder={t(language, 'groupPlaceholder')}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="group-category">{t(language, 'category')}</label>
            <select
              id="group-category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              <option value="Trip">{t(language, 'trip')}</option>
              <option value="Home">{t(language, 'homeCategory')}</option>
              <option value="Couple">{t(language, 'couple')}</option>
              <option value="Family">{t(language, 'family')}</option>
              <option value="Other">{t(language, 'other')}</option>
            </select>
          </div>
          {!editingGroup && (
            <div className="field" role="group" aria-labelledby="group-members-label">
              <span id="group-members-label" className="field-label">
                {language === 'bn' ? 'সদস্য নির্বাচন করুন' : 'Choose members'}
              </span>
              {availableFriends.length ? (
                <div className="participant-options">
                  {availableFriends.map((person) => (
                    <label className="participant-option" key={person.id}>
                      <input
                        type="checkbox"
                        checked={selectedMemberIds.includes(person.id)}
                        onChange={() =>
                          setSelectedMemberIds((previous) =>
                            previous.includes(person.id)
                              ? previous.filter((id) => id !== person.id)
                              : [...previous, person.id],
                          )
                        }
                      />
                      <span>{person.name}</span>
                    </label>
                  ))}
                </div>
              ) : (
                <p className="auth-subtitle">
                  {language === 'bn'
                    ? 'গ্রুপে যোগ করার জন্য আগে বন্ধু যোগ করুন।'
                    : 'Add friends first to include them in this group.'}
                </p>
              )}
            </div>
          )}
          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}
          <button className="primary-button full-button" disabled={busy}>
            {busy
              ? language === 'bn'
                ? 'সংরক্ষণ হচ্ছে…'
                : 'Saving…'
              : editingGroup
                ? language === 'bn'
                  ? 'পরিবর্তন সংরক্ষণ'
                  : 'Save changes'
                : t(language, 'createGroup')}
          </button>
        </form>
        {editingGroup && !confirmDelete && (
          <button
            className="expense-delete-button"
            type="button"
            disabled={busy}
            onClick={() => setConfirmDelete(true)}
          >
            {language === 'bn' ? 'গ্রুপ মুছুন' : 'Delete group'}
          </button>
        )}
        {editingGroup && confirmDelete && (
          <div className="expense-delete-confirm" role="alert">
            <strong>
              {language === 'bn'
                ? 'গ্রুপ এবং এর সব হিসাব মুছবেন?'
                : 'Delete this group and its records?'}
            </strong>
            <span>
              {language === 'bn'
                ? 'খরচ, সেটেলমেন্ট এবং সদস্যপদও মুছে যাবে।'
                : 'Its expenses, settlements, invitations, and memberships will also be deleted.'}
            </span>
            <span>
              {language === 'bn'
                ? 'মুছতে হলে সব বকেয়া পরিশোধ এবং অপেক্ষমাণ সেটেলমেন্ট নিশ্চিত বা বাতিল করতে হবে।'
                : 'Settle all balances and confirm or cancel pending settlements before deleting.'}
            </span>
            <div>
              <button
                className="secondary-button"
                type="button"
                disabled={busy}
                onClick={() => setConfirmDelete(false)}
              >
                {language === 'bn' ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                className="danger-button"
                type="button"
                disabled={busy}
                onClick={() => void removeGroup()}
              >
                {busy
                  ? language === 'bn'
                    ? 'মুছছে…'
                    : 'Deleting…'
                  : language === 'bn'
                    ? 'গ্রুপ মুছুন'
                    : 'Confirm delete'}
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  )
}

export function MembersSheet() {
  const groups = useAppStore((state) => state.groups)
  const selectedGroupId = useAppStore((state) => state.selectedGroupId)
  const profiles = useAppStore((state) => state.profiles)
  const friends = useAppStore((state) => state.friends)
  const invitations = useAppStore((state) => state.invitations)
  const setInvitations = useAppStore((state) => state.setInvitations)
  const currentUser = useAppStore((state) => state.currentUser)
  const refreshData = useAppStore((state) => state.refreshData)
  const language = useAppStore((state) => state.language)
  const setSheet = useAppStore((state) => state.setSheet)
  const notify = useAppStore((state) => state.notify)
  const [busyPersonId, setBusyPersonId] = useState('')
  const [error, setError] = useState('')
  const group = groups.find((item) => item.id === selectedGroupId)
  const close = () => setSheet(null)
  if (!group) return null

  const available = profiles.filter(
    (person) =>
      friends.includes(person.id) &&
      !group.memberIds.includes(person.id) &&
      !invitations.some(
        (invitation) =>
          invitation.groupId === group.id &&
          invitation.invitedBy === currentUser?.id &&
          invitation.inviteeId === person.id &&
          invitation.status === 'pending',
      ),
  )
  const pendingInvitations = invitations.filter(
    (invitation) =>
      invitation.groupId === group.id &&
      invitation.direction === 'outgoing' &&
      invitation.status === 'pending',
  )
  const addMember = async (personId: string) => {
    if (!currentUser) return
    setBusyPersonId(personId)
    setError('')
    try {
      const invitationId = await createGroupInvitation(group.id, personId)
      setInvitations((previous) => [
        {
          id: invitationId,
          groupId: group.id,
          groupName: group.name,
          invitedBy: currentUser.id,
          inviteeId: personId,
          inviterName:
            profiles.find((profile) => profile.id === currentUser.id)?.name || currentUser.name,
          status: 'pending',
          createdAt: new Date().toISOString(),
          direction: 'outgoing',
        },
        ...previous,
      ])
      notify(language === 'bn' ? 'গ্রুপের আমন্ত্রণ পাঠানো হয়েছে' : 'Group invitation sent')
      void refreshData(currentUser.id).catch((refreshError) => {
        const message = getErrorMessage(refreshError, '')
        notify(
          message
            ? `Invitation sent, but refresh failed: ${message}`
            : 'Invitation sent, but could not refresh data',
        )
      })
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Unable to send the group invitation'))
    } finally {
      setBusyPersonId('')
    }
  }
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="sheet">
        <div className="drag" />
        <div className="sheet-header">
          <h2>{language === 'bn' ? 'গ্রুপের সদস্য' : 'Group members'}</h2>
          <button
            className="icon-button"
            onClick={close}
            aria-label={language === 'bn' ? 'বন্ধ' : 'Close'}
          >
            <X size={19} />
          </button>
        </div>
        <div className="member-manager">
          {group.memberIds.map((id) => {
            const person = profiles.find((item) => item.id === id)
            if (!person) return null
            return (
              <div className="member-manager-row" key={id}>
                <Avatar person={person} />
                <strong>{person.name}</strong>
                <span>
                  {id === currentUser?.id
                    ? language === 'bn'
                      ? 'আপনি'
                      : 'You'
                    : language === 'bn'
                      ? 'সদস্য'
                      : 'Member'}
                </span>
              </div>
            )
          })}
        </div>
        {pendingInvitations.length > 0 && (
          <>
            <div className="section-head">
              <h2>{language === 'bn' ? 'পাঠানো আমন্ত্রণ' : 'Pending invitations'}</h2>
            </div>
            <div className="card list-card">
              {pendingInvitations.map((invitation) => {
                const invitee = profiles.find((item) => item.id === invitation.inviteeId)
                return (
                  <div className="member-manager-row" key={invitation.id}>
                    {invitee && <Avatar person={invitee} />}
                    <strong>{invitee?.name || 'Friend'}</strong>
                    <span>{language === 'bn' ? 'অপেক্ষমাণ' : 'Pending'}</span>
                  </div>
                )
              })}
            </div>
          </>
        )}
        {available.length > 0 && (
          <>
            <div className="section-head">
              <h2>{language === 'bn' ? 'নতুন বন্ধু যোগ করুন' : 'Add friends'}</h2>
            </div>
            {error && (
              <div className="auth-error" role="alert">
                {error}
              </div>
            )}
            <div className="card list-card">
              {available.map((person) => (
                <div className="member-manager-row" key={person.id}>
                  <Avatar person={person} />
                  <strong>{person.name}</strong>
                  <button
                    className="small-button"
                    disabled={busyPersonId === person.id}
                    onClick={() => void addMember(person.id)}
                  >
                    <UserPlus size={15} />{' '}
                    {busyPersonId === person.id
                      ? language === 'bn'
                        ? 'পাঠানো হচ্ছে…'
                        : 'Sending…'
                      : language === 'bn'
                        ? 'আমন্ত্রণ'
                        : 'Invite'}
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
        {available.length === 0 && (
          <div className="empty">
            {language === 'bn' ? 'সব বন্ধু ইতিমধ্যে সদস্য' : 'All friends are already members'}
          </div>
        )}
      </motion.div>
    </div>
  )
}

export function GroupChatSheet() {
  const chatMessages = useAppStore((state) => state.chatMessages)
  const setChatMessages = useAppStore((state) => state.setChatMessages)
  const groups = useAppStore((state) => state.groups)
  const selectedGroupId = useAppStore((state) => state.selectedGroupId)
  const profiles = useAppStore((state) => state.profiles)
  const currentUser = useAppStore((state) => state.currentUser)
  const refreshData = useAppStore((state) => state.refreshData)
  const language = useAppStore((state) => state.language)
  const setSheet = useAppStore((state) => state.setSheet)
  const notify = useAppStore((state) => state.notify)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const group = groups.find((item) => item.id === selectedGroupId)
  const close = () => setSheet(null)
  if (!group) return null

  const messages = chatMessages.filter((message) => message.groupId === group.id)
  const send = async (event: FormEvent) => {
    event.preventDefault()
    const clean = text.trim()
    if (!clean || !currentUser || busy) return
    setBusy(true)
    setError('')
    const message: ChatMessage = {
      id: crypto.randomUUID(),
      groupId: group.id,
      senderId: currentUser.id,
      text: clean,
      sentAt: new Date().toISOString(),
    }
    try {
      const savedMessage = await sendGroupMessage(message)
      setChatMessages((previous) => [...previous, savedMessage])
      setText('')
      notify(language === 'bn' ? 'বার্তা পাঠানো হয়েছে' : 'Message sent')
      void refreshData(currentUser.id).catch((refreshError) => {
        const message = getErrorMessage(refreshError, '')
        notify(
          message
            ? `Message sent, but refresh failed: ${message}`
            : 'Message sent, but could not refresh data',
        )
      })
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Unable to send the message'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <motion.div
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="sheet chat-sheet"
      >
        <div className="drag" />
        <div className="sheet-header">
          <div>
            <p className="eyebrow">{language === 'bn' ? 'গ্রুপ চ্যাট' : 'Group chat'}</p>
            <h2>{translateContent(language, group.name)}</h2>
          </div>
          <button
            className="icon-button"
            onClick={close}
            aria-label={language === 'bn' ? 'বন্ধ' : 'Close'}
          >
            <X size={19} />
          </button>
        </div>
        <div className="chat-messages">
          {messages.length === 0 && (
            <div className="chat-empty">
              {language === 'bn'
                ? 'এই গ্রুপে প্রথম বার্তা পাঠান'
                : 'Start the conversation with this group'}
            </div>
          )}
          {messages.map((message) => {
            const sender = profiles.find((person) => person.id === message.senderId)
            const mine = message.senderId === currentUser?.id
            return (
              <div className={'chat-bubble-row ' + (mine ? 'mine' : '')} key={message.id}>
                {!mine && sender && <Avatar person={sender} size={32} />}
                <div>
                  <span className="chat-sender">
                    {mine ? (language === 'bn' ? 'আপনি' : 'You') : sender?.name}
                  </span>
                  <div className="chat-bubble">{message.text}</div>
                </div>
              </div>
            )
          })}
        </div>
        {error && (
          <div className="auth-error" role="alert">
            {error}
          </div>
        )}
        <form className="chat-form" onSubmit={send}>
          <input
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={language === 'bn' ? 'বার্তা লিখুন…' : 'Write a message…'}
            maxLength={4000}
            disabled={busy}
          />
          <button
            className="chat-send"
            type="submit"
            disabled={busy || !text.trim()}
            aria-label={language === 'bn' ? 'পাঠান' : 'Send'}
          >
            <Send size={19} />
          </button>
        </form>
      </motion.div>
    </div>
  )
}
