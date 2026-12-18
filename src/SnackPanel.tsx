import { useState } from 'react'
import type { BusinessDay } from './businessDay'
import { cleanName } from './debts'
import { changeSale, isSettled, samples, total, type Product, type Sale } from './snacks'
import './snacks.css'

type Props = {
  day: BusinessDay
  busy: boolean
  save: (day: BusinessDay) => Promise<boolean>
}

const money = (value: number) => value.toLocaleString('en-US') + ' ل.س'

export function Snacks({ day, busy, save }: Props) {
  const { products = samples, sales = [], entries = [] } = day
  const [editing, setEditing] = useState<Sale | null>(null)
  const [quantities, setQuantities] = useState<Record<number, number>>({})
  const [credit, setCredit] = useState(false)
  const [name, setName] = useState('')
  const [manage, setManage] = useState(false)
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
    setManage(false)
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

  // Persist the catalog independently of the quantities sold.
  async function updateProduct(item: Product, remove = false) {
    if (disabled) return
    if (remove && !window.confirm('حذف ' + item.name + ' من القائمة؟')) return
    if (!remove && (!item.name || products.some(p => p.id !== item.id && p.name.toLowerCase() === item.name.toLowerCase()))) {
      setNotice('أدخل اسماً غير مكرر')
      return
    }
    const exists = products.some(p => p.id === item.id)
    const next = remove ? products.filter(p => p.id !== item.id)
      : exists ? products.map(p => p.id === item.id ? item : p) : [...products, item]
    if (await save({ ...day, products: next })) {
      setQuantities({})
      setNotice('تم تحديث القائمة')
    }
  }

  return <details className="snacks">
    <summary>السناكات والمشروبات · مبيعات اليوم {money(sales.reduce((sum, s) => sum + total(s.lines), 0))}</summary>
    {!day.closedAt && <>
      <button disabled={busy || !!editing} onClick={() => { setManage(!manage); setNotice('') }}>
        {manage ? 'العودة للبيع' : 'إدارة المنتجات'}
      </button>
      {manage ? [...products, { id: 0, name: '', price: 0 }].map(item =>
        <form className="snack-row" key={item.id || products.length + '-new'} onSubmit={e => {
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          void updateProduct({ id: item.id || Date.now(), name: cleanName(String(data.get('name'))), price: Number(data.get('price')) })
        }}>
          <input aria-label="اسم المنتج" name="name" placeholder="منتج جديد" required defaultValue={item.name} />
          <input aria-label="سعر القطعة" name="price" type="number" required min="1" max="999999999" placeholder="السعر" defaultValue={item.price || ''} />
          <button disabled={busy}>{item.id ? 'حفظ' : 'إضافة'}</button>
          {!!item.id && <button type="button" disabled={busy} onClick={() => updateProduct(item, true)}>حذف</button>}
        </form>
      ) : <form onSubmit={e => {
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
      </form>}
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
