import { t } from '../../i18n'
import { useAppStore } from '../../store/appStore'
import AuthPage from '../../features/auth/AuthPage'
import AppHeader from './AppHeader'
import AppNavigation from './AppNavigation'
import AppOverlays from './AppOverlays'
import AppRoutes from '../../pages/AppRoutes'
import { useAppLifecycle } from '../../hooks/useAppLifecycle'
import { useAuthSession } from '../../hooks/useAuthSession'
import { useModalFocus } from '../../hooks/useModalFocus'

export default function AppShell() {
  const language = useAppStore((state) => state.language)
  const isAuthenticated = useAppStore((state) => state.isAuthenticated)
  const dark = useAppStore((state) => state.dark)
  const sheet = useAppStore((state) => state.sheet)
  const authStatus = useAppStore((state) => state.authStatus)
  const passwordRecovery = useAppStore((state) => state.passwordRecovery)
  const currentUser = useAppStore((state) => state.currentUser)
  const profiles = useAppStore((state) => state.profiles)
  const notifications = useAppStore((state) => state.notifications)
  const dataLoading = useAppStore((state) => state.dataLoading)
  const dataError = useAppStore((state) => state.dataError)
  const refreshData = useAppStore((state) => state.refreshData)
  useAuthSession()
  useAppLifecycle()
  useModalFocus(sheet)

  if (authStatus === 'loading') {
    return (
      <main className="backend-state" role="status" aria-live="polite">
        <div className="spinner" aria-hidden="true" />
        <p>{t(language, 'connectingAccount')}</p>
      </main>
    )
  }
  if (passwordRecovery) return <AuthPage key="password-recovery" passwordRecovery />
  if (!isAuthenticated) return <AuthPage key="sign-in" />
  if (dataLoading) {
    return (
      <main className="backend-state" role="status" aria-live="polite">
        <div className="spinner" aria-hidden="true" />
        <p>{t(language, 'loadingAccountData')}</p>
      </main>
    )
  }
  if (dataError) {
    return (
      <main className="backend-state">
        <div className="backend-error" role="alert">
          <strong>{t(language, 'couldNotLoadData')}</strong>
          <p>{dataError}</p>
          <button
            className="primary-button"
            onClick={() => currentUser && void refreshData(currentUser.id).catch(() => undefined)}
          >
            {t(language, 'retry')}
          </button>
        </div>
      </main>
    )
  }

  const unreadNotifications = notifications.filter((notification) => !notification.read).length
  const currentProfile = profiles.find((profile) => profile.id === currentUser?.id) || {
    id: currentUser?.id || '',
    name: currentUser?.name || 'Splitly user',
    username: '',
    initials:
      currentUser?.name
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0] || '')
        .join('')
        .toUpperCase() || 'U',
    color: '#dcecdf',
  }

  return (
    <div className={dark ? 'dark' : ''}>
      <div className="app-shell">
        <main className="content">
          <AppHeader currentProfile={currentProfile} unreadNotifications={unreadNotifications} />
          <AppRoutes />
        </main>
      </div>
      <AppNavigation />
      <AppOverlays />
    </div>
  )
}
