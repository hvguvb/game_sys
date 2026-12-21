import type { DebtEntry } from './debts'

export type Product = { id: number; name: string; price: number }
export type Line = Product & { quantity: number }
export type Sale = { id: number; at: Date; lines: Line[]; customer?: string }

// A clock adjustment must never turn a new sale into an edit of an earlier one.
export function nextSnackId(items: { id: number }[]) {
  const used = new Set(items.map(item => item.id))
  let id = Date.now()
  while (used.has(id)) id++
  return id
}

export const samples: Product[] = [
  { id: 1, name: 'شيبس', price: 3000 },
  { id: 2, name: 'بسكويت', price: 2000 },
  { id: 3, name: 'مشروب غازي', price: 5000 },
  { id: 4, name: 'مياه', price: 1000 },
]

// Each sale keeps its original prices even if the menu changes.
export function total(lines: Line[]) {
  return lines.reduce((sum, item) => sum + item.quantity * item.price, 0)
}

// A later full repayment settles all earlier sales for that customer.
export function isSettled(sale: Sale, entries: DebtEntry[]) {
  const index = entries.findIndex(entry => entry.saleId === sale.id)
  return index >= 0 && entries.slice(index + 1).some(entry =>
    entry.kind === 'repayment' && entry.name.toLowerCase() === sale.customer?.toLowerCase())
}

// Update the original charge in place so it stays before any later repayment.
export function changeSale(sales: Sale[], entries: DebtEntry[], sale: Sale) {
  const amount = total(sale.lines)
  const updated = sales.filter(item => item.id !== sale.id)
  if (amount) updated.unshift(sale)
  if (!sale.customer) return { sales: updated, entries }

  const index = entries.findIndex(entry => entry.saleId === sale.id)
  const next = [...entries]
  if (index < 0) {
    next.push({ kind: 'charge', name: sale.customer, at: sale.at, saleId: sale.id, amount })
  } else {
    // Correct a settled sale and its payment together after the cash difference is exchanged.
    const paid = next.findIndex((entry, i) => i > index && entry.kind === 'repayment'
      && entry.name.toLowerCase() === sale.customer?.toLowerCase())
    if (paid >= 0) next[paid] = { ...next[paid], amount: next[paid].amount + amount - next[index].amount }
    if (amount) next[index] = { ...next[index], amount }
    else next.splice(index, 1)
  }
  return { sales: updated, entries: next }
}
