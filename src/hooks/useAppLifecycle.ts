import { useEffect } from 'react'
import { useAppStore } from '../store/appStore'
import { ensureStatementNotification } from '../services/appDataService'
import { getErrorMessage } from '../utils/errors'

export function useAppLifecycle() {
  const currentUserId = useAppStore((state) => state.currentUser?.id)
  const notifications = useAppStore((state) => state.notifications)
  const language = useAppStore((state) => state.language)
  const passwordRecovery = useAppStore((state) => state.passwordRecovery)
  const dataLoading = useAppStore((state) => state.dataLoading)
  const clearUserData = useAppStore((state) => state.clearUserData)
  const refreshData = useAppStore((state) => state.refreshData)
  const setDataError = useAppStore((state) => state.setDataError)

  useEffect(() => {
    if (!currentUserId) {
      clearUserData()
      return
    }
    void refreshData(currentUserId).catch(() => undefined)
  }, [clearUserData, currentUserId, refreshData])

  // Pick up changes made by other users: every 20s and when the tab is focused.
  // Paused while a sheet is open so a form is never changed while being filled in.
  useEffect(() => {
    if (!currentUserId) return
    const sync = () => {
      if (document.visibilityState !== 'visible' || useAppStore.getState().sheet) return
      void refreshData(currentUserId).catch(() => undefined)
    }
    const timer = window.setInterval(sync, 20_000)
    window.addEventListener('focus', sync)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', sync)
    }
  }, [currentUserId, refreshData])

  useEffect(() => {
    document.documentElement.lang = language
    document.documentElement.dir = 'ltr'
  }, [language])

  useEffect(() => {
    const now = new Date()
    const isMonthEnd =
      now.getDate() === new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    if (
      !currentUserId ||
      passwordRecovery ||
      dataLoading ||
      !isMonthEnd ||
      notifications.some(
        (notification) => notification.kind === 'statement' && notification.month === month,
      )
    )
      return
    void ensureStatementNotification(month)
      .then(() => refreshData(currentUserId))
      .catch((error) =>
        setDataError(getErrorMessage(error, 'Unable to create the monthly statement notification')),
      )
  }, [currentUserId, dataLoading, notifications, passwordRecovery, refreshData, setDataError])
}
