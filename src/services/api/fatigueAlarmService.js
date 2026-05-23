/**
 * fatigueAlarmService.js
 * Alarme fatigue conducteur — alerte après 8h de conduite continue
 * Détection basée sur le temps en ligne, suggestions de pauses
 */
import { saveToCache, getFromCache } from './offlineCacheService'

const SESSION_KEY = 'livigo_driver_session'
const FATIGUE_THRESHOLDS = [
  { hours: 4,  level: 'warning', message: 'Vous conduisez depuis 4h. Pensez à prendre une courte pause.',        color: '#f59e0b', icon: '⚠️' },
  { hours: 6,  level: 'danger',  message: 'Attention : 6h de conduite. Une pause de 20 min est recommandée.',    color: '#ef4444', icon: '🚨' },
  { hours: 8,  level: 'critical',message: 'ALERTE : 8h de conduite continue. Arrêtez-vous immédiatement.',       color: '#dc2626', icon: '🛑' },
  { hours: 10, level: 'severe',  message: 'DANGER : 10h de conduite. Votre sécurité et celle des clients est en jeu.', color: '#991b1b', icon: '🆘' },
]

export function startDrivingSession() {
  const session = {
    startTime: Date.now(),
    pauseTime: null,
    totalPauseMs: 0,
    alerts: [],
    lastCheckMinute: -1,
  }
  localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  return session
}

export function pauseSession() {
  const session = getSession()
  if (!session || session.pauseTime) return
  session.pauseTime = Date.now()
  localStorage.setItem(SESSION_KEY, JSON.stringify(session))
}

export function resumeSession() {
  const session = getSession()
  if (!session || !session.pauseTime) return
  session.totalPauseMs += Date.now() - session.pauseTime
  session.pauseTime = null
  localStorage.setItem(SESSION_KEY, JSON.stringify(session))
}

export function endSession() {
  const session = getSession()
  localStorage.removeItem(SESSION_KEY)
  return session
}

export function getSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    return raw ? JSON.parse(raw) : null
  } catch { return null }
}

export function getDrivingHours() {
  const session = getSession()
  if (!session) return 0
  const now = Date.now()
  const pausedMs = session.totalPauseMs + (session.pauseTime ? now - session.pauseTime : 0)
  const activeMs = now - session.startTime - pausedMs
  return activeMs / (1000 * 60 * 60)
}

export function getDrivingStats() {
  const session = getSession()
  if (!session) return null
  const hours = getDrivingHours()
  const minutes = Math.floor((hours % 1) * 60)
  const hoursInt = Math.floor(hours)
  return {
    hours,
    display: `${hoursInt}h ${minutes.toString().padStart(2,'0')}m`,
    isPaused: !!session.pauseTime,
    totalPauseMs: session.totalPauseMs,
  }
}

export function checkFatigueAlert() {
  const hours = getDrivingHours()
  // Trouver le seuil le plus élevé atteint
  const reached = FATIGUE_THRESHOLDS.filter(t => hours >= t.hours)
  if (reached.length === 0) return null
  const current = reached[reached.length - 1]
  // Ne répéter l'alerte que toutes les 30 minutes après déclenchement
  const session = getSession()
  const alertKey = `alert_${current.hours}h`
  if (session?.alerts?.includes(alertKey)) return null
  // Marquer l'alerte comme envoyée
  if (session) {
    session.alerts = [...(session.alerts || []), alertKey]
    localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  }
  return current
}

export function getFatigueLevel() {
  const hours = getDrivingHours()
  if (hours < 4)  return { level: 'ok',       pct: (hours/4)*100,  color: '#22c55e' }
  if (hours < 6)  return { level: 'warning',   pct: (hours/8)*100,  color: '#f59e0b' }
  if (hours < 8)  return { level: 'danger',    pct: (hours/8)*100,  color: '#ef4444' }
  return               { level: 'critical',    pct: 100,            color: '#dc2626' }
}

export function getRestRecommendation(hours) {
  if (hours < 4)  return null
  if (hours < 6)  return { duration: 10, type: 'micro-pause', message: '10 min de pause recommandées' }
  if (hours < 8)  return { duration: 20, type: 'pause',       message: '20 min de pause obligatoires' }
  return               { duration: 45, type: 'repos',         message: '45 min minimum — sécurité prioritaire' }
}

export { FATIGUE_THRESHOLDS }
