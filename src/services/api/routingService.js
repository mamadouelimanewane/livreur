/**
 * routingService.js
 * Calcul d'itinéraires réels sur les routes via OSRM (gratuit, illimité)
 * avec fallback LocationIQ Directions si clé disponible.
 *
 * Utilisation :
 *   import { getRouteOnRoads, getMultiStopRoute } from './routingService'
 *
 *   // Trajet simple A → B
 *   const route = await getRouteOnRoads([14.69, -17.44], [14.75, -17.50])
 *   // route.coords = [[lat, lng], ...] suivant les vraies routes
 *   // route.distance = '5.2' (km)
 *   // route.duration = 18 (minutes)
 *
 *   // Trajet multi-arrêts (ligne de bus, etc.)
 *   const stops = [[14.69, -17.44], [14.71, -17.46], [14.75, -17.50]]
 *   const route = await getMultiStopRoute(stops)
 */

import { decodePolyline } from './locationService'

const LIQ_KEY = import.meta.env.VITE_LOCATIONIQ_API_KEY || ''

// Cache pour éviter les requêtes répétées (clé = "lat1,lng1|lat2,lng2")
const routeCache = new Map()

/**
 * Construit l'URL OSRM pour N points
 * coords = [[lat, lng], [lat, lng], ...]
 */
function osrmUrl(coords) {
  const points = coords.map(([lat, lng]) => `${lng},${lat}`).join(';')
  return `https://router.project-osrm.org/route/v1/driving/${points}?overview=full&geometries=geojson&steps=false`
}

/**
 * Construit l'URL LocationIQ pour N points
 */
function liqUrl(coords) {
  const points = coords.map(([lat, lng]) => `${lng},${lat}`).join(';')
  return `https://us1.locationiq.com/v1/directions/driving/${points}?key=${LIQ_KEY}&overview=full&geometries=polyline`
}

/**
 * Parse la réponse OSRM (GeoJSON geometry)
 */
function parseOSRM(data) {
  const r = data.routes?.[0]
  if (!r) return null
  return {
    coords: r.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
    distance: (r.distance / 1000).toFixed(1),
    duration: Math.round(r.duration / 60),
  }
}

/**
 * Parse la réponse LocationIQ (encoded polyline)
 */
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
 * Trajet réel entre 2 ou plusieurs points, en suivant les vraies routes.
 * @param  {[number, number][]} waypoints  Liste de [lat, lng]
 * @returns {Promise<{coords, distance, duration}|null>}
 */
export async function getRouteOnRoads(from, to) {
  return getMultiStopRoute([from, to])
}

/**
 * Trajet multi-arrêts (parfait pour lignes de bus, livraison multi-stops).
 * Divise les grands trajets en segments pour éviter les limites API.
 * @param  {[number, number][]} stops  [[lat, lng], ...]
 * @returns {Promise<{coords, distance, duration}|null>}
 */
export async function getMultiStopRoute(stops) {
  if (!stops || stops.length < 2) return null

  const cacheKey = stops.map(s => s.join(',')).join('|')
  if (routeCache.has(cacheKey)) return routeCache.get(cacheKey)

  // OSRM supporte jusqu'à ~25 waypoints par requête
  // Pour plus, on découpe en segments et on concatène
  const MAX_WP = 20
  if (stops.length <= MAX_WP) {
    const result = await _fetchRoute(stops)
    if (result) routeCache.set(cacheKey, result)
    return result
  }

  // Découpage en segments
  const segments = []
  for (let i = 0; i < stops.length - 1; i += MAX_WP - 1) {
    segments.push(stops.slice(i, i + MAX_WP))
  }

  const results = await Promise.all(segments.map(_fetchRoute))
  const valid = results.filter(Boolean)
  if (valid.length === 0) return null

  // Fusionner les segments
  const allCoords = []
  let totalDist = 0
  let totalDur = 0
  for (const r of valid) {
    if (allCoords.length > 0) {
      // Éviter le doublon du point de jonction
      allCoords.push(...r.coords.slice(1))
    } else {
      allCoords.push(...r.coords)
    }
    totalDist += parseFloat(r.distance)
    totalDur += r.duration
  }

  const merged = { coords: allCoords, distance: totalDist.toFixed(1), duration: totalDur }
  routeCache.set(cacheKey, merged)
  return merged
}

/**
 * Interne — appelle OSRM ou LocationIQ
 */
async function _fetchRoute(stops) {
  // Essayer LocationIQ d'abord si clé disponible
  if (LIQ_KEY && LIQ_KEY !== 'placeholder' && LIQ_KEY.length > 10) {
    try {
      const res = await fetch(liqUrl(stops), { signal: AbortSignal.timeout(8000) })
      if (res.ok) {
        const data = await res.json()
        const parsed = parseLIQ(data)
        if (parsed?.coords?.length > 1) return parsed
      }
    } catch {}
  }

  // Fallback OSRM (gratuit, sans clé, très fiable)
  try {
    const res = await fetch(osrmUrl(stops), { signal: AbortSignal.timeout(8000) })
    if (res.ok) {
      const data = await res.json()
      const parsed = parseOSRM(data)
      if (parsed?.coords?.length > 1) return parsed
    }
  } catch {}

  return null
}

/**
 * Précalcule et cache les itinéraires d'une liste de lignes (bus, etc.)
 * pour les afficher rapidement sans attendre les requêtes.
 * @param {Array<{stops: [number,number][], color: string, name: string}>} lines
 * @returns {Promise<Array<{...line, coords: [number,number][]}>>}
 */
export async function preloadBusLines(lines) {
  return Promise.all(
    lines.map(async (line) => {
      const route = await getMultiStopRoute(line.stops)
      return { ...line, coords: route?.coords || line.stops }
    })
  )
}

/**
 * Vide le cache (utile si les routes changent)
 */
export function clearRouteCache() {
  routeCache.clear()
}
