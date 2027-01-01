import { useState, type FormEvent } from 'react'
import { motion } from 'framer-motion'
import { X } from 'lucide-react'
import { t } from '../../i18n'
import { useAppStore } from '../../store/appStore'
import type { Settlement } from '../../types'
import { parseMoneyToPaisa, localDate } from '../../utils/financial'
import { formatCurrency, sanitizePositiveAmount, translateMethod } from '../../utils/format'
import { getErrorMessage } from '../../utils/errors'
import { createSettlement, deleteSettlement } from '../../services/appDataService'
import { calculateBalances, pendingSettlementAmount, simplifyDebts } from '../../lib/balances'

export default function SettlementSheet() {
  const setSettlements = useAppStore((state) => state.setSettlements)
  const groups = useAppStore((state) => state.groups)
  const expenses = useAppStore((state) => state.expenses)
  const settlements = useAppStore((state) => state.settlements)
  const profiles = useAppStore((state) => state.profiles)
  const currentUser = useAppStore((state) => state.currentUser)
  const refreshData = useAppStore((state) => state.refreshData)
  const language = useAppStore((state) => state.language)
  const setSheet = useAppStore((state) => state.setSheet)
  const notify = useAppStore((state) => state.notify)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [groupId, setGroupId] = useState(groups[0]?.id || '')
  const [from, setFrom] = useState(
    groups[0]?.memberIds.includes(currentUser?.id || '') ? currentUser?.id || '' : '',
  )
  const [to, setTo] = useState(groups[0]?.memberIds.find((id) => id !== currentUser?.id) || '')
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('bKash')
  const group = groups.find((item) => item.id === groupId)
  const pairPendingAmount =
    group && currentUser && to
      ? pendingSettlementAmount(settlements, group.id, currentUser.id, to)
      : 0
  const pairSuggestion =
    group && currentUser && to
      ? simplifyDebts(calculateBalances(expenses, settlements, group.id)).find(
          (suggestion) => suggestion.from === currentUser.id && suggestion.to === to,
        )
      : undefined
  const remainingSuggestedAmount = Math.max((pairSuggestion?.amount || 0) - pairPendingAmount, 0)
  const close = () => setSheet(null)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const paisa = parseMoneyToPaisa(amount)
    if (paisa === null || paisa <= 0) {
      setError(t(language, 'validAmount'))
      return
    }
    const group = groups.find((item) => item.id === groupId)
    if (
      !group ||
      from !== currentUser?.id ||
      from === to ||
      !group.memberIds.includes(from) ||
      !group.memberIds.includes(to)
    ) {
      setError(
        language === 'bn'
          ? 'একটি গ্রুপ এবং দুইজন আলাদা সদস্য নির্বাচন করুন'
          : 'Select a group and two different members',
      )
      return
    }
    if (!currentUser || busy) return
    const currentPendingAmount = pendingSettlementAmount(settlements, groupId, from, to)
    if (currentPendingAmount > 0) {
      const currentSuggestion = simplifyDebts(
        calculateBalances(expenses, settlements, groupId),
      ).find((suggestion) => suggestion.from === from && suggestion.to === to)
      const remainingAmount = Math.max((currentSuggestion?.amount || 0) - currentPendingAmount, 0)
      if (paisa > remainingAmount) {
        setError(
          `${formatCurrency(currentPendingAmount, language)} ${t(language, 'awaitingConfirmation')}. ${t(language, 'remainingToRecord')}: ${formatCurrency(remainingAmount, language)}`,
        )
        return
      }
    }
    const settlement: Settlement = {
      id: crypto.randomUUID(),
      groupId,
      from,
      to,
      amount: paisa,
      method,
      date: localDate(),
      status: 'pending',
    }
    setBusy(true)
    setError('')
    try {
      await createSettlement(settlement, currentUser.id)
      setSettlements((previous) => [settlement, ...previous])
      notify(
        language === 'bn'
          ? 'পেমেন্টটি গ্রহণের জন্য পাঠানো হয়েছে'
          : 'Settlement sent for receiver confirmation',
        () => {
          const undo = async () => {
            try {
              await deleteSettlement(settlement.id)
              setSettlements((previous) => previous.filter((item) => item.id !== settlement.id))
              await refreshData(currentUser.id)
            } catch (undoError) {
              const message = getErrorMessage(undoError, '')
              notify(message ? `Undo failed: ${message}` : 'Undo failed')
            }
          }
          void undo()
        },
      )
      close()
      void refreshData(currentUser.id).catch((refreshError) => {
        const message = getErrorMessage(refreshError, '')
        notify(
          message
            ? `Recorded, but refresh failed: ${message}`
            : 'Recorded, but could not refresh data',
        )
      })
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Unable to record the settlement'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="sheet">
        <div className="drag" />
        <div className="sheet-header">
          <h2>{t(language, 'recordSettlement')}</h2>
          <button
            className="icon-button"
            onClick={close}
            aria-label={t(language, 'close')}
            disabled={busy}
          >
            <X size={19} />
          </button>
        </div>
        {groups.length === 0 ? (
          <div className="empty">
            <p>
              {language === 'bn'
                ? 'সেটেলমেন্টের আগে একটি গ্রুপ তৈরি করুন'
                : 'Create a group before recording a settlement'}
            </p>
            <button className="primary-button" type="button" onClick={() => setSheet('group')}>
              {t(language, 'createGroup')}
            </button>
          </div>
        ) : (
          <form onSubmit={submit}>
            {error && (
              <div className="auth-error" role="alert">
                {error}
              </div>
            )}
            <div className="field">
              <label htmlFor="settlement-group">{t(language, 'groups')}</label>
              <select
                id="settlement-group"
                value={groupId}
                onChange={(event) => {
                  const nextGroupId = event.target.value
                  const memberIds =
                    groups.find((group) => group.id === nextGroupId)?.memberIds || []
                  setGroupId(nextGroupId)
                  setFrom(memberIds.includes(currentUser?.id || '') ? currentUser?.id || '' : '')
                  setTo(memberIds.find((id) => id !== currentUser?.id) || '')
                }}
              >
                {groups.map((group) => (
                  <option value={group.id} key={group.id}>
                    {group.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="settlement-from">{t(language, 'paidBy')}</label>
              <select id="settlement-from" value={from} disabled>
                <option value={currentUser?.id || ''}>
                  {profiles.find((item) => item.id === currentUser?.id)?.name ||
                    currentUser?.name ||
                    ''}
                </option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="settlement-to">{t(language, 'pay')}</label>
              <select id="settlement-to" value={to} onChange={(event) => setTo(event.target.value)}>
                {(groups.find((group) => group.id === groupId)?.memberIds || [])
                  .filter((personId) => personId !== currentUser?.id)
                  .map((personId) => {
                    const person = profiles.find((item) => item.id === personId)
                    return person ? (
                      <option value={person.id} key={person.id}>
                        {person.name}
                      </option>
                    ) : null
                  })}
              </select>
            </div>
            <div className="field">
              <label htmlFor="settlement-amount">{t(language, 'amount')}</label>
              {pairPendingAmount > 0 && (
                <div className="auth-message" role="status">
                  {formatCurrency(pairPendingAmount, language)}{' '}
                  {t(language, 'awaitingConfirmation')}. {t(language, 'remainingToRecord')}:{' '}
                  {formatCurrency(remainingSuggestedAmount, language)}
                </div>
              )}
              <input
                id="settlement-amount"
                value={amount}
                onChange={(event) => setAmount(sanitizePositiveAmount(event.target.value))}
                type="text"
                inputMode="decimal"
                pattern="[0-9]*[.]?[0-9]{0,2}"
                placeholder={language === 'bn' ? '৳ ০.০০' : '৳ 0.00'}
              />
            </div>
            <div className="field">
              <label htmlFor="settlement-method">{t(language, 'method')}</label>
              <select
                id="settlement-method"
                value={method}
                onChange={(event) => setMethod(event.target.value)}
              >
                {['Cash', 'bKash', 'Nagad', 'Bank transfer', 'Other'].map((value) => (
                  <option value={value} key={value}>
                    {translateMethod(language, value)}
                  </option>
                ))}
              </select>
            </div>
            <button
              className="primary-button full-button"
              disabled={busy || (pairPendingAmount > 0 && remainingSuggestedAmount === 0)}
            >
              {busy
                ? language === 'bn'
                  ? 'সংরক্ষণ হচ্ছে…'
                  : 'Saving…'
                : t(language, 'recordSettlement')}
            </button>
          </form>
        )}
      </motion.div>
    </div>
  )
}
