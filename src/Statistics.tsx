import { useMemo, useState } from 'react'
import { receipts, saveHistory, type BusinessDay } from './businessDay'
import { balances } from './debts'
import { correctSession, type Completed, type Row } from './history'
import { bill, playingMinutes } from './session'
import { SessionEditor } from './SessionEditor'
import './statistics.css'

import { dateKey, dateRange, duration, money, reportFor, type Period } from './reports'
import { ReportOverview } from './ReportOverview'

const periods = { day: 'يومي', week: 'أسبوعي', month: 'شهري', custom: 'فترة مخصصة', all: 'كل الأيام' }
const clock = (date: Date) => date.toLocaleTimeString('en-GB')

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
  const [period, setPeriod] = useState<Period>('day')
  const [date, setDate] = useState(() => dateKey(days[days.length - 1]?.openedAt ?? new Date()))
  const [end, setEnd] = useState(date)
  const [screen, setScreen] = useState('')
  const [method, setMethod] = useState('')
  const [editing, setEditing] = useState<Row | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const range = useMemo(() => dateRange(period, date, end), [period, date, end])
  const report = useMemo(() => reportFor(days, range), [days, range])
  // Screen and payment filters apply only to the session history below the charts.
  const rows = report.rows.filter(({ session }) =>
    (!screen || session.screenNumber === Number(screen)) &&
    (!method || method === (session.debtor ? 'debt' : 'cash')))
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

  return <section className="history" aria-label="تقارير الصالة">
    <div className="report-period">
      <div className="period-tabs" role="group" aria-label="فترة التقرير">
        {(Object.keys(periods) as Period[]).map(key =>
          <button key={key} aria-pressed={period === key} onClick={() => {
            if (key === 'custom' && end < date) setEnd(date)
            setPeriod(key)
          }}>{periods[key]}</button>)}
      </div>
      {period === 'month' ? <label>الشهر
        <input type="month" value={date.slice(0, 7)} onChange={e => setDate(e.target.value ? e.target.value + '-01' : '')} />
      </label> : period !== 'all' && <label>
        {period === 'custom' ? 'من' : period === 'week' ? 'تاريخ ضمن الأسبوع' : 'تاريخ فتح يوم العمل'}
        <input type="date" value={date} onChange={e => setDate(e.target.value)} />
      </label>}
      {period === 'custom' && <label>إلى<input type="date" min={date} value={end} onChange={e => setEnd(e.target.value)} /></label>}
    </div>
    {!range ? <p role="alert" className="error">اختر فترة صحيحة تنتهي في تاريخ البداية أو بعده.</p> : <>
      <p className="period-note">حسب تاريخ فتح يوم العمل
        {period === 'week' && ' (السبت إلى الجمعة)'}
        {range.from && <> · <bdi>{range.from}</bdi></>}
        {range.to !== range.from && <> حتى <bdi>{range.to}</bdi></>}
      </p>
      <ReportOverview report={report} />
    </>}
    <div className="history-heading">
      <h2 id="history-title">سجل الجلسات المكتملة</h2>
      <span>الفلاتر التالية تخص سجل الجلسات فقط</span>
    </div>
    <div className="filters">
      <label>الشاشة<select value={screen} onChange={e => setScreen(e.target.value)}>
        <option value="">كل الشاشات</option>
        {[1, 2, 3, 4, 5, 6, 7].map(n => <option value={n} key={n}>{n} · {n === 7 ? 'PS5' : 'PS4'}</option>)}
      </select></label>
      <label>طريقة الدفع<select value={method} onChange={e => setMethod(e.target.value)}>
        <option value="">الكل</option><option value="cash">نقداً</option><option value="debt">دين</option>
      </select></label>
      <button onClick={() => { setScreen(''); setMethod('') }}>مسح الفلاتر</button>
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

