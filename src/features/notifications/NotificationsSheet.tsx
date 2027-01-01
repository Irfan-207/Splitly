import { useState } from 'react'
import { Check, FileText, Users, X } from 'lucide-react'
import { motion } from 'framer-motion'
import { useAppStore } from '../../store/appStore'
import type { AppNotification } from '../../types'
import { markNotificationsRead, respondToGroupInvitation } from '../../services/appDataService'

export default function NotificationsSheet() {
  const notifications = useAppStore((state) => state.notifications)
  const setNotifications = useAppStore((state) => state.setNotifications)
  const invitations = useAppStore((state) => state.invitations)
  const setInvitations = useAppStore((state) => state.setInvitations)
  const profiles = useAppStore((state) => state.profiles)
  const currentUser = useAppStore((state) => state.currentUser)
  const refreshData = useAppStore((state) => state.refreshData)
  const setStatementMonth = useAppStore((state) => state.setStatementMonth)
  const language = useAppStore((state) => state.language)
  const setSheet = useAppStore((state) => state.setSheet)
  const notify = useAppStore((state) => state.notify)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const close = () => setSheet(null)
  const incomingInvitations = invitations.filter(
    (invitation) => invitation.direction === 'incoming' && invitation.status === 'pending',
  )

  const markAllRead = async () => {
    if (!currentUser) return
    setError('')
    setBusy('all')
    try {
      await markNotificationsRead(currentUser.id)
      setNotifications((previous) =>
        previous.map((notification) => ({ ...notification, read: true })),
      )
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : 'Unable to update notifications',
      )
    } finally {
      setBusy('')
    }
  }

  const openNotification = async (notification: AppNotification) => {
    if (!currentUser) return
    if (!notification.read) {
      try {
        await markNotificationsRead(currentUser.id, notification.id)
        setNotifications((previous) =>
          previous.map((item) => (item.id === notification.id ? { ...item, read: true } : item)),
        )
      } catch (requestError) {
        setError(
          requestError instanceof Error
            ? requestError.message
            : 'Unable to update this notification',
        )
        return
      }
    }
    if (notification.kind === 'statement') {
      setStatementMonth(notification.month)
      setSheet('statement')
    }
  }

  const respondToInvitation = async (invitationId: string, accept: boolean) => {
    if (!currentUser) return
    setBusy(invitationId)
    setError('')
    try {
      await respondToGroupInvitation(invitationId, accept)
      setInvitations((previous) =>
        previous.map((invitation) =>
          invitation.id === invitationId
            ? { ...invitation, status: accept ? 'accepted' : 'declined' }
            : invitation,
        ),
      )
      setNotifications((previous) =>
        previous.map((notification) =>
          notification.invitationId === invitationId
            ? { ...notification, read: true }
            : notification,
        ),
      )
      notify(
        accept
          ? language === 'bn'
            ? 'গ্রুপের আমন্ত্রণ গ্রহণ করা হয়েছে'
            : 'Group invitation accepted'
          : language === 'bn'
            ? 'গ্রুপের আমন্ত্রণ প্রত্যাখ্যান করা হয়েছে'
            : 'Group invitation declined',
      )
      void refreshData(currentUser.id).catch((refreshError) => {
        setError(
          refreshError instanceof Error
            ? `Response saved, but refresh failed: ${refreshError.message}`
            : 'Response saved, but could not refresh data',
        )
      })
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to respond to the invitation',
      )
    } finally {
      setBusy('')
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
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="sheet notifications-sheet"
      >
        <div className="drag" />
        <div className="sheet-header">
          <h2>{language === 'bn' ? 'বিজ্ঞপ্তি' : 'Notifications'}</h2>
          <div className="notification-actions">
            <button type="button" onClick={() => void markAllRead()} disabled={busy !== ''}>
              {language === 'bn' ? 'সব পড়া হয়েছে' : 'Mark all read'}
            </button>
            <button
              className="icon-button"
              onClick={close}
              aria-label={language === 'bn' ? 'বন্ধ' : 'Close'}
            >
              <X size={19} />
            </button>
          </div>
        </div>
        {error && (
          <div className="auth-error" role="alert">
            {error}
          </div>
        )}
        {incomingInvitations.length > 0 && (
          <>
            <div className="section-head">
              <h2>{language === 'bn' ? 'গ্রুপের আমন্ত্রণ' : 'Group invitations'}</h2>
            </div>
            <div className="card notification-list">
              {incomingInvitations.map((invitation) => (
                <div className="notification-row unread" key={invitation.id}>
                  <span className="icon-box">
                    <Users size={19} />
                  </span>
                  <span className="row-main">
                    <strong>{invitation.groupName}</strong>
                    <span>
                      {profiles.find((profile) => profile.id === invitation.invitedBy)?.name ||
                        invitation.inviterName}{' '}
                      {language === 'bn'
                        ? 'আপনাকে আমন্ত্রণ জানিয়েছেন'
                        : 'invited you to join this group'}
                    </span>
                  </span>
                  <button
                    className="small-button"
                    disabled={busy === invitation.id}
                    onClick={() => void respondToInvitation(invitation.id, true)}
                  >
                    <Check size={15} />
                    {language === 'bn' ? 'গ্রহণ' : 'Accept'}
                  </button>
                  <button
                    className="icon-button"
                    disabled={busy === invitation.id}
                    onClick={() => void respondToInvitation(invitation.id, false)}
                    aria-label={language === 'bn' ? 'প্রত্যাখ্যান' : 'Decline'}
                  >
                    <X size={16} />
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
        {notifications.length === 0 && incomingInvitations.length === 0 && (
          <div className="empty">
            {language === 'bn' ? 'কোনো নতুন বিজ্ঞপ্তি নেই' : 'No notifications yet'}
          </div>
        )}
        <div className="card notification-list">
          {notifications.map((notification) => (
            <button
              type="button"
              className={'notification-row ' + (notification.read ? 'read' : 'unread')}
              key={notification.id}
              onClick={() => void openNotification(notification)}
            >
              <span className="icon-box">
                <FileText size={19} />
              </span>
              <span className="row-main">
                <strong>{notification.title}</strong>
                <span>{notification.message}</span>
              </span>
              {!notification.read && <span className="notification-dot" />}
            </button>
          ))}
        </div>
      </motion.div>
    </div>
  )
}
