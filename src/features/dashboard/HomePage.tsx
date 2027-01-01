import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { useToday } from '../../hooks/useToday'
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Plus,
  UserRound,
  Users,
  WalletCards,
} from 'lucide-react'
import { t } from '../../i18n'
import { useAppStore } from '../../store/appStore'
import { calculateBalances } from '../../lib/balances'
import { monthKey, percentageOf, summarizeMonth } from '../../utils/financial'
import {
  banglaMonths,
  banglaWeekdays,
  categoryLabel,
  formatCurrency,
  formatDate,
  formatTenthsPercent,
  toBanglaNumber,
  translateContent,
} from '../../utils/format'
import { CategoryIcon } from '../../components/common/CategoryIcon'

const SpendingChart = lazy(() => import('../../components/charts/SpendingChart'))

export default function HomePage() {
  const expenses = useAppStore((state) => state.expenses)
  const groups = useAppStore((state) => state.groups)
  const settlements = useAppStore((state) => state.settlements)
  const profiles = useAppStore((state) => state.profiles)
  const currentUser = useAppStore((state) => state.currentUser)
  const language = useAppStore((state) => state.language)
  const dark = useAppStore((state) => state.dark)
  const setSheet = useAppStore((state) => state.setSheet)
  const setStatementMonth = useAppStore((state) => state.setStatementMonth)
  const [monthOffset, setMonthOffset] = useState(0)
  const now = useToday()
  const balances = useMemo(() => calculateBalances(expenses, settlements), [expenses, settlements])
  const me = balances.get(currentUser?.id || '') || 0
  const owed = Math.max(me, 0)
  const owe = Math.max(-me, 0)
  const displayName =
    profiles.find((profile) => profile.id === currentUser?.id)?.name || currentUser?.name
  const selectedMonth = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1)
  const selectedKey = monthKey(selectedMonth)

  useEffect(() => {
    setStatementMonth(selectedKey)
  }, [selectedKey, setStatementMonth])

  const summary = summarizeMonth(expenses, selectedKey)
  const {
    total: monthlyTotal,
    average: averageSpending,
    comparisonTenthsPercent,
    daysInMonth,
    chart,
    categories,
    largestExpense,
  } = summary
  const monthChange =
    monthlyTotal === summary.previousTotal
      ? 'same'
      : monthlyTotal < summary.previousTotal
        ? 'down'
        : 'up'
  const dateLabel =
    language === 'bn'
      ? `${banglaWeekdays[now.getDay()]}, ${toBanglaNumber(now.getDate())} ${banglaMonths[now.getMonth()]}`
      : new Intl.DateTimeFormat('en-BD', { weekday: 'long', day: 'numeric', month: 'long' }).format(
          now,
        )
  const currency = (amount: number) => formatCurrency(amount, language)
  const monthLabel =
    language === 'bn'
      ? `${banglaMonths[selectedMonth.getMonth()]} ${toBanglaNumber(selectedMonth.getFullYear())}`
      : new Intl.DateTimeFormat('en-BD', { month: 'short', year: 'numeric' }).format(selectedMonth)

  return (
    <div className="page">
      <p className="eyebrow">{dateLabel}</p>
      <h1 className="page-title">
        {t(language, 'goodMorning')}
        {displayName ? `, ${displayName}` : ''}
      </h1>
      <div className="dashboard-grid">
        <div>
          <div className="balance-card">
            <div className="balance-art" aria-hidden="true">
              <span className="balance-orb balance-orb-one" />
              <span className="balance-orb balance-orb-two" />
              <WalletCards className="balance-illustration" size={72} />
            </div>
            <div className="label">{t(language, 'netBalance')}</div>
            <div className="net">{currency(me)}</div>
            <div className="balance-row">
              <div>
                <span className="label">{t(language, 'owed')}</span>
                <strong className="positive">{currency(owed)}</strong>
              </div>
              <div>
                <span className="label">{t(language, 'owe')}</span>
                <strong className="negative">{currency(owe)}</strong>
              </div>
            </div>
          </div>
          <div className="budget-summary-card card">
            <div>
              <span>{t(language, 'totalSpending')}</span>
              <strong>{currency(monthlyTotal)}</strong>
            </div>
            <div>
              <span>{t(language, 'largestExpense')}</span>
              <strong>{largestExpense ? currency(largestExpense.amount) : '-'}</strong>
            </div>
            <div>
              <span>{t(language, 'averageExpense')}</span>
              <strong>{currency(averageSpending)}</strong>
            </div>
          </div>
          <div className="section-head">
            <h2>{t(language, 'quickActions')}</h2>
          </div>
          <div className="quick-grid">
            <button className="quick-action" onClick={() => setSheet('expense')}>
              <span className="quick-icon">
                <Plus size={20} />
              </span>
              {t(language, 'addExpense')}
            </button>
            <button className="quick-action" onClick={() => setSheet('group')}>
              <span className="quick-icon">
                <Users size={20} />
              </span>
              {t(language, 'createGroup')}
            </button>
            <button className="quick-action" onClick={() => setSheet('settle')}>
              <span className="quick-icon">
                <WalletCards size={20} />
              </span>
              {t(language, 'settleUp')}
            </button>
            <button className="quick-action" onClick={() => setSheet('friends')}>
              <span className="quick-icon">
                <UserRound size={20} />
              </span>
              {t(language, 'addFriend')}
            </button>
          </div>
          <div className="section-head">
            <h2>{t(language, 'recentActivity')}</h2>
            <button className="section-link" onClick={() => setSheet('activity')}>
              {t(language, 'seeAll')}
            </button>
          </div>
          <div className="card list-card">
            {expenses
              .slice()
              .sort((first, second) => second.date.localeCompare(first.date))
              .slice(0, 4)
              .map((expense) => (
                <button className="list-row" key={expense.id} onClick={() => setSheet('activity')}>
                  <span className="icon-box">
                    <CategoryIcon category={expense.category} />
                  </span>
                  <span className="row-main">
                    <strong>{translateContent(language, expense.title)}</strong>
                    <span>
                      {translateContent(
                        language,
                        groups.find((group) => group.id === expense.groupId)?.name || '',
                      )}{' '}
                      · {formatDate(expense.date, language)}
                    </span>
                  </span>
                  <span className="row-amount">
                    {currency(expense.amount)}
                    <span className={expense.paidBy === currentUser?.id ? 'positive' : 'negative'}>
                      {expense.paidBy === currentUser?.id
                        ? t(language, 'youPaid')
                        : t(language, 'youBorrowed')}
                    </span>
                  </span>
                </button>
              ))}
            {expenses.length === 0 && (
              <div className="empty">
                {language === 'bn'
                  ? 'এখনও কোনো খরচ নেই। শুরু করতে একটি খরচ যোগ করুন।'
                  : 'No expenses yet. Add one to get started.'}
              </div>
            )}
          </div>
        </div>
        <div>
          <section className="card spending-card" aria-labelledby="monthly-spending-title">
            <div className="spending-card-header">
              <h2 id="monthly-spending-title">{t(language, 'monthlySpending')}</h2>
              <div className="month-selector" role="group" aria-label={t(language, 'selectMonth')}>
                <button
                  type="button"
                  onClick={() => setMonthOffset((value) => value - 1)}
                  aria-label={t(language, 'previousMonth')}
                >
                  <ChevronLeft size={16} />
                </button>
                <span aria-live="polite" aria-atomic="true">
                  {monthLabel}
                </span>
                <button
                  type="button"
                  onClick={() => setMonthOffset((value) => Math.min(value + 1, 0))}
                  disabled={monthOffset >= 0}
                  aria-label={t(language, 'nextMonth')}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
            <div className="spending-summary">
              <div className="spending-stat-primary">
                <span>{t(language, 'totalSpent')}</span>
                <strong>{currency(monthlyTotal)}</strong>
              </div>
              <div className="spending-stat-secondary">
                <span>{t(language, 'averageSpending')}</span>
                <strong>{currency(averageSpending)}</strong>
              </div>
            </div>
            {comparisonTenthsPercent !== null ? (
              <div className={'month-comparison ' + monthChange}>
                {monthChange === 'down' ? (
                  <ArrowDownLeft size={14} />
                ) : monthChange === 'up' ? (
                  <ArrowUpRight size={14} />
                ) : null}
                <strong>{formatTenthsPercent(comparisonTenthsPercent, language)}</strong>
                <span>
                  {t(
                    language,
                    monthChange === 'same'
                      ? 'noChangeFromLastMonth'
                      : monthChange === 'down'
                        ? 'lessThanLastMonth'
                        : 'moreThanLastMonth',
                  )}
                </span>
              </div>
            ) : (
              <div className="month-comparison">
                <span>{t(language, 'noPreviousMonthData')}</span>
              </div>
            )}
            <p className="sr-only" aria-live="polite">
              {monthLabel}: {t(language, 'totalSpent')} {currency(monthlyTotal)},{' '}
              {t(language, 'averageSpending')} {currency(averageSpending)}.
            </p>
            <div className="spending-chart">
              <Suspense
                fallback={
                  <div className="chart-loading" role="status">
                    {t(language, 'loadingAccountData')}
                  </div>
                }
              >
                <SpendingChart
                  data={chart}
                  daysInMonth={daysInMonth}
                  dark={dark}
                  language={language}
                  selectedMonth={selectedMonth}
                />
              </Suspense>
            </div>
            {largestExpense && (
              <div className="largest-expense-highlight">
                <span className="largest-expense-icon">
                  <CategoryIcon category={largestExpense.category} />
                </span>
                <div>
                  <span>{language === 'bn' ? 'সর্বোচ্চ খরচ' : 'Largest expense'}</span>
                  <strong>{translateContent(language, largestExpense.title)}</strong>
                </div>
                <strong className="largest-expense-amount">
                  {currency(largestExpense.amount)}
                </strong>
              </div>
            )}
          </section>
          <div className="section-head budget-categories-heading">
            <h2>{t(language, 'budgetCategories')}</h2>
          </div>
          <div className="card budget-categories">
            {categories
              .filter((item) => item.amount > 0)
              .map((item, index) => {
                const share = percentageOf(item.amount, monthlyTotal)
                return (
                  <div className="category-row" key={item.category}>
                    <span className="category-icon">
                      <CategoryIcon category={item.category} />
                    </span>
                    <div className="category-content">
                      <div className="category-meta">
                        <span>{categoryLabel(language, item.category)}</span>
                        <strong>{currency(item.amount)}</strong>
                      </div>
                      <div className="category-track">
                        <span
                          role="progressbar"
                          aria-label={`${categoryLabel(language, item.category)}: ${share}%`}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={share}
                          style={{
                            width: `${Math.max(share, 1)}%`,
                            background:
                              index === 0 ? '#15966d' : index === 1 ? '#77b9a1' : '#b9d7ca',
                          }}
                        />
                      </div>
                    </div>
                  </div>
                )
              })}
            {categories.length === 0 && (
              <div className="empty">{t(language, 'noSelectedMonthExpenses')}</div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
