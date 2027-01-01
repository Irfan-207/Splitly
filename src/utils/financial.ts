import type { Expense, ExpenseShare, Paisa, Settlement } from '../types'

const MAX_SAFE_PAISA = BigInt(Number.MAX_SAFE_INTEGER)
const PERCENT_SCALE = 10_000n

function assertNonNegativePaisa(amount: number, label: string): asserts amount is Paisa {
  if (!Number.isSafeInteger(amount) || amount < 0) {
    throw new RangeError(`${label} must be a non-negative integer number of paisa`)
  }
}

function assertPositivePaisa(amount: number, label: string): asserts amount is Paisa {
  assertNonNegativePaisa(amount, label)
  if (amount === 0) throw new RangeError(`${label} must be greater than zero`)
}

function assertParticipants(participantIds: string[]): void {
  if (participantIds.length === 0) throw new RangeError('At least one participant is required')
  if (
    participantIds.some((id) => !id.trim()) ||
    new Set(participantIds).size !== participantIds.length
  ) {
    throw new RangeError('Participants must have unique, non-empty IDs')
  }
}

function toSafePaisa(amount: bigint, label: string): Paisa {
  if (amount < 0n || amount > MAX_SAFE_PAISA)
    throw new RangeError(`${label} exceeds the safe paisa range`)
  return Number(amount)
}

function roundedDivide(numerator: bigint, denominator: bigint): bigint {
  const negative = numerator < 0n
  const absolute = negative ? -numerator : numerator
  const quotient = absolute / denominator
  const remainder = absolute % denominator
  const rounded = remainder * 2n >= denominator ? quotient + 1n : quotient
  return negative ? -rounded : rounded
}

export function parseMoneyToPaisa(value: string): Paisa | null {
  const match = /^(\d*)(?:\.(\d{0,2}))?$/.exec(value.trim())
  if (!match || (!match[1] && !match[2])) return null
  const whole = BigInt(match[1] || '0')
  const fraction = BigInt((match[2] || '').padEnd(2, '0') || '0')
  const amount = whole * 100n + fraction
  if (amount > MAX_SAFE_PAISA) return null
  return Number(amount)
}

export function splitEqually(totalPaisa: Paisa, participantIds: string[]): ExpenseShare[] {
  assertPositivePaisa(totalPaisa, 'Expense amount')
  assertParticipants(participantIds)
  const total = BigInt(totalPaisa)
  const count = BigInt(participantIds.length)
  const base = total / count
  const remainder = Number(total % count)
  return participantIds.map((personId, index) => ({
    personId,
    amount: toSafePaisa(base + (index < remainder ? 1n : 0n), 'Participant share'),
  }))
}

export function splitExactly(
  totalPaisa: Paisa,
  participantIds: string[],
  sharesByPerson: Record<string, Paisa>,
): ExpenseShare[] {
  assertPositivePaisa(totalPaisa, 'Expense amount')
  assertParticipants(participantIds)
  if (Object.keys(sharesByPerson).length !== participantIds.length) {
    throw new RangeError('An exact share is required for every selected participant')
  }
  const shares = participantIds.map((personId) => {
    const amount = sharesByPerson[personId]
    if (amount === undefined)
      throw new RangeError(`Missing exact share for participant "${personId}"`)
    assertNonNegativePaisa(amount, `Share for "${personId}"`)
    return { personId, amount }
  })
  if (Object.keys(sharesByPerson).some((personId) => !participantIds.includes(personId))) {
    throw new RangeError('Exact shares include an unselected participant')
  }
  const sum = shares.reduce((total, share) => total + BigInt(share.amount), 0n)
  if (sum !== BigInt(totalPaisa))
    throw new RangeError('Exact shares must add up to the expense amount')
  return shares
}

function parsePercentageBasisPoints(value: string, personId: string): bigint {
  const match = /^(?:\d+)(?:\.(\d{0,2}))?$/.exec(value.trim())
  if (!match)
    throw new RangeError(
      `Percentage for "${personId}" must be between 0 and 100 with at most 2 decimals`,
    )
  const [wholeText, fractionText = ''] = value.trim().split('.')
  const whole = BigInt(wholeText)
  const fraction = BigInt(fractionText.padEnd(2, '0') || '0')
  const basisPoints = whole * 100n + fraction
  if (basisPoints > PERCENT_SCALE)
    throw new RangeError(`Percentage for "${personId}" cannot exceed 100`)
  return basisPoints
}

export function splitByPercentages(
  totalPaisa: Paisa,
  participantIds: string[],
  percentagesByPerson: Record<string, string>,
): ExpenseShare[] {
  assertPositivePaisa(totalPaisa, 'Expense amount')
  assertParticipants(participantIds)
  if (
    Object.keys(percentagesByPerson).length !== participantIds.length ||
    Object.keys(percentagesByPerson).some((personId) => !participantIds.includes(personId))
  ) {
    throw new RangeError('A percentage is required for each selected participant only')
  }

  const percentages = participantIds.map((personId) =>
    parsePercentageBasisPoints(percentagesByPerson[personId], personId),
  )
  const percentageTotal = percentages.reduce((sum, percentage) => sum + percentage, 0n)
  if (percentageTotal !== PERCENT_SCALE)
    throw new RangeError('Percentages must add up to exactly 100')

  const total = BigInt(totalPaisa)
  const shares = percentages.map((percentage, index) => ({
    personId: participantIds[index],
    amount: (total * percentage) / PERCENT_SCALE,
    remainder: (total * percentage) % PERCENT_SCALE,
  }))
  let paisaLeft = total - shares.reduce((sum, share) => sum + share.amount, 0n)
  const remainderOrder = shares
    .map((share, index) => ({ index, remainder: share.remainder }))
    .sort((first, second) =>
      first.remainder === second.remainder
        ? first.index - second.index
        : first.remainder > second.remainder
          ? -1
          : 1,
    )

  for (let index = 0; paisaLeft > 0n; index++, paisaLeft--) {
    shares[remainderOrder[index].index].amount++
  }

  return shares.map((share) => ({
    personId: share.personId,
    amount: toSafePaisa(share.amount, 'Participant share'),
  }))
}

export function localDate(date: Date = new Date()): string {
  return `${monthKey(date)}-${String(date.getDate()).padStart(2, '0')}`
}

export function totalExpenses(items: readonly { amount: Paisa }[]): Paisa {
  return toSafePaisa(
    items.reduce((total, item) => {
      assertNonNegativePaisa(item.amount, 'Recorded amount')
      return total + BigInt(item.amount)
    }, 0n),
    'Total',
  )
}

export function roundedAverage(totalPaisa: Paisa, count: number): Paisa {
  assertNonNegativePaisa(totalPaisa, 'Total')
  if (!Number.isSafeInteger(count) || count < 1)
    throw new RangeError('Count must be a positive integer')
  return toSafePaisa(roundedDivide(BigInt(totalPaisa), BigInt(count)), 'Average')
}

export function percentageOf(partPaisa: Paisa, totalPaisa: Paisa): number {
  assertNonNegativePaisa(partPaisa, 'Part')
  assertPositivePaisa(totalPaisa, 'Total')
  if (partPaisa > totalPaisa) throw new RangeError('Part must not exceed total')
  return Number(roundedDivide(BigInt(partPaisa) * 100n, BigInt(totalPaisa)))
}

export function compareTotalsTenthsPercent(
  currentPaisa: Paisa,
  previousPaisa: Paisa,
): bigint | null {
  assertNonNegativePaisa(currentPaisa, 'Current total')
  assertNonNegativePaisa(previousPaisa, 'Previous total')
  if (previousPaisa === 0) return null
  return roundedDivide(
    (BigInt(currentPaisa) - BigInt(previousPaisa)) * 1_000n,
    BigInt(previousPaisa),
  )
}

export function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function summarizeMonth(expenses: Expense[], month: string, settlements: Settlement[] = []) {
  const monthExpenses = expenses.filter((expense) => expense.date.slice(0, 7) === month)
  const [year, monthNumber] = month.split('-').map(Number)
  const selectedDate = new Date(year, monthNumber - 1, 1)
  const previousMonth = monthKey(new Date(year, monthNumber - 2, 1))
  const previousExpenses = expenses.filter((expense) => expense.date.slice(0, 7) === previousMonth)
  const total = totalExpenses(monthExpenses)
  const previousTotal = totalExpenses(previousExpenses)
  const daysInMonth = new Date(year, monthNumber, 0).getDate()
  const dailyTotals = new Map<string, number>()
  monthExpenses.forEach((expense) =>
    dailyTotals.set(expense.date, (dailyTotals.get(expense.date) || 0) + expense.amount),
  )
  const categories = [...new Set(monthExpenses.map((expense) => expense.category))]
    .map((category) => ({
      category,
      amount: totalExpenses(monthExpenses.filter((expense) => expense.category === category)),
    }))
    .sort((first, second) => second.amount - first.amount)
  const monthSettlements = settlements.filter(
    (settlement) =>
      typeof settlement.groupId === 'string' &&
      settlement.groupId.length > 0 &&
      settlement.status === 'confirmed' &&
      settlement.date.slice(0, 7) === month,
  )
  const payerTotals = monthExpenses.reduce<Record<string, number>>((result, expense) => {
    result[expense.paidBy] = (result[expense.paidBy] || 0) + expense.amount
    return result
  }, {})

  return {
    monthExpenses,
    previousExpenses,
    total,
    previousTotal,
    average: roundedAverage(total, Math.max(monthExpenses.length, 1)),
    comparisonTenthsPercent: compareTotalsTenthsPercent(total, previousTotal),
    selectedDate,
    daysInMonth,
    categories,
    monthSettlements,
    settlementTotal: totalExpenses(monthSettlements),
    payerTotals,
    largestExpense: monthExpenses.slice().sort((first, second) => second.amount - first.amount)[0],
    lowestExpense: monthExpenses.slice().sort((first, second) => first.amount - second.amount)[0],
    dailyTotals,
    chart: Array.from({ length: daysInMonth }, (_, index) => {
      const day = index + 1
      return { day, amount: dailyTotals.get(`${month}-${String(day).padStart(2, '0')}`) || 0 }
    }),
    busiestDay: [...dailyTotals.entries()].sort((first, second) => second[1] - first[1])[0],
  }
}
