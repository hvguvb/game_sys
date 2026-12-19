import { useState } from 'react'
import type { BusinessDay } from './businessDay'
import { cleanName } from './debts'
import { changeSale, isSettled, total, type Product, type Sale } from './snacks'
import './snacks.css'

type Props = {
  day: BusinessDay
  products: Product[]
  manage: () => void
  busy: boolean
  save: (day: BusinessDay) => Promise<boolean>
}

const money = (value: number) => value.toLocaleString('en-US') + ' ل.س'

export function Snacks({ day, busy, save, products, manage }: Props) {
  const { sales = [], entries = [] } = day
  const [editing, setEditing] = useState<Sale | null>(null)
  const [quantities, setQuantities] = useState<Record<number, number>>({})
  const [credit, setCredit] = useState(false)
  const [name, setName] = useState('')
  const [notice, setNotice] = useState('')
  const menu = editing?.lines ?? products
  const lines = menu.map(item => ({ ...item, quantity: quantities[item.id] ?? 0 }))
    .filter(item => item.quantity > 0)
  const amount = total(lines)
  const customer = editing ? editing.customer : credit ? cleanName(name) : undefined
  const disabled = busy || !!day.closedAt

  // Editing reuses the saved items and payment method.
  function selectSale(sale: Sale | null) {
    setEditing(sale)
    setQuantities(Object.fromEntries(sale?.lines.map(line => [line.id, line.quantity]) ?? []))
    setCredit(false)
    setName('')
    setNotice('')
  }

  async function record(sale: Sale, previous?: Sale) {
    if (disabled) return
    const difference = total(sale.lines) - total(previous?.lines ?? [])
    const paid = !sale.customer || isSettled(sale, entries)
    if (previous && (!sale.lines.length || (paid && difference))) {
      const action = sale.lines.length ? 'تعديل البيع' : 'إلغاء البيع'
      const cash = paid && difference ? (difference > 0 ? ' واستلام ' : ' وإرجاع ') + money(Math.abs(difference)) : ''
      if (!window.confirm('تأكيد ' + action + cash + '؟')) return
    }
    if (await save({ ...day, ...changeSale(sales, entries, sale) })) {
      selectSale(null)
      setNotice(!sale.lines.length ? 'تم إلغاء البيع' : previous ? 'تم تعديل البيع' : 'تم تسجيل البيع')
    }
  }

  return <details className="snacks">
    <summary>السناكات والمشروبات · مبيعات اليوم {money(sales.reduce((sum, s) => sum + total(s.lines), 0))}</summary>
    {!day.closedAt && <>
      <button type="button" disabled={busy || !!editing} onClick={manage}>إدارة المنتجات</button>
      <form onSubmit={e => {
        e.preventDefault()
        if (!amount || (credit && !customer)) return
        const sale = editing ?? { id: Date.now(), at: new Date(), customer }
        void record({ ...sale, lines }, editing ?? undefined)
      }}>
        <h3>{editing ? 'تعديل الكميات · ' + (customer || 'نقداً') : 'بيع جديد'}</h3>
        <div className="snack-grid">
          {menu.map(item => <label key={item.id}>
            <span>{item.name}<small>{money(item.price)}</small></span>
            <input aria-label={'كمية ' + item.name} type="number" min="0" max="9999" placeholder="0"
              value={quantities[item.id] ?? ''}
              onChange={e => { setNotice(''); setQuantities({ ...quantities, [item.id]: Number(e.target.value) || 0 }) }}
              onFocus={e => e.target.select()} />
          </label>)}
        </div>
        <div className="snack-row">
          <strong>المجموع {money(amount)}</strong>
          {!editing && <label><input type="checkbox" checked={credit} onChange={e => setCredit(e.target.checked)} /> تسجيل كدين</label>}
          {credit && <input required list="customers" aria-label="اسم الزبون" placeholder="اسم الزبون" value={name} onChange={e => setName(e.target.value)} />}
          <button className="primary" disabled={disabled || !amount || (credit && !customer)}>{editing ? 'حفظ التعديل' : 'تأكيد البيع'}</button>
          {editing && <button type="button" onClick={() => selectSale(null)}>إلغاء التعديل</button>}
        </div>
      </form>
    </>}
    <span role="status">{notice}</span>
    <h3>سجل مبيعات السناكات</h3>
    {!sales.length && <p>لا توجد مبيعات لهذا اليوم</p>}
    {sales.map(sale => <div className="snack-row" key={sale.id}>
      <bdi>{sale.at.toLocaleTimeString('en-GB')}</bdi>
      <span>{sale.lines.map(i => i.name + ' × ' + i.quantity).join('، ')}</span>
      <strong>{money(total(sale.lines))}</strong>
      <span>{sale.customer ? sale.customer + (isSettled(sale, entries) ? ' · مسدد' : ' · دين') : 'نقداً'}</span>
      {!day.closedAt && <>
        <button disabled={busy || !!editing} onClick={() => selectSale(sale)}>تعديل الكمية</button>
        <button disabled={busy || !!editing} onClick={() => record({ ...sale, lines: [] }, sale)}>إلغاء البيع</button>
      </>}
    </div>)}
  </details>
}
