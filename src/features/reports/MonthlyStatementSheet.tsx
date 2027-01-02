import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { motion } from 'framer-motion'
import { Download, Share2, X } from 'lucide-react'
import { t } from '../../i18n'
import { useAppStore } from '../../store/appStore'
import { summarizeMonth } from '../../utils/financial'
import {
  categoryLabel,
  formatCurrency,
  formatDate,
  formatTenthsPercent,
  translateContent,
} from '../../utils/format'
import { createMonthlyStatementPdf } from '../../lib/monthlyStatementPdf'

export default function MonthlyStatementSheet() {
  const expenses = useAppStore((state) => state.expenses)
  const settlements = useAppStore((state) => state.settlements)
  const statementMonth = useAppStore((state) => state.statementMonth)
  const language = useAppStore((state) => state.language)
  const profiles = useAppStore((state) => state.profiles)
  const setSheet = useAppStore((state) => state.setSheet)
  const notify = useAppStore((state) => state.notify)
  const close = () => setSheet(null)
  const summary = summarizeMonth(expenses, statementMonth, settlements)
  const {
    monthExpenses,
    total,
    comparisonTenthsPercent,
    largestExpense,
    lowestExpense,
    busiestDay,
    categories,
    monthSettlements,
    settlementTotal,
    payerTotals,
  } = summary
  const monthChange =
    total === summary.previousTotal ? 'same' : total < summary.previousTotal ? 'down' : 'up'
  const monthLabel = new Intl.DateTimeFormat(language === 'bn' ? 'bn-BD' : 'en-BD', {
    month: 'long',
    year: 'numeric',
  }).format(summary.selectedDate)
  const currency = (amount: number) => formatCurrency(amount, language)
  const payerName = (id: string) => profiles.find((person) => person.id === id)?.name || 'Unknown'

  const downloadPdf = async () => {
    try {
      const blob = await createMonthlyStatementPdf(summary, profiles)
      const fileName = `Splitly-${statementMonth}-statement.pdf`
      if (Capacitor.isNativePlatform()) {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onerror = () => reject(reader.error || new Error('Unable to read the PDF'))
          reader.onload = () => {
            if (typeof reader.result !== 'string') {
              reject(new Error('Unable to encode the PDF'))
              return
            }
            const encoded = reader.result.split(',')[1]
            if (!encoded) {
              reject(new Error('Unable to encode the PDF'))
              return
            }
            resolve(encoded)
          }
          reader.readAsDataURL(blob)
        })
        const { uri } = await Filesystem.writeFile({
          path: fileName,
          data: base64,
          directory: Directory.Cache,
        })
        await Share.share({
          title: fileName,
          text: language === 'bn' ? 'Splitly মাসিক বিবরণী' : 'Splitly monthly statement',
          url: uri,
          dialogTitle: language === 'bn' ? 'বিবরণী শেয়ার করুন' : 'Share statement PDF',
        })
        return
      }

      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = fileName
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : language === 'bn'
            ? 'PDF তৈরি করা যায়নি'
            : 'Unable to create the PDF',
      )
    }
  }

  const shareStatement = async () => {
    const text = `${monthLabel} - Splitly: ${currency(total)} across ${monthExpenses.length} expenses`
    try {
      if (Capacitor.isNativePlatform()) {
        await Share.share({
          title: 'Monthly financial statement',
          text,
          dialogTitle: language === 'bn' ? 'বিবরণী শেয়ার করুন' : 'Share statement',
        })
      } else if (navigator.share)
        await navigator.share({
          title: 'Monthly financial statement',
          text,
          url: window.location.href,
        })
      else {
        await navigator.clipboard.writeText(`${text} ${window.location.href}`)
        notify(language === 'bn' ? 'শেয়ার করার জন্য লিংক কপি হয়েছে' : 'Statement link copied')
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      notify(language === 'bn' ? 'শেয়ার করা যায়নি' : 'Could not share the statement')
    }
  }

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
        className="sheet statement-sheet"
      >
        <div className="drag" />
        <div className="sheet-header">
          <div>
            <p className="eyebrow">
              {language === 'bn' ? 'মাসিক আর্থিক বিবরণী' : 'Monthly financial statement'}
            </p>
            <h2>{monthLabel}</h2>
          </div>
          <button
            className="icon-button"
            onClick={close}
            aria-label={language === 'bn' ? 'বন্ধ' : 'Close'}
          >
            <X size={19} />
          </button>
        </div>
        <div className="statement-summary">
          <div>
            <span>{language === 'bn' ? 'মোট খরচ' : 'Total expenses'}</span>
            <strong>{currency(total)}</strong>
          </div>
          <div>
            <span>{language === 'bn' ? 'লেনদেন' : 'Transactions'}</span>
            <strong>{monthExpenses.length}</strong>
          </div>
          <div>
            <span>{language === 'bn' ? 'গড়' : 'Average'}</span>
            <strong>{currency(summary.average)}</strong>
          </div>
        </div>
        {comparisonTenthsPercent !== null ? (
          <div className={'statement-comparison ' + monthChange}>
            {monthChange === 'down' ? '↓' : monthChange === 'up' ? '↑' : ''}{' '}
            {formatTenthsPercent(
              comparisonTenthsPercent < 0n ? -comparisonTenthsPercent : comparisonTenthsPercent,
              language,
            )}{' '}
            {monthChange === 'same'
              ? t(language, 'noChangeFromLastMonth')
              : language === 'bn'
                ? 'গত মাসের তুলনায়'
                : 'vs previous month'}
          </div>
        ) : (
          <div className="statement-comparison">
            {language === 'bn' ? 'গত মাসের ডেটা নেই' : 'No previous month comparison available'}
          </div>
        )}
        <div className="statement-insights">
          <div>
            <span>{language === 'bn' ? 'সর্বোচ্চ' : 'Largest'}</span>
            <strong>
              {largestExpense ? translateContent(language, largestExpense.title) : '-'}
            </strong>
            <small>{largestExpense ? currency(largestExpense.amount) : '-'}</small>
          </div>
          <div>
            <span>{language === 'bn' ? 'সর্বনিম্ন' : 'Lowest'}</span>
            <strong>{lowestExpense ? translateContent(language, lowestExpense.title) : '-'}</strong>
            <small>{lowestExpense ? currency(lowestExpense.amount) : '-'}</small>
          </div>
          <div>
            <span>{language === 'bn' ? 'সবচেয়ে ব্যয়বহুল দিন' : 'Highest-spend day'}</span>
            <strong>{busiestDay ? formatDate(busiestDay[0], language) : '-'}</strong>
            <small>{busiestDay ? currency(busiestDay[1]) : '-'}</small>
          </div>
          <div>
            <span>{language === 'bn' ? 'হিসাব মীমাংসিত' : 'Settlements'}</span>
            <strong>
              {monthSettlements.length} {language === 'bn' ? 'টি' : 'payments'}
            </strong>
            <small>{currency(settlementTotal)}</small>
          </div>
        </div>
        {Object.keys(payerTotals).length > 0 && (
          <>
            <div className="section-head">
              <h2>{language === 'bn' ? 'যিনি খরচ করেছেন' : 'Paid by'}</h2>
            </div>
            <div className="statement-payers">
              {Object.entries(payerTotals)
                .sort((first, second) => second[1] - first[1])
                .map(([personId, amount]) => (
                  <div key={personId}>
                    <span>{payerName(personId)}</span>
                    <strong>{currency(amount)}</strong>
                  </div>
                ))}
            </div>
          </>
        )}
        <div className="section-head">
          <h2>{language === 'bn' ? 'ক্যাটাগরি অনুসারে' : 'By category'}</h2>
        </div>
        <div className="statement-categories">
          {categories
            .filter((item) => item.amount > 0)
            .map((item) => (
              <div key={item.category}>
                <span>{categoryLabel(language, item.category)}</span>
                <strong>{currency(item.amount)}</strong>
              </div>
            ))}
          {categories.every((item) => item.amount === 0) && (
            <div className="empty">
              {language === 'bn' ? 'কোনো খরচ নেই' : 'No expenses for this month'}
            </div>
          )}
        </div>
        <div className="statement-actions">
          <button className="secondary-button" type="button" onClick={() => void shareStatement()}>
            <Share2 size={18} />
            {language === 'bn' ? 'শেয়ার' : 'Share'}
          </button>
          <button className="primary-button" type="button" onClick={downloadPdf}>
            <Download size={18} />
            {language === 'bn' ? 'PDF ডাউনলোড' : 'Download PDF'}
          </button>
        </div>
      </motion.div>
    </div>
  )
}
