import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { after, before, test } from 'node:test'
import { unzipSync, strFromU8 } from 'fflate'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const offline = process.env.JUEGO_OFFLINE === '1'
let server, browser
before(async () => {
  if (!offline) server = await preview({ preview: { host: '127.0.0.1', port: 4198 } })
  browser = await chromium.launch({ channel: offline ? 'chrome' : 'msedge' })
})
after(async () => {
  await browser?.close()
  await server?.close()
})

// Each test gets an empty browser profile and a clock we can move across midnight.
async function shift(t) {
  const page = await browser.newPage({ viewport: { width: 1024, height: 640 }, timezoneId: 'Asia/Damascus' })
  const errors = []
  page.on('pageerror', error => errors.push(error))
  page.on('dialog', dialog => dialog.accept())
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [])
  })
  page.setDefaultTimeout(4000)
  const at = time => page.clock.setFixedTime(new Date('2026-12-' + time + '+03:00'))
  const click = name => page.getByRole('button', { name, exact: true }).click()
  const card = n => page.locator('article').nth(n - 1)
  await at('17T17:00:00')
  if (offline) {
    await page.context().setOffline(true)
    page.on('request', request => {
      if (/^https?:/.test(request.url())) errors.push(request.url())
    })
  }
  await page.goto(offline ? new URL('../release/JUE-GO/JUE-GO.html', import.meta.url).href : server.resolvedUrls.local[0])
  await click('فتح يوم العمل')
  await page.locator('.pause-all').waitFor()
  return { page, at, click, card }
}

test('Exact billing boundary with a custom hourly rate', async t => {
  const { page, at, click, card } = await shift(t)
  await click('الإعدادات')
  await page.locator('[name=PS42]').fill('12500')
  await click('حفظ التغييرات')
  await card(1).locator('.start').click()
  const due = async time => {
    await at(time)
    await card(1).locator('.end-button').click()
    const result = await page.locator('.due').innerText()
    await click('إلغاء')
    return result
  }
  assert.match(await due('17T17:40:47.999'), /8,000/)
  assert.match(await due('17T17:40:48.000'), /8,500/)
})

test('Two sales with the same timestamp both count towards cash', async t => {
  const { page, click } = await shift(t)
  await page.locator('.snack-launch').click()
  for (const quantity of ['1', '2']) {
    await page.getByLabel('كمية شيبس').fill(quantity)
    await click('تأكيد البيع')
    await page.getByText('تم تسجيل البيع').waitFor()
    await page.locator('.snacks .snack-title strong').filter({ hasText: quantity === '1' ? '3,000' : '9,000' }).waitFor()
  }
  await page.keyboard.press('Escape')
  await page.locator('.receipts strong').filter({ hasText: '9,000' }).waitFor()
})

test('Closing an unfinished snack sale clears the customer and quantities', async t => {
  const { page } = await shift(t)
  const open = () => page.locator('.snack-launch').click()
  const chips = page.getByLabel('كمية شيبس')
  const credit = page.locator('.snacks input[type=checkbox]')
  await open()
  await chips.fill('2')
  await credit.check()
  await page.locator('.snacks input[list]').fill('Ahmed')
  await page.keyboard.press('Escape')
  await open()
  assert.equal(await credit.isChecked(), false)
  assert.equal(await chips.inputValue(), '')
})

test('Cancelling a manual debt leaves a blank form', async t => {
  const { page, click } = await shift(t)
  const open = () => page.locator('.debts-button').click()
  const name = page.locator('.debts input[list]')
  const amount = page.locator('.debts input[type=number]')
  await open()
  await name.fill('Ahmed')
  await amount.fill('2000')
  await click('إغلاق')
  await open()
  assert.equal(await name.inputValue(), '')
  assert.equal(await amount.inputValue(), '')
})

test('Overnight shift, outage, credit, repayment and backup recovery', async t => {
  const { page, at, click, card } = await shift(t)
  const amounts = async (cash, debt) => {
    await page.locator('.receipts strong').filter({ hasText: cash }).waitFor()
    await page.locator('.debts-button strong').filter({ hasText: debt }).waitFor()
    assert.equal(await page.locator('.receipts strong').innerText(), cash + ' ل.س')
    assert.equal(await page.locator('.debts-button strong').innerText(), debt + ' ل.س')
  }
  await at('17T23:30:00')
  await card(1).locator('.start').click()
  await card(7).getByText('PS5 (4)').click()
  await card(7).locator('.start').click()
  assert.ok(await page.locator('.day-toggle').isDisabled())
  await at('17T23:50:00')
  await card(1).locator('.pause-button').click()
  await at('18T00:00:00')
  await page.locator('.pause-all').click()
  await page.locator('.pause-note').waitFor()
  await page.reload()
  await page.locator('.pause-note').waitFor()
  assert.ok(await card(2).locator('.start').isDisabled())
  await page.evaluate(() => document.fonts.ready)
  assert.ok(await page.evaluate(() => document.querySelector('.screens-grid').getBoundingClientRect().bottom <= innerHeight))
  await at('18T00:10:00')
  await page.locator('.pause-all').click()
  await page.locator('[data-state=running]').waitFor()
  assert.equal(await card(1).getAttribute('data-state'), 'paused')
  await at('18T00:40:00')
  await card(7).locator('.end-button').click()
  await click('خصم 500')
  await click('تأكيد الدفع')
  await card(1).locator('.end-button').click()
  await page.locator('.credit input').check()
  await page.locator('.confirmation input[list]').fill('Ahmed')
  await click('تأكيد الدين')
  await amounts('21,500', '4,500')

  await page.locator('.snack-launch').click()
  await page.getByLabel('كمية شيبس').fill('2')
  await page.locator('.snacks input[type=checkbox]').check()
  await page.locator('.snacks input[list]').fill(' ahmed ')
  await click('تأكيد البيع')
  await page.getByText('تم تسجيل البيع').waitFor()
  await page.keyboard.press('Escape')
  await amounts('21,500', '10,500')

  // Save before repayment so restoring should bring the outstanding debt back.
  const backup = async () => {
    await click('الإعدادات')
    await click('النسخ الاحتياطي')
  }
  await backup()
  const download = page.waitForEvent('download')
  await click('تنزيل نسخة احتياطية')
  const bytes = await readFile(await (await download).path())
  await click('إغلاق الإعدادات')
  const closing = page.waitForEvent('download')
  await click('إغلاق يوم العمل')
  const archive = await closing
  assert.match(archive.suggestedFilename(), /^JUE-GO-2026-12-17-.*\.zip$/)
  const files = unzipSync(await readFile(await archive.path()))
  const file = ext => files[Object.keys(files).find(name => name.endsWith(ext))]
  const auto = JSON.parse(strFromU8(file('.json')))
  assert.ok(auto.days[0].closedAt)
  assert.deepEqual(auto.pricing, JSON.parse(bytes).pricing)
  const sheets = unzipSync(file('.xlsx'))
  assert.match(strFromU8(sheets['xl/worksheets/sheet1.xml']), /<v>21500<\/v>/)
  assert.match(strFromU8(sheets['xl/worksheets/sheet5.xml']), /<v>10500<\/v>/)
  await at('18T17:00:00')
  await click('فتح يوم العمل')
  await page.locator('.pause-all').waitFor()
  await amounts('0', '10,500')
  await page.locator('.debts-button').click()
  await click('تسديد كامل')
  await page.getByText('لا توجد ديون مستحقة').waitFor()
  await page.keyboard.press('Escape')
  await amounts('10,500', '0')
  await click('الإحصائيات')
  await click('كل الأيام')
  assert.deepEqual(await page.locator('.report-totals strong').allTextContents(), ['32,000 ل.س', '32,000 ل.س', '0 ل.س'])
  assert.deepEqual(await page.locator('tbody tr td:first-child bdi').allTextContents(), ['2026-12-17', '2026-12-17'])

  // Correcting a settled session must leave the snack repayment intact.
  const creditRow = page.locator('tbody tr').filter({ hasText: 'Ahmed' })
  await creditRow.getByText('تعديل').click()
  await page.locator('.history-editor input[type=number]').fill('500')
  await click('حفظ التعديل')
  await page.getByText('تم حفظ التعديل').waitFor()
  assert.deepEqual(await page.locator('.report-totals strong').allTextContents(), ['31,500 ل.س', '31,500 ل.س', '0 ل.س'])
  await creditRow.getByText('حذف').click()
  await page.getByText('تم حذف الجلسة').waitFor()
  await click('إدارة الصالة')
  await amounts('6,000', '0')

  await backup()
  const upload = buffer => page.locator('.backup input').setInputFiles({ name: 'test.json', mimeType: 'application/json', buffer })
  await upload(Buffer.from('{}'))
  await page.locator('.backup [role=alert]').waitFor()
  await upload(Buffer.from(file('.json')))
  await page.locator('.backup .replace').click()
  await page.locator('.restore-success').waitFor()
  await page.locator('.day-files').waitFor()
  await page.reload()
  await amounts('21,500', '10,500')
})

// Chrome does not expose its private test directory on file URLs.
if (offline) test('Offline retry after a cancelled folder picker and a restart', async t => {
  const { page, click } = await shift(t)
  await page.evaluate(() => {
    window.showDirectoryPicker = async () => { throw new DOMException('Cancelled', 'AbortError') }
  })
  await click('الإعدادات')
  await click('النسخ الاحتياطي')
  await click('اختيار مجلد الحفظ')
  await click('إغلاق الإعدادات')
  const first = page.waitForEvent('download')
  await click('إغلاق يوم العمل')
  const firstName = (await first).suggestedFilename()
  assert.match(firstName, /\.zip$/)
  await page.reload()
  const retry = page.waitForEvent('download')
  await page.locator('.day-files button').click()
  const secondDownload = await retry
  assert.notEqual(secondDownload.suggestedFilename(), firstName)
  const files = unzipSync(await readFile(await secondDownload.path()))
  assert.equal(Object.keys(files).length, 2)
  const key = Object.keys(files).find(name => name.endsWith('.json'))
  const saved = JSON.parse(strFromU8(files[key]))
  assert.equal(saved.days.length, 1)
  assert.ok(saved.days[0].closedAt)
})
else test('Remember the export folder, save both files, and fall back if permission is lost', async t => {
  const { page, click } = await shift(t)
  // Substitute a browser-private directory for the native picker. No personal files are touched.
  await page.evaluate(() => {
    window.showDirectoryPicker = async () => (await navigator.storage.getDirectory())
      .getDirectoryHandle('JUE-GO', { create: true })
  })
  await click('الإعدادات')
  await click('النسخ الاحتياطي')
  await click('اختيار مجلد الحفظ')
  await page.locator('.backup').getByText('JUE-GO', { exact: true }).waitFor()
  await click('إغلاق الإعدادات')
  await page.reload()
  await click('إغلاق يوم العمل')
  await page.locator('.day-files button:enabled').waitFor()
  assert.match(await page.locator('.day-files').innerText(), /Backups/)
  const names = await page.evaluate(async () => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('JUE-GO')
    const files = []
    for (const name of ['Backups', 'Reports']) {
      const dir = await root.getDirectoryHandle(name)
      for await (const file of dir.values()) if ((await file.getFile()).size) files.push(file.name)
    }
    return files
  })
  assert.equal(names.length, 2)
  assert.match(names[0], /\.json$/)
  assert.match(names[1], /\.xlsx$/)
  await page.evaluate(() => { FileSystemHandle.prototype.requestPermission = async () => 'denied' })
  const fallback = page.waitForEvent('download')
  await page.locator('.day-files button').click()
  assert.match((await fallback).suggestedFilename(), /\.zip$/)
  assert.match(await page.locator('.day-files').innerText(), /ZIP/)
})
