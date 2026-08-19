/**
 * MapView.jsx
 * Composant carte universel avec routes réelles sur les routes (OSRM/LocationIQ).
 * Remplace les lignes droites par les vraies routes.
 */
import { useState, useEffect } from 'react'
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'
import { getRouteOnRoads, getMultiStopRoute } from '../services/api/routingService'

delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({ iconUrl: markerIcon, iconRetinaUrl: markerIcon, shadowUrl: markerShadow })

const LOCATIONIQ_KEY = import.meta.env.VITE_LOCATIONIQ_API_KEY || ''

function ChangeView({ center, zoom }) {
  const map = useMap()
  useEffect(() => { if (center) map.setView(center, zoom) }, [center, zoom, map])
  return null
}

/**
 * MapView — carte interactive avec support des vraies routes.
 *
 * Props :
 *   center       [lat, lng]                          Centre initial
 *   zoom         number                              Zoom initial (défaut 13)
 *   markers      [{position, label, color}]          Marqueurs
 *   route        [[lat,lng], ...]  OU  null          Si fournie directement (déjà sur route)
 *   routeWaypoints [[lat,lng], ...]                  Si fournie, calcule la vraie route routière
 *   busLines     [{stops, color, name, weight}]      Lignes de bus/transport (vraies routes)
 *   height       string                              Hauteur CSS
 *   followRoads  boolean                             Forcer le calcul de route sur routes (défaut true)
 */
export default function MapView({
  center = [14.7167, -17.4677],
  zoom = 13,
  markers = [],
  route = null,
  routeWaypoints = null,
  busLines = [],
  height = '200px',
  followRoads = true,
}) {
  const [computedRoute, setComputedRoute] = useState(route)
  const [computedLines, setComputedLines] = useState([])
  const [loading, setLoading] = useState(false)

  // Calculer la route réelle si waypoints fournis
  useEffect(() => {
    if (!routeWaypoints || routeWaypoints.length < 2 || !followRoads) {
      setComputedRoute(route)
      return
    }
    setLoading(true)
    getMultiStopRoute(routeWaypoints).then(r => {
      setComputedRoute(r?.coords || routeWaypoints)
      setLoading(false)
    })
  }, [JSON.stringify(routeWaypoints), followRoads])

  // Calculer les vraies routes pour les lignes de bus
  useEffect(() => {
    if (!busLines.length) return
    Promise.all(
      busLines.map(async (line) => {
        if (!line.stops || line.stops.length < 2) return line
        // Si coords déjà fournies, les utiliser directement
        if (line.coords) return line
        const r = await getMultiStopRoute(line.stops)
        return { ...line, coords: r?.coords || line.stops }
      })
    ).then(setComputedLines)
  }, [JSON.stringify(busLines)])

  const tileUrl = LOCATIONIQ_KEY && LOCATIONIQ_KEY !== 'placeholder'
    ? `https://{s}-tiles.locationiq.com/v3/streets/r/{z}/{x}/{y}.png?key=${LOCATIONIQ_KEY}`
    : `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`

  return (
    <div style={{ height, width: '100%', borderRadius: 12, overflow: 'hidden', position: 'relative' }}>
      {loading && (
        <div style={{ position:'absolute', top:8, left:'50%', transform:'translateX(-50%)', zIndex:1000, background:'rgba(0,0,0,.7)', color:'#fff', padding:'4px 12px', borderRadius:20, fontSize:11 }}>
          Calcul itinéraire...
        </div>
      )}
      <MapContainer center={center} zoom={zoom} style={{ height: '100%', width: '100%' }} zoomControl={false} attributionControl={false}>
        <ChangeView center={center} zoom={zoom} />
        
        {/* Tuiles de carte : LocationIQ par défaut, repli sur OpenStreetMap si pas de clé */}
        {LOCATIONIQ_KEY && LOCATIONIQ_KEY !== 'placeholder' ? (
          <TileLayer
            url={`https://{s}-tiles.locationiq.com/v3/streets/r/{z}/{x}/{y}.png?key=${LOCATIONIQ_KEY}`}
            attribution='&copy; LocationIQ / OpenStreetMap contributors'
          />
        ) : (
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          />
        )}

        {/* Marqueurs */}
        {markers.map((m, i) => (
          <Marker key={i} position={m.position}>
            {m.label && <Popup>{m.label}</Popup>}
          </Marker>
        ))}

        {/* Route principale — suit les vraies routes */}
        {computedRoute && computedRoute.length > 1 && (
          <Polyline positions={computedRoute} color="#4680ff" weight={4} opacity={0.85} />
        )}

        {/* Lignes de bus/transport — suivent les vraies routes */}
        {computedLines.map((line, i) => (
          <Polyline
            key={i}
            positions={line.coords || line.stops}
            color={line.color || '#22c55e'}
            weight={line.weight || 4}
            opacity={0.85}
          >
            {line.name && <Popup>{line.name}</Popup>}
          </Polyline>
        ))}
      </MapContainer>
    </div>
  )
}
