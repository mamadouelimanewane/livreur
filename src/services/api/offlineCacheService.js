/**
 * offlineCacheService.js - Cache offline, sync automatique, mode dégradé
 */

const CACHE_KEY = 'livigo_offline_cache'
const PENDING_KEY = 'livigo_pending_actions'

export function saveToCache(key, data) {
  try {
    const cache = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}')
    cache[key] = { data, ts: Date.now() }
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache))
  } catch {}
}

export function getFromCache(key, maxAgeMs = 24 * 60 * 60 * 1000) {
  try {
    const cache = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}')
    const entry = cache[key]
    if (!entry) return null
    if (Date.now() - entry.ts > maxAgeMs) return null
    return entry.data
  } catch { return null }
}

export function queueAction(action) {
  try {
    const pending = JSON.parse(localStorage.getItem(PENDING_KEY) || '[]')
    pending.push({ ...action, id: Date.now(), ts: new Date().toISOString() })
    localStorage.setItem(PENDING_KEY, JSON.stringify(pending))
  } catch {}
}

export function getPendingActions() {
  try {
    return JSON.parse(localStorage.getItem(PENDING_KEY) || '[]')
  } catch { return [] }
}

export function clearPendingAction(id) {
  try {
    const pending = JSON.parse(localStorage.getItem(PENDING_KEY) || '[]')
    const filtered = pending.filter(a => a.id !== id)
    localStorage.setItem(PENDING_KEY, JSON.stringify(filtered))
  } catch {}
}

export function isOnline() {
  return navigator.onLine !== false
}

export function onNetworkChange(cb) {
  window.addEventListener('online', () => cb(true))
  window.addEventListener('offline', () => cb(false))
  return () => {
    window.removeEventListener('online', () => cb(true))
    window.removeEventListener('offline', () => cb(false))
  }
}

export async function syncPendingActions(syncFn) {
  if (!isOnline()) return 0
  const pending = getPendingActions()
  let synced = 0
  for (const action of pending) {
    try {
      await syncFn(action)
      clearPendingAction(action.id)
      synced++
    } catch {}
  }
  return synced
}
