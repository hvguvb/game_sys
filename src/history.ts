import type { BusinessDay } from './businessDay'
import { balances, type DebtEntry } from './debts'
import { bill, type Session } from './session'

export type Completed = Session & { endTime: Date; finalAmount: number }
export type Row = { dayIndex: number; session: Completed }

export function completed(session: Session): session is Completed {
  return !!session.endTime && session.finalAmount !== null
}

// Older records predate session IDs on charges. Never guess between similar debts.
function findCharge(entries: DebtEntry[], session: Completed) {
  const linked = entries.findIndex(entry => entry.kind === 'charge' && entry.sessionId === session.id)
  if (linked >= 0) return linked
  const matches = entries.filter(entry => entry.kind === 'charge' && !entry.sessionId && !entry.saleId
    && entry.at.getTime() === session.endTime.getTime()
    && entry.name === session.debtor && entry.amount === bill(session))
  if (matches.length !== 1) throw new Error('تعذّر تحديد قيد الدين بدقة. لم يُحفظ أي تغيير.')
  return entries.indexOf(matches[0])
}

// Only the first full repayment after the charge can include it. A debt added
// retroactively must not become part of an unrelated payment already received.
function settlement(days: BusinessDay[], start: number, index: number, charge: DebtEntry) {
  for (let i = start; i < days.length; i++) {
    const entries = days[i].entries ?? []
    const payment = entries.findIndex((entry, j) => (i !== start || j > index)
      && entry.kind === 'repayment' && entry.name.toLowerCase() === charge.name.toLowerCase()
      && (entry.postedRevision ?? 0) >= (charge.postedRevision ?? 0))
    if (payment >= 0) return { day: i, index: payment }
  }
}

// Preview the corrected ledger without mutating the saved days.
export function correctSession(days: BusinessDay[], row: Row, next: Completed | null) {
  const { dayIndex, session } = row
  const result = [...days]
  const day = days[dayIndex]
  const entries = [...(day.entries ?? [])]
  const sessions = day.sessions.filter(item => item.id !== session.id)
  if (next) sessions.push(next)
  result[dayIndex] = { ...day, entries, sessions }

  const sameCustomer = session.debtor && session.debtor.toLowerCase() === next?.debtor?.toLowerCase()
  if (session.debtor) {
    const index = findCharge(entries, session)
    const charge = entries[index]
    const amount = next && sameCustomer ? bill(next) : 0
    const delta = amount - charge.amount
    const payment = settlement(days, dayIndex, index, charge)
    if (payment && delta) {
      const target = result[payment.day]
      const payments = payment.day === dayIndex ? entries : [...(target.entries ?? [])]
      const old = payments[payment.index]
      if (old.amount + delta < 0) throw new Error('قيمة التسديد غير متوافقة مع الدين. لم يُحفظ التعديل.')
      if (old.amount + delta === 0) payments.splice(payment.index, 1)
      else payments[payment.index] = { ...old, amount: old.amount + delta }
      result[payment.day] = { ...target, entries: payments }
    }
    if (next?.debtor && sameCustomer) {
      entries[index] = { ...charge, amount, name: next.debtor, sessionId: session.id, at: next.endTime }
    } else entries.splice(index, 1)
  }
  if (next?.debtor && !sameCustomer) {
    entries.push({ kind: 'charge', sessionId: next.id, name: next.debtor, amount: bill(next),
      at: next.endTime, postedRevision: days[days.length - 1].revision + 1 })
  }

  // Rebuild the carried balance through the following business days.
  if (session.debtor || next?.debtor) {
    for (let i = dayIndex + 1; i < result.length; i++) {
      const previous = result[i - 1]
      const openingBalances = balances(previous.openingBalances, previous.entries)
      const old = result[i].openingBalances ?? []
      if (openingBalances.length === old.length && openingBalances.every((b, n) =>
        b.name === old[n].name && b.amount === old[n].amount)) break
      result[i] = { ...result[i], openingBalances }
    }
  }
  return result
}

