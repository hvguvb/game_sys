import './logo.css'
import { Settings } from './Settings'
import { samples } from './snacks'
import { Snacks } from './SnackPanel'
import { Statistics } from './Statistics'
import { balances, cleanName } from './debts'
import { DebtPanel } from './DebtPanel'
import { accessDay, accessPricing, loadDays, receipts, type BusinessDay, type Pricing } from './businessDay'
import { useEffect, useState } from 'react'
import { calculatePrice, defaultRates, hourlyPrice, type Rates, playingMinutes, togglePause, roundPrice, type Session } from './session'
import './App.css'

type CardProps = {
  rates: Rates
  screenNumber: number
  consoleType: Session['consoleType']
  session: Session | null
  enabled: boolean
  pausedAll: boolean
  saveSession: (session: Session) => Promise<boolean>
}

// The day owns the sessions. Each card manages its own form and timer.
function ScreenCard({ rates, screenNumber, consoleType, session, enabled, pausedAll, saveSession }: CardProps) {
  const [controllers, setControllers] = useState<Session['controllers']>(2)
  const [startTime, setStartTime] = useState('')
  const [now, setNow] = useState(() => Date.now())
  const [error, setError] = useState('')
  const [endTime, setEndTime] = useState<Date | null>(null)
  const [credit, setCredit] = useState(false)
  const [customer, setCustomer] = useState('')
  const [extra, setExtra] = useState('')
  const [discount, setDiscount] = useState(0)

  // Update the displayed elapsed time while a session is active; clean up the timer afterward.
  useEffect(() => {
    if (!session || session.pause) return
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
    const hourlyRate = hourlyPrice(rates, controllers)
    void saveSession({ id: `${screenNumber}-${Date.now()}`, screenNumber, consoleType, controllers, startTime: start, rates, hourlyRate, endTime: null, discount: 0, finalAmount: null })
    setNow(Date.now())
    setError('')
  }

  // Only clear the form after the payment has been saved.
  async function confirmPayment() {
    if (!session || !endTime || (credit && !validDebt)) return
    const finished = session.pause ? togglePause(session, session.pause.reason, endTime) : session
    const saved = await saveSession({ ...finished, endTime, discount, debtor: credit ? cleanName(customer) : undefined, finalAmount: due, extraDebt: credit ? extraAmount : 0 })
    if (saved) {
      setEndTime(null)
      setStartTime('')
      setDiscount(0)
    }
  }

  // Calculate the live cost from the current time; clamp negative durations to zero.
  const minutes = session ? playingMinutes(session, new Date(now)) : 0
  const cost = session ? roundPrice(calculatePrice(Math.max(0, minutes), session.hourlyRate)) : 0

  // Freeze the final calculation at the time the operator clicks End session.
  const finalMinutes = session && endTime ? playingMinutes(session, endTime) : 0
  const finalCost = session && endTime ? roundPrice(calculatePrice(finalMinutes, session.hourlyRate)) : 0

  const due = finalCost - discount
  const extraAmount = Number(extra)
  const validExtra = Number.isSafeInteger(extraAmount) && extraAmount >= 0 && extraAmount <= 999999999
  const validDebt = cleanName(customer) && validExtra && due + extraAmount > 0

  return (
    <article className="screen-card">
      <div className="card-header">
        <div><span className="console-type">{consoleType}</span><h3>الشاشة {screenNumber.toLocaleString('en-US')}</h3></div>
        <span className={session?.pause ? 'status paused' : 'status'}>{session?.pause ? 'متوقفة مؤقتاً' : session ? 'مشغولة' : 'متاحة'}</span>
      </div>
      {session ? (
        <div className="card-details">
          <p><span>وقت البداية</span><strong dir="ltr">{session.startTime.toLocaleString('en-US')}</strong></p>
          <p><span>عدد القبضات</span><strong dir="ltr">{session.consoleType} ({session.controllers})</strong></p>
          <p><span>سعر الساعة</span><strong>{session.hourlyRate.toLocaleString('en-US')} ل.س</strong></p>
          <p><span>المدة</span><strong>{Math.floor(minutes)} دقيقة</strong></p>
          <p><span>التكلفة الحالية</span><strong>{cost.toLocaleString('en-US')} ل.س</strong></p>
          <button className="pause-button" disabled={!enabled || pausedAll}
            onClick={() => saveSession(togglePause(session, 'individual', new Date()))}>
            {session.pause ? 'استئناف الجلسة' : 'إيقاف مؤقت'}
          </button>
          <button className="end-button" type="button" onClick={() => { setEndTime(new Date()); setDiscount(0); setCredit(false); setCustomer(''); setExtra('') }}>إنهاء الجلسة</button>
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
                <label><input type="checkbox" checked={credit} onChange={e => setCredit(e.target.checked)} /> تسجيل كدين</label>
                {credit && <div className="session-form">
                  <label>اسم الزبون<input list="customers" value={customer} onChange={e => setCustomer(e.target.value)} /></label>
                  <label>مبلغ إضافي مثل السناكات (اختياري)
                    <input type="number" min="0" max="999999999" value={extra} onChange={e => setExtra(e.target.value)} />
                  </label>
                  <strong>الدين الجديد · {(due + extraAmount).toLocaleString('en-US')} ل.س</strong>
                </div>}
                <div className="discount-actions">
                  <button type="button" disabled={!enabled || (credit && !validDebt)} onClick={confirmPayment}>{credit ? 'تأكيد الدين' : 'تأكيد الدفع'}</button>
                  <button type="button" onClick={() => { setEndTime(null); setDiscount(0) }}>إلغاء</button>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="session-form">
          {/* Match the console and controller count labels in the lounge's spreadsheet. */}
          <fieldset className="controllers">
            <legend>عدد القبضات</legend>
            <div dir="ltr">
              {([1, 2, 3, 4] as const).map(count => (
                <button key={count} type="button" aria-pressed={controllers === count}
                  onClick={() => setControllers(count)}>
                  {consoleType} ({count})
                </button>
              ))}
            </div>
          </fieldset>
          <div className="rate-preview">سعر الساعة <strong>{hourlyPrice(rates, controllers).toLocaleString('en-US')} ل.س</strong></div>
          <label>وقت البداية (اتركه فارغاً للوقت الحالي)
            <input type="datetime-local" value={startTime} onChange={(event) => setStartTime(event.target.value)} />
          </label>
          {error && <p role="alert" className="error">{error}</p>}
          <button type="button" disabled={!enabled || pausedAll} onClick={startSession}>بدء الجلسة</button>
        </div>
      )}
    </article>
  )
}

function App() {
  const [pricing, setPricing] = useState<Pricing>({ rates: defaultRates, products: samples, revision: 0 })
  const [settings, setSettings] = useState<'rates' | 'products' | null>(null)
  const [day, setDay] = useState<BusinessDay | null>(null)
  const [busy, setBusy] = useState(true)
  const [history, setHistory] = useState<BusinessDay[] | null>(null)
  const [warning, setWarning] = useState('')

  useEffect(() => {
    Promise.all([accessDay(), accessPricing()]).then(([saved, prices]) => {
      // Before Settings existed, the latest business day held the product list.
      setPricing(prices ?? { rates: defaultRates, products: saved?.products ?? samples, revision: 0 })
      setDay(saved)
      setBusy(false)
    }).catch(error => setWarning(error?.message === 'blocked'
      ? 'أغلق نوافذ التطبيق الأخرى ثم أعد تحميل الصفحة لتحديث قاعدة البيانات.'
      : 'تعذر تحميل البيانات. تحقق من التخزين المحلي وأعد تحميل الصفحة.'))
  }, [])

  const open = !!day && !day.closedAt
  const pausedAll = open && !!day?.pausedAll
  const active = day?.sessions.filter(session => !session.endTime) ?? []
  const accounts = balances(day?.openingBalances, day?.entries)
  const paid = day ? receipts(day) : 0

  function showDays(days: BusinessDay[]) {
    setDay(days[days.length - 1] ?? null)
    setHistory(days)
  }

  async function openStatistics() {
    setBusy(true)
    setWarning('')
    try {
      showDays(await loadDays())
    } catch {
      setWarning('تعذّر تحميل سجل الجلسات.')
    } finally {
      setBusy(false)
    }
  }

  // Wait for storage before showing a new day, session or payment.
  async function saveDay(change: Omit<BusinessDay, 'revision'>) {
    setBusy(true)
    try {
      setDay(await accessDay(day, { ...change, revision: (day?.revision ?? 0) + 1 }))
      setWarning('')
      return true
    } catch {
      setWarning('تعذر الحفظ. تحقق من التخزين أو أعد تحميل الصفحة إذا كانت مفتوحة في نافذة أخرى.')
      return false
    } finally {
      setBusy(false)
    }
  }

  async function saveSession(session: Session) {
    if (!day || !open || busy) return false
    if (pausedAll && !session.endTime) return false
    const others = day.sessions.filter(item => item.id !== session.id)
    // Save the finished session and its combined debt in one transaction.
    const entries = [...(day.entries ?? [])]
    if (session.debtor && session.endTime) {
      entries.push({ kind: 'charge', sessionId: session.id, name: session.debtor, at: session.endTime,
        amount: (session.finalAmount ?? 0) + (session.extraDebt ?? 0) })
    }
    return saveDay({ ...day, sessions: [...others, session], entries })
  }

  // One timestamp and one database write keep all screens in sync.
  function toggleAll() {
    if (!day || !open || busy) return
    const at = new Date()
    const sessions = day.sessions.map(session => {
      if (session.endTime) return session
      if (pausedAll && session.pause?.reason !== 'all') return session
      return togglePause(session, 'all', at)
    })
    void saveDay({ ...day, sessions, pausedAll: !pausedAll })
  }

  function closeDay() {
    if (!day || !open || active.length || busy) return
    if (window.confirm('هل تريد إغلاق يوم العمل؟ إجمالي المقبوضات ' + paid.toLocaleString('en-US') + ' ل.س')) {
      void saveDay({ ...day, closedAt: new Date() })
    }
  }
  return (
    <main className="app" dir="rtl" lang="ar">
      <header className="header">
        <button className="open-settings" disabled={busy} onClick={() => setSettings('rates')}>
          <span aria-hidden="true">⚙</span> الإعدادات
        </button>
        <div className="lounge-logo" dir="ltr" lang="en">
          <span className="wordmark">J<span>U</span>E-GO</span>
          <span className="logo-caption">PlayStation</span>
        </div>
        <h1>{history ? 'الإحصائيات' : 'إدارة الصالة'}</h1>
        <nav aria-label="الصفحات">
          <button aria-current={!history ? 'page' : undefined} disabled={busy} onClick={() => setHistory(null)}>إدارة الصالة</button>
          <button aria-current={history ? 'page' : undefined} disabled={busy} onClick={openStatistics}>الإحصائيات</button>
        </nav>
      </header>
      {settings && <Settings pricing={pricing} focusProducts={settings === 'products'}
        close={() => setSettings(null)} saved={next => { setPricing(next); setSettings(null) }} />}
      {warning && <p role="alert" className="error">{warning}</p>}
      {history ? <Statistics days={history} busy={busy} setBusy={setBusy} saved={showDays} /> : <>
      <section className="business-day" aria-label="يوم العمل">
        <div aria-live="polite">
          <strong>{open ? 'يوم العمل مفتوح' : day ? 'آخر يوم عمل مغلق' : busy ? 'جارٍ التحميل…' : 'يوم العمل مغلق'}</strong>
          {day && <>
            <p>الافتتاح <bdi dir="ltr">{day.openedAt.toLocaleString('en-GB')}</bdi></p>
            {day.closedAt && <p>الإغلاق <bdi dir="ltr">{day.closedAt.toLocaleString('en-GB')}</bdi></p>}
            <p>الجلسات المكتملة {day.sessions.length - active.length} · المقبوضات {paid.toLocaleString('en-US')} ل.س</p>
          </>}
          {pausedAll && <p className="pause-note">الشاشات متوقفة مؤقتاً. استأنف الكل لبدء جلسات جديدة.</p>}
          {active.length > 0 && <p>أنهِ الجلسات النشطة قبل إغلاق يوم العمل ({active.length}).</p>}
        </div>
        <DebtPanel accounts={accounts} enabled={open && !busy}
          record={entry => day && open && !busy
            ? saveDay({ ...day, entries: [...(day.entries ?? []), { ...entry, postedRevision: day.revision + 1 }] })
            : Promise.resolve(false)} />
        <div className="day-actions">
          <button disabled={busy || open} onClick={() => saveDay({ openedAt: new Date(), closedAt: null, sessions: [], openingBalances: accounts })}>فتح يوم العمل</button>
          {open && <button className="pause-all" disabled={busy} onClick={toggleAll}>
            {pausedAll ? 'استئناف الكل' : 'إيقاف الكل مؤقتاً'}
          </button>}
          <button disabled={busy || !open || active.length > 0} onClick={closeDay}>إغلاق يوم العمل</button>
        </div>
      </section>
      {day && <Snacks key={day.openedAt.getTime()} day={day} busy={busy} save={saveDay}
        products={pricing.products} manage={() => setSettings('products')} />}
      <section aria-labelledby="screens-title">
        <h2 id="screens-title">الشاشات</h2>
        {/* Screens 1–6 are PS4; screen 7 is PS5. */}
        <div className="screens-grid">
          {[1, 2, 3, 4, 5, 6, 7].map((number) => (
            <ScreenCard key={number} pausedAll={pausedAll} enabled={open && !busy} saveSession={saveSession}
              session={active.find(item => item.screenNumber === number) ?? null}
              rates={pricing.rates[number === 7 ? 'PS5' : 'PS4']} screenNumber={number} consoleType={number === 7 ? 'PS5' : 'PS4'} />
          ))}
        </div>
      </section>
      </>}
    </main>
  )
}

export default App





