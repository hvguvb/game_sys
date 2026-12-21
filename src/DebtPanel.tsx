import bag from './assets/valley/bag.png'
import { ChevronLeft } from 'lucide-react'
import { useRef, useState } from 'react'
import { cleanName, type Balance, type DebtEntry } from './debts'

type Props = {
  accounts: Balance[]
  enabled: boolean
  record: (entry: DebtEntry) => Promise<boolean>
}

export function DebtPanel({ accounts, enabled, record }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [failed, setFailed] = useState(false)
  const total = accounts.reduce((sum, account) => sum + account.amount, 0)

  // A cancelled entry must not reappear for the next customer.
  function clearDraft() {
    setName('')
    setAmount('')
    setFailed(false)
  }

  // A repayment always clears the customer's entire outstanding balance.
  async function submit(account: Balance, kind: DebtEntry['kind']) {
    if (!enabled) return
    if (kind === 'repayment' && !window.confirm(`تأكيد استلام كامل دين ${account.name} بقيمة ${account.amount.toLocaleString('en-US')} ل.س؟`)) return
    const saved = await record({ ...account, kind, at: new Date() })
    setFailed(!saved)
    if (saved && kind === 'charge') clearDraft()
  }

  return (
    <>
      <button className="debts-button metric" onClick={() => dialog.current?.showModal()}>
        <img src={bag} alt="" />
        <span>ديون الزبائن<strong>{total.toLocaleString('en-US')} <small>ل.س</small></strong></span>
        <ChevronLeft className="chevron" />
      </button>
      <datalist id="customers">
        {accounts.map(account => <option key={account.name} value={account.name} />)}
      </datalist>
      <dialog ref={dialog} className="debts" aria-labelledby="debts-title" onClose={clearDraft}>
        <div className="debt-row">
          <h2 id="debts-title">ديون الزبائن</h2>
          <button onClick={() => dialog.current?.close()}>إغلاق</button>
        </div>
        <strong>إجمالي الديون · {total.toLocaleString('en-US')} ل.س</strong>
        {accounts.length === 0 && <p>لا توجد ديون مستحقة</p>}
        {accounts.map(account => (
          <div className="debt-row" key={account.name}>
            <bdi>{account.name}</bdi>
            <strong>{account.amount.toLocaleString('en-US')} ل.س</strong>
            <button disabled={!enabled} onClick={() => submit(account, 'repayment')}>تسديد كامل</button>
          </div>
        ))}
        <form className="session-form" onSubmit={event => {
          event.preventDefault()
          if (cleanName(name) && Number.isSafeInteger(+amount) && +amount > 0)
            void submit({ name: cleanName(name), amount: +amount }, 'charge')
        }}>
          <label>اسم الزبون<input required list="customers" value={name} onChange={e => setName(e.target.value)} /></label>
          <label>المبلغ (ل.س)<input type="number" required min="1" max="999999999" value={amount} onChange={e => setAmount(e.target.value)} /></label>
          <button disabled={!enabled || !cleanName(name)}>إضافة دين</button>
        </form>
        {!enabled && <p>يمكن تسجيل الديون وتسديدها خلال يوم عمل مفتوح.</p>}
        {failed && <p role="alert" className="error">تعذر حفظ العملية. أعد تحميل الصفحة.</p>}
      </dialog>
    </>
  )
}
