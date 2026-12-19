import { useState } from 'react'
import { duration, money, type reportFor } from './reports'
import './reports.css'

type Report = ReturnType<typeof reportFor>

// The labels show exact figures even when a bar is too short to see.
function Bar({ value, max }: { value: number; max: number }) {
  return <div className="bar-track" aria-hidden="true">
    <div style={{ width: (max ? value / max * 100 : 0) + '%' }} />
  </div>
}

export function ReportOverview({ report }: { report: Report }) {
  const { sales, collected, outstanding, repaid, screens, snacks } = report
  const [bySales, setBySales] = useState(false)
  const longest = Math.max(...screens.map(s => s.minutes))
  const busiest = screens.filter(s => s.minutes === longest).map(s => s.number)
  const maxSales = Math.max(...screens.map(s => s.sales))
  const mostSold = snacks[0]?.quantity ?? 0
  const best = snacks.filter(p => p.quantity === mostSold).map(p => p.name)
  const allSales = sales.PS4 + sales.PS5 + sales.snacks + sales.extras

  return <>
    <div className="report-totals" aria-live="polite">
      <div>إجمالي المبيعات<strong>{money(allSales)}</strong>
        <small>نقداً وعلى الحساب بعد الخصم</small></div>
      <div>المقبوضات الفعلية<strong>{money(collected)}</strong>
        <small>منها تسديد ديون بقيمة {money(repaid)}</small></div>
      <div>الديون المتبقية<strong>{money(outstanding)}</strong>
        <small>الرصيد التراكمي حتى نهاية الفترة</small></div>
    </div>
    <div className="sales-split">
      <span>لعب PS4 <b>{money(sales.PS4)}</b></span>
      <span>لعب PS5 <b>{money(sales.PS5)}</b></span>
      <span>السناكات <b>{money(sales.snacks)}</b></span>
      {sales.extras > 0 && <span>إضافات الجلسات <b>{money(sales.extras)}</b></span>}
    </div>
    <div className="report-charts">
      <section aria-label="أداء الشاشات">
        <div className="chart-heading">
          <h3>أداء الشاشات</h3>
          <select aria-label="مقارنة الشاشات حسب" value={bySales ? 'sales' : 'time'} onChange={e => setBySales(e.target.value === 'sales')}>
            <option value="time">وقت اللعب</option>
            <option value="sales">قيمة اللعب</option>
          </select>
        </div>
        <p>{longest ? 'الأكثر استخداماً: ' + busiest.join('، ') : 'لا توجد جلسات مكتملة'}</p>
        {screens.map(s => <div key={s.number} className="chart-row">
          <span>شاشة {s.number}</span>
          <Bar value={bySales ? s.sales : s.minutes} max={bySales ? maxSales : longest} />
          <bdi>{duration(s.minutes)}</bdi>
          <b>{money(s.sales)}</b>
        </div>)}
      </section>
      <section aria-label="مبيعات السناكات">
        <div className="chart-heading">
          <h3>مبيعات السناكات</h3>
          <span>{snacks.reduce((sum, p) => sum + p.quantity, 0).toLocaleString('en-US')} قطعة</span>
        </div>
        <p>{mostSold ? 'الأكثر مبيعاً: ' + best.join('، ') : 'لا توجد مبيعات سناكات في هذه الفترة'}</p>
        <div className="products-chart">
          {snacks.map((p, index) => <div key={index} className="chart-row">
            <span>{p.name}</span>
            <Bar value={p.quantity} max={mostSold} />
            <span>{p.quantity.toLocaleString('en-US')} قطعة</span>
            <b>{money(p.sales)}</b>
          </div>)}
        </div>
      </section>
    </div>
  </>
}
