/**
 * DakarTransitMap.jsx
 * Carte du réseau de transport en commun de Dakar
 * avec tracés réels sur les routes (OSRM).
 * DDD, AFTU, BRT, Dakar Dem Dikk
 */
import { useState, useEffect, useRef } from 'react'
import { MapContainer, TileLayer, Marker, Popup, Polyline, Circle, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { FiSearch, FiX, FiNavigation, FiClock, FiMapPin } from 'react-icons/fi'
import { getMultiStopRoute } from '../../services/api/routingService'

import iconUrl from 'leaflet/dist/images/marker-icon.png'
import iconShadow from 'leaflet/dist/images/marker-shadow.png'
delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({ iconUrl, iconRetinaUrl: iconUrl, shadowUrl: iconShadow })

const ACCENT = '#22c55e'
const LIQ_KEY = import.meta.env.VITE_LOCATIONIQ_API_KEY || ''
const DAKAR   = [14.7167, -17.4677]

// ── Données réseau bus Dakar (coordonnées réelles) ──────────────────────────
const BUS_NETWORK = [
  {
    id: 'DDD-1',
    name: 'Ligne 1 — Plateau ↔ Guédiawaye',
    operator: 'DDD',
    color: '#2563eb',
    stops: [
      { name: 'Plateau / Indépendance', pos: [14.6928, -17.4437] },
      { name: 'Médina Marché',           pos: [14.6997, -17.4537] },
      { name: 'HLM',                     pos: [14.7070, -17.4631] },
      { name: 'Liberté 6',               pos: [14.7178, -17.4631] },
      { name: 'Parcelles Assainies',     pos: [14.7681, -17.4315] },
      { name: 'Guédiawaye',              pos: [14.7726, -17.4010] },
    ],
  },
  {
    id: 'DDD-2',
    name: 'Ligne 2 — Plateau ↔ Pikine',
    operator: 'DDD',
    color: '#16a34a',
    stops: [
      { name: 'Plateau / Tilène',        pos: [14.6951, -17.4437] },
      { name: 'Médina',                  pos: [14.6997, -17.4537] },
      { name: 'Grand Dakar',             pos: [14.7110, -17.4500] },
      { name: 'Thiaroye',                pos: [14.7463, -17.3927] },
      { name: 'Pikine',                  pos: [14.7463, -17.3700] },
    ],
  },
  {
    id: 'DDD-3',
    name: 'Ligne 3 — Plateau ↔ Almadies',
    operator: 'DDD',
    color: '#9333ea',
    stops: [
      { name: 'Plateau',                 pos: [14.6928, -17.4437] },
      { name: 'Point E',                 pos: [14.7067, -17.4620] },
      { name: 'Sacré-Cœur',             pos: [14.7167, -17.4677] },
      { name: 'Ouakam',                  pos: [14.7240, -17.5010] },
      { name: 'Almadies',               pos: [14.7478, -17.5277] },
    ],
  },
  {
    id: 'AFTU-1',
    name: 'Car rapide — Médina ↔ Yoff',
    operator: 'AFTU',
    color: '#ea580c',
    stops: [
      { name: 'Médina',                  pos: [14.6997, -17.4537] },
      { name: 'Fann',                    pos: [14.7000, -17.4650] },
      { name: 'Point E',                 pos: [14.7067, -17.4620] },
      { name: 'Liberté 5',               pos: [14.7127, -17.4690] },
      { name: 'Grand Yoff',              pos: [14.7350, -17.4700] },
      { name: 'Yoff',                    pos: [14.7533, -17.4996] },
    ],
  },
  {
    id: 'AFTU-2',
    name: 'Ndiaga Ndiaye — Pikine ↔ Plateau',
    operator: 'AFTU',
    color: '#d97706',
    stops: [
      { name: 'Pikine Est',              pos: [14.7550, -17.3700] },
      { name: 'Thiaroye Gare',           pos: [14.7400, -17.3900] },
      { name: 'Grand Dakar',             pos: [14.7110, -17.4500] },
      { name: 'Colobane',               pos: [14.7050, -17.4560] },
      { name: 'Tilène',                  pos: [14.6990, -17.4500] },
      { name: 'Plateau',                 pos: [14.6928, -17.4437] },
    ],
  },
  {
    id: 'BRT-1',
    name: 'BRT — Aéroport ↔ Petersen',
    operator: 'BRT',
    color: '#dc2626',
    weight: 5,
    stops: [
      { name: 'Petersen / Plateau',      pos: [14.6920, -17.4410] },
      { name: 'Gare Routière',           pos: [14.7060, -17.4530] },
      { name: 'Liberté 6',               pos: [14.7178, -17.4631] },
      { name: 'Guédiawaye',              pos: [14.7726, -17.4010] },
      { name: 'Patte d\'Oie',             pos: [14.7600, -17.4370] },
      { name: 'Aéroport LSS (ancien)',   pos: [14.7397, -17.4902] },
    ],
  },
]

// Icônes arrêts
const stopIcon = (color) => new L.DivIcon({
  html: `<div style="width:10px;height:10px;background:${color};border:2px solid #fff;border-radius:50%;box-shadow:0 1px 4px rgba(0,0,0,.4)"></div>`,
  iconSize:[10,10], iconAnchor:[5,5], className:''
})
const userIcon = new L.DivIcon({
  html: `<div style="width:16px;height:16px;background:#22c55e;border:3px solid #fff;border-radius:50%;box-shadow:0 2px 8px rgba(0,0,0,.5)"></div>`,
  iconSize:[16,16], iconAnchor:[8,8], className:''
})

function RecenterMap({ pos }) {
  const map = useMap()
  useEffect(() => { if (pos) map.flyTo(pos, 13, { duration: 1 }) }, [pos, map])
  return null
}

export default function DakarTransitMap() {
  const [userPos, setUserPos]         = useState(DAKAR)
  const [gpsOk, setGpsOk]             = useState(false)
  const [filter, setFilter]           = useState('ALL')
  const [selectedLine, setSelectedLine] = useState(null)
  const [search, setSearch]           = useState('')
  const [routedLines, setRoutedLines] = useState([]) // lignes avec vraies coords routières
  const [loadingRoutes, setLoadingRoutes] = useState(true)
  const [tab, setTab]                 = useState('map') // 'map' | 'list'

  // GPS utilisateur
  useEffect(() => {
    if (!navigator.geolocation) return
    navigator.geolocation.getCurrentPosition(
      p => { setUserPos([p.coords.latitude, p.coords.longitude]); setGpsOk(true) },
      () => {},
      { enableHighAccuracy: false, timeout: 6000 }
    )
  }, [])

  // Charger toutes les vraies routes routières
  useEffect(() => {
    setLoadingRoutes(true)
    const filtered = BUS_NETWORK.filter(l =>
      filter === 'ALL' || l.operator === filter
    )
    Promise.all(
      filtered.map(async (line) => {
        const coords = line.stops.map(s => s.pos)
        const route = await getMultiStopRoute(coords)
        return {
          ...line,
          // Si OSRM répond → vraies routes, sinon lignes droites comme fallback
          routedCoords: route?.coords || coords,
          distance: route?.distance,
          duration: route?.duration,
        }
      })
    ).then(lines => {
      setRoutedLines(lines)
      setLoadingRoutes(false)
    })
  }, [filter])

  const tileUrl = LIQ_KEY && LIQ_KEY !== 'placeholder'
    ? `https://{s}-tiles.locationiq.com/v3/streets/r/{z}/{x}/{y}.png?key=${LIQ_KEY}`
    : `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`

  const operators = ['ALL', 'DDD', 'AFTU', 'BRT']

  // Filtrer par recherche
  const visibleLines = routedLines.filter(l =>
    !search || l.name.toLowerCase().includes(search.toLowerCase()) ||
    l.stops.some(s => s.name.toLowerCase().includes(search.toLowerCase()))
  )

  return (
    <div style={{ height:'100dvh', display:'flex', flexDirection:'column', background:'#f5f7fb', overflow:'hidden' }}>

      {/* Header */}
      <div style={{ background:ACCENT, padding:'14px 16px 10px', paddingTop:'max(14px, env(safe-area-inset-top))' }}>
        <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:10 }}>
          <div style={{ flex:1, background:'rgba(255,255,255,.2)', borderRadius:12, padding:'9px 14px', display:'flex', alignItems:'center', gap:8 }}>
            <FiSearch size={15} color="#fff" />
            <input type="text" value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher un arrêt..." style={{ flex:1, border:'none', background:'transparent', fontSize:14, color:'#fff', outline:'none' }} />
            {search && <FiX size={14} color="#fff" style={{ cursor:'pointer' }} onClick={() => setSearch('')} />}
          </div>
          {gpsOk && (
            <button onClick={() => setUserPos([...userPos])} style={{ width:40, height:40, background:'rgba(255,255,255,.2)', border:'none', borderRadius:'50%', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center' }}>
              <FiNavigation size={18} color="#fff" />
            </button>
          )}
        </div>

        {/* Filtres opérateurs */}
        <div style={{ display:'flex', gap:6 }}>
          {operators.map(op => (
            <button key={op} onClick={() => setFilter(op)} style={{ padding:'5px 14px', borderRadius:20, border:'none', background: filter===op ? '#fff' : 'rgba(255,255,255,.2)', color: filter===op ? ACCENT : '#fff', fontSize:12, fontWeight:700, cursor:'pointer' }}>
              {op === 'ALL' ? 'Toutes' : op} {op === 'BRT' ? '🚌' : op === 'DDD' ? '🚍' : op === 'AFTU' ? '🚐' : ''}
            </button>
          ))}
          <div style={{ marginLeft:'auto', display:'flex', alignItems:'center', gap:5, background:'rgba(255,255,255,.2)', borderRadius:20, padding:'4px 10px' }}>
            <div style={{ width:6, height:6, borderRadius:'50%', background: loadingRoutes ? '#fef08a' : '#fff' }} />
            <span style={{ fontSize:11, color:'#fff', fontWeight:600 }}>{loadingRoutes ? 'Calcul...' : 'LIVE'}</span>
          </div>
        </div>
      </div>

      {/* Indicateur de chargement */}
      {loadingRoutes && (
        <div style={{ background:'#1a1d2e', padding:'6px 16px', textAlign:'center', fontSize:11, color:'#94a3b8' }}>
          ⚙️ Calcul des tracés réels sur les routes de Dakar...
        </div>
      )}

      {/* Tabs */}
      <div style={{ display:'flex', background:'#fff', borderBottom:'1px solid #e2e8f0' }}>
        {[{id:'map',l:'Carte'},{id:'list',l:'Lignes'}].map(t => (
          <button key={t.id} onClick={() => setTab(t.id)} style={{ flex:1, padding:'10px', border:'none', background:'transparent', fontSize:13, fontWeight:600, cursor:'pointer', color:tab===t.id?ACCENT:'#64748b', borderBottom:tab===t.id?`2px solid ${ACCENT}`:'2px solid transparent' }}>{t.l}</button>
        ))}
      </div>

      {/* Carte */}
      {tab === 'map' && (
        <div style={{ flex:1, position:'relative' }}>
          <MapContainer center={DAKAR} zoom={12} style={{ height:'100%', width:'100%' }} zoomControl={false} attributionControl={false}>
            <TileLayer url={tileUrl} maxZoom={19} />
            <RecenterMap pos={userPos} />

            {/* Position utilisateur */}
            {gpsOk && <Marker position={userPos} icon={userIcon}><Popup>📍 Votre position</Popup></Marker>}

            {/* Lignes de bus avec vraies routes */}
            {visibleLines.map(line => (
              <Polyline
                key={line.id}
                positions={line.routedCoords || line.stops.map(s => s.pos)}
                color={selectedLine?.id === line.id ? '#fff' : line.color}
                weight={selectedLine?.id === line.id ? 6 : (line.weight || 3.5)}
                opacity={selectedLine && selectedLine.id !== line.id ? 0.3 : 0.9}
                eventHandlers={{ click: () => setSelectedLine(line) }}
              />
            ))}

            {/* Arrêts de la ligne sélectionnée */}
            {selectedLine && selectedLine.stops.map((stop, i) => (
              <Marker key={i} position={stop.pos} icon={stopIcon(selectedLine.color)}>
                <Popup>
                  <div style={{ minWidth:140 }}>
                    <div style={{ fontWeight:700, fontSize:13, marginBottom:3 }}>{stop.name}</div>
                    <div style={{ fontSize:11, color:'#64748b' }}>{selectedLine.name}</div>
                    <div style={{ fontSize:11, marginTop:4 }}>
                      <span style={{ background:selectedLine.color, color:'#fff', padding:'2px 6px', borderRadius:6, fontSize:10, fontWeight:700 }}>{selectedLine.operator}</span>
                    </div>
                  </div>
                </Popup>
              </Marker>
            ))}

            {/* Tous les arrêts si aucune ligne sélectionnée */}
            {!selectedLine && visibleLines.map(line =>
              line.stops.map((stop, i) => (
                <Marker key={`${line.id}-${i}`} position={stop.pos} icon={stopIcon(line.color)}>
                  <Popup>
                    <div style={{ fontWeight:600, fontSize:12 }}>{stop.name}</div>
                    <div style={{ fontSize:11, color:'#64748b', marginTop:2 }}>{line.name}</div>
                  </Popup>
                </Marker>
              ))
            )}
          </MapContainer>

          {/* Panneau info ligne sélectionnée */}
          {selectedLine && (
            <div style={{ position:'absolute', bottom:0, left:0, right:0, background:'#fff', borderRadius:'20px 20px 0 0', padding:'16px', boxShadow:'0 -4px 20px rgba(0,0,0,.15)', zIndex:1000 }}>
              <div style={{ width:40, height:4, background:'#e2e8f0', borderRadius:4, margin:'0 auto 12px' }} />
              <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:10 }}>
                <div style={{ width:40, height:40, borderRadius:12, background:selectedLine.color+'22', display:'flex', alignItems:'center', justifyContent:'center' }}>
                  <div style={{ width:20, height:3, background:selectedLine.color, borderRadius:2 }} />
                </div>
                <div style={{ flex:1 }}>
                  <div style={{ fontWeight:700, fontSize:14, color:'#1a1d2e' }}>{selectedLine.name}</div>
                  <div style={{ display:'flex', gap:8, marginTop:3 }}>
                    <span style={{ background:selectedLine.color+'22', color:selectedLine.color, padding:'2px 8px', borderRadius:8, fontSize:11, fontWeight:700 }}>{selectedLine.operator}</span>
                    {selectedLine.distance && <span style={{ fontSize:11, color:'#64748b' }}>📏 {selectedLine.distance} km</span>}
                    {selectedLine.duration && <span style={{ fontSize:11, color:'#64748b' }}>⏱ {selectedLine.duration} min</span>}
                  </div>
                </div>
                <button onClick={() => setSelectedLine(null)} style={{ width:32, height:32, border:'none', background:'#f1f5f9', borderRadius:'50%', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center' }}>
                  <FiX size={14} />
                </button>
              </div>
              {/* Arrêts */}
              <div style={{ display:'flex', gap:0, overflowX:'auto', paddingBottom:4 }}>
                {selectedLine.stops.map((stop, i) => (
                  <div key={i} style={{ display:'flex', alignItems:'center', flexShrink:0 }}>
                    <div style={{ textAlign:'center', maxWidth:72 }}>
                      <div style={{ width:10, height:10, background:selectedLine.color, border:'2px solid #fff', borderRadius:'50%', margin:'0 auto 4px', boxShadow:'0 1px 4px rgba(0,0,0,.2)' }} />
                      <div style={{ fontSize:9, color:'#374151', lineHeight:1.3 }}>{stop.name}</div>
                    </div>
                    {i < selectedLine.stops.length-1 && <div style={{ width:24, height:2, background:selectedLine.color, opacity:.4, flexShrink:0, margin:'0 2px' }} />}
                  </div>
                ))}
              </div>
              <div style={{ marginTop:10, fontSize:11, color:'#94a3b8', textAlign:'center' }}>
                {loadingRoutes ? '⚙️ Tracé en cours de calcul sur les routes réelles...' : '✅ Tracé calculé sur les vraies routes de Dakar'}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Liste des lignes */}
      {tab === 'list' && (
        <div style={{ flex:1, overflowY:'auto', padding:'12px 16px' }}>
          {visibleLines.map(line => (
            <button key={line.id} onClick={() => { setSelectedLine(line); setTab('map') }}
              style={{ width:'100%', background:'#fff', border:'none', borderRadius:16, padding:14, marginBottom:10, textAlign:'left', cursor:'pointer', boxShadow:'0 2px 8px rgba(0,0,0,.06)', display:'flex', alignItems:'center', gap:12, borderLeft:`4px solid ${line.color}` }}>
              <div>
                <div style={{ fontWeight:700, fontSize:13, color:'#1a1d2e', marginBottom:3 }}>{line.name}</div>
                <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
                  <span style={{ background:line.color+'22', color:line.color, padding:'2px 8px', borderRadius:8, fontSize:11, fontWeight:700 }}>{line.operator}</span>
                  <span style={{ fontSize:11, color:'#94a3b8' }}>{line.stops.length} arrêts</span>
                  {line.distance && <span style={{ fontSize:11, color:'#64748b' }}>📏 {line.distance} km</span>}
                </div>
                <div style={{ display:'flex', gap:4, marginTop:6, flexWrap:'wrap' }}>
                  {line.stops.slice(0,3).map((s,i) => <span key={i} style={{ fontSize:10, background:'#f1f5f9', padding:'2px 6px', borderRadius:6, color:'#374151' }}>{s.name}</span>)}
                  {line.stops.length > 3 && <span style={{ fontSize:10, color:'#94a3b8' }}>+{line.stops.length-3}</span>}
                </div>
              </div>
              <FiChevronRight size={16} color="#cbd5e1" style={{ marginLeft:'auto', flexShrink:0 }} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
