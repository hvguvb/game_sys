import { receipts, type BusinessDay } from './businessDay'
import { balances } from './debts'
import { completed, type Row } from './history'
import { playingMinutes } from './session'

export const money = (amount: number) => amount.toLocaleString('en-US') + ' ل.س'
export const dateKey = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10)

export function duration(minutes: number) {
  const seconds = Math.floor(minutes * 60 + 1e-7)
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(value => String(value).padStart(2, '0')).join(':')
}

export type Period = 'day' | 'week' | 'month' | 'custom' | 'all'

// Use local calendar dates. Weeks run from Saturday through Friday.
export function dateRange(period: Period, date: string, end: string) {
  if (period === 'all') return { from: '', to: '' }
  if (!date) return null
  if (period === 'custom') return end >= date ? { from: date, to: end } : null
  const anchor = new Date(date + 'T12:00')
  const year = anchor.getFullYear()
  const month = anchor.getMonth()
  if (period === 'month') {
    return { from: date.slice(0, 7) + '-01', to: dateKey(new Date(year, month + 1, 0)) }
  }
  if (period === 'week') {
    const start = anchor.getDate() - (anchor.getDay() + 1) % 7
    return { from: dateKey(new Date(year, month, start)), to: dateKey(new Date(year, month, start + 6)) }
  }
  return { from: date, to: date }
}

type ProductSummary = { name: string; quantity: number; sales: number }

export function reportFor(days: BusinessDay[], range: ReturnType<typeof dateRange>) {
  const screens = Array.from({ length: 7 }, (_, i) => ({ number: i + 1, minutes: 0, sales: 0 }))
  const products = new Map<number, ProductSummary>()
  const rows: Row[] = []
  const sales = { PS4: 0, PS5: 0, snacks: 0, extras: 0 }
  let collected = 0
  let repaid = 0
  let lastDay: BusinessDay | undefined

  // Keep the original day index for edits and group overnight sessions by opening date.
  days.forEach((day, dayIndex) => {
    const opened = dateKey(day.openedAt)
    if (!range || (range.to && opened > range.to)) return
    lastDay = day
    if (opened < range.from) return
    collected += receipts(day)
    for (const entry of day.entries ?? []) {
      if (entry.kind === 'repayment') repaid += entry.amount
    }
    for (const session of day.sessions) {
      if (!completed(session)) continue
      rows.push({ dayIndex, session })
      const screen = screens[session.screenNumber - 1]
      screen.minutes += playingMinutes(session, session.endTime)
      screen.sales += session.finalAmount
      sales[session.consoleType] += session.finalAmount
      sales.extras += session.extraDebt ?? 0
    }
    for (const sale of day.sales ?? []) {
      for (const line of sale.lines) {
        const product = products.get(line.id) ?? { name: line.name, quantity: 0, sales: 0 }
        product.name = line.name
        product.quantity += line.quantity
        product.sales += line.quantity * line.price
        products.set(line.id, product)
        sales.snacks += line.quantity * line.price
      }
    }
  })

  // Debt is a closing balance, so never add repeated daily balances together.
  const outstanding = balances(lastDay?.openingBalances, lastDay?.entries)
    .reduce((sum, account) => sum + account.amount, 0)
  const snacks = [...products.values()].sort((a, b) => b.quantity - a.quantity)
  rows.sort((a, b) => b.session.endTime.getTime() - a.session.endTime.getTime())
  return { screens, snacks, rows, sales, collected, repaid, outstanding }
}
