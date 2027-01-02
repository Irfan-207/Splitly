import {
  Bell,
  CircleDollarSign,
  FileText,
  Home,
  Moon,
  Plus,
  ReceiptText,
  Sun,
  UserRound,
  Users,
} from 'lucide-react'
import { NavLink, useNavigate } from 'react-router-dom'
import { t } from '../../i18n'
import { useAppStore } from '../../store/appStore'
import type { Person } from '../../types'
import { Avatar } from '../common/Avatar'
import AndroidDownloadButton from '../common/AndroidDownloadButton'

type AppHeaderProps = {
  currentProfile: Person
  unreadNotifications: number
}

export default function AppHeader({ currentProfile, unreadNotifications }: AppHeaderProps) {
  const language = useAppStore((state) => state.language)
  const setLanguage = useAppStore((state) => state.setLanguage)
  const dark = useAppStore((state) => state.dark)
  const setDark = useAppStore((state) => state.setDark)
  const setSheet = useAppStore((state) => state.setSheet)
  const navigate = useNavigate()
  const notificationLabel = language === 'bn' ? 'বিজ্ঞপ্তি' : 'Notifications'

  return (
    <header className="topbar app-topbar">
      <div className="brand">
        <div className="brand-mark">
          <CircleDollarSign size={20} />
        </div>
        <span>Splitly</span>
        <AndroidDownloadButton />
      </div>
      <nav className="desktop-main-nav">
        <NavLink
          to="/"
          end
          className={({ isActive }) => 'desktop-nav-item ' + (isActive ? 'active' : '')}
        >
          <Home size={17} />
          <span>{t(language, 'home')}</span>
        </NavLink>
        <NavLink
          to="/groups"
          className={({ isActive }) => 'desktop-nav-item ' + (isActive ? 'active' : '')}
        >
          <Users size={17} />
          <span>{t(language, 'groups')}</span>
        </NavLink>
        <button type="button" className="desktop-nav-item" onClick={() => setSheet('activity')}>
          <ReceiptText size={17} />
          <span>{t(language, 'activity')}</span>
        </button>
        <button type="button" className="desktop-nav-item" onClick={() => setSheet('friends')}>
          <UserRound size={17} />
          <span>{t(language, 'friends')}</span>
        </button>
      </nav>
      <div className="mobile-top-actions">
        <button
          className="icon-button"
          onClick={() => setSheet('expense-summary')}
          aria-label={language === 'bn' ? 'খরচের সারাংশ' : 'Expenses'}
        >
          <ReceiptText size={19} />
        </button>
        <button
          className="icon-button"
          onClick={() => setSheet('statement')}
          aria-label={language === 'bn' ? 'বিবরণী' : 'Statement'}
        >
          <FileText size={19} />
        </button>
        <button
          className="icon-button notification-button"
          onClick={() => setSheet('notifications')}
          aria-label={notificationLabel}
        >
          <Bell size={19} />
          {unreadNotifications > 0 && (
            <span className="notification-badge">{unreadNotifications}</span>
          )}
        </button>
      </div>
      <div className="desktop-top-actions">
        <button
          className="icon-button notification-button"
          onClick={() => setSheet('notifications')}
          aria-label={notificationLabel}
        >
          <Bell size={18} />
          {unreadNotifications > 0 && (
            <span className="notification-badge">{unreadNotifications}</span>
          )}
        </button>
        <button
          className="desktop-control desktop-text-control"
          onClick={() => setSheet('expense-summary')}
          title={language === 'bn' ? 'খরচের সারাংশ' : 'Expense summary'}
        >
          <ReceiptText size={16} />
          <span>{language === 'bn' ? 'খরচ' : 'Expenses'}</span>
        </button>
        <button
          className="desktop-control desktop-text-control"
          onClick={() => setSheet('statement')}
          title={language === 'bn' ? 'মাসিক বিবরণী' : 'Monthly statement'}
        >
          <FileText size={16} />
          <span>{language === 'bn' ? 'বিবরণী' : 'Statement'}</span>
        </button>
        <button
          className="desktop-control"
          onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')}
          title={language === 'bn' ? 'English' : 'বাংলা'}
        >
          {language === 'bn' ? 'BN' : 'EN'}
        </button>
        <button
          className="icon-button"
          onClick={() => setDark((value) => !value)}
          aria-label={language === 'bn' ? 'থিম পরিবর্তন' : 'Change theme'}
        >
          {dark ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        <button className="desktop-add-button" onClick={() => setSheet('expense')}>
          <Plus size={18} />
          <span>{t(language, 'addExpense')}</span>
        </button>
        <button className="desktop-profile" onClick={() => navigate('/profile')}>
          <Avatar person={currentProfile} size={36} />
          <span>{language === 'bn' ? 'প্রোফাইল' : 'Profile'}</span>
        </button>
      </div>
    </header>
  )
}
