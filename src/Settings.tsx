import { useEffect, useRef, useState, type FormEvent } from 'react'
import { BackupPanel } from './BackupPanel'
import { accessPricing, type Pricing, type Snapshot } from './businessDay'
import { cleanName } from './debts'
import { nextSnackId } from './snacks'
import './settings.css'

type Props = {
  pricing: Pricing
  focusProducts: boolean
  close: () => void
  saved: (next: Pricing) => void
  restored: (snapshot: Snapshot) => void
}

const priceInput = { type: 'number', min: 1, max: 999999999, step: 1, required: true, dir: 'ltr' }

export function Settings({ pricing, focusProducts, close, saved, restored }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [products, setProducts] = useState(pricing.products)
  const [error, setError] = useState('')
  const [backup, setBackup] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    dialog.current?.showModal()
    if (focusProducts) dialog.current?.querySelector<HTMLElement>('.product-list')?.focus()
  }, [focusProducts])

  // Changes stay in the form until the operator saves the whole price list.
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const data = new FormData(event.currentTarget)
    const rates = (consoleType: string) => ({
      2: Number(data.get(consoleType + 2)),
      3: Number(data.get(consoleType + 3)),
      4: Number(data.get(consoleType + 4)),
    })
    const catalog = products.map(({ id }) => ({
      id,
      name: cleanName(String(data.get('name-' + id))),
      price: Number(data.get('price-' + id)),
    }))
    const names = new Set(catalog.map(p => p.name.toLowerCase()))
    if (names.has('') || names.size !== catalog.length) {
      setError('أدخل اسماً مختلفاً لكل منتج.')
      return
    }
    const next = {
      rates: { PS4: rates('PS4'), PS5: rates('PS5') },
      products: catalog,
      revision: pricing.revision + 1,
    }
    setSaving(true)
    try {
      await accessPricing(next)
      saved(next)
    } catch {
      setError('تعذر حفظ الأسعار. أعد تحميل الصفحة وتحقق من التخزين المحلي.')
      setSaving(false)
    }
  }

  return <dialog className="settings" ref={dialog} aria-labelledby="settings-title"
    onCancel={event => { event.preventDefault(); if (!saving) close() }}>
    <div className="settings-title">
      <h2 id="settings-title">الإعدادات</h2>
      <button disabled={saving} onClick={close} aria-label="إغلاق الإعدادات">×</button>
    </div>
    <div className="settings-pages">
      <button disabled={saving} aria-pressed={!backup} onClick={() => setBackup(false)}>الأسعار</button>
      <button disabled={saving} aria-pressed={backup} onClick={() => setBackup(true)}>النسخ الاحتياطي</button>
    </div>
    {backup && <BackupPanel busy={saving} setBusy={setSaving} restored={restored} />}
    <form hidden={backup} onSubmit={submit}>
      <p>الأسعار بالليرة السورية. يسري التعديل على الجلسات والمبيعات الجديدة فقط.</p>
      <fieldset disabled={saving}>
        <legend>سعر الساعة حسب عدد القبضات</legend>
        <div className="rates-grid">
          <span>الجهاز</span><span>1 أو 2</span><span>3</span><span>4</span>
          {(['PS4', 'PS5'] as const).map(type => <div key={type} className="rates-row">
            <strong>{type}</strong>
            {([2, 3, 4] as const).map(count => <input key={count} {...priceInput}
              aria-label={type + ' (' + (count === 2 ? '1-2' : count) + ')'}
              name={type + count} defaultValue={pricing.rates[type][count]} />)}
          </div>)}
        </div>
      </fieldset>
      <fieldset className="product-list" tabIndex={-1} disabled={saving}>
        <legend>السناكات والمشروبات</legend>
        {products.map(item => <div key={item.id} className="product-edit">
          <input required aria-label="اسم المنتج" name={'name-' + item.id} placeholder="اسم المنتج" defaultValue={item.name} />
          <input {...priceInput} aria-label="سعر القطعة" name={'price-' + item.id} placeholder="السعر" defaultValue={item.price || ''} />
          <button type="button" className="remove" onClick={() => setProducts(products.filter(p => p.id !== item.id))}>حذف</button>
        </div>)}
        <button type="button" onClick={() => setProducts([...products, { id: nextSnackId(products), name: '', price: 0 }])}>+ إضافة منتج</button>
      </fieldset>
      <footer>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="save" disabled={saving}>حفظ التغييرات</button>
        <button type="button" disabled={saving} onClick={close}>إلغاء</button>
      </footer>
    </form>
  </dialog>
}
