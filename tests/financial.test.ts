import { describe, expect, it } from 'vitest'
import type { Expense, Settlement } from '../src/types'
import {
  calculateBalances,
  applyPendingSettlementsToSuggestions,
  availableSettlementAmount,
  migrateLegacySettlementGroups,
  pairwiseBalance,
  simplifyDebts,
} from '../src/lib/balances'
import {
  compareTotalsTenthsPercent,
  localDate,
  parseMoneyToPaisa,
  roundedAverage,
  splitByPercentages,
  splitEqually,
  splitExactly,
  summarizeMonth,
  totalExpenses,
} from '../src/utils/financial'

function expense(overrides: Partial<Expense> = {}): Expense {
  return {
    id: 'expense-1',
    title: 'Test expense',
    amount: 100,
    paidBy: 'me',
    date: '2026-12-01',
    groupId: 'trip',
    category: 'Food',
    participants: ['me', 'maya'],
    ...overrides,
  }
}

function settlement(overrides: Partial<Settlement> = {}): Settlement {
  return {
    id: 'settlement-1',
    groupId: 'trip',
    from: 'maya',
    to: 'me',
    amount: 25,
    method: 'Cash',
    date: '2026-12-02',
    status: 'confirmed',
    ...overrides,
  }
}

describe('paisa conversion and splitting', () => {
  it('parses decimal currency to integer paisa without floating-point rounding', () => {
    expect(parseMoneyToPaisa('12.3')).toBe(1230)
    expect(parseMoneyToPaisa('0.01')).toBe(1)
    expect(parseMoneyToPaisa('90071992547409.91')).toBe(Number.MAX_SAFE_INTEGER)
    expect(parseMoneyToPaisa('-1.00')).toBeNull()
    expect(parseMoneyToPaisa('1.001')).toBeNull()
    expect(parseMoneyToPaisa('90071992547409.92')).toBeNull()
  })

  it('splits equally and allocates every remaining paisa deterministically', () => {
    expect(splitEqually(100, ['me', 'maya', 'arif'])).toEqual([
      { personId: 'me', amount: 34 },
      { personId: 'maya', amount: 33 },
      { personId: 'arif', amount: 33 },
    ])
    expect(splitEqually(1, ['me', 'maya', 'arif']).map((share) => share.amount)).toEqual([1, 0, 0])
    expect(() => splitEqually(0, ['me'])).toThrow(/greater than zero/)
    expect(() => splitEqually(10, [])).toThrow(/At least one participant/)
    expect(() => splitEqually(10, ['me', 'me'])).toThrow(/unique/)
  })

  it('validates exact participant amounts, including zero-value shares', () => {
    expect(splitExactly(100, ['me', 'maya'], { me: 75, maya: 25 })).toEqual([
      { personId: 'me', amount: 75 },
      { personId: 'maya', amount: 25 },
    ])
    expect(
      splitExactly(100, ['me', 'maya'], { me: 100, maya: 0 }).map((share) => share.amount),
    ).toEqual([100, 0])
    expect(() => splitExactly(100, ['me', 'maya'], { me: 60, maya: 39 })).toThrow(/add up/)
    expect(() => splitExactly(100, ['me', 'maya'], { me: 110, maya: -10 })).toThrow(
      /non-negative integer/,
    )
    expect(() => splitExactly(100, ['me', 'maya'], { me: 100, stranger: 0 })).toThrow()
    expect(() => splitExactly(100, ['me'], { me: 1.5 })).toThrow(/integer/)
  })

  it('splits percentages exactly and distributes rounding remainders by largest fractional share', () => {
    expect(
      splitByPercentages(1, ['me', 'maya', 'arif'], { me: '33.33', maya: '33.33', arif: '33.34' }),
    ).toEqual([
      { personId: 'me', amount: 0 },
      { personId: 'maya', amount: 0 },
      { personId: 'arif', amount: 1 },
    ])
    expect(
      splitByPercentages(2, ['me', 'maya', 'arif'], {
        me: '33.34',
        maya: '33.33',
        arif: '33.33',
      }).map((share) => share.amount),
    ).toEqual([1, 1, 0])
    expect(() => splitByPercentages(100, ['me', 'maya'], { me: '60', maya: '39.99' })).toThrow(
      /exactly 100/,
    )
    expect(() => splitByPercentages(100, ['me', 'maya'], { me: '100.01', maya: '-0.01' })).toThrow()
    expect(() => splitByPercentages(100, ['me'], { me: '10.001' })).toThrow(/at most 2 decimals/)
  })
})

describe('balances, settlements, and debt simplification', () => {
  it('calculates balances from persisted unequal shares and only selected participants', () => {
    const balances = calculateBalances(
      [
        expense({
          amount: 101,
          participants: ['maya', 'arif'],
          shares: [
            { personId: 'maya', amount: 34 },
            { personId: 'arif', amount: 67 },
          ],
        }),
      ],
      [],
    )
    expect(balances.get('me')).toBe(101)
    expect(balances.get('maya')).toBe(-34)
    expect(balances.get('arif')).toBe(-67)
    expect(balances.has('nabila')).toBe(false)
    expect([...balances.values()].reduce((sum, amount) => sum + BigInt(amount), 0n)).toBe(0n)
  })

  it('uses exact and percentage shares in balances without losing paisa', () => {
    const exactShares = splitExactly(101, ['me', 'maya'], { me: 34, maya: 67 })
    const percentageShares = splitByPercentages(101, ['me', 'maya', 'arif'], {
      me: '33.33',
      maya: '33.33',
      arif: '33.34',
    })
    expect(exactShares.reduce((sum, share) => sum + share.amount, 0)).toBe(101)
    expect(percentageShares.reduce((sum, share) => sum + share.amount, 0)).toBe(101)

    const balances = calculateBalances(
      [
        expense({
          id: 'exact-expense',
          amount: 101,
          participants: ['me', 'maya'],
          shares: exactShares,
        }),
        expense({
          id: 'percentage-expense',
          amount: 101,
          groupId: 'home',
          participants: ['me', 'maya', 'arif'],
          shares: percentageShares,
        }),
      ],
      [],
    )
    expect(balances.get('me')).toBe(134)
    expect(balances.get('maya')).toBe(-100)
    expect(balances.get('arif')).toBe(-34)
  })

  it('rejects invalid stored shares instead of silently changing their amounts', () => {
    expect(() =>
      calculateBalances(
        [
          expense({
            shares: [
              { personId: 'me', amount: 80 },
              { personId: 'maya', amount: 19 },
            ],
          }),
        ],
        [],
      ),
    ).toThrow(/add up/)
    expect(() =>
      calculateBalances(
        [
          expense({
            shares: [
              { personId: 'me', amount: -1 },
              { personId: 'maya', amount: 101 },
            ],
          }),
        ],
        [],
      ),
    ).toThrow(/non-negative integer/)
    expect(() => calculateBalances([expense({ amount: 10.5 })], [])).toThrow(
      /integer number of paisa/,
    )
  })

  it('applies each settlement only to its associated group, even when groups share members', () => {
    const expenses = [
      expense({ id: 'trip-expense', groupId: 'trip' }),
      expense({ id: 'home-expense', groupId: 'home', paidBy: 'maya' }),
    ]
    const tripSettlement = settlement({ groupId: 'trip', amount: 20 })
    const tripBalances = calculateBalances(expenses, [tripSettlement], 'trip')
    const homeBalances = calculateBalances(expenses, [tripSettlement], 'home')
    const allBalances = calculateBalances(expenses, [tripSettlement])

    expect(tripBalances.get('me')).toBe(30)
    expect(tripBalances.get('maya')).toBe(-30)
    expect(homeBalances.get('me')).toBe(-50)
    expect(homeBalances.get('maya')).toBe(50)
    expect(allBalances.get('me')).toBe(-20)
    expect(allBalances.get('maya')).toBe(20)
    for (const balances of [tripBalances, homeBalances, allBalances]) {
      expect([...balances.values()].reduce((sum, amount) => sum + BigInt(amount), 0n)).toBe(0n)
    }
  })

  it('supports partial, full, and reverse-direction settlement payments', () => {
    const sharedExpense = expense({ amount: 100 })
    const partial = calculateBalances([sharedExpense], [settlement({ amount: 25 })], 'trip')
    expect(partial.get('me')).toBe(25)
    expect(partial.get('maya')).toBe(-25)

    const full = calculateBalances([sharedExpense], [settlement({ amount: 50 })], 'trip')
    expect(full.get('me')).toBe(0)
    expect(full.get('maya')).toBe(0)

    const reverse = calculateBalances(
      [expense({ amount: 100, paidBy: 'maya' })],
      [settlement({ from: 'me', to: 'maya', amount: 20 })],
      'trip',
    )
    expect(reverse.get('me')).toBe(-30)
    expect(reverse.get('maya')).toBe(30)
  })

  it('ignores legacy settlements that have no unambiguous group association', () => {
    const balances = calculateBalances([expense()], [settlement({ groupId: null })])
    expect(balances.get('me')).toBe(50)
    expect(balances.get('maya')).toBe(-50)
  })

  it('does not apply pending settlements to balances or pairwise amounts', () => {
    const pending = settlement({ status: 'pending', amount: 25 })
    const balances = calculateBalances([expense()], [pending], 'trip')
    expect(balances.get('me')).toBe(50)
    expect(balances.get('maya')).toBe(-50)
    expect(pairwiseBalance([expense()], [pending], 'me', 'maya')).toBe(50)
  })

  it('shows a partial pending settlement and only suggests the remaining amount', () => {
    const suggestions = applyPendingSettlementsToSuggestions(
      [{ from: 'maya', to: 'me', amount: 100 }],
      [
        settlement({ from: 'maya', to: 'me', amount: 35, status: 'pending' }),
        settlement({
          id: 'other-group',
          groupId: 'home',
          from: 'maya',
          to: 'me',
          amount: 90,
          status: 'pending',
        }),
        settlement({ id: 'reverse', from: 'me', to: 'maya', amount: 15, status: 'pending' }),
      ],
      'trip',
    )

    expect(suggestions).toEqual([
      { from: 'maya', to: 'me', pendingAmount: 35, remainingAmount: 65 },
    ])
  })

  it('shows a full pending settlement and suggests no duplicate payment', () => {
    const suggestions = applyPendingSettlementsToSuggestions(
      [{ from: 'maya', to: 'me', amount: 100 }],
      [
        settlement({ from: 'maya', to: 'me', amount: 40, status: 'pending' }),
        settlement({ id: 'settlement-2', from: 'maya', to: 'me', amount: 60, status: 'pending' }),
      ],
      'trip',
    )

    expect(suggestions).toEqual([
      { from: 'maya', to: 'me', pendingAmount: 100, remainingAmount: 0 },
    ])
  })

  it('limits settlement amounts to the outstanding debtor and creditor balances', () => {
    expect(availableSettlementAmount([expense()], [], 'trip', 'maya', 'me')).toBe(50)
    expect(availableSettlementAmount([expense()], [], 'trip', 'me', 'maya')).toBe(0)
    expect(availableSettlementAmount([expense()], [], 'trip', 'maya', 'stranger')).toBe(0)
  })

  it('subtracts all pending sends and receipts before allowing another partial settlement', () => {
    const pending = [
      settlement({ id: 'pending-1', from: 'maya', to: 'me', amount: 15, status: 'pending' }),
      settlement({ id: 'pending-2', from: 'maya', to: 'me', amount: 10, status: 'pending' }),
      settlement({
        id: 'other-group',
        groupId: 'home',
        from: 'maya',
        to: 'me',
        amount: 40,
        status: 'pending',
      }),
    ]

    expect(availableSettlementAmount([expense()], pending, 'trip', 'maya', 'me')).toBe(25)
    expect(availableSettlementAmount([expense()], pending, 'trip', 'me', 'maya')).toBe(0)
  })

  it('reserves recipient credit for pending payments from other debtors', () => {
    const expenses = [
      expense({
        id: 'me-paid',
        amount: 100,
        participants: ['me', 'maya'],
        shares: [
          { personId: 'me', amount: 0 },
          { personId: 'maya', amount: 100 },
        ],
      }),
      expense({
        id: 'nabila-paid',
        amount: 100,
        paidBy: 'nabila',
        participants: ['nabila', 'arif'],
        shares: [
          { personId: 'nabila', amount: 0 },
          { personId: 'arif', amount: 100 },
        ],
      }),
    ]
    const pending = settlement({
      from: 'arif',
      to: 'me',
      amount: 80,
      status: 'pending',
    })

    expect(availableSettlementAmount(expenses, [pending], 'trip', 'maya', 'me')).toBe(20)
  })

  it('migrates only settlements whose members identify exactly one group', () => {
    const records = [
      settlement({ id: 'unique', from: 'me', to: 'sami', groupId: undefined }),
      settlement({ id: 'ambiguous', from: 'me', to: 'maya', groupId: undefined }),
      settlement({ id: 'already-scoped', groupId: 'home' }),
    ]
    const groups = [
      { id: 'trip', name: 'Trip', icon: '', category: '', memberIds: ['me', 'maya', 'sami'] },
      { id: 'home', name: 'Home', icon: '', category: '', memberIds: ['me', 'maya', 'arif'] },
    ]
    const migrated = migrateLegacySettlementGroups(records, groups)
    expect(migrated.map((item) => item.groupId)).toEqual(['trip', null, 'home'])
  })

  it('simplifies zero-sum debts and rejects unbalanced or fractional ledgers', () => {
    expect(
      simplifyDebts(
        new Map([
          ['maya', -30],
          ['arif', -20],
          ['me', 50],
        ]),
      ),
    ).toEqual([
      { from: 'maya', to: 'me', amount: 30 },
      { from: 'arif', to: 'me', amount: 20 },
    ])
    expect(simplifyDebts(new Map([['me', 0]]))).toEqual([])
    expect(() => simplifyDebts(new Map([['me', 1]]))).toThrow(/sum to zero/)
    expect(() => simplifyDebts(new Map([['me', 0.5]]))).toThrow(/integer/)
  })

  it('keeps totals, averages, and comparisons in integer paisa arithmetic', () => {
    expect(totalExpenses([{ amount: 25 }, { amount: 75 }])).toBe(100)
    expect(roundedAverage(100, 3)).toBe(33)
    expect(roundedAverage(101, 2)).toBe(51)
    expect(compareTotalsTenthsPercent(110, 100)).toBe(100n)
    expect(compareTotalsTenthsPercent(90, 100)).toBe(-100n)
    expect(compareTotalsTenthsPercent(100, 100)).toBe(0n)
    expect(compareTotalsTenthsPercent(100, 0)).toBeNull()
    expect(() => totalExpenses([{ amount: -1 }])).toThrow(/non-negative integer/)
  })

  it('includes Other expenses in the monthly category breakdown', () => {
    const summary = summarizeMonth(
      [expense({ amount: 25, category: 'Other' }), expense({ amount: 75, category: 'Food' })],
      '2026-12',
    )

    expect(summary.categories.find((category) => category.category === 'Other')?.amount).toBe(25)
  })

  it('uses only the selected month for averages, largest expenses, trends, and dynamic categories', () => {
    const summary = summarizeMonth(
      [
        expense({ id: 'dec-food', amount: 100, category: 'Food', date: '2026-12-03' }),
        expense({
          id: 'dec-transit',
          title: 'Transit',
          amount: 200,
          category: 'Transit',
          date: '2026-12-11',
        }),
        expense({ id: 'nov-expense', amount: 100, category: 'Food', date: '2026-11-18' }),
        expense({ id: 'oct-expense', amount: 900, category: 'Travel', date: '2026-10-18' }),
      ],
      '2026-12',
    )

    expect(summary.total).toBe(300)
    expect(summary.average).toBe(150)
    expect(summary.largestExpense?.id).toBe('dec-transit')
    expect(summary.previousTotal).toBe(100)
    expect(summary.comparisonTenthsPercent).toBe(2_000n)
    expect(summary.categories).toEqual([
      { category: 'Transit', amount: 200 },
      { category: 'Food', amount: 100 },
    ])
    expect(summary.chart.filter((day) => day.amount > 0)).toEqual([
      { day: 3, amount: 100 },
      { day: 11, amount: 200 },
    ])
  })

  it('compares January against December of the previous year', () => {
    const summary = summarizeMonth(
      [expense({ amount: 75, date: '2025-12-22' }), expense({ amount: 125, date: '2026-01-03' })],
      '2026-01',
    )

    expect(summary.total).toBe(125)
    expect(summary.previousTotal).toBe(75)
    expect(summary.monthExpenses).toHaveLength(1)
  })

  it('reports selected-month settlements separately from spending totals', () => {
    const summary = summarizeMonth([expense({ amount: 300, date: '2026-12-03' })], '2026-12', [
      settlement({ id: 'dec-settlement', amount: 75, date: '2026-12-05' }),
      settlement({ id: 'nov-settlement', amount: 100, date: '2026-11-05' }),
    ])

    expect(summary.total).toBe(300)
    expect(summary.monthSettlements.map((item) => item.id)).toEqual(['dec-settlement'])
    expect(summary.settlementTotal).toBe(75)
  })
})

describe('pairwiseBalance and localDate', () => {
  it('counts only debts between the two people', () => {
    const expenses = [
      expense(),
      expense({ id: 'expense-2', paidBy: 'arif', participants: ['arif', 'maya'] }),
    ]
    expect(pairwiseBalance(expenses, [], 'me', 'maya')).toBe(50)
    expect(pairwiseBalance(expenses, [], 'maya', 'me')).toBe(-50)
    expect(pairwiseBalance(expenses, [], 'me', 'arif')).toBe(0)
  })

  it('includes settlements in pairwise balances across groups', () => {
    const expenses = [
      expense({ id: 'trip-expense', groupId: 'trip', amount: 100 }),
      expense({ id: 'home-expense', groupId: 'home', amount: 100 }),
    ]
    const settlementBetweenPair = settlement({
      id: 'trip-payment',
      groupId: 'trip',
      from: 'maya',
      to: 'me',
      amount: 30,
    })
    const unrelatedSettlement = settlement({
      id: 'other-payment',
      groupId: 'trip',
      from: 'arif',
      to: 'nabila',
      amount: 25,
    })

    expect(
      pairwiseBalance(expenses, [settlementBetweenPair, unrelatedSettlement], 'me', 'maya'),
    ).toBe(70)
  })

  it('uses the local calendar date and month just after midnight in Asia/Dhaka', () => {
    const previousTimezone = process.env.TZ
    process.env.TZ = 'Asia/Dhaka'
    try {
      const justAfterDhakaMidnight = new Date('2026-12-24T18:05:00.000Z')
      expect(localDate(justAfterDhakaMidnight)).toBe('2026-12-25')
      expect(justAfterDhakaMidnight.getHours()).toBe(0)
      expect(justAfterDhakaMidnight.getMinutes()).toBe(5)
    } finally {
      if (previousTimezone === undefined) delete process.env.TZ
      else process.env.TZ = previousTimezone
    }
  })
})
