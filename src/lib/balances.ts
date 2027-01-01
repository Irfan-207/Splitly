import type { Expense, ExpenseShare, Group, Paisa, Settlement } from '../types'

const MAX_SAFE_PAISA = BigInt(Number.MAX_SAFE_INTEGER)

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
  if (amount < -MAX_SAFE_PAISA || amount > MAX_SAFE_PAISA) {
    throw new RangeError(`${label} exceeds the safe paisa range`)
  }
  return Number(amount)
}

function validateSavedShares(expense: Expense): ExpenseShare[] {
  const shares = expense.shares
  if (!shares) {
    assertPositivePaisa(expense.amount, `Expense "${expense.id}" amount`)
    assertParticipants(expense.participants)
    const total = BigInt(expense.amount)
    const count = BigInt(expense.participants.length)
    const base = total / count
    const remainder = Number(total % count)
    return expense.participants.map((personId, index) => ({
      personId,
      amount: Number(base + (index < remainder ? 1n : 0n)),
    }))
  }

  if (shares.length !== expense.participants.length) {
    throw new RangeError(`Expense "${expense.id}" must have one share per participant`)
  }
  const participantSet = new Set(expense.participants)
  const shareSet = new Set<string>()
  let total = 0n
  shares.forEach((share) => {
    assertNonNegativePaisa(share.amount, `Share for "${share.personId}"`)
    if (!participantSet.has(share.personId) || shareSet.has(share.personId)) {
      throw new RangeError(`Expense "${expense.id}" has an invalid or duplicate participant share`)
    }
    shareSet.add(share.personId)
    total += BigInt(share.amount)
  })
  if (shareSet.size !== participantSet.size || total !== BigInt(expense.amount)) {
    throw new RangeError(`Expense "${expense.id}" shares must add up to its full amount`)
  }
  return shares
}

export function calculateBalances(
  expenses: Expense[],
  settlements: Settlement[],
  groupId?: string,
): Map<string, Paisa> {
  const balances = new Map<string, Paisa>()
  const addBalance = (personId: string, amount: bigint) => {
    const next = BigInt(balances.get(personId) || 0) + amount
    if (next < -MAX_SAFE_PAISA || next > MAX_SAFE_PAISA) {
      throw new RangeError(`Balance for "${personId}" exceeds the safe paisa range`)
    }
    balances.set(personId, Number(next))
  }

  expenses
    .filter((expense) => groupId === undefined || expense.groupId === groupId)
    .forEach((expense) => {
      assertPositivePaisa(expense.amount, `Expense "${expense.id}" amount`)
      assertParticipants(expense.participants)
      if (!expense.groupId) throw new RangeError(`Expense "${expense.id}" must belong to a group`)
      const shares = validateSavedShares(expense)
      addBalance(expense.paidBy, BigInt(expense.amount))
      shares.forEach((share) => addBalance(share.personId, -BigInt(share.amount)))
    })

  settlements
    .filter(
      (settlement) =>
        typeof settlement.groupId === 'string' &&
        settlement.groupId.length > 0 &&
        settlement.status === 'confirmed' &&
        (groupId === undefined || settlement.groupId === groupId),
    )
    .forEach((settlement) => {
      assertPositivePaisa(settlement.amount, `Settlement "${settlement.id}" amount`)
      if (!settlement.from || !settlement.to || settlement.from === settlement.to) {
        throw new RangeError(`Settlement "${settlement.id}" must have two different participants`)
      }
      addBalance(settlement.from, BigInt(settlement.amount))
      addBalance(settlement.to, -BigInt(settlement.amount))
    })

  const netBalance = [...balances.values()].reduce((sum, amount) => sum + BigInt(amount), 0n)
  if (netBalance !== 0n) throw new Error('Net balances must sum to zero')
  return balances
}

/** Direct balance between two people. Positive: friend owes me. Negative: I owe friend. */
export function pairwiseBalance(
  expenses: Expense[],
  settlements: Settlement[],
  me: string,
  friend: string,
): Paisa {
  let balance = 0n
  expenses.forEach((expense) => {
    validateSavedShares(expense).forEach((share) => {
      if (expense.paidBy === me && share.personId === friend) balance += BigInt(share.amount)
      if (expense.paidBy === friend && share.personId === me) balance -= BigInt(share.amount)
    })
  })
  settlements.forEach((settlement) => {
    if (!settlement.groupId || settlement.status !== 'confirmed') return
    assertPositivePaisa(settlement.amount, `Settlement "${settlement.id}" amount`)
    if (settlement.from === me && settlement.to === friend) balance += BigInt(settlement.amount)
    if (settlement.from === friend && settlement.to === me) balance -= BigInt(settlement.amount)
  })
  return toSafePaisa(balance, 'Pairwise balance')
}

export function simplifyDebts(
  balances: Map<string, Paisa>,
): { from: string; to: string; amount: Paisa }[] {
  const debtors: [string, bigint][] = []
  const creditors: [string, bigint][] = []
  let net = 0n
  balances.forEach((amount, id) => {
    if (!Number.isSafeInteger(amount))
      throw new RangeError(`Balance for "${id}" must be an integer number of paisa`)
    net += BigInt(amount)
    if (amount < 0) debtors.push([id, -BigInt(amount)])
    if (amount > 0) creditors.push([id, BigInt(amount)])
  })
  if (net !== 0n) throw new RangeError('Balances must sum to zero before simplifying debts')

  const result: { from: string; to: string; amount: Paisa }[] = []
  let debtorIndex = 0
  let creditorIndex = 0
  while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
    const amount =
      debtors[debtorIndex][1] < creditors[creditorIndex][1]
        ? debtors[debtorIndex][1]
        : creditors[creditorIndex][1]
    result.push({
      from: debtors[debtorIndex][0],
      to: creditors[creditorIndex][0],
      amount: Number(amount),
    })
    debtors[debtorIndex][1] -= amount
    creditors[creditorIndex][1] -= amount
    if (debtors[debtorIndex][1] === 0n) debtorIndex++
    if (creditors[creditorIndex][1] === 0n) creditorIndex++
  }
  return result
}

export function pendingSettlementAmount(
  settlements: Settlement[],
  groupId: string,
  from: string,
  to: string,
): Paisa {
  const total = settlements
    .filter(
      (settlement) =>
        settlement.groupId === groupId &&
        settlement.status === 'pending' &&
        settlement.from === from &&
        settlement.to === to,
    )
    .reduce((sum, settlement) => {
      assertPositivePaisa(settlement.amount, `Settlement "${settlement.id}" amount`)
      return sum + BigInt(settlement.amount)
    }, 0n)
  return toSafePaisa(total, 'Pending settlement total')
}

export function availableSettlementAmount(
  expenses: Expense[],
  settlements: Settlement[],
  groupId: string,
  from: string,
  to: string,
): Paisa {
  if (!from || !to || from === to) return 0

  const balances = calculateBalances(expenses, settlements, groupId)
  const fromBalance = BigInt(balances.get(from) || 0)
  const toBalance = BigInt(balances.get(to) || 0)
  if (fromBalance >= 0n || toBalance <= 0n) return 0

  let pendingFrom = 0n
  let pendingTo = 0n
  settlements.forEach((settlement) => {
    if (settlement.groupId !== groupId || settlement.status !== 'pending') return
    if (settlement.from === from) {
      assertPositivePaisa(settlement.amount, `Settlement "${settlement.id}" amount`)
      pendingFrom += BigInt(settlement.amount)
    }
    if (settlement.to === to) {
      assertPositivePaisa(settlement.amount, `Settlement "${settlement.id}" amount`)
      pendingTo += BigInt(settlement.amount)
    }
  })

  const available = [-fromBalance - pendingFrom, toBalance - pendingTo].reduce((minimum, amount) =>
    amount < minimum ? amount : minimum,
  )
  return toSafePaisa(available > 0n ? available : 0n, 'Available settlement amount')
}

export function applyPendingSettlementsToSuggestions(
  suggestions: { from: string; to: string; amount: Paisa }[],
  settlements: Settlement[],
  groupId: string,
): { from: string; to: string; remainingAmount: Paisa; pendingAmount: Paisa }[] {
  return suggestions.map((suggestion) => {
    const pendingAmount = pendingSettlementAmount(
      settlements,
      groupId,
      suggestion.from,
      suggestion.to,
    )
    return {
      from: suggestion.from,
      to: suggestion.to,
      pendingAmount,
      remainingAmount: Math.max(suggestion.amount - pendingAmount, 0),
    }
  })
}

export function migrateLegacySettlementGroups(
  settlements: Settlement[],
  groups: Group[],
): Settlement[] {
  return settlements.map((settlement) => {
    if (settlement.groupId !== undefined) return settlement
    const matchingGroups = groups.filter(
      (group) =>
        group.memberIds.includes(settlement.from) && group.memberIds.includes(settlement.to),
    )
    return { ...settlement, groupId: matchingGroups.length === 1 ? matchingGroups[0].id : null }
  })
}
