export type Balance = { name: string; amount: number }
export type DebtEntry = Balance & { kind: 'charge' | 'repayment'; at: Date; saleId?: number; sessionId?: string; postedRevision?: number }

// Names are the only customer identifier. Ignore spacing and letter case.
export function cleanName(name: string) {
  return name.trim().replace(/\s+/g, ' ')
}

// Carry only unpaid amounts forward. Keep transactions on their original day.
export function balances(opening: Balance[] = [], entries: DebtEntry[] = []) {
  const accounts = new Map<string, Balance>()
  for (const item of [...opening, ...entries]) {
    const key = item.name.toLowerCase()
    const previous = accounts.get(key)
    const change = 'kind' in item && item.kind === 'repayment' ? -item.amount : item.amount
    accounts.set(key, { name: previous?.name ?? item.name, amount: (previous?.amount ?? 0) + change })
  }
  return [...accounts.values()].filter(account => account.amount > 0)
}
