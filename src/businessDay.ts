import type { Product, Sale } from './snacks'
import type { Balance, DebtEntry } from './debts'
import type { Session } from './session'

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

const database = new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open('game-lounge', 1)
  request.onupgradeneeded = () => request.result.createObjectStore('days')
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})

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
