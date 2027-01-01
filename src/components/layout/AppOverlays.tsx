import { motion } from 'framer-motion'
import { Plus } from 'lucide-react'
import { t } from '../../i18n'
import { useAppStore } from '../../store/appStore'
import ActivitySheet from '../../features/activity/ActivitySheet'
import { ExpenseSheet, ExpenseSummarySheet } from '../../features/expenses/ExpenseSheets'
import FriendsSheet from '../../features/friends/FriendsSheet'
import { GroupChatSheet, GroupSheet, MembersSheet } from '../../features/groups/GroupSheets'
import NotificationsSheet from '../../features/notifications/NotificationsSheet'
import MonthlyStatementSheet from '../../features/reports/MonthlyStatementSheet'
import SettlementSheet from '../../features/settlements/SettlementSheet'

export default function AppOverlays() {
  const language = useAppStore((state) => state.language)
  const sheet = useAppStore((state) => state.sheet)
  const toast = useAppStore((state) => state.toastMessage)
  const undoAction = useAppStore((state) => state.undoAction)
  const setSheet = useAppStore((state) => state.setSheet)
  const undoToast = useAppStore((state) => state.undoToast)

  return (
    <>
      <button
        className="fab"
        aria-label={t(language, 'addExpense')}
        onClick={() => setSheet('expense')}
      >
        <Plus size={26} />
      </button>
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
      {toast && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="toast"
          role="status"
          aria-live="polite"
        >
          <span>{toast}</span>
          {undoAction && (
            <button type="button" onClick={undoToast}>
              {language === 'bn' ? 'পূর্বাবস্থা' : 'Undo'}
            </button>
          )}
        </motion.div>
      )}
    </>
  )
}
