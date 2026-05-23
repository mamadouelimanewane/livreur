/**
 * routingService.js
 * Calcul d'itinéraires réels sur les routes via OSRM (gratuit, illimité)
 * avec fallback LocationIQ Directions si clé disponible.
 *
 * OSRM profiles:
 *  - driving  → véhicules motorisés (taxi, moto)
 *  - foot     → piétons
 *  - bike     → vélos
 *
 * Pour les bus on utilise "driving" car OSRM n'a pas de profil transit,
 * mais les routes empruntées sont les mêmes que les bus au Sénégal.
 */

import { decodePolyline } from './locationService'

const LIQ_KEY = import.meta.env.VITE_LOCATIONIQ_API_KEY || ''

// Cache mémoire pour éviter les requêtes répétées
const routeCache = new Map()

// OSRM public instance (gratuit, sans clé, fiable)
const OSRM_BASE = 'https://router.project-osrm.org/route/v1'

function osrmUrl(coords, profile = 'driving') {
  const points = coords.map(([lat, lng]) => `${lng},${lat}`).join(';')
  return `${OSRM_BASE}/${profile}/${points}?overview=full&geometries=geojson&steps=false`
}

function liqUrl(coords) {
  const points = coords.map(([lat, lng]) => `${lng},${lat}`).join(';')
  return `https://us1.locationiq.com/v1/directions/driving/${points}?key=${LIQ_KEY}&overview=full&geometries=polyline`
}

function parseOSRM(data) {
  const r = data.routes?.[0]
  if (!r) return null
  return {
    coords: r.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
    distance: (r.distance / 1000).toFixed(1),
    duration: Math.round(r.duration / 60),
  }
}

function parseLIQ(data) {
  const r = data.routes?.[0]
  if (!r) return null
  return {
    coords: decodePolyline(r.geometry),
    distance: (r.distance / 1000).toFixed(1),
    duration: Math.round(r.duration / 60),
  }
}

/**
 * Fetch route avec retry automatique et timeout
 */
async function fetchWithRetry(url, timeoutMs = 6000, retries = 1) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), timeoutMs)
      const res = await fetch(url, { signal: controller.signal })
      clearTimeout(timer)
      if (res.ok) return await res.json()
    } catch {}
  }
  return null
}

/**
 * Appelle OSRM ou LocationIQ pour un segment de stops
 */
async function _fetchRoute(stops, profile = 'driving') {
  const cacheKey = stops.map(([a, b]) => `${a.toFixed(4)},${b.toFixed(4)}`).join('|') + '|' + profile
  if (routeCache.has(cacheKey)) return routeCache.get(cacheKey)

  // LocationIQ d'abord si clé disponible
  if (LIQ_KEY && LIQ_KEY !== 'placeholder' && LIQ_KEY.length > 10) {
    try {
      const data = await fetchWithRetry(liqUrl(stops), 7000)
      const parsed = data ? parseLIQ(data) : null
      if (parsed?.coords?.length > 1) {
        routeCache.set(cacheKey, parsed)
        return parsed
      }
    } catch {}
  }

  // Fallback OSRM
  try {
    const data = await fetchWithRetry(osrmUrl(stops, profile), 7000)
    const parsed = data ? parseOSRM(data) : null
    if (parsed?.coords?.length > 1) {
      routeCache.set(cacheKey, parsed)
      return parsed
    }
  } catch {}

  return null
}

/**
 * Route simple A → B suivant les vraies routes
 */
export async function getRouteOnRoads(from, to, profile = 'driving') {
  return _fetchRoute([from, to], profile)
}

/**
 * Route multi-arrêts (lignes de bus, etc.)
 * Découpe en segments de 10 points max pour OSRM
 */
export async function getMultiStopRoute(stops, profile = 'driving') {
  if (!stops || stops.length < 2) return null
  if (stops.length === 2) return _fetchRoute(stops, profile)

  // OSRM supporte jusqu'à 100 waypoints mais on limite à 10 pour la fiabilité
  const MAX_WP = 10
  const segments = []
  for (let i = 0; i < stops.length - 1; i += MAX_WP - 1) {
    segments.push(stops.slice(i, Math.min(i + MAX_WP, stops.length)))
  }

  const results = await Promise.all(segments.map(seg => _fetchRoute(seg, profile)))
  const valid = results.filter(Boolean)
  if (valid.length === 0) return null

  // Fusionner les segments (éviter doublons aux jonctions)
  const allCoords = []
  let totalDist = 0
  let totalDur = 0
  for (const r of valid) {
    allCoords.push(...(allCoords.length > 0 ? r.coords.slice(1) : r.coords))
    totalDist += parseFloat(r.distance)
    totalDur += r.duration
  }

  return { coords: allCoords, distance: totalDist.toFixed(1), duration: totalDur }
}

/**
 * Précalcule les tracés d'une liste de lignes de bus EN PARALLÈLE
 * avec chargement progressif (callback appelé à chaque ligne résolue)
 *
 * @param {Array} lines - lignes avec .stops = [[lat,lng],...]
 * @param {Function} onLineReady - (line) appelé dès qu'une ligne est routée
 * @returns {Promise<Array>} toutes les lignes routées
 */
export async function preloadBusLines(lines, onLineReady) {
  const results = await Promise.all(
    lines.map(async (line) => {
      const coords = line.stops.map(s => s.pos)
      const route = await getMultiStopRoute(coords)
      const routed = {
        ...line,
        routedCoords: route?.coords || null,  // null = pas encore chargé
        distance: route?.distance,
        duration: route?.duration,
        loaded: !!route,
      }
      onLineReady?.(routed)
      return routed
    })
  )
  return results
}

export function clearRouteCache() {
  routeCache.clear()
}
