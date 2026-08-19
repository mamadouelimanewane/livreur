import axios from 'axios'

const API_KEY = import.meta.env.VITE_LOCATIONIQ_API_KEY || 'placeholder'
const BASE_URL = 'https://us1.locationiq.com/v1'

const CONGESTED_HOTSPOTS = [
  { name: 'Colobane', lat: 14.6983, lon: -17.4439, multiplier: 1.8, label: 'Trafic très dense' },
  { name: 'Liberté 6 (VDN)', lat: 14.7214, lon: -17.4728, multiplier: 1.5, label: 'Trafic ralenti' },
  { name: 'Avenue Bourguiba', lat: 14.7082, lon: -17.4581, multiplier: 1.4, label: 'Trafic moyen' },
  { name: 'Rond-point Cyrnos (Autoroute)', lat: 14.6853, lon: -17.4331, multiplier: 1.7, label: 'Trafic dense' }
]

function calculateTrafficInfo(coordinates) {
  let maxMultiplier = 1.0
  let hotspotName = null
  let trafficStatus = 'Fluide'
  let color = '#22c55e'

  for (const point of coordinates) {
    const [pLat, pLon] = point
    for (const spot of CONGESTED_HOTSPOTS) {
      const dist = Math.sqrt(Math.pow(pLat - spot.lat, 2) + Math.pow(pLon - spot.lon, 2))
      if (dist < 0.007) {
        if (spot.multiplier > maxMultiplier) {
          maxMultiplier = spot.multiplier
          hotspotName = spot.name
        }
      }
    }
  }

  if (maxMultiplier >= 1.7) {
    trafficStatus = 'Très dense'
    color = '#ef4444'
  } else if (maxMultiplier >= 1.4) {
    trafficStatus = 'Ralenti'
    color = '#f59e0b'
  } else if (maxMultiplier > 1.0) {
    trafficStatus = 'Moyen'
    color = '#3b82f6'
  }

  return { trafficStatus, hotspotName, multiplier: maxMultiplier, color }
}

/**
 * Service pour les opérations liées à la géolocalisation et aux itinéraires.
 * LocationIQ utilise OpenStreetMap pour des données économiques et fiables.
 */
export const locationService = {
  /**
   * Récupère une adresse à partir de coordonnées GPS.
   */
  async reverseGeocode(lat, lon) {
    try {
      const response = await axios.get(`${BASE_URL}/reverse`, {
        params: {
          key: API_KEY,
          lat,
          lon,
          format: 'json',
        },
      })
      return response.data
    } catch (error) {
      console.error('Erreur reverse geocoding:', error)
      return null
    }
  },

  /**
   * Recherche d'adresses ou de lieux (Autocomplétion).
   */
  async search(query) {
    try {
      const response = await axios.get(`${BASE_URL}/search`, {
        params: {
          key: API_KEY,
          q: query,
          format: 'json',
        },
      })
      return response.data
    } catch (error) {
      console.error('Erreur recherche adresse:', error)
      return []
    }
  },

  /**
   * Calcul d'un itinéraire entre deux points avec gestion d'itinéraires alternatifs et du trafic.
   */
  async getRoute(latFrom, lonFrom, latTo, lonTo) {
    try {
      const response = await axios.get(`https://us1.locationiq.com/v1/directions/driving/${lonFrom},${latFrom};${lonTo},${latTo}`, {
        params: {
          key: API_KEY,
          overview: 'full',
          geometries: 'polyline',
          alternatives: 'true'
        },
      })
      
      const routesList = response.data.routes
      if (!routesList || routesList.length === 0) return null

      const processedRoutes = routesList.map((route, index) => {
        const rawCoords = decodePolyline(route.geometry)
        const traffic = calculateTrafficInfo(rawCoords)
        
        // Ajuster la durée de conduite en fonction de la densité du trafic
        const realDuration = Math.round(route.duration * traffic.multiplier)

        return {
          id: `route-${index}`,
          name: index === 0 ? 'Itinéraire conseillé' : `Alternative ${index}`,
          distance: route.distance,
          duration: realDuration,
          originalDuration: route.duration,
          trafficStatus: traffic.trafficStatus,
          hotspotName: traffic.hotspotName,
          color: traffic.color,
          coordinates: rawCoords
        }
      })

      // Retourner le premier itinéraire (conseillé) en objet principal
      // et la liste complète des options sous l'attribut alternatives
      return {
        ...processedRoutes[0],
        alternatives: processedRoutes
      }
    } catch (error) {
      console.error('Erreur itinéraire:', error)
      return null
    }
  }
}

/**
 * Fonction de décodage de polyline LocationIQ/OSRM
 */
export function decodePolyline(str, precision = 5) {
  let index = 0,
      lat = 0,
      lng = 0,
      coordinates = [],
      shift = 0,
      result = 0,
      byte = null,
      latitude_change,
      longitude_change,
      factor = Math.pow(10, precision);

  while (index < str.length) {
    byte = null;
    shift = 0;
    result = 0;

    do {
      byte = str.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);

    latitude_change = ((result & 1) ? ~(result >> 1) : (result >> 1));
    lat += latitude_change;

    shift = 0;
    result = 0;

    do {
      byte = str.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);

    longitude_change = ((result & 1) ? ~(result >> 1) : (result >> 1));
    lng += longitude_change;

    coordinates.push([lat / factor, lng / factor]);
  }

  return coordinates;
}
