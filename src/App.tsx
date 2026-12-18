import { useEffect, useState } from 'react'
import { calculatePrice, getDurationMinutes, roundPrice, type Session } from './session'
import './App.css'

// Each screen card keeps its own session and form state.
function ScreenCard({ screenNumber, consoleType }: { screenNumber: number; consoleType: Session['consoleType'] }) {
  const [controllers, setControllers] = useState<Session['controllers']>(2)
  const [startTime, setStartTime] = useState('')
  const [session, setSession] = useState<Session | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [error, setError] = useState('')
  const [endTime, setEndTime] = useState<Date | null>(null)
  const [discount, setDiscount] = useState(0)

  // Update the displayed elapsed time while a session is active; clean up the timer afterward.
  useEffect(() => {
    if (!session) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [session])

  // Use the current time unless the operator entered an earlier start time.
  function startSession() {
    const start = startTime ? new Date(startTime) : new Date()
    if (Number.isNaN(start.getTime()) || start.getTime() > Date.now()) {
      setError('اختر وقت بداية صحيحاً، لا يتجاوز الوقت الحالي.')
      return
    }
    // Save the rate at the start so this session keeps the same rate.
    const baseRate = consoleType === 'PS4' ? 14000 : 17000
    const hourlyRate = baseRate + (controllers <= 2 ? 0 : controllers === 3 ? 2500 : 5000)
    setSession({ id: `${screenNumber}-${Date.now()}`, screenNumber, consoleType, controllers, startTime: start, hourlyRate, endTime: null, discount: 0, finalAmount: null })
    setNow(Date.now())
    setError('')
  }

  // Calculate the live cost from the current time; clamp negative durations to zero.
  const minutes = session ? getDurationMinutes(session.startTime, new Date(now)) : 0
  const cost = session ? roundPrice(calculatePrice(Math.max(0, minutes), session.hourlyRate)) : 0

  // Freeze the final calculation at the time the operator clicks End session.
  const finalMinutes = session && endTime ? Math.max(0, getDurationMinutes(session.startTime, endTime)) : 0
  const finalCost = session && endTime ? roundPrice(calculatePrice(finalMinutes, session.hourlyRate)) : 0

  return (
    <article className="screen-card">
      <div className="card-header">
        <div><span className="console-type">{consoleType}</span><h3>الشاشة {screenNumber.toLocaleString('en-US')}</h3></div>
        <span className="status">{session ? 'مشغولة' : 'متاحة'}</span>
      </div>
      {session ? (
        <div className="card-details">
          <p><span>وقت البداية</span><strong dir="ltr">{session.startTime.toLocaleString('en-US')}</strong></p>
          <p><span>عدد القبضات</span><strong>{session.controllers}</strong></p>
          <p><span>سعر الساعة</span><strong>{session.hourlyRate.toLocaleString('en-US')} ل.س</strong></p>
          <p><span>المدة</span><strong>{Math.floor(minutes)} دقيقة</strong></p>
          <p><span>التكلفة الحالية</span><strong>{cost.toLocaleString('en-US')} ل.س</strong></p>
          <button className="end-button" type="button" onClick={() => { setEndTime(new Date()); setDiscount(0) }}>إنهاء الجلسة</button>
          {/* The payment confirmation can be cancelled without ending the session. */}
          {endTime && (
            <div className="confirmation" role="dialog" aria-modal="true" aria-label={`حساب الشاشة ${screenNumber}`}>
              <div className="confirmation-card">
                <h3>حساب الشاشة {screenNumber}</h3>
                <p>وقت النهاية: <span dir="ltr">{endTime.toLocaleString('en-US')}</span></p>
                <p>المبلغ الأصلي: {finalCost.toLocaleString('en-US')} ل.س</p>
                <p>الخصم: {discount.toLocaleString('en-US')} ل.س</p>
                <div className="discount-actions">
                  <button type="button" disabled={discount >= finalCost} onClick={() => setDiscount(Math.min(finalCost, discount + 500))}>خصم 500</button>
                  <button type="button" disabled={discount === 0} onClick={() => setDiscount(Math.max(0, discount - 500))}>تراجع 500</button>
                </div>
                <p><strong>المطلوب: {(finalCost - discount).toLocaleString('en-US')} ل.س</strong></p>
                <div className="discount-actions">
                  <button type="button" onClick={() => { setSession(null); setEndTime(null); setStartTime(''); setDiscount(0) }}>تأكيد الدفع</button>
                  <button type="button" onClick={() => { setEndTime(null); setDiscount(0) }}>إلغاء</button>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="session-form">
          <label>عدد القبضات
            <select value={controllers} onChange={(event) => setControllers(Number(event.target.value) as Session['controllers'])}>
              <option value={1}>1</option><option value={2}>2</option><option value={3}>3</option><option value={4}>4</option>
            </select>
          </label>
          <label>وقت البداية (اتركه فارغاً للوقت الحالي)
            <input type="datetime-local" value={startTime} onChange={(event) => setStartTime(event.target.value)} />
          </label>
          {error && <p role="alert" className="error">{error}</p>}
          <button type="button" onClick={startSession}>بدء الجلسة</button>
        </div>
      )}
    </article>
  )
}

function App() {
  return (
    <main className="app" dir="rtl" lang="ar">
      <header className="header">
        <p className="eyebrow">GAME LOUNGE</p>
        <h1>إدارة الصالة</h1>
        <p className="subtitle">متابعة شاشات اللعب</p>
      </header>
      <section aria-labelledby="screens-title">
        <h2 id="screens-title">الشاشات</h2>
        {/* Screens 1–6 are PS4; screen 7 is PS5. */}
        <div className="screens-grid">
          {[1, 2, 3, 4, 5, 6, 7].map((number) => (
            <ScreenCard key={number} screenNumber={number} consoleType={number === 7 ? 'PS5' : 'PS4'} />
          ))}
        </div>
      </section>
    </main>
  )
}

export default App




