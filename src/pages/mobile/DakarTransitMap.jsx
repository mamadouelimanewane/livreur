/**
 * DakarTransitMap.jsx
 * Carte réseau transport Dakar — DDD, AFTU, BRT
 * Tracés RÉELS sur les routes via OSRM (chargement progressif)
 */
import { useState, useEffect, useCallback } from 'react'
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { FiSearch, FiX, FiNavigation, FiClock, FiMapPin, FiList, FiMap, FiAlertCircle } from 'react-icons/fi'
import { preloadBusLines } from '../../services/api/routingService'

import iconUrl from 'leaflet/dist/images/marker-icon.png'
import iconShadow from 'leaflet/dist/images/marker-shadow.png'
delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({ iconUrl, iconRetinaUrl: iconUrl, shadowUrl: iconShadow })

const LIQ_KEY = import.meta.env.VITE_LOCATIONIQ_API_KEY || ''
const DAKAR   = [14.7167, -17.4677]

// ── Réseau bus Dakar (arrêts réels géolocalisés) ────────────────────────────
const BUS_NETWORK = [
  {
    id: 'DDD-1', name: 'Ligne 1 — Plateau ↔ Guédiawaye',
    operator: 'DDD', color: '#2563eb',
    stops: [
      { name: 'Plateau / Indépendance', pos: [14.6928, -17.4437] },
      { name: 'Médina Marché',          pos: [14.6997, -17.4537] },
      { name: 'HLM Grand Yoff',         pos: [14.7070, -17.4631] },
      { name: 'Liberté 6',              pos: [14.7178, -17.4631] },
      { name: 'Parcelles Assainies',    pos: [14.7681, -17.4315] },
      { name: 'Guédiawaye Terminus',    pos: [14.7726, -17.4010] },
    ],
  },
  {
    id: 'DDD-2', name: 'Ligne 2 — Plateau ↔ Pikine',
    operator: 'DDD', color: '#16a34a',
    stops: [
      { name: 'Plateau / Tilène',       pos: [14.6951, -17.4437] },
      { name: 'Médina Castor',          pos: [14.6997, -17.4537] },
      { name: 'Grand Dakar',            pos: [14.7110, -17.4500] },
      { name: 'Thiaroye Gare',          pos: [14.7400, -17.3900] },
      { name: 'Pikine Terminus',        pos: [14.7463, -17.3700] },
    ],
  },
  {
    id: 'DDD-3', name: 'Ligne 3 — Plateau ↔ Almadies',
    operator: 'DDD', color: '#9333ea',
    stops: [
      { name: 'Plateau',                pos: [14.6928, -17.4437] },
      { name: 'Point E',                pos: [14.7067, -17.4620] },
      { name: 'Sacré-Cœur',            pos: [14.7167, -17.4677] },
      { name: 'Ouakam Marché',          pos: [14.7240, -17.5010] },
      { name: 'Almadies Terminus',      pos: [14.7478, -17.5277] },
    ],
  },
  {
    id: 'DDD-4', name: 'Ligne 4 — Plateau ↔ Yoff',
    operator: 'DDD', color: '#0891b2',
    stops: [
      { name: 'Plateau / Sandaga',      pos: [14.6928, -17.4437] },
      { name: 'Fann Résidence',         pos: [14.7000, -17.4650] },
      { name: 'Liberté 5',              pos: [14.7127, -17.4690] },
      { name: 'Grand Yoff',             pos: [14.7350, -17.4700] },
      { name: 'Yoff Village',           pos: [14.7533, -17.4996] },
    ],
  },
  {
    id: 'AFTU-1', name: 'Car Rapide — Médina ↔ Ngor',
    operator: 'AFTU', color: '#ea580c',
    stops: [
      { name: 'Médina Marché',          pos: [14.6997, -17.4537] },
      { name: 'Point E',                pos: [14.7067, -17.4620] },
      { name: 'Mermoz',                 pos: [14.7200, -17.4900] },
      { name: 'Ouakam',                 pos: [14.7240, -17.5010] },
      { name: 'Ngor Village',           pos: [14.7449, -17.5153] },
    ],
  },
  {
    id: 'AFTU-2', name: 'Ndiaga Ndiaye — Pikine ↔ Plateau',
    operator: 'AFTU', color: '#d97706',
    stops: [
      { name: 'Pikine Est',             pos: [14.7550, -17.3700] },
      { name: 'Thiaroye Gare',          pos: [14.7400, -17.3900] },
      { name: 'Grand Dakar',            pos: [14.7110, -17.4500] },
      { name: 'Colobane',              pos: [14.7050, -17.4560] },
      { name: 'Tilène',                 pos: [14.6990, -17.4500] },
      { name: 'Plateau / Kermel',       pos: [14.6928, -17.4437] },
    ],
  },
  {
    id: 'AFTU-3', name: 'Car Rapide — HLM ↔ Parcelles',
    operator: 'AFTU', color: '#b45309',
    stops: [
      { name: 'HLM Marché',             pos: [14.7178, -17.4631] },
      { name: 'Liberté 6',              pos: [14.7178, -17.4500] },
      { name: 'Sam Notaire',            pos: [14.7500, -17.4400] },
      { name: 'Parcelles Assainies U11',pos: [14.7681, -17.4315] },
      { name: 'Parcelles U17',          pos: [14.7780, -17.4200] },
    ],
  },
  {
    id: 'BRT-1', name: 'BRT — Petersen ↔ Guédiawaye',
    operator: 'BRT', color: '#dc2626', weight: 6,
    stops: [
      { name: 'Petersen / Plateau',     pos: [14.6920, -17.4410] },
      { name: 'Colobane',              pos: [14.7050, -17.4560] },
      { name: 'Liberté 6',              pos: [14.7178, -17.4631] },
      { name: 'Patte d\'Oie',            pos: [14.7600, -17.4370] },
      { name: 'Guédiawaye',             pos: [14.7726, -17.4010] },
    ],
  },
]

// ── Icônes ──────────────────────────────────────────────────────────────────
const stopIcon = (color, selected = false) => new L.DivIcon({
  html: `<div style="width:${selected?14:10}px;height:${selected?14:10}px;background:${color};border:${selected?3:2}px solid #fff;border-radius:50%;box-shadow:0 1px 4px rgba(0,0,0,.5);transition:all .2s"></div>`,
  iconSize: [selected?14:10, selected?14:10], iconAnchor: [selected?7:5, selected?7:5], className: ''
})
const userIcon = new L.DivIcon({
  html: `<div style="width:16px;height:16px;background:#22c55e;border:3px solid #fff;border-radius:50%;box-shadow:0 2px 8px rgba(0,0,0,.5)"></div>`,
  iconSize: [16,16], iconAnchor: [8,8], className: ''
})

function RecenterMap({ pos }) {
  const map = useMap()
  useEffect(() => { if (pos) map.flyTo(pos, 13, { duration: 1 }) }, [pos, map])
  return null
}

// Indicateur de chargement par ligne
function LineLoadingBar({ total, loaded }) {
  if (loaded >= total) return null
  const pct = Math.round((loaded / total) * 100)
  return (
    <div style={{ background:'#1a1d2e', padding:'6px 16px' }}>
      <div style={{ display:'flex', justifyContent:'space-between', fontSize:10, color:'#94a3b8', marginBottom:3 }}>
        <span>⚙️ Calcul des tracés réels ({loaded}/{total} lignes)</span>
        <span>{pct}%</span>
      </div>
      <div style={{ height:3, background:'rgba(255,255,255,.1)', borderRadius:2, overflow:'hidden' }}>
        <div style={{ height:'100%', width:`${pct}%`, background:'#22c55e', borderRadius:2, transition:'width .3s' }} />
      </div>
    </div>
  )
}

export default function DakarTransitMap() {
  const [userPos, setUserPos]       = useState(null)
  const [gpsOk, setGpsOk]           = useState(false)
  const [filter, setFilter]         = useState('ALL')
  const [selectedLine, setSelectedLine] = useState(null)
  const [search, setSearch]         = useState('')
  const [routedLines, setRoutedLines] = useState([])  // lignes chargées progressivement
  const [loadedCount, setLoadedCount] = useState(0)
  const [tab, setTab]               = useState('map')
  const [showError, setShowError]   = useState(false)

  // GPS
  useEffect(() => {
    if (!navigator.geolocation) return
    navigator.geolocation.getCurrentPosition(
      p => { setUserPos([p.coords.latitude, p.coords.longitude]); setGpsOk(true) },
      () => {},
      { enableHighAccuracy: false, timeout: 6000 }
    )
  }, [])

  // Charger les tracés réels progressivement
  useEffect(() => {
    const filtered = BUS_NETWORK.filter(l => filter === 'ALL' || l.operator === filter)
    setRoutedLines([])
    setLoadedCount(0)
    setShowError(false)

    let count = 0

    // Afficher immédiatement les lignes avec lignes droites (placeholder)
    // puis remplacer progressivement par les vraies routes
    setRoutedLines(filtered.map(line => ({
      ...line,
      routedCoords: null,  // null = en cours de chargement
      loaded: false,
    })))

    // Charger les vraies routes une par une (progressif)
    preloadBusLines(filtered, (routedLine) => {
      count++
      setLoadedCount(count)
      setRoutedLines(prev =>
        prev.map(l => l.id === routedLine.id ? routedLine : l)
      )
    }).catch(() => setShowError(true))

  }, [filter])

  const tileUrl = LIQ_KEY && LIQ_KEY !== 'placeholder' && LIQ_KEY.length > 5
    ? `https://{s}-tiles.locationiq.com/v3/streets/r/{z}/{x}/{y}.png?key=${LIQ_KEY}`
    : `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`

  const operators = ['ALL', 'DDD', 'AFTU', 'BRT']
  const opEmoji   = { DDD:'🚍', AFTU:'🚐', BRT:'🚌' }

  const visibleLines = routedLines.filter(l =>
    !search ||
    l.name.toLowerCase().includes(search.toLowerCase()) ||
    l.stops.some(s => s.name.toLowerCase().includes(search.toLowerCase()))
  )

  const totalFiltered = BUS_NETWORK.filter(l => filter === 'ALL' || l.operator === filter).length
  const allLoaded = loadedCount >= totalFiltered

  const mapCenter = userPos || DAKAR

  return (
    <div style={{ height:'100dvh', display:'flex', flexDirection:'column', background:'#0f172a', overflow:'hidden' }}>

      {/* Header */}
      <div style={{ background:'#1a1d2e', padding:'12px 16px 10px', paddingTop:'max(12px, env(safe-area-inset-top))', flexShrink:0 }}>
        <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:10 }}>
          <div style={{ flex:1, background:'rgba(255,255,255,.08)', borderRadius:12, padding:'9px 14px', display:'flex', alignItems:'center', gap:8, border:'1px solid rgba(255,255,255,.1)' }}>
            <FiSearch size={15} color="#94a3b8" />
            <input
              type="text" value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Rechercher un arrêt ou une ligne..."
              style={{ flex:1, border:'none', background:'transparent', fontSize:13, color:'#fff', outline:'none' }}
            />
            {search && <FiX size={14} color="#94a3b8" style={{ cursor:'pointer' }} onClick={() => setSearch('')} />}
          </div>
          {gpsOk && (
            <button onClick={() => setUserPos(p => p ? [...p] : DAKAR)}
              style={{ width:40, height:40, background:'rgba(34,197,94,.2)', border:'1px solid rgba(34,197,94,.3)', borderRadius:12, cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center' }}>
              <FiNavigation size={18} color="#22c55e" />
            </button>
          )}
        </div>

        {/* Filtres */}
        <div style={{ display:'flex', gap:6, alignItems:'center' }}>
          {operators.map(op => (
            <button key={op} onClick={() => setFilter(op)} style={{
              padding:'5px 12px', borderRadius:20, border:'none', cursor:'pointer',
              background: filter===op ? '#22c55e' : 'rgba(255,255,255,.1)',
              color: filter===op ? '#fff' : '#94a3b8', fontSize:12, fontWeight:700
            }}>
              {op === 'ALL' ? 'Toutes' : `${opEmoji[op]} ${op}`}
            </button>
          ))}
          <div style={{ marginLeft:'auto', display:'flex', alignItems:'center', gap:5 }}>
            <div style={{ width:6, height:6, borderRadius:'50%', background: allLoaded ? '#22c55e' : '#fbbf24', animation: allLoaded ? 'none' : 'pulse 1.5s infinite' }} />
            <span style={{ fontSize:11, color: allLoaded ? '#22c55e' : '#fbbf24', fontWeight:600 }}>{allLoaded ? 'LIVE' : 'Calcul...'}</span>
          </div>
        </div>
        <style>{`@keyframes pulse{0%,100%{opacity:1}50%{opacity:.4}}`}</style>
      </div>

      {/* Barre de progression */}
      <LineLoadingBar total={totalFiltered} loaded={loadedCount} />

      {/* Erreur réseau */}
      {showError && (
        <div style={{ background:'#450a0a', padding:'6px 16px', display:'flex', alignItems:'center', gap:8, fontSize:11, color:'#fca5a5' }}>
          <FiAlertCircle size={14} />Impossible de contacter OSRM — vérifiez votre connexion internet
        </div>
      )}

      {/* Onglets Map / Liste */}
      <div style={{ display:'flex', background:'#0f172a', borderBottom:'1px solid rgba(255,255,255,.05)', flexShrink:0 }}>
        {[{id:'map',icon:<FiMap size={15}/>,label:'Carte'},{id:'list',icon:<FiList size={15}/>,label:'Lignes'}].map(t => (
          <button key={t.id} onClick={() => setTab(t.id)} style={{
            flex:1, padding:'8px', display:'flex', alignItems:'center', justifyContent:'center', gap:6,
            border:'none', cursor:'pointer', background:'transparent',
            color: tab===t.id ? '#22c55e' : '#64748b', fontSize:12, fontWeight:tab===t.id?700:500,
            borderBottom: tab===t.id ? '2px solid #22c55e' : '2px solid transparent'
          }}>{t.icon}{t.label}</button>
        ))}
      </div>

      {/* Carte */}
      {tab === 'map' && (
        <div style={{ flex:1, position:'relative', overflow:'hidden' }}>
          <MapContainer center={mapCenter} zoom={13} style={{ height:'100%', width:'100%' }} zoomControl={false} attributionControl={false}>
            <TileLayer url={tileUrl} maxZoom={19} />
            {userPos && <RecenterMap pos={userPos} />}
            {userPos && <Marker position={userPos} icon={userIcon}><Popup><b>Votre position</b></Popup></Marker>}

            {visibleLines.map(line => {
              const isSelected = selectedLine?.id === line.id
              const coords = line.routedCoords  // null pendant chargement

              return (
                <div key={line.id}>
                  {/* Tracé réel sur les routes (ou rien si pas encore chargé) */}
                  {coords && coords.length > 1 && (
                    <Polyline
                      positions={coords}
                      pathOptions={{
                        color: line.color,
                        weight: isSelected ? (line.weight || 5) + 2 : (line.weight || 4),
                        opacity: isSelected ? 1 : 0.75,
                        dashArray: line.operator === 'AFTU' ? '8 4' : undefined,
                      }}
                      eventHandlers={{ click: () => setSelectedLine(isSelected ? null : line) }}
                    />
                  )}

                  {/* Arrêts */}
                  {(isSelected || !search) && line.stops.map((stop, i) => (
                    <Marker key={i} position={stop.pos} icon={stopIcon(line.color, isSelected)}>
                      <Popup>
                        <div style={{ minWidth:160 }}>
                          <div style={{ fontWeight:700, fontSize:13, marginBottom:4 }}>{stop.name}</div>
                          <div style={{ fontSize:11, color:'#64748b' }}>
                            <span style={{ background:line.color, color:'#fff', padding:'1px 6px', borderRadius:4, marginRight:4, fontSize:10 }}>{line.operator}</span>
                            {line.name}
                          </div>
                          {line.duration && <div style={{ fontSize:11, color:'#64748b', marginTop:4 }}>⏱ ~{line.duration} min · {line.distance} km</div>}
                        </div>
                      </Popup>
                    </Marker>
                  ))}
                </div>
              )
            })}
          </MapContainer>

          {/* Légende */}
          <div style={{ position:'absolute', bottom:16, left:16, background:'rgba(15,23,42,.9)', borderRadius:12, padding:'10px 14px', zIndex:900 }}>
            {[{op:'DDD',c:'#2563eb',l:'Dakar Dem Dikk'},{op:'AFTU',c:'#ea580c',l:'AFTU / Car rapide'},{op:'BRT',c:'#dc2626',l:'Bus Rapid Transit'}].map(o => (
              <div key={o.op} style={{ display:'flex', alignItems:'center', gap:8, marginBottom:4 }}>
                <div style={{ width:24, height:3, background:o.c, borderRadius:2 }} />
                <span style={{ fontSize:10, color:'#cbd5e1' }}>{o.l}</span>
              </div>
            ))}
            <div style={{ display:'flex', alignItems:'center', gap:8, marginTop:2, paddingTop:6, borderTop:'1px solid rgba(255,255,255,.1)' }}>
              <div style={{ width:24, height:1, background:'#94a3b8', borderRadius:2, borderTop:'1px dashed #94a3b8' }} />
              <span style={{ fontSize:10, color:'#94a3b8' }}>Cars rapides (tirets)</span>
            </div>
          </div>

          {/* Détail ligne sélectionnée */}
          {selectedLine && (
            <div style={{ position:'absolute', bottom:0, left:0, right:0, background:'#1a1d2e', borderRadius:'20px 20px 0 0', padding:'16px', zIndex:1000, maxHeight:'45%', overflowY:'auto' }}>
              <div style={{ width:40, height:4, background:'rgba(255,255,255,.2)', borderRadius:4, margin:'0 auto 12px' }} />
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:12 }}>
                <div>
                  <div style={{ display:'flex', gap:6, alignItems:'center', marginBottom:4 }}>
                    <span style={{ background:selectedLine.color, color:'#fff', padding:'2px 8px', borderRadius:6, fontSize:11, fontWeight:700 }}>{selectedLine.operator}</span>
                    <span style={{ fontSize:11, color:'#22c55e', fontWeight:600 }}>
                      {selectedLine.loaded ? `${selectedLine.distance} km · ${selectedLine.duration} min` : 'Calcul...'}
                    </span>
                  </div>
                  <div style={{ fontSize:14, fontWeight:700, color:'#fff' }}>{selectedLine.name}</div>
                </div>
                <button onClick={() => setSelectedLine(null)} style={{ border:'none', background:'rgba(255,255,255,.1)', borderRadius:'50%', width:28, height:28, cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center' }}>
                  <FiX size={14} color="#94a3b8" />
                </button>
              </div>
              <div style={{ fontSize:11, color:'#64748b', marginBottom:8, fontWeight:600 }}>ARRÊTS ({selectedLine.stops.length})</div>
              {selectedLine.stops.map((stop, i) => (
                <div key={i} style={{ display:'flex', alignItems:'center', gap:10, padding:'8px 0', borderBottom:'1px solid rgba(255,255,255,.05)' }}>
                  <div style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:2 }}>
                    <div style={{ width:10, height:10, borderRadius:'50%', background: i===0||i===selectedLine.stops.length-1 ? selectedLine.color : 'rgba(255,255,255,.2)', border:`2px solid ${selectedLine.color}` }} />
                    {i < selectedLine.stops.length-1 && <div style={{ width:2, height:16, background:selectedLine.color, opacity:.3 }} />}
                  </div>
                  <div style={{ flex:1 }}>
                    <div style={{ fontSize:12, fontWeight:600, color:'#e2e8f0' }}>{stop.name}</div>
                  </div>
                  <FiMapPin size={12} color="#64748b" />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Liste des lignes */}
      {tab === 'list' && (
        <div style={{ flex:1, overflowY:'auto' }}>
          {visibleLines.length === 0 && (
            <div style={{ textAlign:'center', padding:'40px 20px', color:'#64748b' }}>
              <FiSearch size={40} color="#1e293b" />
              <p style={{ marginTop:12 }}>Aucune ligne trouvée</p>
            </div>
          )}
          {visibleLines.map(line => (
            <button key={line.id} onClick={() => { setSelectedLine(line); setTab('map') }}
              style={{ width:'100%', padding:'14px 16px', display:'flex', alignItems:'center', gap:12, background:'transparent', border:'none', borderBottom:'1px solid rgba(255,255,255,.05)', cursor:'pointer', textAlign:'left' }}>
              <div style={{ width:40, height:40, borderRadius:10, background:`${line.color}22`, border:`1.5px solid ${line.color}44`, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                <span style={{ fontSize:18 }}>{opEmoji[line.operator]}</span>
              </div>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize:13, fontWeight:700, color:'#e2e8f0', marginBottom:2 }}>{line.name}</div>
                <div style={{ display:'flex', gap:8, alignItems:'center' }}>
                  <span style={{ background:line.color, color:'#fff', padding:'1px 6px', borderRadius:4, fontSize:10, fontWeight:700 }}>{line.operator}</span>
                  <span style={{ fontSize:11, color:'#64748b' }}>{line.stops.length} arrêts</span>
                  {line.loaded && <span style={{ fontSize:11, color:'#22c55e' }}>{line.distance} km</span>}
                  {!line.loaded && <span style={{ fontSize:11, color:'#fbbf24' }}>calcul...</span>}
                </div>
              </div>
              <FiNavigation size={16} color={line.color} />
            </button>
          ))}
        </div>
      )}

      {/* Bottom nav */}
      <nav style={{ background:'#1a1d2e', borderTop:'1px solid rgba(255,255,255,.05)', display:'flex', padding:'8px 0', flexShrink:0 }}>
        {[
          { id:'accueil', label:'Accueil',  icon:'🏠' },
          { id:'reseau',  label:'Réseau',   icon:'🗺️' },
          { id:'trajet',  label:'Trajet',   icon:'🧭' },
          { id:'billet',  label:'Billet',   icon:'🎫' },
        ].map(n => (
          <button key={n.id} style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', gap:2, padding:'4px 0', border:'none', background:'transparent', cursor:'pointer', color: n.id==='reseau' ? '#22c55e' : '#64748b' }}>
            <span style={{ fontSize:20 }}>{n.icon}</span>
            <span style={{ fontSize:10, fontWeight: n.id==='reseau' ? 700 : 500 }}>{n.label}</span>
          </button>
        ))}
      </nav>

    </div>
  )
}
