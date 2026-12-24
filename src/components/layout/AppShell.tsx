import { useEffect } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { Bell, CircleDollarSign, FileText, Home, Moon, Plus, ReceiptText, Settings, Sun, UserRound, Users } from 'lucide-react'
import { t } from '../../i18n'
import { Avatar } from '../common/Avatar'
import HomePage from '../../features/dashboard/HomePage'
import { useAppStore } from '../../store/appStore'
import { ensureStatementNotification } from '../../services/appDataService'
import { isSupabaseConfigured, supabase } from '../../services/supabaseClient'
import ActivityPage from '../../features/activity/ActivityPage'
import ActivitySheet from '../../features/activity/ActivitySheet'
import AuthPage from '../../features/auth/AuthPage'
import { ExpenseSheet, ExpenseSummarySheet } from '../../features/expenses/ExpenseSheets'
import FriendsPage from '../../features/friends/FriendsPage'
import FriendsSheet from '../../features/friends/FriendsSheet'
import { GroupDetail, GroupsPage } from '../../features/groups/GroupPages'
import { GroupChatSheet, GroupSheet, MembersSheet } from '../../features/groups/GroupSheets'
import NotificationsSheet from '../../features/notifications/NotificationsSheet'
import ProfilePage from '../../features/profile/ProfilePage'
import MonthlyStatementSheet from '../../features/reports/MonthlyStatementSheet'
import SettlementSheet from '../../features/settlements/SettlementSheet'

export default function AppShell() {
  const notifications = useAppStore(state => state.notifications)
  const language = useAppStore(state => state.language)
  const setLanguage = useAppStore(state => state.setLanguage)
  const isAuthenticated = useAppStore(state => state.isAuthenticated)
  const dark = useAppStore(state => state.dark)
  const setDark = useAppStore(state => state.setDark)
  const sheet = useAppStore(state => state.sheet)
  const setSheet = useAppStore(state => state.setSheet)
  const toast = useAppStore(state => state.toastMessage)
  const undoAction = useAppStore(state => state.undoAction)
  const undoToast = useAppStore(state => state.undoToast)
  const authStatus = useAppStore(state => state.authStatus)
  const passwordRecovery = useAppStore(state => state.passwordRecovery)
  const currentUser = useAppStore(state => state.currentUser)
  const profiles = useAppStore(state => state.profiles)
  const dataLoading = useAppStore(state => state.dataLoading)
  const dataError = useAppStore(state => state.dataError)
  const setAuthStatus = useAppStore(state => state.setAuthStatus)
  const setAuthError = useAppStore(state => state.setAuthError)
  const setPasswordRecovery = useAppStore(state => state.setPasswordRecovery)
  const setSession = useAppStore(state => state.setSession)
  const refreshData = useAppStore(state => state.refreshData)
  const setDataError = useAppStore(state => state.setDataError)
  const clearUserData = useAppStore(state => state.clearUserData)
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthStatus('unconfigured')
      return
    }

    let active = true
    let authStateChanged = false
    const recoveryLink = new URLSearchParams(window.location.hash.slice(1)).get('type') === 'recovery'
      || new URLSearchParams(window.location.search).get('type') === 'recovery'
    if (recoveryLink) setPasswordRecovery(true)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return
      if (event !== 'INITIAL_SESSION') authStateChanged = true
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true)
      if (event === 'SIGNED_OUT') setPasswordRecovery(false)
      const user = session?.user
      setSession(user ? {
        id: user.id,
        email: user.email || '',
        name: String(user.user_metadata.display_name || user.user_metadata.full_name || user.email?.split('@')[0] || 'Splitly user'),
      } : null)
    })
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active || authStateChanged) return
      if (error) {
        setSession(null)
        setAuthError(error.message)
        return
      }
      const user = data.session?.user
      setSession(user ? {
        id: user.id,
        email: user.email || '',
        name: String(user.user_metadata.display_name || user.user_metadata.full_name || user.email?.split('@')[0] || 'Splitly user'),
      } : null)
    }).catch(error => {
      if (!active || authStateChanged) return
      setSession(null)
      setAuthError(error instanceof Error ? error.message : 'Unable to restore your Supabase session')
    })
    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [setAuthError, setAuthStatus, setPasswordRecovery, setSession])

  useEffect(() => {
    if (!sheet) return
    const dialog = document.querySelector<HTMLElement>('.modal-backdrop > .sheet')
    if (!dialog) return

    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const heading = dialog.querySelector('h2')
    if (heading) {
      heading.id ||= 'splitly-active-dialog-title'
      dialog.setAttribute('aria-labelledby', heading.id)
    }
    dialog.setAttribute('role', 'dialog')
    dialog.setAttribute('aria-modal', 'true')
    if (!dialog.hasAttribute('tabindex')) dialog.setAttribute('tabindex', '-1')

    const focusableElements = () => [...dialog.querySelectorAll<HTMLElement>(
      'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])',
    )].filter(element => element.getClientRects().length > 0)
    const firstInput = [...dialog.querySelectorAll<HTMLElement>(
      'input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled])',
    )].find(element => element.getClientRects().length > 0)
    const initialFocus = firstInput || focusableElements()[0] || dialog
    initialFocus.focus({ preventScroll: true })

    const containFocus = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return
      const focusable = focusableElements()
      if (focusable.length === 0) {
        event.preventDefault()
        dialog.focus()
        return
      }
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', containFocus)
    return () => {
      document.removeEventListener('keydown', containFocus)
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true })
    }
  }, [setSheet, sheet])

  useEffect(() => {
    if (!currentUser) {
      clearUserData()
      return
    }
    void refreshData(currentUser.id).catch(() => undefined)
  }, [clearUserData, currentUser?.id, refreshData])

  useEffect(() => {
    document.documentElement.lang = language
    document.documentElement.dir = 'ltr'
  }, [language])

  useEffect(() => {
    const now = new Date()
    const isMonthEnd = now.getDate() === new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    if (!currentUser || passwordRecovery || dataLoading || !isMonthEnd || notifications.some(notification => notification.kind === 'statement' && notification.month === month)) return
    void ensureStatementNotification(month)
      .then(() => refreshData(currentUser.id))
      .catch(error => setDataError(error instanceof Error ? error.message : 'Unable to create the monthly statement notification'))
  }, [currentUser?.id, dataLoading, notifications, passwordRecovery, refreshData, setDataError])

  if (authStatus === 'loading') return <main className="backend-state" role="status" aria-live="polite"><div className="spinner" aria-hidden="true" /><p>{t(language, 'connectingAccount')}</p></main>
  if (passwordRecovery) return <AuthPage passwordRecovery />
  if (!isAuthenticated) return <AuthPage />
  if (dataLoading) return <main className="backend-state" role="status" aria-live="polite"><div className="spinner" aria-hidden="true" /><p>{t(language, 'loadingAccountData')}</p></main>
  if (dataError) return <main className="backend-state"><div className="backend-error" role="alert"><strong>{t(language, 'couldNotLoadData')}</strong><p>{dataError}</p><button className="primary-button" onClick={() => currentUser && void refreshData(currentUser.id).catch(() => undefined)}>{t(language, 'retry')}</button></div></main>

  const unreadNotifications = notifications.filter(notification => !notification.read).length
  const currentProfile = profiles.find(profile => profile.id === currentUser?.id) || {
    id: currentUser?.id || '',
    name: currentUser?.name || 'Splitly user',
    username: '',
    initials: currentUser?.name.split(/\s+/).slice(0, 2).map(part => part[0] || '').join('').toUpperCase() || 'U',
    color: '#dcecdf',
  }
  return <div className={dark ? 'dark' : ''}>
    <div className="app-shell">
      <main className="content">
        <header className="topbar app-topbar">
          <div className="brand"><div className="brand-mark"><CircleDollarSign size={20} /></div><span>Splitly</span></div>
          <nav className="desktop-main-nav">
            <NavLink to="/" end className={({ isActive }) => 'desktop-nav-item ' + (isActive ? 'active' : '')}><Home size={17} /><span>{t(language, 'home')}</span></NavLink>
            <NavLink to="/groups" className={({ isActive }) => 'desktop-nav-item ' + (isActive ? 'active' : '')}><Users size={17} /><span>{t(language, 'groups')}</span></NavLink>
            <button type="button" className="desktop-nav-item" onClick={() => setSheet('activity')}><ReceiptText size={17} /><span>{t(language, 'activity')}</span></button>
            <button type="button" className="desktop-nav-item" onClick={() => setSheet('friends')}><UserRound size={17} /><span>{t(language, 'friends')}</span></button>
          </nav>
          <div className="mobile-top-actions">
            <button className="icon-button" onClick={() => setSheet('expense-summary')} aria-label={language === 'bn' ? 'খরচের সারাংশ' : 'Expenses'}><ReceiptText size={19} /></button>
            <button className="icon-button" onClick={() => setSheet('statement')} aria-label={language === 'bn' ? 'বিবরণী' : 'Statement'}><FileText size={19} /></button>
            <button className="icon-button notification-button" onClick={() => setSheet('notifications')} aria-label={language === 'bn' ? 'বিজ্ঞপ্তি' : 'Notifications'}><Bell size={19} />{unreadNotifications > 0 && <span className="notification-badge">{unreadNotifications}</span>}</button>
          </div>
          <div className="desktop-top-actions">
            <button className="icon-button notification-button" onClick={() => setSheet('notifications')} aria-label={language === 'bn' ? 'বিজ্ঞপ্তি' : 'Notifications'}><Bell size={18} />{unreadNotifications > 0 && <span className="notification-badge">{unreadNotifications}</span>}</button>
            <button className="desktop-control desktop-text-control" onClick={() => setSheet('expense-summary')} title={language === 'bn' ? 'খরচের সারাংশ' : 'Expense summary'}><ReceiptText size={16} /><span>{language === 'bn' ? 'খরচ' : 'Expenses'}</span></button>
            <button className="desktop-control desktop-text-control" onClick={() => setSheet('statement')} title={language === 'bn' ? 'মাসিক বিবরণী' : 'Monthly statement'}><FileText size={16} /><span>{language === 'bn' ? 'বিবরণী' : 'Statement'}</span></button>
            <button className="desktop-control" onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')} title={language === 'bn' ? 'English' : 'বাংলা'}>{language === 'bn' ? 'BN' : 'EN'}</button>
            <button className="icon-button" onClick={() => setDark(value => !value)} aria-label={language === 'bn' ? 'থিম পরিবর্তন' : 'Change theme'}>{dark ? <Sun size={18} /> : <Moon size={18} />}</button>
            <button className="desktop-add-button" onClick={() => setSheet('expense')}><Plus size={18} /><span>{t(language, 'addExpense')}</span></button>
            <button className="desktop-profile" onClick={() => navigate('/profile')}><Avatar person={currentProfile} size={36} /><span>{language === 'bn' ? 'প্রোফাইল' : 'Profile'}</span></button>
          </div>
        </header>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={location.pathname} className="route-page" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }} transition={{ duration: .22, ease: 'easeOut' }}>
            <Routes location={location}>
              <Route path="/" element={<HomePage />} />
              <Route path="/groups" element={<GroupsPage />} />
              <Route path="/groups/:id" element={<GroupDetail />} />
              <Route path="/activity" element={<ActivityPage />} />
              <Route path="/friends" element={<FriendsPage />} />
              <Route path="/profile" element={<ProfilePage />} />
            </Routes>
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
    <nav className="bottom-nav">
      <NavLink to="/" end className={({ isActive }) => 'nav-item ' + (isActive ? 'active' : '')}><Home size={21} /><span>{t(language, 'home')}</span></NavLink>
      <NavLink to="/groups" className={({ isActive }) => 'nav-item ' + (isActive ? 'active' : '')}><Users size={21} /><span>{t(language, 'groups')}</span></NavLink>
      <button type="button" className="nav-item" onClick={() => setSheet('activity')}><ReceiptText size={21} /><span>{t(language, 'activity')}</span></button>
      <button type="button" className="nav-item" onClick={() => setSheet('friends')}><UserRound size={21} /><span>{t(language, 'friends')}</span></button>
      <NavLink to="/profile" className={({ isActive }) => 'nav-item ' + (isActive ? 'active' : '')}><Settings size={21} /><span>{t(language, 'profile')}</span></NavLink>
    </nav>
    <button className="fab" aria-label={t(language, 'addExpense')} onClick={() => setSheet('expense')}><Plus size={26} /></button>
    {sheet === 'expense' && <ExpenseSheet />}
    {sheet === 'group' && <GroupSheet />}
    {sheet === 'settle' && <SettlementSheet />}
    {sheet === 'members' && <MembersSheet />}
    {sheet === 'chat' && <GroupChatSheet />}
    {sheet === 'statement' && <MonthlyStatementSheet />}
    {sheet === 'expense-summary' && <ExpenseSummarySheet />}
    {sheet === 'notifications' && <NotificationsSheet />}
    {sheet === 'activity' && <ActivitySheet />}
    {sheet === 'friends' && <FriendsSheet />}
    {toast && <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="toast" role="status" aria-live="polite"><span>{toast}</span>{undoAction && <button type="button" onClick={undoToast}>{language === 'bn' ? 'পূর্বাবস্থা' : 'Undo'}</button>}</motion.div>}
  </div>
}
