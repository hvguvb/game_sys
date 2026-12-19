import { useEffect, useRef, useState } from 'react'
import { cleanName } from './debts'
import type { Completed } from './history'
import { bill, calculatePrice, defaultRates, hourlyPrice, playingMinutes, roundPrice } from './session'

// Use local clock time for the form. Keep milliseconds if the operator leaves a field alone.
function localTime(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 19)
}

function readTime(value: string, original: Date) {
  const date = new Date(value)
  return !isNaN(date.getTime()) && localTime(date) === localTime(original) ? original : date
}

type Props = {
  session: Completed
  busy: boolean
  error: string
  cancel: () => void
  submit: (next: Completed) => void
}

export function SessionEditor({ session, busy, error, cancel, submit }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [latestEnd] = useState(() => Date.now())
  const [start, setStart] = useState(localTime(session.startTime))
  const [end, setEnd] = useState(localTime(session.endTime))
  const [controllers, setControllers] = useState(session.controllers)
  const [discount, setDiscount] = useState(String(session.discount))
  const [credit, setCredit] = useState(!!session.debtor)
  const [customer, setCustomer] = useState(session.debtor ?? '')

  useEffect(() => { dialog.current?.showModal() }, [])

  const startTime = readTime(start, session.startTime)
  const endTime = readTime(end, session.endTime)
  const elapsed = endTime.getTime() - startTime.getTime()
  const valid = Number.isFinite(elapsed) && elapsed > 0 && elapsed >= (session.pausedMs ?? 0)
  const hourlyRate = controllers === session.controllers ? session.hourlyRate : hourlyPrice(session.rates ?? defaultRates[session.consoleType], controllers)
  const minutes = valid ? playingMinutes({ ...session, startTime }, endTime) : 0
  const price = roundPrice(calculatePrice(minutes, hourlyRate))
  const next = { ...session, startTime, endTime, hourlyRate, controllers,
    debtor: credit ? cleanName(customer) : undefined, discount: Number(discount), finalAmount: price - Number(discount) }
  const problem = !valid ? 'تحقق من ترتيب الوقتين ومدة التوقف.'
    : endTime.getTime() > latestEnd ? 'وقت النهاية لا يمكن أن يكون في المستقبل.'
    : !discount || next.discount < 0 || next.discount > price || next.discount % 500 !== 0 ? 'أدخل خصماً بمضاعفات 500 لا يتجاوز تكلفة اللعب.'
    : credit && (!next.debtor || bill(next) <= 0) ? 'يتطلب الدين اسم الزبون ومبلغاً أكبر من صفر.' : ''

  return <dialog className="history-editor" ref={dialog} aria-labelledby="edit-title"
    onCancel={event => { event.preventDefault(); if (!busy) cancel() }}>
    <h2 id="edit-title">تعديل جلسة الشاشة {session.screenNumber} · {session.consoleType}</h2>
    <form onSubmit={event => { event.preventDefault(); if (!problem && !busy) submit(next) }}>
      <label>وقت البداية<input type="datetime-local" step="1" required value={start} onChange={e => setStart(e.target.value)} /></label>
      <label>وقت النهاية<input type="datetime-local" step="1" required value={end} onChange={e => setEnd(e.target.value)} /></label>
      <small>تبقى الجلسة ضمن يوم العمل الأصلي. مدة التوقف المحفوظة تخصم تلقائياً.</small>
      <div className="editor-pair">
        <label>عدد القبضات<select value={controllers} onChange={e => setControllers(Number(e.target.value) as Completed['controllers'])}>
          {[1, 2, 3, 4].map(n => <option key={n}>{n}</option>)}
        </select></label>
        <label>الخصم (ل.س)<input type="number" required min="0" max={price} step="500" value={discount} onChange={e => setDiscount(e.target.value)} /></label>
      </div>
      <label>طريقة الدفع<select value={credit ? 'debt' : 'cash'} onChange={e => setCredit(e.target.value === 'debt')}>
        <option value="cash">نقداً</option><option value="debt">دين</option>
      </select></label>
      {credit && <label>اسم الزبون<input required value={customer} onChange={e => setCustomer(e.target.value)} /></label>}
      <div className="edit-total">
        <span>اللعب {price.toLocaleString('en-US')} ل.س · إضافات {(session.extraDebt ?? 0).toLocaleString('en-US')} ل.س</span>
        <strong>الإجمالي بعد الخصم {problem ? '—' : bill(next).toLocaleString('en-US') + ' ل.س'}</strong>
      </div>
      {(problem || error) && <p role="alert" className="error">{problem || error}</p>}
      <div className="history-actions">
        <button className="save" disabled={busy || !!problem}>حفظ التعديل</button>
        <button type="button" disabled={busy} onClick={cancel}>إلغاء</button>
      </div>
    </form>
  </dialog>
}

