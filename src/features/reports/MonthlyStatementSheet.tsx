import { jsPDF } from 'jspdf'
import { motion } from 'framer-motion'
import { Download, Share2, X } from 'lucide-react'
import { t } from '../../i18n'
import { useAppStore } from '../../store/appStore'
import { roundedAverage, summarizeMonth } from '../../utils/financial'
import { categoryLabel, formatCurrency, formatDate, formatTenthsPercent, translateContent } from '../../utils/format'

export default function MonthlyStatementSheet() {
  const expenses = useAppStore(state => state.expenses)
  const settlements = useAppStore(state => state.settlements)
  const statementMonth = useAppStore(state => state.statementMonth)
  const language = useAppStore(state => state.language)
  const profiles = useAppStore(state => state.profiles)
  const setSheet = useAppStore(state => state.setSheet)
  const notify = useAppStore(state => state.notify)
  const close = () => setSheet(null)
  const summary = summarizeMonth(expenses, statementMonth, settlements)
  const { monthExpenses, total, comparisonTenthsPercent, largestExpense, lowestExpense, busiestDay, categories, monthSettlements, settlementTotal, payerTotals } = summary
  const monthChange = total === summary.previousTotal
    ? 'same'
    : total < summary.previousTotal ? 'down' : 'up'
  const monthLabel = new Intl.DateTimeFormat(language === 'bn' ? 'bn-BD' : 'en-BD', { month: 'long', year: 'numeric' }).format(summary.selectedDate)
  const currency = (amount: number) => formatCurrency(amount, language)
  const payerName = (id: string) => profiles.find(person => person.id === id)?.name || 'Unknown'

  const downloadPdf = () => {
    const pdf = new jsPDF()
    pdf.setFillColor(21, 150, 109)
    pdf.rect(0, 0, 210, 34, 'F')
    pdf.setTextColor(255, 255, 255)
    pdf.setFontSize(18)
    pdf.text('Splitly Monthly Statement', 14, 21)
    pdf.setTextColor(24, 33, 29)
    pdf.setFontSize(12)
    pdf.text(monthLabel, 14, 48)
    pdf.setFontSize(14)
    pdf.text(`Total expenses: ${currency(total)}`, 14, 64)
    pdf.setFontSize(11)
    pdf.text(`Transactions: ${monthExpenses.length}`, 14, 74)
    pdf.text(`Average: ${currency(roundedAverage(total, Math.max(monthExpenses.length, 1)))}`, 14, 84)
    if (comparisonTenthsPercent !== null) pdf.text(`Month-over-month: ${comparisonTenthsPercent > 0n ? '+' : ''}${formatTenthsPercent(comparisonTenthsPercent, language)}`, 14, 92)
    pdf.text(`Settlements: ${monthSettlements.length} (${currency(settlementTotal)})`, 14, 100)
    if (largestExpense) pdf.text(`Largest expense: ${largestExpense.title} - ${currency(largestExpense.amount)}`, 14, 108)
    if (lowestExpense) pdf.text(`Lowest expense: ${lowestExpense.title} - ${currency(lowestExpense.amount)}`, 14, 116)
    if (busiestDay) pdf.text(`Highest-spend day: ${formatDate(busiestDay[0], language)} - ${currency(busiestDay[1])}`, 14, 124)

    pdf.setFontSize(13)
    pdf.text('Category breakdown', 14, 138)
    let y = 150
    categories.filter(item => item.amount > 0).forEach(item => {
      pdf.setFontSize(10)
      pdf.text(`${categoryLabel(language, item.category)}: ${currency(item.amount)}`, 14, y)
      y += 8
    })

    y += 4
    pdf.setFontSize(13)
    pdf.text('Paid by', 14, y)
    y += 10
    pdf.setFontSize(10)
    Object.entries(payerTotals).sort((first, second) => second[1] - first[1]).forEach(([personId, amount]) => {
      pdf.text(`${payerName(personId)}: ${currency(amount)}`, 14, y)
      y += 8
    })

    y += 8
    pdf.setFontSize(13)
    pdf.text('Expense details', 14, y)
    y += 10
    pdf.setFontSize(9)
    monthExpenses.forEach(expense => {
      if (y > 278) {
        pdf.addPage()
        y = 20
      }
      pdf.text(`${expense.title} - ${currency(expense.amount)}`, 14, y)
      y += 7
    })
    const url = URL.createObjectURL(pdf.output('blob'))
    const link = document.createElement('a')
    link.href = url
    link.download = `Splitly-${statementMonth}-statement.pdf`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const shareStatement = async () => {
    const text = `${monthLabel} - Splitly: ${currency(total)} across ${monthExpenses.length} expenses`
    try {
      if (navigator.share) await navigator.share({ title: 'Monthly financial statement', text, url: window.location.href })
      else {
        await navigator.clipboard.writeText(`${text} ${window.location.href}`)
        notify(language === 'bn' ? 'শেয়ার করার জন্য লিংক কপি হয়েছে' : 'Statement link copied')
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      notify(language === 'bn' ? 'শেয়ার করা যায়নি' : 'Could not share the statement')
    }
  }

  return <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) close() }}>
    <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="sheet statement-sheet">
      <div className="drag" />
      <div className="sheet-header"><div><p className="eyebrow">{language === 'bn' ? 'মাসিক আর্থিক বিবরণী' : 'Monthly financial statement'}</p><h2>{monthLabel}</h2></div><button className="icon-button" onClick={close} aria-label={language === 'bn' ? 'বন্ধ' : 'Close'}><X size={19} /></button></div>
      <div className="statement-summary"><div><span>{language === 'bn' ? 'মোট খরচ' : 'Total expenses'}</span><strong>{currency(total)}</strong></div><div><span>{language === 'bn' ? 'লেনদেন' : 'Transactions'}</span><strong>{monthExpenses.length}</strong></div><div><span>{language === 'bn' ? 'গড়' : 'Average'}</span><strong>{currency(summary.average)}</strong></div></div>
      {comparisonTenthsPercent !== null ? <div className={'statement-comparison ' + monthChange}>{monthChange === 'down' ? '↓' : monthChange === 'up' ? '↑' : ''} {formatTenthsPercent(comparisonTenthsPercent < 0n ? -comparisonTenthsPercent : comparisonTenthsPercent, language)} {monthChange === 'same' ? t(language, 'noChangeFromLastMonth') : language === 'bn' ? 'গত মাসের তুলনায়' : 'vs previous month'}</div> : <div className="statement-comparison">{language === 'bn' ? 'গত মাসের ডেটা নেই' : 'No previous month comparison available'}</div>}
      <div className="statement-insights">
        <div><span>{language === 'bn' ? 'সর্বোচ্চ' : 'Largest'}</span><strong>{largestExpense ? translateContent(language, largestExpense.title) : '-'}</strong><small>{largestExpense ? currency(largestExpense.amount) : '-'}</small></div>
        <div><span>{language === 'bn' ? 'সর্বনিম্ন' : 'Lowest'}</span><strong>{lowestExpense ? translateContent(language, lowestExpense.title) : '-'}</strong><small>{lowestExpense ? currency(lowestExpense.amount) : '-'}</small></div>
        <div><span>{language === 'bn' ? 'সবচেয়ে ব্যয়বহুল দিন' : 'Highest-spend day'}</span><strong>{busiestDay ? formatDate(busiestDay[0], language) : '-'}</strong><small>{busiestDay ? currency(busiestDay[1]) : '-'}</small></div>
        <div><span>{language === 'bn' ? 'হিসাব মীমাংসিত' : 'Settlements'}</span><strong>{monthSettlements.length} {language === 'bn' ? 'টি' : 'payments'}</strong><small>{currency(settlementTotal)}</small></div>
      </div>
      {Object.keys(payerTotals).length > 0 && <>
        <div className="section-head"><h2>{language === 'bn' ? 'যিনি খরচ করেছেন' : 'Paid by'}</h2></div>
        <div className="statement-payers">{Object.entries(payerTotals).sort((first, second) => second[1] - first[1]).map(([personId, amount]) => <div key={personId}><span>{payerName(personId)}</span><strong>{currency(amount)}</strong></div>)}</div>
      </>}
      <div className="section-head"><h2>{language === 'bn' ? 'ক্যাটাগরি অনুসারে' : 'By category'}</h2></div>
      <div className="statement-categories">{categories.filter(item => item.amount > 0).map(item => <div key={item.category}><span>{categoryLabel(language, item.category)}</span><strong>{currency(item.amount)}</strong></div>)}{categories.every(item => item.amount === 0) && <div className="empty">{language === 'bn' ? 'কোনো খরচ নেই' : 'No expenses for this month'}</div>}</div>
      <div className="statement-actions"><button className="secondary-button" type="button" onClick={() => void shareStatement()}><Share2 size={18} />{language === 'bn' ? 'শেয়ার' : 'Share'}</button><button className="primary-button" type="button" onClick={downloadPdf}><Download size={18} />{language === 'bn' ? 'PDF ডাউনলোড' : 'Download PDF'}</button></div>
    </motion.div>
  </div>
}
