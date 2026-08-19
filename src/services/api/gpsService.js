/**
 * gpsService.js
 * Abstraction GPS : Capacitor Geolocation sur Android, navigator.geolocation sur web.
 * Capacitor déclenche la vraie popup native Android "Autoriser la localisation".
 */

let CapGeo = null

async function getCapacitorGeo() {
  if (CapGeo) return CapGeo
  try {
    const mod = await import('@capacitor/geolocation')
    CapGeo = mod.Geolocation
  } catch {}
  return CapGeo
}

function isNativeApp() {
  return typeof window !== 'undefined' && (
    window.Capacitor?.isNativePlatform?.() ||
    window.Capacitor?.platform === 'android' ||
    window.Capacitor?.platform === 'ios'
  )
}

/**
 * Demande la permission GPS (popup native Android).
 * Retourne 'granted' | 'denied' | 'prompt'
 */
export async function requestGPSPermission() {
  if (isNativeApp()) {
    const cap = await getCapacitorGeo()
    if (cap) {
      try {
        const result = await cap.requestPermissions()
        return result?.location || 'denied'
      } catch { return 'denied' }
    }
  }
  // Web browser : la permission est demandée implicitement au premier getCurrentPosition
  if (!navigator.geolocation) return 'denied'
  return new Promise(resolve => {
    navigator.permissions?.query({ name: 'geolocation' })
      .then(p => resolve(p.state))
      .catch(() => resolve('prompt'))
  })
}

/**
 * Vérifie si la permission est déjà accordée (sans popup).
 */
export async function checkGPSPermission() {
  if (isNativeApp()) {
    const cap = await getCapacitorGeo()
    if (cap) {
      try {
        const result = await cap.checkPermissions()
        return result?.location || 'prompt'
      } catch { return 'prompt' }
    }
  }
  if (!navigator?.permissions) return 'prompt'
  try {
    const p = await navigator.permissions.query({ name: 'geolocation' })
    return p.state  // 'granted' | 'denied' | 'prompt'
  } catch { return 'prompt' }
}

/**
 * Obtient la position courante.
 * Retourne { lat, lng } ou null si echec.
 */
export async function getCurrentPosition() {
  if (isNativeApp()) {
    const cap = await getCapacitorGeo()
    if (cap) {
      try {
        const pos = await cap.getCurrentPosition({ enableHighAccuracy: true, timeout: 12000 })
        return { lat: pos.coords.latitude, lng: pos.coords.longitude }
      } catch { return null }
    }
  }
  if (!navigator.geolocation) return null
  return new Promise(resolve => {
    navigator.geolocation.getCurrentPosition(
      p => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 12000 }
    )
  })
}

/**
 * Surveille la position en continu.
 * Retourne une fonction cleanup.
 */
export async function watchPosition(onPosition, onError) {
  if (isNativeApp()) {
    const cap = await getCapacitorGeo()
    if (cap) {
      try {
        const watchId = await cap.watchPosition(
          { enableHighAccuracy: true },
          (pos, err) => {
            if (err) { onError?.(err); return }
            onPosition({ lat: pos.coords.latitude, lng: pos.coords.longitude })
          }
        )
        return () => cap.clearWatch({ id: watchId })
      } catch {}
    }
  }
  if (!navigator.geolocation) return () => {}
  const id = navigator.geolocation.watchPosition(
    p => onPosition({ lat: p.coords.latitude, lng: p.coords.longitude }),
    e => onError?.(e),
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 3000 }
  )
  return () => navigator.geolocation.clearWatch(id)
}
