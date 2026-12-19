import { useState } from 'react'
import { receipts, saveHistory, type BusinessDay } from './businessDay'
import { balances } from './debts'
import { completed, correctSession, type Completed, type Row } from './history'
import { bill, playingMinutes } from './session'
import { SessionEditor } from './SessionEditor'
import './statistics.css'

const money = (amount: number) => amount.toLocaleString('en-US') + ' ل.س'
const dateKey = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
const clock = (date: Date) => date.toLocaleTimeString('en-GB')

function duration(minutes: number) {
  const seconds = Math.floor(minutes * 60 + 1e-7)
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(value => String(value).padStart(2, '0')).join(':')
}

// Show actual cash and outstanding balance changes, including later repayments.
function impact(before: BusinessDay[], after: BusinessDay[]) {
  const lines: string[] = []
  after.forEach((day, i) => {
    if (day === before[i]) return
    const old = receipts(before[i])
    const updated = receipts(day)
    if (old !== updated) lines.push('مقبوضات يوم ' + dateKey(day.openedAt) + ' من ' + money(old) + ' إلى ' + money(updated))
  })
  const debts = (day: BusinessDay) => new Map(balances(day.openingBalances, day.entries)
    .map(account => [account.name.toLowerCase(), account.amount]))
  const old = debts(before[before.length - 1])
  const updated = debts(after[after.length - 1])
  for (const name of new Set([...old.keys(), ...updated.keys()])) {
    if (old.get(name) !== updated.get(name))
      lines.push('دين ' + name + ' من ' + money(old.get(name) ?? 0) + ' إلى ' + money(updated.get(name) ?? 0))
  }
  return lines.join('\n')
}

type Props = {
  days: BusinessDay[]
  busy: boolean
  setBusy: (value: boolean) => void
  saved: (days: BusinessDay[]) => void
}

export function Statistics({ days, busy, setBusy, saved }: Props) {
  const [date, setDate] = useState('')
  const [screen, setScreen] = useState('')
  const [method, setMethod] = useState('')
  const [editing, setEditing] = useState<Row | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  // Sessions after midnight still belong to the opening date of their business day.
  const rows: Row[] = []
  let collected = 0
  days.forEach((day, dayIndex) => {
    if (date && dateKey(day.openedAt) !== date) return
    collected += receipts(day)
    for (const session of day.sessions) {
      if (!completed(session) || (screen && session.screenNumber !== Number(screen))) continue
      if (method && method !== (session.debtor ? 'debt' : 'cash')) continue
      rows.push({ dayIndex, session })
    }
  })
  rows.sort((a, b) => b.session.endTime.getTime() - a.session.endTime.getTime())
  const minutes = rows.reduce((sum, { session }) => sum + playingMinutes(session, session.endTime), 0)
  const discounts = rows.reduce((sum, { session }) => sum + session.discount, 0)
  const play = rows.reduce((sum, { session }) => sum + session.finalAmount, 0)

  async function change(row: Row, next: Completed | null) {
    if (busy) return
    setError('')
    setNotice('')
    const original = row.session
    try {
      const updated = correctSession(days, row, next)
      const changes = impact(days, updated)
      const question = (next ? 'تعديل' : 'حذف') + ' جلسة الشاشة ' + original.screenNumber
        + ' بتاريخ ' + original.startTime.toLocaleString('en-GB') + ' بقيمة ' + money(bill(original)) + '؟'
      if ((!next || changes) && !window.confirm(question + '\n' + changes)) return
      setBusy(true)
      saved(await saveHistory(updated, days))
      setEditing(null)
      setNotice(next ? 'تم حفظ التعديل' : 'تم حذف الجلسة')
    } catch (reason) {
      setError(reason instanceof Error && !(reason instanceof DOMException) ? reason.message
        : 'تعذّر الحفظ. أعد تحميل السجل وتحقق من التخزين المحلي.')
    } finally {
      setBusy(false)
    }
  }

  return <section className="history" aria-labelledby="history-title">
    <div className="history-heading">
      <h2 id="history-title">سجل الجلسات المكتملة</h2>
      <span>المقبوضات من جميع المصادر {date ? 'لهذا التاريخ' : 'لكل الأيام'} · <b>{money(collected)}</b></span>
    </div>
    <div className="filters">
      <label>تاريخ فتح يوم العمل<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
      <label>الشاشة<select value={screen} onChange={e => setScreen(e.target.value)}>
        <option value="">كل الشاشات</option>
        {[1, 2, 3, 4, 5, 6, 7].map(n => <option value={n} key={n}>{n} · {n === 7 ? 'PS5' : 'PS4'}</option>)}
      </select></label>
      <label>طريقة الدفع<select value={method} onChange={e => setMethod(e.target.value)}>
        <option value="">الكل</option><option value="cash">نقداً</option><option value="debt">دين</option>
      </select></label>
      <button onClick={() => { setScreen(''); setDate(''); setMethod('') }}>مسح الفلاتر</button>
    </div>
    <div className="history-summary">
      <div>عدد الجلسات<strong>{rows.length}</strong></div>
      <div>وقت اللعب<strong dir="ltr">{duration(minutes)}</strong></div>
      <div>الخصومات<strong>{money(discounts)}</strong></div>
      <div>قيمة اللعب بعد الخصم<strong>{money(play)}</strong></div>
    </div>
    <div role="status">{notice}</div>
    {!editing && error && <p role="alert" className="error">{error}</p>}
    {rows.length === 0 ? <p className="empty-history">لا توجد جلسات مكتملة تطابق هذه الخيارات.</p> :
      <div className="table-wrap" tabIndex={0}>
        <table>
          <thead><tr>{['يوم العمل', 'الشاشة', 'البداية', 'النهاية', 'مدة اللعب', 'الخصم', 'الإجمالي', 'الدفع', 'الإجراءات'].map(title => <th key={title}>{title}</th>)}</tr></thead>
          <tbody>{rows.map(row => {
            const { session: s, dayIndex } = row
            const day = days[dayIndex]
            return <tr key={dayIndex + '-' + s.id}>
              <td><bdi>{dateKey(day.openedAt)}</bdi><small>{day.closedAt ? 'مغلق' : 'مفتوح'} · {clock(day.openedAt)}</small></td>
              <td>{s.screenNumber}<small dir="ltr">{s.consoleType} ({s.controllers})</small></td>
              {[s.startTime, s.endTime].map((time, index) => <td dir="ltr" key={index}>{clock(time)}
                {dateKey(time) !== dateKey(day.openedAt) && <small>{dateKey(time)}</small>}</td>)}
              <td dir="ltr">{duration(playingMinutes(s, s.endTime))}</td>
              <td>{s.discount.toLocaleString('en-US')}</td>
              <td><b>{money(bill(s))}</b>{!!s.extraDebt && <small>منها إضافات {money(s.extraDebt)}</small>}</td>
              <td>{s.debtor ? <>دين<small>{s.debtor}</small></> : 'نقداً'}</td>
              <td><div className="history-actions">
                <button disabled={busy} onClick={() => { setEditing(row); setError(''); setNotice('') }}>تعديل</button>
                <button className="delete" disabled={busy} onClick={() => change(row, null)}>حذف</button>
              </div></td>
            </tr>
          })}</tbody>
        </table>
      </div>}
    {editing && <SessionEditor session={editing.session} busy={busy} error={error}
      cancel={() => { setEditing(null); setError('') }} submit={next => change(editing, next)} />}
  </section>
}

