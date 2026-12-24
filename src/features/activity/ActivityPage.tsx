import { ArrowDownLeft, Pencil } from 'lucide-react'
import { t } from '../../i18n'
import { CategoryIcon } from '../../components/common/CategoryIcon'
import { useAppStore } from '../../store/appStore'
import { formatCurrency, formatDate, translateContent, translateMethod } from '../../utils/format'

export default function ActivityPage() {
  const expenses = useAppStore(state => state.expenses)
  const groups = useAppStore(state => state.groups)
  const settlements = useAppStore(state => state.settlements)
  const profiles = useAppStore(state => state.profiles)
  const language = useAppStore(state => state.language)
  const openExpenseEditor = useAppStore(state => state.openExpenseEditor)
  return <div className="page">
    <p className="eyebrow">{t(language, 'updates')}</p>
    <h1 className="page-title">{t(language, 'activity')}</h1>
    <div className="section-head"><h2>{t(language, 'recentActivity')}</h2></div>
    <div className="card list-card">
      {expenses.slice().sort((first, second) => second.date.localeCompare(first.date)).map(expense => (
        <div className="list-row" key={expense.id}>
          <span className="icon-box"><CategoryIcon category={expense.category} /></span>
          <span className="row-main">
            <strong>{language === 'bn'
              ? `${profiles.find(person => person.id === expense.paidBy)?.name || 'Unknown'} ${translateContent(language, expense.title)} ${t(language, 'addedExpense')}`
              : `${profiles.find(person => person.id === expense.paidBy)?.name || 'Unknown'} ${t(language, 'addedExpense')} ${expense.title}`}</strong>
            <span>{translateContent(language, groups.find(group => group.id === expense.groupId)?.name || '')} · {formatDate(expense.date, language)}</span>
          </span>
          <strong>{formatCurrency(expense.amount, language)}</strong>
          <button type="button" className="icon-button" aria-label={`${language === 'bn' ? 'সম্পাদনা করুন' : 'Edit'} ${expense.title}`} title={language === 'bn' ? 'সম্পাদনা করুন' : 'Edit expense'} onClick={() => openExpenseEditor(expense.id)}><Pencil size={16} /></button>
        </div>
      ))}
      {settlements.map(settlement => (
        <div className="list-row" key={settlement.id}>
          <span className="icon-box"><ArrowDownLeft size={20} /></span>
          <span className="row-main">
            <strong>{language === 'bn'
              ? `${profiles.find(person => person.id === settlement.from)?.name || 'Unknown'} ও ${profiles.find(person => person.id === settlement.to)?.name || 'Unknown'} হিসাব মীমাংসিত`
              : `${profiles.find(person => person.id === settlement.from)?.name || 'Unknown'} settled with ${profiles.find(person => person.id === settlement.to)?.name || 'Unknown'}`}</strong>
            <span>{translateMethod(language, settlement.method)} · {formatDate(settlement.date, language)}</span>
          </span>
          <strong className="positive">{formatCurrency(settlement.amount, language)}</strong>
        </div>
      ))}
      {expenses.length + settlements.length === 0 && <div className="empty">{language === 'bn' ? 'কোনো কার্যকলাপ নেই' : 'No activity yet'}</div>}
    </div>
  </div>
}
