import { strToU8, zipSync } from 'fflate'
import { backupJson, downloadFile } from './backup'
import { exportFolder, readSnapshot, type BusinessDay } from './businessDay'
import { dayReport } from './dayReport'
import { dateKey } from './reports'

type Folder = FileSystemDirectoryHandle & {
  requestPermission(options: { mode: 'readwrite' }): Promise<PermissionState>
}
const picker = window as Window & {
  showDirectoryPicker?: (options: { mode: 'readwrite'; startIn: 'documents' }) => Promise<Folder>
}

export const canChooseFolder = !!picker.showDirectoryPicker

export async function chooseFolder() {
  const folder = await picker.showDirectoryPicker!({ mode: 'readwrite', startIn: 'documents' })
  return exportFolder(folder)
}

async function write(folder: FileSystemDirectoryHandle, subdir: string, name: string, data: Uint8Array) {
  const dir = await folder.getDirectoryHandle(subdir, { create: true })
  const file = await dir.getFileHandle(name, { create: true })
  const stream = await file.createWritable()
  try {
    await stream.write(new Uint8Array(data))
    await stream.close()
  } catch (error) {
    await stream.abort().catch(() => {})
    throw error
  }
}

// Only run after the close transaction commits. The backup includes all business days.
export async function exportDay(closed: BusinessDay) {
  const snapshot = await readSnapshot()
  const day = snapshot.days.find(d => d.revision === closed.revision && d.closedAt && +d.closedAt === Number(closed.closedAt))
  if (!day) throw new Error('Day changed')
  // Keep each export distinct even when the laptop clock repeats a time.
  const suffix = crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8, '0')
  const key = 'JUE-GO-' + dateKey(day.openedAt) + '-' + day.openedAt.toTimeString().slice(0, 8).replaceAll(':', '') + '-' + Date.now() + '-' + suffix
  const json = strToU8(backupJson(snapshot))
  const excel = dayReport(day)
  const backup = key + '.json'
  const report = key + '.xlsx'
  let problem = ''
  try {
    const folder = await exportFolder() as Folder | undefined
    if (folder) {
      if (await folder.requestPermission({ mode: 'readwrite' }) !== 'granted') throw new Error('Permission denied')
      await write(folder, 'Backups', backup, json)
      await write(folder, 'Reports', report, excel)
      return 'تم حفظ النسخة والتقرير في ' + folder.name + ' ضمن Backups و Reports.'
    }
  } catch {
    problem = 'تعذّر حفظ الملفين في المجلد المختار. '
  }
  // One download avoids the browser blocking a second automatic download.
  const zip = zipSync({ [backup]: json, [report]: [excel, { level: 0 }] })
  downloadFile(key + '.zip', new Blob([new Uint8Array(zip)], { type: 'application/zip' }))
  return problem + 'طُلب تنزيل ملف ZIP يجمع نسخة JSON وتقرير Excel. تحقق من التنزيلات وفك الضغط.'
}
