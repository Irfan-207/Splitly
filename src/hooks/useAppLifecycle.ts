import { useEffect } from 'react'
import { useAppStore } from '../store/appStore'
import { ensureStatementNotification } from '../services/appDataService'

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
        setDataError(
          error instanceof Error
            ? error.message
            : 'Unable to create the monthly statement notification',
        ),
      )
  }, [currentUserId, dataLoading, notifications, passwordRecovery, refreshData, setDataError])
}
