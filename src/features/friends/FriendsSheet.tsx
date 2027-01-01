import { motion } from 'framer-motion'
import { X } from 'lucide-react'
import { t } from '../../i18n'
import { useAppStore } from '../../store/appStore'
import FriendsPage from './FriendsPage'

export default function FriendsSheet() {
  const language = useAppStore((state) => state.language)
  const setSheet = useAppStore((state) => state.setSheet)
  const close = () => setSheet(null)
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
        className="sheet popup-sheet friends-sheet"
      >
        <div className="drag" />
        <div className="sheet-header">
          <h2>{t(language, 'friends')}</h2>
          <button className="icon-button" onClick={close} aria-label={t(language, 'close')}>
            <X size={19} />
          </button>
        </div>
        <FriendsPage />
      </motion.div>
    </div>
  )
}
