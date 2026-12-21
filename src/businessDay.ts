import { samples, total, type Product, type Sale } from './snacks'
import type { Balance, DebtEntry } from './debts'
import { bill, defaultRates, type Rates, type Session } from './session'

// A day owns its sessions even when play continues past midnight.
export type BusinessDay = {
  openedAt: Date
  closedAt: Date | null
  openingBalances?: Balance[]
  entries?: DebtEntry[]
  pausedAll?: boolean
  products?: Product[]
  sales?: Sale[]
  sessions: Session[]
  revision: number
}

export type Pricing = {
  rates: Record<Session['consoleType'], Rates>
  products: Product[]
  revision: number
}

export type Snapshot = { days: BusinessDay[]; pricing: Pricing }

// Older installations kept the menu on the last day, before price settings existed.
export function initialPricing(day?: BusinessDay | null): Pricing {
  return { rates: defaultRates, products: day?.products ?? samples, revision: 0 }
}

const database = new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open('game-lounge', 2)
  request.onupgradeneeded = () => {
    // Existing installations already have the days store.
    if (!request.result.objectStoreNames.contains('days')) request.result.createObjectStore('days')
    request.result.createObjectStore('settings')
  }
  request.onblocked = () => reject(new Error('blocked'))
  request.onsuccess = () => {
    request.result.onversionchange = () => request.result.close()
    resolve(request.result)
  }
  request.onerror = () => reject(request.error)
})

// Store prices separately so they can be managed even before opening the first day.
export async function accessPricing(next?: Pricing) {
  const db = await database
  return new Promise<Pricing | undefined>((resolve, reject) => {
    const tx = db.transaction('settings', next ? 'readwrite' : 'readonly')
    const store = tx.objectStore('settings')
    const request = store.get('pricing')
    request.onsuccess = () => {
      if (!next) return
      if ((request.result?.revision ?? 0) + 1 !== next.revision) return tx.abort()
      store.put(next, 'pricing')
    }
    tx.oncomplete = () => resolve(next ?? request.result)
    tx.onabort = () => reject(tx.error)
  })
}

// Read the latest day or save a change atomically. IndexedDB preserves Date objects.
export async function accessDay(previous?: BusinessDay | null, next?: BusinessDay) {
  const db = await database
  return new Promise<BusinessDay | null>((resolve, reject) => {
    const transaction = db.transaction('days', next ? 'readwrite' : 'readonly')
    const store = transaction.objectStore('days')
    const request = store.openCursor(null, 'prev')
    let day: BusinessDay | null = null
    request.onsuccess = () => {
      day = request.result?.value ?? null
      if (!next) return
      // Avoid overwriting newer payments from another tab.
      if (day?.revision !== previous?.revision) {
        transaction.abort()
        return
      }
      day = next
      store.put(next, next.revision)
      if (previous && !previous.closedAt) store.delete(previous.revision)
    }
    transaction.oncomplete = () => resolve(day)
    transaction.onabort = () => reject(transaction.error)
  })
}

// Credit counts as cash only on the day it is repaid.
export function receipts(day: BusinessDay) {
  const play = day.sessions.reduce((sum, s) => sum + (s.debtor ? 0 : bill(s)), 0)
  const repayments = day.entries?.reduce((sum, e) => sum + (e.kind === 'repayment' ? e.amount : 0), 0) ?? 0
  const snacks = day.sales?.reduce((sum, sale) => sum + (sale.customer ? 0 : total(sale.lines)), 0) ?? 0
  return play + repayments + snacks
}

// IndexedDB returns the days in the order they were opened, even across midnight.
export async function loadDays() {
  const db = await database
  return new Promise<BusinessDay[]>((resolve, reject) => {
    const request = db.transaction('days').objectStore('days').getAll()
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

// Commit the correction and all affected opening balances together. Advancing
// the latest revision also prevents a stale dashboard from undoing the edit.
export async function saveHistory(days: BusinessDay[], original: BusinessDay[]) {
  const db = await database
  const latest = days[days.length - 1]
  const updated = [...days]
  updated[days.length - 1] = { ...latest, revision: latest.revision + 1 }
  return new Promise<BusinessDay[]>((resolve, reject) => {
    const transaction = db.transaction('days', 'readwrite')
    const store = transaction.objectStore('days')
    const request = store.openCursor(null, 'prev')
    request.onsuccess = () => {
      if (request.result?.key !== latest.revision) {
        transaction.abort()
        return
      }
      store.delete(latest.revision)
      updated.forEach((day, i) => {
        if (day !== original[i]) store.put(day, day.revision)
      })
    }
    transaction.oncomplete = () => resolve(updated)
    transaction.onabort = () => reject(transaction.error)
  })
}

// Both stores must describe the same moment, even if another tab is open.
export async function readSnapshot() {
  const db = await database
  return new Promise<Snapshot>((resolve, reject) => {
    const tx = db.transaction(['days', 'settings'])
    const days = tx.objectStore('days').getAll()
    const prices = tx.objectStore('settings').get('pricing')
    tx.oncomplete = () => resolve({
      days: days.result,
      pricing: prices.result ?? initialPricing(days.result[days.result.length - 1]),
    })
    tx.onabort = () => reject(tx.error)
  })
}

// Check for newer local writes before replacing anything. A failed write rolls
// back both stores, including the clear. Fresh revisions invalidate stale tabs.
export async function restoreSnapshot(snapshot: Snapshot, dayRevision: number, priceRevision: number) {
  const db = await database
  return new Promise<Snapshot>((resolve, reject) => {
    const tx = db.transaction(['days', 'settings'], 'readwrite')
    const days = tx.objectStore('days')
    const settings = tx.objectStore('settings')
    let conflict = false
    const latest = days.openKeyCursor(null, 'prev')
    const prices = settings.get('pricing')
    const restored = {
      days: [...snapshot.days],
      pricing: { ...snapshot.pricing, revision: Math.max(snapshot.pricing.revision, priceRevision) + 1 },
    }
    const last = restored.days.length - 1
    if (last >= 0) {
      const current = restored.days[last]
      restored.days[last] = { ...current, revision: Math.max(current.revision, dayRevision) + 1 }
    }
    // Requests in this transaction run in order, so the latest day is known here.
    prices.onsuccess = () => {
      if ((latest.result?.key ?? 0) !== dayRevision || (prices.result?.revision ?? 0) !== priceRevision) {
        conflict = true
        tx.abort()
        return
      }
      days.clear()
      for (const day of restored.days) days.add(day, day.revision)
      settings.put(restored.pricing, 'pricing')
    }
    tx.oncomplete = () => resolve(restored)
    tx.onabort = () => reject(conflict ? new Error('conflict') : tx.error)
  })
}

// Folder permissions belong to this browser, never to an exported backup.
export async function exportFolder(next?: FileSystemDirectoryHandle | null) {
  const db = await database
  return new Promise<FileSystemDirectoryHandle | undefined>((resolve, reject) => {
    const tx = db.transaction('settings', next === undefined ? 'readonly' : 'readwrite')
    const store = tx.objectStore('settings')
    if (next === null) store.delete('exportFolder')
    else if (next) store.put(next, 'exportFolder')
    const request = store.get('exportFolder')
    tx.oncomplete = () => resolve(request.result)
    tx.onabort = () => reject(tx.error)
  })
}
