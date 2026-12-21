import * as z from 'zod/mini'
import type { Snapshot } from './businessDay'

// Decode only known timestamp fields. Customer names and product names stay text.
const timestamp = z.pipe(z.iso.datetime({ precision: 3 }), z.transform(value => new Date(value)))
const name = z.string().check(z.refine(value => value.trim().length > 0))
const amount = z.int().check(z.gte(0))
const id = z.int().check(z.positive())
const revision = z.int().check(z.gte(0), z.lt(Number.MAX_SAFE_INTEGER))
const price = z.int().check(z.positive(), z.lte(999999999))
const rates = z.strictObject({ 2: price, 3: price, 4: price })
const product = { id, name, price }
const uniqueIds = (items: { id: number }[]) => new Set(items.map(item => item.id)).size === items.length
const catalog = z.array(z.strictObject(product)).check(
  z.refine(uniqueIds))
const sale = z.strictObject({
  id, at: timestamp, customer: z.optional(name),
  lines: z.array(z.strictObject({ ...product, quantity: id })).check(z.minLength(1), z.refine(uniqueIds)),
})
const entry = z.strictObject({
  name, amount, at: timestamp, kind: z.enum(['charge', 'repayment']),
  saleId: z.optional(id), sessionId: z.optional(name), postedRevision: z.optional(revision),
})
const session = z.strictObject({
  id: name, screenNumber: z.int().check(z.gte(1), z.lte(7)),
  consoleType: z.enum(['PS4', 'PS5']), controllers: z.literal([1, 2, 3, 4]),
  hourlyRate: price, rates: z.optional(rates),
  startTime: timestamp, endTime: z.nullable(timestamp),
  pause: z.optional(z.strictObject({ since: timestamp, reason: z.enum(['individual', 'all']) })),
  pausedMs: z.optional(amount), discount: amount, finalAmount: z.nullable(amount),
  debtor: z.optional(name), extraDebt: z.optional(amount),
}).check(z.refine(s => {
  if (s.consoleType !== (s.screenNumber === 7 ? 'PS5' : 'PS4')) return false
  if (!s.endTime) return s.finalAmount === null && !s.debtor
  return !s.pause && s.finalAmount !== null && s.endTime >= s.startTime
}))

const day = z.strictObject({
  revision, openedAt: timestamp, closedAt: z.nullable(timestamp), pausedAll: z.optional(z.boolean()),
  products: z.optional(catalog), sales: z.optional(z.array(sale).check(z.refine(uniqueIds))), sessions: z.array(session),
  openingBalances: z.optional(z.array(z.strictObject({ name, amount }))),
  entries: z.optional(z.array(entry)),
}).check(z.refine(value => {
  const active = value.sessions.filter(s => !s.endTime)
  return (!value.closedAt || !active.length)
    && new Set(value.sessions.map(s => s.id)).size === value.sessions.length
    && new Set(active.map(s => s.screenNumber)).size === active.length
    && active.every(s => value.pausedAll ? !!s.pause : s.pause?.reason !== 'all')
}))

// File versions are independent of the browser's IndexedDB version.
const format = 'jue-go-backup'
const version = 1
const fileSchema = z.strictObject({
  format: z.literal(format), version: z.literal(version), createdAt: timestamp,
  pricing: z.strictObject({ revision, products: catalog, rates: z.strictObject({ PS4: rates, PS5: rates }) }),
  days: z.array(day).check(z.refine(days => days.every((item, i) =>
    item.revision > (days[i - 1]?.revision ?? 0) && (item.closedAt || i === days.length - 1)))),
})

export type Backup = Snapshot & { createdAt: Date }

export function parseBackup(text: string): Backup {
  return fileSchema.parse(JSON.parse(text))
}

export function backupJson(snapshot: Snapshot, createdAt = new Date().toISOString()) {
  return JSON.stringify({ format, version, createdAt, days: snapshot.days, pricing: snapshot.pricing })
}

export function downloadBackup(snapshot: Snapshot) {
  const createdAt = new Date().toISOString()
  const file = new Blob([backupJson(snapshot, createdAt)], { type: 'application/json' })
  downloadFile('JUE-GO-' + createdAt.replace(/[:.]/g, '-') + '.json', file)
}

export function downloadFile(name: string, file: Blob) {
  const link = document.createElement('a')
  link.download = name
  link.href = URL.createObjectURL(file)
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
