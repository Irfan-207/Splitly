import { useState } from 'react'
import { ArrowDownLeft, Check, Pencil } from 'lucide-react'
import { t } from '../../i18n'
import { CategoryIcon } from '../../components/common/CategoryIcon'
import { useAppStore } from '../../store/appStore'
import { getErrorMessage } from '../../utils/errors'
import { formatCurrency, formatDate, translateContent, translateMethod } from '../../utils/format'
import { confirmSettlement } from '../../services/appDataService'

export default function ActivityPage() {
  const expenses = useAppStore((state) => state.expenses)
  const groups = useAppStore((state) => state.groups)
  const settlements = useAppStore((state) => state.settlements)
  const profiles = useAppStore((state) => state.profiles)
  const currentUser = useAppStore((state) => state.currentUser)
  const setSettlements = useAppStore((state) => state.setSettlements)
  const refreshData = useAppStore((state) => state.refreshData)
  const notify = useAppStore((state) => state.notify)
  const language = useAppStore((state) => state.language)
  const openExpenseEditor = useAppStore((state) => state.openExpenseEditor)
  const [confirmingId, setConfirmingId] = useState('')
  const [confirmationError, setConfirmationError] = useState('')
  const confirm = async (id: string) => {
    if (!currentUser || confirmingId) return
    setConfirmingId(id)
    setConfirmationError('')
    try {
      await confirmSettlement(id)
      setSettlements((previous) =>
        previous.map((item) => (item.id === id ? { ...item, status: 'confirmed' } : item)),
      )
      notify(language === 'bn' ? 'পেমেন্ট নিশ্চিত করা হয়েছে' : 'Settlement confirmed')
      void refreshData(currentUser.id).catch((error) => {
        const message = getErrorMessage(error, '')
        notify(
          message
            ? `Confirmed, but refresh failed: ${message}`
            : 'Confirmed, but could not refresh data',
        )
      })
    } catch (error) {
      setConfirmationError(getErrorMessage(error, 'Unable to confirm settlement'))
    } finally {
      setConfirmingId('')
    }
  }
  return (
    <div className="page">
      <p className="eyebrow">{t(language, 'updates')}</p>
      <h1 className="page-title">{t(language, 'activity')}</h1>
      {confirmationError && (
        <div className="auth-error" role="alert">
          {confirmationError}
        </div>
      )}
      <div className="section-head">
        <h2>{t(language, 'recentActivity')}</h2>
      </div>
      <div className="card list-card">
        {expenses
          .slice()
          .sort((first, second) => second.date.localeCompare(first.date))
          .map((expense) => (
            <div className="list-row" key={expense.id}>
              <span className="icon-box">
                <CategoryIcon category={expense.category} />
              </span>
              <span className="row-main">
                <strong>
                  {language === 'bn'
                    ? `${profiles.find((person) => person.id === expense.paidBy)?.name || 'Unknown'} ${translateContent(language, expense.title)} ${t(language, 'addedExpense')}`
                    : `${profiles.find((person) => person.id === expense.paidBy)?.name || 'Unknown'} ${t(language, 'addedExpense')} ${expense.title}`}
                </strong>
                <span>
                  {translateContent(
                    language,
                    groups.find((group) => group.id === expense.groupId)?.name || '',
                  )}{' '}
                  · {formatDate(expense.date, language)}
                </span>
              </span>
              <strong>{formatCurrency(expense.amount, language)}</strong>
              <button
                type="button"
                className="icon-button"
                aria-label={`${language === 'bn' ? 'সম্পাদনা করুন' : 'Edit'} ${expense.title}`}
                title={language === 'bn' ? 'সম্পাদনা করুন' : 'Edit expense'}
                onClick={() => openExpenseEditor(expense.id)}
              >
                <Pencil size={16} />
              </button>
            </div>
          ))}
        {settlements.map((settlement) => (
          <div className="list-row" key={settlement.id}>
            <span className="icon-box">
              <ArrowDownLeft size={20} />
            </span>
            <span className="row-main">
              <strong>
                {language === 'bn'
                  ? settlement.status === 'pending'
                    ? `${profiles.find((person) => person.id === settlement.from)?.name || 'Unknown'} পেমেন্ট পাঠিয়েছেন ${profiles.find((person) => person.id === settlement.to)?.name || 'Unknown'}-কে`
                    : `${profiles.find((person) => person.id === settlement.from)?.name || 'Unknown'} ও ${profiles.find((person) => person.id === settlement.to)?.name || 'Unknown'} হিসাব মীমাংসিত`
                  : settlement.status === 'pending'
                    ? `${profiles.find((person) => person.id === settlement.from)?.name || 'Unknown'} sent a payment to ${profiles.find((person) => person.id === settlement.to)?.name || 'Unknown'}`
                    : `${profiles.find((person) => person.id === settlement.from)?.name || 'Unknown'} settled with ${profiles.find((person) => person.id === settlement.to)?.name || 'Unknown'}`}
              </strong>
              <span>
                {translateMethod(language, settlement.method)} ·{' '}
                {formatDate(settlement.date, language)}
                {settlement.status === 'pending'
                  ? language === 'bn'
                    ? ' · নিশ্চিতকরণ অপেক্ষমাণ'
                    : ' · Awaiting confirmation'
                  : ''}
              </span>
            </span>
            <strong className="positive">{formatCurrency(settlement.amount, language)}</strong>
            {settlement.status === 'pending' && settlement.to === currentUser?.id && (
              <button
                type="button"
                className="small-button"
                disabled={confirmingId === settlement.id}
                onClick={() => void confirm(settlement.id)}
              >
                <Check size={15} />
                {confirmingId === settlement.id
                  ? language === 'bn'
                    ? 'নিশ্চিত হচ্ছে…'
                    : 'Confirming…'
                  : language === 'bn'
                    ? 'নিশ্চিত করুন'
                    : 'Confirm'}
              </button>
            )}
          </div>
        ))}
        {expenses.length + settlements.length === 0 && (
          <div className="empty">{language === 'bn' ? 'কোনো কার্যকলাপ নেই' : 'No activity yet'}</div>
        )}
      </div>
    </div>
  )
}
