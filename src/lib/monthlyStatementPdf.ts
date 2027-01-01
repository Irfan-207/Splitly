import bengaliFontUrl from '../assets/fonts/NotoSansBengali-Regular.ttf?url'
import type { Person } from '../types'
import {
  formatCurrency,
  formatDate,
  formatTenthsPercent,
  categoryLabel,
  translateContent,
} from '../utils/format'
import { summarizeMonth } from '../utils/financial'
import { toEnglishPdfText } from './pdfText'

type MonthlySummary = ReturnType<typeof summarizeMonth>

async function loadUnicodeFont() {
  const response = await fetch(bengaliFontUrl)
  if (!response.ok) throw new Error('Unable to load the Unicode font for the PDF')
  const bytes = new Uint8Array(await response.arrayBuffer())
  let binary = ''
  const batchSize = 0x8000
  for (let offset = 0; offset < bytes.length; offset += batchSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + batchSize))
  }
  return btoa(binary)
}

export async function createMonthlyStatementPdf(
  summary: MonthlySummary,
  profiles: Person[],
): Promise<Blob> {
  const [{ jsPDF }, fontBase64] = await Promise.all([import('jspdf'), loadUnicodeFont()])
  const pdf = new jsPDF()
  pdf.addFileToVFS('NotoSansBengali-Regular.ttf', fontBase64)
  pdf.addFont('NotoSansBengali-Regular.ttf', 'NotoSansBengali', 'normal')
  pdf.setFont('NotoSansBengali', 'normal')

  const monthLabel = new Intl.DateTimeFormat('en-BD', { month: 'long', year: 'numeric' }).format(
    summary.selectedDate,
  )
  const currency = (amount: number) => formatCurrency(amount, 'en').replace('৳', 'BDT')
  const label = (value: string) => toEnglishPdfText(value)
  const payerName = (id: string) =>
    label(profiles.find((person) => person.id === id)?.name || 'Unknown')
  pdf.setFillColor(21, 150, 109)
  pdf.rect(0, 0, 210, 34, 'F')
  pdf.setTextColor(255, 255, 255)
  pdf.setFontSize(18)
  pdf.text('Splitly Monthly Statement', 14, 21)
  pdf.setTextColor(24, 33, 29)

  let y = 48
  const writeLine = (text: string, size = 10, lineHeight = 8) => {
    if (y > 278) {
      pdf.addPage()
      y = 20
    }
    pdf.setFontSize(size)
    pdf.text(text, 14, y)
    y += lineHeight
  }

  writeLine(monthLabel, 12, 16)
  writeLine(`Total expenses: ${currency(summary.total)}`, 14)
  writeLine(`Transactions: ${summary.monthExpenses.length}`)
  writeLine(`Average: ${currency(summary.average)}`)
  if (summary.comparisonTenthsPercent !== null) {
    writeLine(`Month-over-month: ${formatTenthsPercent(summary.comparisonTenthsPercent, 'en')}`)
  }
  writeLine(
    `Settlements: ${summary.monthSettlements.length} (${currency(summary.settlementTotal)})`,
  )
  if (summary.largestExpense) {
    writeLine(
      `Largest expense: ${label(translateContent('en', summary.largestExpense.title))} - ${currency(summary.largestExpense.amount)}`,
    )
  }
  if (summary.lowestExpense) {
    writeLine(
      `Lowest expense: ${label(translateContent('en', summary.lowestExpense.title))} - ${currency(summary.lowestExpense.amount)}`,
    )
  }
  if (summary.busiestDay) {
    writeLine(
      `Highest-spend day: ${formatDate(summary.busiestDay[0], 'en')} - ${currency(summary.busiestDay[1])}`,
    )
  }

  y += 6
  writeLine('Category breakdown', 13, 12)
  summary.categories
    .filter((item) => item.amount > 0)
    .forEach((item) => {
      writeLine(`${label(categoryLabel('en', item.category))}: ${currency(item.amount)}`)
    })

  y += 4
  writeLine('Paid by', 13, 12)
  Object.entries(summary.payerTotals)
    .sort((first, second) => second[1] - first[1])
    .forEach(([personId, amount]) => writeLine(`${payerName(personId)}: ${currency(amount)}`))

  y += 4
  writeLine('Expense details', 13, 12)
  summary.monthExpenses.forEach((expense) => {
    writeLine(`${label(translateContent('en', expense.title))} - ${currency(expense.amount)}`)
  })

  return pdf.output('blob')
}
