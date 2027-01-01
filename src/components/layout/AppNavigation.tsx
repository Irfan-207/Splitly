import { Home, ReceiptText, Settings, UserRound, Users } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { t } from '../../i18n'
import { useAppStore } from '../../store/appStore'

export default function AppNavigation() {
  const language = useAppStore((state) => state.language)
  const setSheet = useAppStore((state) => state.setSheet)

  return (
    <nav className="bottom-nav">
      <NavLink to="/" end className={({ isActive }) => 'nav-item ' + (isActive ? 'active' : '')}>
        <Home size={21} />
        <span>{t(language, 'home')}</span>
      </NavLink>
      <NavLink to="/groups" className={({ isActive }) => 'nav-item ' + (isActive ? 'active' : '')}>
        <Users size={21} />
        <span>{t(language, 'groups')}</span>
      </NavLink>
      <button type="button" className="nav-item" onClick={() => setSheet('activity')}>
        <ReceiptText size={21} />
        <span>{t(language, 'activity')}</span>
      </button>
      <button type="button" className="nav-item" onClick={() => setSheet('friends')}>
        <UserRound size={21} />
        <span>{t(language, 'friends')}</span>
      </button>
      <NavLink to="/profile" className={({ isActive }) => 'nav-item ' + (isActive ? 'active' : '')}>
        <Settings size={21} />
        <span>{t(language, 'profile')}</span>
      </NavLink>
    </nav>
  )
}
