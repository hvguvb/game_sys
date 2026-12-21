import './logo.css'
import { ThemeToggle } from './ThemeToggle'
import calendar from './assets/valley/calendar.png'
import coin from './assets/valley/coin.png'
import trophy from './assets/valley/trophy.png'
import gamepad from './assets/valley/gamepad.png'
import monitor from './assets/valley/monitor.png'
import { exportDay } from './closeDay'
import { Settings } from './Settings'
import { Snacks } from './SnackPanel'
import { Statistics } from './Statistics'
import { balances, cleanName } from './debts'
import { DebtPanel } from './DebtPanel'
import { accessDay, accessPricing, initialPricing, loadDays, receipts, type BusinessDay, type Pricing, type Snapshot } from './businessDay'
import { ChartNoAxesColumn, Clock3, CirclePause, LayoutGrid, Pause, Pencil, Play, Power, Settings2, Square, X } from 'lucide-react'
import { duration } from './reports'
import { useEffect, useRef, useState } from 'react'
import { calculatePrice, hourlyPrice, type Rates, playingMinutes, togglePause, roundPrice, type Session } from './session'
import './App.css'

// Only the clock needs to refresh when all screens are free.
function Clock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(interval)
  }, [])
  return <div className="clock">
    <strong dir="ltr">{now.toLocaleTimeString('en-GB')}</strong>
    <span>{now.toLocaleDateString('ar-SY-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
  </div>
}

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
  const [customTime, setCustomTime] = useState(false)
  const checkout = useRef<HTMLDialogElement>(null)
  const [now, setNow] = useState(() => Date.now())
  const [error, setError] = useState('')
  const [endTime, setEndTime] = useState<Date | null>(null)
  const [credit, setCredit] = useState(false)
  const [customer, setCustomer] = useState('')
  const [extra, setExtra] = useState('')
  const [discount, setDiscount] = useState(0)

  useEffect(() => {
    if (endTime) checkout.current?.showModal()
  }, [endTime])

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
    const id = crypto.getRandomValues(new Uint32Array(3)).join('-')
    void saveSession({ id, screenNumber, consoleType, controllers, startTime: start, rates, hourlyRate, endTime: null, discount: 0, finalAmount: null })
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
      setCustomTime(false)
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
    <article className="screen-card" data-console={consoleType} aria-label={`الشاشة ${screenNumber}`}
      data-state={!session ? 'free' : session.pause ? 'paused' : 'running'}>
      <div className="card-header">
        <img src={monitor} alt="" />
        <h3>الشاشة {screenNumber}</h3>
        <span className="console-type">{consoleType}</span>
        <span className="status">{session?.pause ? 'متوقفة مؤقتاً' : session ? 'مشغولة' : 'متاحة'}</span>
      </div>
      {session ? (
        <div className="card-details">
          <div className="play-meter">
            <div>وقت اللعب<strong dir="ltr">{duration(minutes)}</strong></div>
            <div>التكلفة الحالية<strong>{cost.toLocaleString('en-US')} <small>ل.س</small></strong></div>
          </div>
          <div className="session-facts">
            <span title={session.startTime.toLocaleString('en-GB')}><Clock3 /> <bdi>{session.startTime.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</bdi></span>
            <span><img src={gamepad} alt="" /><bdi>{session.consoleType} ({session.controllers})</bdi></span>
            <span>{session.hourlyRate.toLocaleString('en-US')} ل.س/س</span>
          </div>
          <div className="session-actions">
            <button className="pause-button" disabled={!enabled || pausedAll}
              onClick={() => saveSession(togglePause(session, 'individual', new Date()))}>
              {session.pause ? <><Play /> استئناف الجلسة</> : <><Pause /> إيقاف مؤقت</>}
            </button>
            <button className="end-button" disabled={!enabled} type="button" onClick={() => { setEndTime(new Date()); setDiscount(0); setCredit(false); setCustomer(''); setExtra('') }}>
              <Square /> إنهاء الجلسة
            </button>
          </div>
          {/* Native dialog keeps keyboard focus on the bill and supports Escape. */}
          {endTime && (
            <dialog ref={checkout} className="confirmation" onCancel={() => setEndTime(null)} aria-label={`حساب الشاشة ${screenNumber}`}>
              <div className="confirmation-card">
                <h3>حساب الشاشة {screenNumber}</h3>
                <p>وقت البداية <bdi>{session.startTime.toLocaleString('en-GB')}</bdi></p>
                <p>وقت النهاية <bdi>{endTime.toLocaleString('en-GB')}</bdi></p>
                <p>مدة اللعب <bdi>{duration(finalMinutes)}</bdi></p>
                <p>المبلغ الأصلي <b>{finalCost.toLocaleString('en-US')} ل.س</b></p>
                <p>الخصم <b>{discount.toLocaleString('en-US')} ل.س</b></p>
                <div className="discount-actions">
                  <button type="button" disabled={discount >= finalCost} onClick={() => setDiscount(Math.min(finalCost, discount + 500))}>خصم 500</button>
                  <button type="button" disabled={discount === 0} onClick={() => setDiscount(Math.max(0, discount - 500))}>تراجع 500</button>
                </div>
                <p className="due"><strong>المطلوب: {(finalCost - discount).toLocaleString('en-US')} ل.س</strong></p>
                <label className="credit"><input type="checkbox" checked={credit} onChange={e => setCredit(e.target.checked)} /> تسجيل كدين</label>
                {credit && <div className="session-form">
                  <label>اسم الزبون<input list="customers" value={customer} onChange={e => setCustomer(e.target.value)} /></label>
                  <label>مبلغ إضافي مثل السناكات (اختياري)
                    <input type="number" min="0" max="999999999" value={extra} onChange={e => setExtra(e.target.value)} />
                  </label>
                  <strong>الدين الجديد · {(due + extraAmount).toLocaleString('en-US')} ل.س</strong>
                </div>}
                <div className="discount-actions checkout-actions">
                  <button type="button" disabled={!enabled || (credit && !validDebt)} onClick={confirmPayment}>{credit ? 'تأكيد الدين' : 'تأكيد الدفع'}</button>
                  <button type="button" onClick={() => { setEndTime(null); setDiscount(0) }}>إلغاء</button>
                </div>
              </div>
            </dialog>
          )}
        </div>
      ) : (
        <div className="session-form setup">
          {/* Match the console and controller count labels in the lounge's spreadsheet. */}
          <fieldset className="controllers">
            <legend><img src={gamepad} alt="" /> عدد القبضات</legend>
            <div dir="ltr">
              {([1, 2, 3, 4] as const).map(count => (
                <button key={count} type="button" aria-pressed={controllers === count}
                  onClick={() => setControllers(count)}>
                  {consoleType} ({count})
                </button>
              ))}
            </div>
          </fieldset>
          <div className="rate-preview"><strong>{hourlyPrice(rates, controllers).toLocaleString('en-US')}</strong> ل.س / ساعة</div>
          {customTime ? <div className="custom-time">
            <input aria-label="وقت البداية" type="datetime-local" value={startTime}
              onChange={event => { setStartTime(event.target.value); setError('') }} />
            <button aria-label="استخدام الوقت الحالي" onClick={() => { setCustomTime(false); setStartTime(''); setError('') }}><X /></button>
          </div> : <button type="button" className="set-time" aria-label="تعديل وقت البداية" onClick={() => setCustomTime(true)}>
            <Clock3 /> وقت البداية <strong>الآن</strong><Pencil />
          </button>}
          {error && <p role="alert" className="error">{error}</p>}
          <button type="button" className="start" disabled={!enabled || pausedAll} onClick={startSession}><Play /> بدء الجلسة</button>
        </div>
      )}
    </article>
  )
}

function App() {
  const [pricing, setPricing] = useState<Pricing>(() => initialPricing())
  const [restoreCount, setRestoreCount] = useState(0)
  const [restored, setRestored] = useState(false)
  const [settings, setSettings] = useState<'rates' | 'products' | null>(null)
  const [day, setDay] = useState<BusinessDay | null>(null)
  const [busy, setBusy] = useState(true)
  const [history, setHistory] = useState<BusinessDay[] | null>(null)
  const [exportStatus, setExportStatus] = useState('')
  const [warning, setWarning] = useState('')

  useEffect(() => {
    Promise.all([accessDay(), accessPricing()]).then(([saved, prices]) => {
      setPricing(prices ?? initialPricing(saved))
      setDay(saved)
      setBusy(false)
    }).catch(error => setWarning(error?.message === 'blocked'
      ? 'أغلق نوافذ التطبيق الأخرى ثم أعد تحميل الصفحة لتحديث قاعدة البيانات.'
      : 'تعذر تحميل البيانات. تحقق من التخزين المحلي وأعد تحميل الصفحة.'))
  }, [])

  const open = !!day && !day.closedAt
  const pausedAll = open && !!day?.pausedAll
  const active = day?.sessions.filter(session => !session.endTime) ?? []
  const paused = active.filter(session => session.pause).length
  const accounts = balances(day?.openingBalances, day?.entries)
  const paid = day ? receipts(day) : 0

  // Reset timers and unfinished forms so no old screen state survives a restore.
  function applyBackup(snapshot: Snapshot) {
    setExportStatus('')
    setDay(snapshot.days[snapshot.days.length - 1] ?? null)
    setPricing(snapshot.pricing)
    setHistory(null)
    setWarning('')
    setSettings(null)
    setRestoreCount(count => count + 1)
    setRestored(true)
  }

  function showDays(days: BusinessDay[]) {
    setExportStatus('')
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
      const saved = await accessDay(day, { ...change, revision: (day?.revision ?? 0) + 1 })
      setDay(saved)
      if (saved?.closedAt) await saveFiles(saved)
      else setExportStatus('')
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

  // File errors never reopen a committed day or repeat a payment.
  async function saveFiles(closed: BusinessDay) {
    setBusy(true)
    setExportStatus('جارٍ تجهيز النسخة والتقرير…')
    try {
      setExportStatus(await exportDay(closed))
    } catch {
      setExportStatus('أُغلق يوم العمل ولكن تعذّر تجهيز الملفين. أعد المحاولة.')
    } finally {
      setBusy(false)
    }
  }

  function closeDay() {
    if (!day || !open || active.length || busy) return
    if (window.confirm('هل تريد إغلاق يوم العمل؟ إجمالي المقبوضات ' + paid.toLocaleString('en-US') + ' ل.س')) {
      void saveDay({ ...day, closedAt: new Date() })
    }
  }
  return (
    <main key={restoreCount} className="app" dir="rtl" lang="ar">
      <header className="header">
        <div className="lounge-logo" dir="ltr" lang="en">
          <span className="wordmark">J<span>U</span>E-GO</span>
          <span className="logo-caption">PlayStation</span>
        </div>
        <h1 className="sr-only">{history ? 'الإحصائيات' : 'إدارة الصالة'}</h1>
        <nav aria-label="الصفحات">
          <button aria-current={!history ? 'page' : undefined} disabled={busy} onClick={() => setHistory(null)}><LayoutGrid /> إدارة الصالة</button>
          <button aria-current={history ? 'page' : undefined} disabled={busy} onClick={openStatistics}><ChartNoAxesColumn /> الإحصائيات</button>
        </nav>
        <Clock />
        <div className="header-actions">
          <ThemeToggle />
          <button className="open-settings" disabled={busy} onClick={() => setSettings('rates')}>
            <Settings2 /> الإعدادات
          </button>
        </div>
      </header>
      {settings && <Settings restored={applyBackup} pricing={pricing} focusProducts={settings === 'products'}
        close={() => setSettings(null)} saved={next => { setPricing(next); setSettings(null) }} />}
      {restored && <p className="restore-success" role="status">
        تمت استعادة البيانات والأسعار بنجاح.
        <button onClick={() => setRestored(false)} aria-label="إخفاء الرسالة">×</button>
      </p>}
      {warning && <p role="alert" className="error">{warning}</p>}
      {history ? <Statistics days={history} busy={busy} setBusy={setBusy} saved={showDays} /> : <>
      <section className="business-day" aria-label="يوم العمل">
        <div className="metric day-state" aria-live="polite">
          <img src={calendar} alt="" />
          <div>
            <strong>{open ? 'يوم العمل مفتوح' : day ? 'آخر يوم عمل مغلق' : busy ? 'جارٍ التحميل…' : 'يوم العمل مغلق'}</strong>
            <small>{day ? <>{open ? 'منذ ' : 'أُغلق في '}<bdi>{(day.closedAt ?? day.openedAt).toLocaleString('en-GB', {dateStyle: 'short', timeStyle: 'short'})}</bdi></> : 'افتح يوم العمل لبدء الجلسات'}</small>
          </div>
        </div>
        <div className="metric receipts"><img src={coin} alt="" />
          <div>المقبوضات<strong>{paid.toLocaleString('en-US')} <small>ل.س</small></strong></div>
        </div>
        <div className="metric"><img src={trophy} alt="" />
          <div>الجلسات المكتملة<strong>{(day?.sessions.length ?? 0) - active.length}</strong></div>
        </div>
        <DebtPanel accounts={accounts} enabled={open && !busy}
          record={entry => day && open && !busy
            ? saveDay({ ...day, entries: [...(day.entries ?? []), { ...entry, postedRevision: day.revision + 1 }] })
            : Promise.resolve(false)} />
        {open ? (
          <button className="day-toggle close" disabled={busy || active.length > 0} onClick={closeDay}
            title={active.length ? 'أنهِ جميع الجلسات قبل إغلاق يوم العمل' : undefined}>
            <Power /> إغلاق يوم العمل
          </button>
        ) : (
          <button className="day-toggle" disabled={busy} onClick={() => saveDay({ openedAt: new Date(), closedAt: null, sessions: [], openingBalances: accounts })}>
            <Power /> فتح يوم العمل
          </button>
        )}
      </section>
      <section aria-labelledby="screens-title">
        {day?.closedAt && <div className="day-files">
          <span role="status">{exportStatus || 'ملفات آخر يوم عمل مغلق'}</span>
          <button disabled={busy} onClick={() => saveFiles(day)}>حفظ النسخة والتقرير مجدداً</button>
        </div>}
        <div className="screen-heading">
          <h2 id="screens-title">شاشات اللعب</h2>
          <div className="counts">
            <span>{7 - active.length} متاحة</span>
            <span>{active.length - paused} مشغولة</span>
            <span>{paused} متوقفة</span>
          </div>
          {pausedAll && <p className="pause-note">الشاشات متوقفة مؤقتاً. استأنف الكل لبدء جلسات جديدة.</p>}
          {open && <button className="pause-all" disabled={busy} onClick={toggleAll}>
            {pausedAll ? <><Play /> استئناف الكل</> : <><CirclePause /> إيقاف الكل مؤقتاً</>}
          </button>}
        </div>
        {/* Screen 7 is the only PS5. The last grid slot opens the snack counter. */}
        <div className="screens-grid">
          {[1, 2, 3, 4, 5, 6, 7].map((number) => (
            <ScreenCard key={`${day?.openedAt.getTime()}-${number}`} pausedAll={pausedAll} enabled={open && !busy} saveSession={saveSession}
              session={active.find(item => item.screenNumber === number) ?? null}
              rates={pricing.rates[number === 7 ? 'PS5' : 'PS4']} screenNumber={number} consoleType={number === 7 ? 'PS5' : 'PS4'} />
          ))}
          <Snacks key={day?.openedAt.getTime()} day={day} busy={busy} save={saveDay}
            products={pricing.products} manage={() => setSettings('products')} />
        </div>
      </section>
      </>}
    </main>
  )
}

export default App





