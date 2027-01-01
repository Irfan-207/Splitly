import { useMemo, useState, type FormEvent } from 'react'
import { motion } from 'framer-motion'
import { X } from 'lucide-react'
import { t } from '../../i18n'
import { CategoryIcon } from '../../components/common/CategoryIcon'
import { useAppStore } from '../../store/appStore'
import type { Expense, ExpenseShare, SplitMode } from '../../types'
import {
  parseMoneyToPaisa,
  percentageOf,
  roundedAverage,
  splitByPercentages,
  splitEqually,
  splitExactly,
  summarizeMonth,
  localDate,
} from '../../utils/financial'
import {
  categoryLabel,
  formatCurrency,
  sanitizePositiveAmount,
  translateContent,
} from '../../utils/format'
import { getErrorMessage } from '../../utils/errors'
import { deleteExpense as deleteExpenseRecord, saveExpense } from '../../services/appDataService'

function paisaToAmountInput(amount: number): string {
  const value = BigInt(amount)
  return `${value / 100n}.${String(value % 100n).padStart(2, '0')}`
}

function calculateSharesForInput(
  amount: number,
  participants: string[],
  mode: SplitMode,
  exactInputs: Record<string, string>,
  percentageInputs: Record<string, string>,
): ExpenseShare[] {
  if (participants.length === 0) throw new RangeError('Select at least one participant')
  if (mode === 'equal') return splitEqually(amount, participants)
  if (mode === 'exact') {
    const amounts: Record<string, number> = {}
    for (const personId of participants) {
      const shareAmount = parseMoneyToPaisa(exactInputs[personId] || '')
      if (shareAmount === null) throw new RangeError('Enter a valid amount for every participant')
      amounts[personId] = shareAmount
    }
    return splitExactly(amount, participants, amounts)
  }
  const percentages: Record<string, string> = {}
  participants.forEach((personId) => {
    percentages[personId] = percentageInputs[personId] || ''
  })
  return splitByPercentages(amount, participants, percentages)
}

export function ExpenseSheet() {
  const setExpenses = useAppStore((state) => state.setExpenses)
  const groups = useAppStore((state) => state.groups)
  const people = useAppStore((state) => state.profiles)
  const currentUser = useAppStore((state) => state.currentUser)
  const expenses = useAppStore((state) => state.expenses)
  const editingExpenseId = useAppStore((state) => state.editingExpenseId)
  const editingExpense = expenses.find((expense) => expense.id === editingExpenseId)
  const [editingExpenseSnapshot] = useState(() => editingExpense)
  const isEditing = editingExpenseId !== null
  const refreshData = useAppStore((state) => state.refreshData)
  const language = useAppStore((state) => state.language)
  const setSheet = useAppStore((state) => state.setSheet)
  const selectedGroupId = useAppStore((state) => state.selectedGroupId)
  const setSelectedGroupId = useAppStore((state) => state.setSelectedGroupId)
  const notify = useAppStore((state) => state.notify)
  const initialGroupId = editingExpense?.groupId || selectedGroupId || groups[0]?.id || ''
  const initialGroup = groups.find((group) => group.id === initialGroupId)
  const [title, setTitle] = useState(() => editingExpense?.title || '')
  const [amount, setAmount] = useState(() =>
    editingExpense ? paisaToAmountInput(editingExpense.amount) : '',
  )
  const [paidBy, setPaidBy] = useState(
    () => editingExpense?.paidBy || initialGroup?.memberIds[0] || '',
  )
  const [groupId, setGroupId] = useState(initialGroupId)
  const [category, setCategory] = useState(() => editingExpense?.category || 'Food')
  const [split, setSplit] = useState<SplitMode>(() => editingExpense?.splitMode || 'equal')
  const [participants, setParticipants] = useState<string[]>(() =>
    editingExpense
      ? editingExpense.participants.filter((id) =>
          groups.find((group) => group.id === editingExpense.groupId)?.memberIds.includes(id),
        )
      : initialGroup?.memberIds || [],
  )
  const [exactInputs, setExactInputs] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      (editingExpense?.shares || []).map((share) => [
        share.personId,
        paisaToAmountInput(share.amount),
      ]),
    ),
  )
  const [percentageInputs, setPercentageInputs] = useState<Record<string, string>>(
    () => editingExpense?.percentages || {},
  )
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const visibleError =
    error || (isEditing && !editingExpense ? t(language, 'expenseNoLongerExists') : '')
  const close = () => setSheet(null)
  const selectedGroup = groups.find((group) => group.id === groupId)
  const parsedAmount = parseMoneyToPaisa(amount)
  const preview = useMemo(() => {
    if (!amount.trim()) return { shares: null, error: '' }
    if (parsedAmount === null || parsedAmount <= 0)
      return { shares: null, error: 'Enter a valid positive expense amount' }
    try {
      return {
        shares: calculateSharesForInput(
          parsedAmount,
          participants,
          split,
          exactInputs,
          percentageInputs,
        ),
        error: '',
      }
    } catch (error) {
      return {
        shares: null,
        error: error instanceof Error ? error.message : 'Check the participant shares',
      }
    }
  }, [amount, parsedAmount, participants, split, exactInputs, percentageInputs])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!title.trim()) {
      setError(language === 'bn' ? 'খরচের বিবরণ লিখুন' : 'Enter an expense description')
      return
    }
    if (parsedAmount === null || parsedAmount <= 0) {
      setError(language === 'bn' ? 'সঠিক ধনাত্মক পরিমাণ লিখুন' : 'Enter a valid positive amount')
      return
    }
    if (!selectedGroup) {
      setError(language === 'bn' ? 'একটি গ্রুপ নির্বাচন করুন' : 'Select a group')
      return
    }
    if (!['Food', 'Travel', 'Groceries', 'Bills', 'Other'].includes(category)) {
      setError(language === 'bn' ? 'একটি বৈধ ক্যাটাগরি নির্বাচন করুন' : 'Select a valid category')
      return
    }
    if (
      !selectedGroup.memberIds.includes(paidBy) ||
      participants.some((personId) => !selectedGroup.memberIds.includes(personId))
    ) {
      setError(language === 'bn' ? 'গ্রুপের সদস্য নির্বাচন করুন' : 'Choose participants from this group')
      return
    }
    if (!preview.shares) {
      setError(
        preview.error ||
          (language === 'bn' ? 'অংশ বণ্টন যাচাই করুন' : 'Check the participant shares'),
      )
      return
    }

    if (!currentUser || busy) return
    if (isEditing && (!editingExpenseSnapshot || !editingExpense)) {
      setError(t(language, 'expenseNoLongerExists'))
      return
    }
    if (isEditing && !editingExpenseSnapshot?.updatedAt) {
      setError(t(language, 'expenseVersionUnavailable'))
      return
    }
    const expense: Expense = {
      id: editingExpenseId || crypto.randomUUID(),
      title: title.trim(),
      amount: parsedAmount,
      paidBy,
      date: editingExpenseSnapshot?.date || localDate(),
      groupId,
      category,
      participants: [...participants],
      shares: preview.shares,
      splitMode: split,
      percentages:
        split === 'percentage'
          ? Object.fromEntries(
              participants.map((personId) => [personId, percentageInputs[personId] || '']),
            )
          : undefined,
    }
    setBusy(true)
    setError('')
    try {
      const updatedAt = await saveExpense(
        expense,
        isEditing ? 'update' : 'create',
        isEditing ? editingExpenseSnapshot?.updatedAt : undefined,
      )
      const savedExpense = { ...expense, updatedAt }
      setExpenses((previous) => {
        const index = previous.findIndex((item) => item.id === savedExpense.id)
        if (index === -1) return [savedExpense, ...previous]
        return previous.map((item) => (item.id === savedExpense.id ? savedExpense : item))
      })
      notify(
        isEditing
          ? language === 'bn'
            ? 'খরচ আপডেট হয়েছে'
            : 'Expense updated'
          : t(language, 'expenseAdded'),
        () => {
          const undo = async () => {
            try {
              if (isEditing && editingExpenseSnapshot) {
                const restoredUpdatedAt = await saveExpense(
                  editingExpenseSnapshot,
                  'update',
                  updatedAt,
                )
                const restoredExpense = {
                  ...editingExpenseSnapshot,
                  updatedAt: restoredUpdatedAt,
                }
                setExpenses((previous) => {
                  const index = previous.findIndex((item) => item.id === restoredExpense.id)
                  if (index === -1) return [restoredExpense, ...previous]
                  return previous.map((item) =>
                    item.id === restoredExpense.id ? restoredExpense : item,
                  )
                })
              } else {
                await deleteExpenseRecord(savedExpense.id)
                setExpenses((previous) =>
                  previous.filter((item) => item.id !== savedExpense.id),
                )
              }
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
          message ? `Saved, but refresh failed: ${message}` : 'Saved, but could not refresh data',
        )
      })
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Unable to save the expense'))
    } finally {
      setBusy(false)
    }
  }

  const deleteExpense = async () => {
    if (!isEditing || !currentUser || busy) return
    if (!editingExpenseSnapshot || !editingExpense) {
      setError(t(language, 'expenseNoLongerExists'))
      return
    }
    const expenseToRestore = editingExpenseSnapshot
    const originalIndex = expenses.findIndex((item) => item.id === expenseToRestore.id)
    setBusy(true)
    setError('')
    try {
      await deleteExpenseRecord(expenseToRestore.id)
      setExpenses((previous) =>
        previous.filter((item) => item.id !== expenseToRestore.id),
      )
      notify(language === 'bn' ? 'খরচ মুছে ফেলা হয়েছে' : 'Expense deleted', () => {
        const undo = async () => {
          try {
            const restoredUpdatedAt = await saveExpense(expenseToRestore, 'restore')
            const restoredExpense = { ...expenseToRestore, updatedAt: restoredUpdatedAt }
            setExpenses((previous) => {
              if (previous.some((item) => item.id === restoredExpense.id)) return previous
              const restored = [...previous]
              restored.splice(Math.min(originalIndex, restored.length), 0, restoredExpense)
              return restored
            })
            await refreshData(currentUser.id)
          } catch (undoError) {
            const message = getErrorMessage(undoError, '')
            notify(message ? `Undo failed: ${message}` : 'Undo failed')
          }
        }
        void undo()
      })
      close()
      void refreshData(currentUser.id).catch((refreshError) => {
        const message = getErrorMessage(refreshError, '')
        notify(
          message
            ? `Deleted, but refresh failed: ${message}`
            : 'Deleted, but could not refresh data',
        )
      })
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Unable to delete the expense'))
    } finally {
      setBusy(false)
    }
  }
  const toggleParticipant = (personId: string) => {
    setParticipants((previous) =>
      previous.includes(personId)
        ? previous.filter((id) => id !== personId)
        : [...previous, personId],
    )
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
          <h2>
            {isEditing
              ? language === 'bn'
                ? 'খরচ সম্পাদনা'
                : 'Edit expense'
              : t(language, 'addExpense')}
          </h2>
          <button
            className="icon-button"
            onClick={close}
            aria-label={t(language, 'close')}
            disabled={busy}
          >
            <X size={19} />
          </button>
        </div>
        <form onSubmit={submit}>
          {visibleError && (
            <div className="auth-error" role="alert">
              {visibleError}
            </div>
          )}
          {groups.length === 0 && (
            <div className="empty">
              <p>
                {language === 'bn'
                  ? 'খরচ যোগ করার আগে একটি গ্রুপ তৈরি করুন'
                  : 'Create a group before adding an expense'}
              </p>
              <button className="secondary-button" type="button" onClick={() => setSheet('group')}>
                {t(language, 'createGroup')}
              </button>
            </div>
          )}
          <div className="field">
            <label htmlFor="expense-title">{t(language, 'title')}</label>
            <input
              id="expense-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={t(language, 'titlePlaceholder')}
            />
          </div>
          <div className="field">
            <label htmlFor="expense-amount">{t(language, 'amount')}</label>
            <input
              id="expense-amount"
              value={amount}
              onChange={(event) => setAmount(sanitizePositiveAmount(event.target.value))}
              type="text"
              inputMode="decimal"
              pattern="[0-9]*[.]?[0-9]{0,2}"
              placeholder="৳ 0.00"
            />
          </div>
          <div className="field">
            <label htmlFor="expense-category">{t(language, 'category')}</label>
            <select
              id="expense-category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              {['Food', 'Travel', 'Groceries', 'Bills', 'Other'].map((value) => (
                <option value={value} key={value}>
                  {categoryLabel(language, value)}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="expense-group">{t(language, 'groups')}</label>
            <select
              id="expense-group"
              value={groupId}
              onChange={(event) => {
                const nextGroupId = event.target.value
                const memberIds = groups.find((group) => group.id === nextGroupId)?.memberIds || []
                setGroupId(nextGroupId)
                setSelectedGroupId(nextGroupId)
                setParticipants(memberIds)
                setPaidBy((previous) =>
                  memberIds.includes(previous) ? previous : memberIds[0] || '',
                )
                setExactInputs({})
                setPercentageInputs({})
              }}
              disabled={groups.length === 0}
            >
              {groups.map((group) => (
                <option value={group.id} key={group.id}>
                  {group.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="expense-paid-by">{t(language, 'paidBy')}</label>
            <select
              id="expense-paid-by"
              value={paidBy}
              onChange={(event) => setPaidBy(event.target.value)}
            >
              {(selectedGroup?.memberIds || []).map((personId) => {
                const person = people.find((item) => item.id === personId)
                return person ? (
                  <option value={person.id} key={person.id}>
                    {person.name}
                  </option>
                ) : null
              })}
            </select>
          </div>
          <div className="field" role="group" aria-labelledby="expense-participants-label">
            <span id="expense-participants-label" className="field-label">
              {t(language, 'splitAmong')}
            </span>
            <div className="participant-options">
              {(selectedGroup?.memberIds || []).map((personId) => {
                const person = people.find((item) => item.id === personId)
                if (!person) return null
                return (
                  <label className="participant-option" key={personId}>
                    <input
                      type="checkbox"
                      checked={participants.includes(personId)}
                      onChange={() => toggleParticipant(personId)}
                    />
                    <span>{person.name}</span>
                  </label>
                )
              })}
            </div>
          </div>
          <div className="field" role="group" aria-label={t(language, 'splitMethod')}>
            <span className="field-label">{t(language, 'splitMethod')}</span>
            <div className="segmented">
              {(['equal', 'exact', 'percentage'] as const).map((value) => (
                <button
                  type="button"
                  key={value}
                  className={'segment ' + (split === value ? 'active' : '')}
                  aria-pressed={split === value}
                  onClick={() => setSplit(value)}
                >
                  {value === 'equal'
                    ? t(language, 'equally')
                    : value === 'exact'
                      ? t(language, 'exact')
                      : t(language, 'percentage')}
                </button>
              ))}
            </div>
          </div>
          {split !== 'equal' &&
            participants.map((personId) => {
              const person = people.find((item) => item.id === personId)
              if (!person) return null
              const inputId = `expense-share-${personId}`
              return (
                <div className="field" key={personId}>
                  <label htmlFor={inputId}>
                    {person.name}{' '}
                    {split === 'exact'
                      ? language === 'bn'
                        ? 'অংশ (৳)'
                        : 'share (৳)'
                      : language === 'bn'
                        ? 'শতাংশ (%)'
                        : 'percentage (%)'}
                  </label>
                  <input
                    id={inputId}
                    type="text"
                    inputMode="decimal"
                    value={
                      split === 'exact'
                        ? exactInputs[personId] || ''
                        : percentageInputs[personId] || ''
                    }
                    onChange={(event) =>
                      split === 'exact'
                        ? setExactInputs((previous) => ({
                            ...previous,
                            [personId]: event.target.value,
                          }))
                        : setPercentageInputs((previous) => ({
                            ...previous,
                            [personId]: event.target.value,
                          }))
                    }
                    placeholder={split === 'exact' ? '0.00' : '0.00'}
                  />
                </div>
              )
            })}
          <div className="share-preview card" aria-live="polite">
            <div className="share-preview-header">
              <strong>{language === 'bn' ? 'অংশের পূর্বরূপ' : 'Share preview'}</strong>
              <strong>
                {parsedAmount && parsedAmount > 0
                  ? formatCurrency(parsedAmount, language)
                  : formatCurrency(0, language)}
              </strong>
            </div>
            {preview.error && (
              <p className="share-preview-error" role="alert">
                {preview.error}
              </p>
            )}
            {preview.shares?.map((share) => {
              const person = people.find((item) => item.id === share.personId)
              return (
                <div className="share-preview-row" key={share.personId}>
                  <span>{person?.name || share.personId}</span>
                  <strong>{formatCurrency(share.amount, language)}</strong>
                </div>
              )
            })}
            {!amount.trim() && (
              <p className="share-preview-hint">
                {language === 'bn'
                  ? 'পরিমাণ দিলে প্রত্যেকের অংশ এখানে দেখা যাবে'
                  : 'Enter an amount to preview each person’s share'}
              </p>
            )}
          </div>
          <button
            className="primary-button full-button"
            type="submit"
            disabled={busy || (isEditing && !editingExpense)}
          >
            {busy
              ? language === 'bn'
                ? 'সংরক্ষণ হচ্ছে…'
                : 'Saving…'
              : isEditing
                ? language === 'bn'
                  ? 'পরিবর্তন সংরক্ষণ'
                  : 'Save changes'
                : t(language, 'saveExpense')}
          </button>
          {editingExpense && !confirmDelete && (
            <button
              className="expense-delete-button"
              type="button"
              onClick={() => setConfirmDelete(true)}
              disabled={busy}
            >
              {language === 'bn' ? 'খরচ মুছুন' : 'Delete expense'}
            </button>
          )}
          {editingExpense && confirmDelete && (
            <div className="expense-delete-confirm" role="alert">
              <strong>
                {language === 'bn' ? 'এই খরচটি স্থায়ীভাবে মুছবেন?' : 'Delete this expense?'}
              </strong>
              <span>
                {language === 'bn'
                  ? 'এটি গ্রুপের ব্যালেন্স পরিবর্তন করবে।'
                  : 'This will update the group balances.'}
              </span>
              <div>
                <button
                  className="secondary-button"
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  disabled={busy}
                >
                  {language === 'bn' ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  className="danger-button"
                  type="button"
                  onClick={() => void deleteExpense()}
                  disabled={busy}
                >
                  {busy
                    ? language === 'bn'
                      ? 'মুছছে…'
                      : 'Deleting…'
                    : language === 'bn'
                      ? 'মুছে ফেলুন'
                      : 'Confirm delete'}
                </button>
              </div>
            </div>
          )}
        </form>
      </motion.div>
    </div>
  )
}

export function ExpenseSummarySheet() {
  const expenses = useAppStore((state) => state.expenses)
  const statementMonth = useAppStore((state) => state.statementMonth)
  const language = useAppStore((state) => state.language)
  const setSheet = useAppStore((state) => state.setSheet)
  const close = () => setSheet(null)
  const summary = summarizeMonth(expenses, statementMonth)
  const {
    monthExpenses,
    total,
    largestExpense: largest,
    categories,
    selectedDate: monthDate,
  } = summary
  const monthLabel = new Intl.DateTimeFormat(language === 'bn' ? 'bn-BD' : 'en-BD', {
    month: 'long',
    year: 'numeric',
  }).format(monthDate)
  const currency = (amount: number) => formatCurrency(amount, language)

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <motion.div
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="sheet expense-summary-sheet"
      >
        <div className="drag" />
        <div className="sheet-header">
          <div>
            <p className="eyebrow">{monthLabel}</p>
            <h2>{language === 'bn' ? 'মাসিক খরচের সারাংশ' : 'Expense summary'}</h2>
          </div>
          <button
            className="icon-button"
            onClick={close}
            aria-label={language === 'bn' ? 'বন্ধ' : 'Close'}
          >
            <X size={19} />
          </button>
        </div>
        <div className="expense-summary-hero">
          <span>{language === 'bn' ? 'মোট খরচ' : 'Total expenses'}</span>
          <strong>{currency(total)}</strong>
          <div>
            <span>
              {monthExpenses.length} {language === 'bn' ? 'টি লেনদেন' : 'transactions'}
            </span>
            <span>
              {language === 'bn' ? 'গড়' : 'Average'}{' '}
              {currency(roundedAverage(total, Math.max(monthExpenses.length, 1)))}
            </span>
          </div>
        </div>
        {largest && (
          <div className="expense-summary-largest">
            <span className="largest-expense-icon">
              <CategoryIcon category={largest.category} />
            </span>
            <div>
              <span>{language === 'bn' ? 'সর্বোচ্চ খরচ' : 'Largest expense'}</span>
              <strong>{translateContent(language, largest.title)}</strong>
            </div>
            <strong>{currency(largest.amount)}</strong>
          </div>
        )}
        <div className="section-head">
          <h2>{language === 'bn' ? 'ক্যাটাগরি' : 'Categories'}</h2>
        </div>
        <div className="expense-summary-categories">
          {categories
            .filter((item) => item.amount > 0)
            .map((item) => {
              const percent = total ? percentageOf(item.amount, total) : 0
              return (
                <div className="expense-summary-category" key={item.category}>
                  <span className="category-icon">
                    <CategoryIcon category={item.category} />
                  </span>
                  <div>
                    <div className="category-meta">
                      <span>{categoryLabel(language, item.category)}</span>
                      <strong>
                        {currency(item.amount)} · {percent}%
                      </strong>
                    </div>
                    <div className="category-track">
                      <span
                        role="progressbar"
                        aria-label={`${categoryLabel(language, item.category)}: ${percent}%`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={percent}
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                </div>
              )
            })}
        </div>
        {monthExpenses.length === 0 && (
          <div className="empty">
            {language === 'bn' ? 'এই মাসে কোনো খরচ নেই' : 'No expenses in this month'}
          </div>
        )}
      </motion.div>
    </div>
  )
}
