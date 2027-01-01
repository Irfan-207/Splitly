import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  MessageCircle,
  Pencil,
  Plus,
  UserPlus,
  X,
} from 'lucide-react'
import { t } from '../../i18n'
import { Avatar } from '../../components/common/Avatar'
import { CategoryIcon } from '../../components/common/CategoryIcon'
import { getErrorMessage } from '../../utils/errors'
import { useAppStore } from '../../store/appStore'
import {
  applyPendingSettlementsToSuggestions,
  calculateBalances,
  simplifyDebts,
} from '../../lib/balances'
import { confirmSettlement, deleteSettlement } from '../../services/appDataService'
import {
  formatCurrency,
  formatDate,
  toBanglaNumber,
  translateCategory,
  translateContent,
} from '../../utils/format'

export function GroupsPage() {
  const navigate = useNavigate()
  const groups = useAppStore((state) => state.groups)
  const expenses = useAppStore((state) => state.expenses)
  const settlements = useAppStore((state) => state.settlements)
  const currentUser = useAppStore((state) => state.currentUser)
  const language = useAppStore((state) => state.language)
  const setSheet = useAppStore((state) => state.setSheet)
  return (
    <div className="page">
      <div className="section-head" style={{ marginTop: 4 }}>
        <div>
          <p className="eyebrow">{t(language, 'yourCircles')}</p>
          <h1 className="page-title">{t(language, 'groups')}</h1>
        </div>
        <button className="primary-button" onClick={() => setSheet('group')}>
          <Plus size={18} /> {t(language, 'new')}
        </button>
      </div>
      <div className="group-grid">
        {groups.map((group) => {
          const balance =
            calculateBalances(expenses, settlements, group.id).get(currentUser?.id || '') || 0
          const memberCount =
            language === 'bn' ? toBanglaNumber(group.memberIds.length) : group.memberIds.length
          return (
            <button
              className="card group-card"
              key={group.id}
              onClick={() => navigate(`/groups/${group.id}`)}
            >
              <span className="group-avatar">{group.icon}</span>
              <span>
                <strong>{translateContent(language, group.name)}</strong>
                <span>
                  {translateCategory(language, group.category)} · {memberCount}{' '}
                  {t(language, 'members')}
                </span>
              </span>
              <span className={'group-balance ' + (balance >= 0 ? 'positive' : 'negative')}>
                {balance === 0 ? t(language, 'settled') : formatCurrency(balance, language)}
              </span>
              <ChevronRight size={18} />
            </button>
          )
        })}
        {groups.length === 0 && (
          <div className="empty">
            {language === 'bn'
              ? 'এখনও কোনো গ্রুপ নেই। আপনার খরচ ভাগ করতে একটি গ্রুপ তৈরি করুন।'
              : 'No groups yet. Create a group to start sharing expenses.'}
          </div>
        )}
      </div>
    </div>
  )
}

export function GroupDetail() {
  const navigate = useNavigate()
  const { id: groupId = '' } = useParams<{ id: string }>()
  const groups = useAppStore((state) => state.groups)
  const profiles = useAppStore((state) => state.profiles)
  const expenses = useAppStore((state) => state.expenses)
  const settlements = useAppStore((state) => state.settlements)
  const language = useAppStore((state) => state.language)
  const setSelectedGroupId = useAppStore((state) => state.setSelectedGroupId)
  const setSheet = useAppStore((state) => state.setSheet)
  const openExpenseEditor = useAppStore((state) => state.openExpenseEditor)
  const openGroupEditor = useAppStore((state) => state.openGroupEditor)
  const currentUser = useAppStore((state) => state.currentUser)
  const setSettlements = useAppStore((state) => state.setSettlements)
  const refreshData = useAppStore((state) => state.refreshData)
  const notify = useAppStore((state) => state.notify)
  const [busySettlementId, setBusySettlementId] = useState('')
  const [settlementActionError, setSettlementActionError] = useState('')
  const group = groups.find((item) => item.id === groupId)
  useEffect(() => {
    setSelectedGroupId(groupId)
  }, [groupId, setSelectedGroupId])
  if (!group)
    return (
      <div className="page empty">{language === 'bn' ? 'গ্রুপ পাওয়া যায়নি' : 'Group not found'}</div>
    )

  const groupExpenses = expenses.filter((expense) => expense.groupId === group.id)
  const balances = calculateBalances(groupExpenses, settlements, group.id)
  const groupSettlements = settlements.filter((settlement) => settlement.groupId === group.id)
  const pendingSettlements = groupSettlements
    .filter((settlement) => settlement.status === 'pending')
    .slice()
    .sort((first, second) => second.date.localeCompare(first.date))
  const suggestions = applyPendingSettlementsToSuggestions(
    simplifyDebts(balances),
    groupSettlements,
    group.id,
  )
  const confirmPendingSettlement = async (settlementId: string) => {
    if (!currentUser || busySettlementId) return
    setBusySettlementId(settlementId)
    setSettlementActionError('')
    try {
      await confirmSettlement(settlementId)
      setSettlements((previous) =>
        previous.map((item) =>
          item.id === settlementId ? { ...item, status: 'confirmed' } : item,
        ),
      )
      notify(t(language, 'settlementConfirmed'))
      void refreshData(currentUser.id).catch((error) => {
        const message = getErrorMessage(error, '')
        notify(
          message
            ? `Confirmed, but refresh failed: ${message}`
            : 'Confirmed, but could not refresh data',
        )
      })
    } catch (error) {
      setSettlementActionError(getErrorMessage(error, 'Unable to confirm settlement'))
    } finally {
      setBusySettlementId('')
    }
  }
  const cancelPendingSettlement = async (settlementId: string) => {
    if (!currentUser || busySettlementId) return
    if (!window.confirm(t(language, 'confirmCancelSettlement'))) return
    setBusySettlementId(settlementId)
    setSettlementActionError('')
    try {
      await deleteSettlement(settlementId)
      setSettlements((previous) => previous.filter((item) => item.id !== settlementId))
      notify(t(language, 'settlementCancelled'))
      void refreshData(currentUser.id).catch((error) => {
        const message = getErrorMessage(error, '')
        notify(
          message
            ? `Cancelled, but refresh failed: ${message}`
            : 'Cancelled, but could not refresh data',
        )
      })
    } catch (error) {
      setSettlementActionError(getErrorMessage(error, 'Unable to cancel payment'))
    } finally {
      setBusySettlementId('')
    }
  }
  const openSheet = (sheet: 'members' | 'chat') => {
    setSelectedGroupId(group.id)
    setSheet(sheet)
  }
  return (
    <div className="page">
      <button className="section-link" onClick={() => navigate(-1)}>
        ← {t(language, 'back')}
      </button>
      <div className="section-head" style={{ marginTop: 8 }}>
        <div>
          <p className="eyebrow">{translateCategory(language, group.category)}</p>
          <h1 className="page-title">
            {group.icon} {translateContent(language, group.name)}
          </h1>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {group.createdBy === currentUser?.id && (
            <button
              className="icon-button"
              title={language === 'bn' ? 'গ্রুপ সম্পাদনা' : 'Edit group'}
              onClick={() => openGroupEditor(group.id)}
            >
              <Pencil size={17} />
            </button>
          )}
          <button
            className="icon-button"
            title={language === 'bn' ? 'সদস্য যোগ করুন' : 'Add members'}
            onClick={() => openSheet('members')}
          >
            <UserPlus size={18} />
          </button>
          <button
            className="icon-button"
            title={language === 'bn' ? 'গ্রুপ চ্যাট' : 'Group chat'}
            onClick={() => openSheet('chat')}
          >
            <MessageCircle size={18} />
          </button>
        </div>
      </div>
      <div className="member-strip card">
        <div className="member-strip-head">
          <strong>{language === 'bn' ? 'সদস্য' : 'Members'}</strong>
          <button className="section-link" onClick={() => openSheet('members')}>
            {language === 'bn' ? 'যোগ করুন' : 'Add friends'}
          </button>
        </div>
        <div className="member-list">
          {group.memberIds.map((id) => {
            const person = profiles.find((item) => item.id === id)
            return person ? (
              <div className="member-chip" key={id}>
                <Avatar person={person} size={38} />
                <span>{person.name}</span>
              </div>
            ) : null
          })}
        </div>
      </div>
      <div className="card form-card" style={{ marginTop: 14 }}>
        <h2 style={{ fontSize: 16, margin: '0 0 12px' }}>{t(language, 'balances')}</h2>
        {[...balances]
          .filter(([, value]) => value !== 0)
          .map(([personId, value]) => (
            <div className="list-row" style={{ padding: '8px 0' }} key={personId}>
              <span className="row-main">
                <strong>
                  {profiles.find((person) => person.id === personId)?.name || 'Unknown'}
                </strong>
              </span>
              <span className={'row-amount ' + (value > 0 ? 'positive' : 'negative')}>
                {value > 0 ? t(language, 'gets') : t(language, 'owes')}{' '}
                {formatCurrency(Math.abs(value), language)}
              </span>
            </div>
          ))}
        {[...balances].every(([, value]) => value === 0) && (
          <div className="empty">
            {language === 'bn' ? 'এই গ্রুপের সব হিসাব মিটেছে' : 'All group balances are settled'}
          </div>
        )}
      </div>
      {pendingSettlements.length > 0 && (
        <>
          <div className="section-head">
            <h2>{t(language, 'pendingSettlements')}</h2>
          </div>
          <div className="card list-card">
            {settlementActionError && (
              <div className="auth-error" role="alert">
                {settlementActionError}
              </div>
            )}
            {pendingSettlements.map((settlement) => {
              const fromName =
                profiles.find((person) => person.id === settlement.from)?.name || 'Unknown'
              const toName =
                profiles.find((person) => person.id === settlement.to)?.name || 'Unknown'
              const busy = busySettlementId === settlement.id
              return (
                <div className="list-row" key={settlement.id}>
                  <span className="row-main">
                    <strong>
                      {language === 'bn'
                        ? `${fromName} ${toName}-কে পেমেন্ট পাঠিয়েছেন`
                        : `${fromName} sent a payment to ${toName}`}
                    </strong>
                    <span>
                      {formatCurrency(settlement.amount, language)}{' '}
                      {t(language, 'awaitingConfirmation')} ·{' '}
                      {formatDate(settlement.date, language)}
                    </span>
                  </span>
                  {settlement.to === currentUser?.id && (
                    <button
                      type="button"
                      className="small-button"
                      disabled={Boolean(busySettlementId)}
                      onClick={() => void confirmPendingSettlement(settlement.id)}
                    >
                      <Check size={15} />
                      {busy
                        ? t(language, 'confirmingSettlement')
                        : t(language, 'confirmSettlement')}
                    </button>
                  )}
                  {settlement.from === currentUser?.id && (
                    <button
                      type="button"
                      className="small-button"
                      disabled={Boolean(busySettlementId)}
                      onClick={() => void cancelPendingSettlement(settlement.id)}
                    >
                      <X size={15} />
                      {busy ? t(language, 'cancellingSettlement') : t(language, 'cancelSettlement')}
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}
      {suggestions.length > 0 && (
        <>
          <div className="section-head">
            <h2>{t(language, 'suggestedSettlements')}</h2>
          </div>
          <div className="card list-card">
            {suggestions.map((suggestion, index) => (
              <div className="list-row" key={index}>
                <span className="icon-box">
                  <ArrowUpRight size={20} />
                </span>
                <span className="row-main">
                  <strong>
                    {language === 'bn'
                      ? `${profiles.find((person) => person.id === suggestion.from)?.name} ${profiles.find((person) => person.id === suggestion.to)?.name}কে ${t(language, 'pays')}`
                      : `${profiles.find((person) => person.id === suggestion.from)?.name} pays ${profiles.find((person) => person.id === suggestion.to)?.name}`}
                  </strong>
                  <span>{t(language, 'suggestedPayment')}</span>
                  {suggestion.pendingAmount > 0 && (
                    <span>
                      {formatCurrency(suggestion.pendingAmount, language)}{' '}
                      {t(language, 'awaitingConfirmation')}
                    </span>
                  )}
                </span>
                <strong>{formatCurrency(suggestion.remainingAmount, language)}</strong>
              </div>
            ))}
          </div>
        </>
      )}
      <div className="section-head">
        <h2>{t(language, 'expenses')}</h2>
        <button className="section-link" onClick={() => setSheet('expense')}>
          {t(language, 'addExpense')}
        </button>
      </div>
      <div className="card list-card">
        {groupExpenses.map((expense) => (
          <div className="list-row" key={expense.id}>
            <span className="icon-box">
              <CategoryIcon category={expense.category} />
            </span>
            <span className="row-main">
              <strong>{translateContent(language, expense.title)}</strong>
              <span>
                {language === 'bn'
                  ? `${profiles.find((person) => person.id === expense.paidBy)?.name} দিয়েছেন ·`
                  : `${profiles.find((person) => person.id === expense.paidBy)?.name} paid ·`}{' '}
                {formatDate(expense.date, language)}
              </span>
            </span>
            <strong>{formatCurrency(expense.amount, language)}</strong>
            <button
              type="button"
              className="icon-button"
              aria-label={`Edit ${expense.title}`}
              onClick={() => openExpenseEditor(expense.id)}
            >
              <Pencil size={16} />
            </button>
          </div>
        ))}
        {groupExpenses.length === 0 && (
          <div className="empty">
            {language === 'bn' ? 'এই গ্রুপে কোনো খরচ নেই' : 'No expenses in this group yet'}
          </div>
        )}
      </div>
    </div>
  )
}
