import { useEffect, useState } from 'react'
import { calculatePrice, getDurationMinutes, roundPrice, type Session } from './session'
import './App.css'

function localDateTime(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function ScreenCard({ screenNumber, consoleType }: { screenNumber: number; consoleType: Session['consoleType'] }) {
  const [controllers, setControllers] = useState<Session['controllers']>(2)
  const [startTime, setStartTime] = useState(() => localDateTime(new Date()))
  const [session, setSession] = useState<Session | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [error, setError] = useState('')

  useEffect(() => {
    if (!session) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [session])

  function startSession() {
    const start = new Date(startTime)
    if (Number.isNaN(start.getTime()) || start.getTime() > Date.now()) {
      setError('اختر وقت بداية صحيحاً، لا يتجاوز الوقت الحالي.')
      return
    }
    const baseRate = consoleType === 'PS4' ? 14000 : 17000
    const hourlyRate = baseRate + (controllers <= 2 ? 0 : controllers === 3 ? 2500 : 5000)
    setSession({ id: `${screenNumber}-${Date.now()}`, screenNumber, consoleType, controllers, startTime: start, hourlyRate, endTime: null, discount: 0, finalAmount: null })
    setNow(Date.now())
    setError('')
  }

  const minutes = session ? getDurationMinutes(session.startTime, new Date(now)) : 0
  const cost = session ? roundPrice(calculatePrice(Math.max(0, minutes), session.hourlyRate)) : 0

  return (
    <article className="screen-card">
      <div className="card-header">
        <div><span className="console-type">{consoleType}</span><h3>الشاشة {screenNumber.toLocaleString('ar-SY')}</h3></div>
        <span className="status">{session ? 'مشغولة' : 'متاحة'}</span>
      </div>
      {session ? (
        <div className="card-details">
          <p><span>وقت البداية</span><strong dir="ltr">{session.startTime.toLocaleString('ar-SY')}</strong></p>
          <p><span>عدد القبضات</span><strong>{session.controllers}</strong></p>
          <p><span>سعر الساعة</span><strong>{session.hourlyRate.toLocaleString('ar-SY')} ل.س</strong></p>
          <p><span>المدة</span><strong>{Math.floor(minutes)} دقيقة</strong></p>
          <p><span>التكلفة الحالية</span><strong>{cost.toLocaleString('ar-SY')} ل.س</strong></p>
        </div>
      ) : (
        <div className="session-form">
          <label>عدد القبضات
            <select value={controllers} onChange={(event) => setControllers(Number(event.target.value) as Session['controllers'])}>
              <option value={1}>١</option><option value={2}>٢</option><option value={3}>٣</option><option value={4}>٤</option>
            </select>
          </label>
          <label>وقت البداية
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
