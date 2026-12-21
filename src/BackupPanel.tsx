import { useEffect, useRef, useState } from 'react'
import { downloadBackup, parseBackup, type Backup } from './backup'
import { canChooseFolder, chooseFolder } from './closeDay'
import { exportFolder, readSnapshot, restoreSnapshot, type Snapshot } from './businessDay'
import { balances } from './debts'

type Props = {
  busy: boolean
  setBusy: (busy: boolean) => void
  restored: (snapshot: Snapshot) => void
}

// Count each carried debt only once, using the latest day's balance.
function summary({ days, pricing }: Snapshot) {
  const last = days[days.length - 1]
  const debt = balances(last?.openingBalances, last?.entries).reduce((sum, item) => sum + item.amount, 0)
  return {
    dayRevision: last?.revision ?? 0,
    priceRevision: pricing.revision,
    values: [
      days.length,
      days.reduce((sum, day) => sum + day.sessions.length, 0),
      last?.sessions.filter(s => !s.endTime).length ?? 0,
      days.reduce((sum, day) => sum + (day.sales?.length ?? 0), 0),
      pricing.products.length,
      debt,
    ],
  }
}

const labels = ['أيام العمل', 'كل الجلسات', 'منها غير منتهية', 'عمليات بيع السناكات', 'المنتجات', 'الديون المتبقية (ل.س)']

export function BackupPanel({ busy, setBusy, restored }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<{
    file: string; backup: Backup; current: ReturnType<typeof summary>
  } | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const imported = preview && summary(preview.backup)

  const [folder, setFolder] = useState('')
  useEffect(() => {
    exportFolder().then(dir => setFolder(dir?.name ?? '')).catch(() => setError('تعذّر قراءة مجلد الحفظ.'))
  }, [])

  async function changeFolder(reset: boolean) {
    setBusy(true)
    setError('')
    try {
      const dir = await (reset ? exportFolder(null) : chooseFolder())
      setFolder(dir?.name ?? '')
    } catch (reason) {
      if (!(reason instanceof DOMException && reason.name === 'AbortError'))
        setError('تعذّر اختيار المجلد. تأكد من صلاحية الكتابة وحاول مجدداً.')
    } finally {
      setBusy(false)
    }
  }

  async function download() {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      downloadBackup(await readSnapshot())
      setNotice('بدأ تنزيل النسخة. احتفظ بالملف في مكان آمن خارج هذا الجهاز.')
    } catch {
      setError('تعذر إنشاء النسخة الاحتياطية. تحقق من التخزين المحلي.')
    } finally {
      setBusy(false)
    }
  }

  // Choosing a file only previews it. No data is written until confirmation.
  async function inspect(file: File) {
    setPreview(null)
    setError('')
    setNotice('')
    setBusy(true)
    try {
      const backup = parseBackup(await file.text())
      const current = summary(await readSnapshot())
      setPreview({ file: file.name, backup, current })
    } catch {
      setError('تعذرت قراءة النسخة. اختر ملف JSON سليماً صادراً عن التطبيق. لم تتغير بياناتك.')
    } finally {
      setBusy(false)
    }
  }

  async function restore() {
    if (!preview || busy) return
    setBusy(true)
    setError('')
    const { backup, current } = preview
    try {
      const result = await restoreSnapshot(backup, current.dayRevision, current.priceRevision)
      restored(result)
    } catch (reason) {
      setError(reason instanceof Error && reason.message === 'conflict'
        ? 'تغيرت البيانات منذ المعاينة. اختر الملف مجدداً لمراجعة الأرقام الجديدة.'
        : 'فشلت الاستعادة. بقيت البيانات الحالية محفوظة. تحقق من المساحة المتاحة.')
      setPreview(null)
    } finally {
      setBusy(false)
    }
  }

  return <section className="backup">
    {!preview && <>
      <h3>الحفظ التلقائي عند إغلاق يوم العمل</h3>
      <p>{folder ? <>المجلد <bdi>{folder}</bdi> · النسخ في Backups والتقارير في Reports</>
        : 'يتم تنزيل ملف ZIP واحد يحتوي على نسخة JSON وتقرير Excel لكل يوم عمل.'}</p>
      {canChooseFolder && <div className="backup-actions">
        <button disabled={busy} onClick={() => changeFolder(false)}>{folder ? 'تغيير المجلد' : 'اختيار مجلد الحفظ'}</button>
        {folder && <button disabled={busy} onClick={() => changeFolder(true)}>استخدام التنزيلات</button>}
      </div>}
      <h3>النسخ والاستعادة يدوياً</h3>
    </>}
    {!preview && <p>تشمل النسخة كل البيانات المحفوظة، بما فيها الجلسات والديون والأسعار.</p>}
    <div className="backup-actions">
      <button className="save" disabled={busy} onClick={download}>تنزيل نسخة احتياطية</button>
      <button disabled={busy} onClick={() => input.current?.click()}>استعادة من ملف</button>
      <input hidden ref={input} type="file" accept=".json,application/json" aria-label="ملف النسخة الاحتياطية"
        onChange={event => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void inspect(file)
        }} />
    </div>
    {notice && <p role="status">{notice}</p>}
    {error && <p className="error" role="alert">{error}</p>}
    {preview && imported && <>
      <h3>معاينة الاستعادة · <bdi>{preview.backup.createdAt.toLocaleString('en-GB')}</bdi></h3>
      <bdi className="backup-name">{preview.file}</bdi>
      <table>
        <thead><tr><th>البيانات</th><th>الحالية</th><th>النسخة</th></tr></thead>
        <tbody>{labels.map((label, index) => <tr key={label}>
          <th scope="row">{label}</th>
          <td>{preview.current.values[index].toLocaleString('en-US')}</td>
          <td>{imported.values[index].toLocaleString('en-US')}</td>
        </tr>)}</tbody>
      </table>
      <p className="restore-warning">
        <strong>ستحل النسخة محل جميع البيانات الحالية.</strong> نزّل نسخة أولاً للاحتفاظ بها.
        {imported.values[2] > 0 && ' تُحسب المدة من وقت البداية الأصلي وتبقى الجلسات الموقوفة متوقفة.'}
      </p>
      <div className="backup-actions">
        <button disabled={busy} onClick={() => setPreview(null)}>إلغاء الاستعادة</button>
        <button className="replace" disabled={busy} onClick={restore}>تأكيد الاستعادة واستبدال البيانات</button>
      </div>
    </>}
  </section>
}
