import { useState, useEffect, useRef, useCallback } from 'react'
import { MapContainer, TileLayer, Marker, Popup, useMap, Polyline } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import {
  FiHome, FiMapPin, FiUser, FiClock, FiStar,
  FiPhone, FiCreditCard, FiArrowRight, FiBell,
  FiNavigation, FiHeart, FiShield, FiSearch,
  FiX, FiCheck, FiAlertCircle
} from 'react-icons/fi'
import { MdOutlineLocalTaxi, MdDeliveryDining } from 'react-icons/md'

/* ── Fix icônes Leaflet (webpack/vite) ── */
import iconUrl from 'leaflet/dist/images/marker-icon.png'
import iconShadow from 'leaflet/dist/images/marker-shadow.png'
delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({ iconUrl, iconRetinaUrl: iconUrl, shadowUrl: iconShadow })

const ACCENT  = '#22c55e'
const DARK    = '#1a1d2e'
const BG      = '#f5f7fb'
const ORANGE  = '#f59e0b'
const DAKAR   = [14.7167, -17.4677]

/* ── Icônes personnalisées ── */
const userMarker = new L.DivIcon({
  html: `<div style="width:20px;height:20px;background:${ACCENT};border:3px solid white;border-radius:50%;box-shadow:0 2px 8px rgba(0,0,0,0.4)"></div>`,
  iconSize: [20, 20], iconAnchor: [10, 10], className: ''
})
const destMarker = new L.DivIcon({
  html: `<div style="width:22px;height:22px;background:#ef4444;border:3px solid white;border-radius:50%;box-shadow:0 2px 8px rgba(0,0,0,0.4)"></div>`,
  iconSize: [22, 22], iconAnchor: [11, 11], className: ''
})
const taxiMarker = new L.DivIcon({
  html: `<div style="font-size:26px;line-height:1;filter:drop-shadow(0 2px 3px rgba(0,0,0,0.3))">🚕</div>`,
  iconSize: [30, 30], iconAnchor: [15, 15], className: ''
})

/* ── Composant pour recentrer la carte ── */
function RecenterMap({ position }) {
  const map = useMap()
  useEffect(() => { if (position) map.flyTo(position, 15, { duration: 1.2 }) }, [position, map])
  return null
}

/* ── Conducteurs fictifs proches (mis à jour) ── */
function useFakeDrivers(center) {
  const [drivers, setDrivers] = useState([])
  useEffect(() => {
    if (!center) return
    const base = center
    const generate = () => [
      { id: 1, pos: [base[0] + 0.003 + Math.random()*0.001, base[1] + 0.004 + Math.random()*0.001], name: 'Amadou D.', rating: 4.8, vehicle: 'Moto Yamaha', plate: 'DK-2023-A', eta: '2 min' },
      { id: 2, pos: [base[0] - 0.004 + Math.random()*0.001, base[1] + 0.002 + Math.random()*0.001], name: 'Fatou N.', rating: 4.9, vehicle: 'Moto Honda', plate: 'DK-2022-B', eta: '4 min' },
      { id: 3, pos: [base[0] + 0.002 + Math.random()*0.001, base[1] - 0.005 + Math.random()*0.001], name: 'Moussa K.', rating: 4.7, vehicle: 'Moto Bajaj', plate: 'DK-2024-C', eta: '5 min' },
    ]
    setDrivers(generate())
    const interval = setInterval(() => setDrivers(generate()), 4000)
    return () => clearInterval(interval)
  }, [center?.[0], center?.[1]])
  return drivers
}

/* ── Géocodage via Nominatim (gratuit, pas de clé) ── */
async function searchAddress(query) {
  if (!query || query.length < 3) return []
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query + ' Dakar Sénégal')}&format=json&limit=5&addressdetails=1`,
      { headers: { 'Accept-Language': 'fr', 'User-Agent': 'LiviGoApp/1.0' } }
    )
    const data = await res.json()
    return data.map(p => ({
      label: p.display_name.split(',').slice(0, 3).join(', '),
      lat: parseFloat(p.lat),
      lon: parseFloat(p.lon)
    }))
  } catch { return [] }
}

/* ── Calcul itinéraire via OSRM (gratuit) ── */
async function getRoute(from, to) {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson`
    const res = await fetch(url)
    const data = await res.json()
    if (data.routes?.[0]) {
      const coords = data.routes[0].geometry.coordinates.map(c => [c[1], c[0]])
      const dist = (data.routes[0].distance / 1000).toFixed(1)
      const dur = Math.round(data.routes[0].duration / 60)
      return { coords, distance: dist, duration: dur }
    }
  } catch {}
  return null
}

/* ── Onglet Accueil ── */
function HomeTab({ onBookRide }) {
  const [userPos, setUserPos]       = useState(DAKAR)
  const [gpsStatus, setGpsStatus]   = useState('loading') // loading | ok | denied
  const [pickup, setPickup]         = useState('')
  const [dest, setDest]             = useState('')
  const [pickupPos, setPickupPos]   = useState(null)
  const [destPos, setDestPos]       = useState(null)
  const [pickupResults, setPickupResults] = useState([])
  const [destResults, setDestResults]     = useState([])
  const [showPickupDropdown, setShowPickupDropdown] = useState(false)
  const [showDestDropdown, setShowDestDropdown]     = useState(false)
  const [route, setRoute]           = useState(null)
  const [selectedService, setSelectedService] = useState('taxi')
  const [showBooking, setShowBooking] = useState(false)
  const [bookingStep, setBookingStep] = useState(0) // 0=search 1=found 2=enroute
  const [assignedDriver, setAssignedDriver] = useState(null)
  const searchTimer = useRef(null)
  const drivers = useFakeDrivers(userPos)

  /* GPS réel */
  useEffect(() => {
    if (!navigator.geolocation) { setGpsStatus('denied'); return }
    navigator.geolocation.getCurrentPosition(
      pos => {
        setUserPos([pos.coords.latitude, pos.coords.longitude])
        setPickupPos([pos.coords.latitude, pos.coords.longitude])
        setPickup('📍 Ma position actuelle')
        setGpsStatus('ok')
      },
      () => {
        setUserPos(DAKAR)
        setPickupPos(DAKAR)
        setPickup('Médina, Dakar (position par défaut)')
        setGpsStatus('denied')
      },
      { enableHighAccuracy: true, timeout: 8000 }
    )
  }, [])

  /* Calcul itinéraire quand les deux points sont définis */
  useEffect(() => {
    if (pickupPos && destPos) {
      getRoute(pickupPos, destPos).then(r => setRoute(r))
    } else {
      setRoute(null)
    }
  }, [pickupPos, destPos])

  /* Recherche avec debounce */
  const handlePickupChange = useCallback((val) => {
    setPickup(val); setPickupPos(null); setRoute(null)
    clearTimeout(searchTimer.current)
    if (val.length > 2) {
      searchTimer.current = setTimeout(async () => {
        const r = await searchAddress(val)
        setPickupResults(r); setShowPickupDropdown(r.length > 0)
      }, 500)
    } else { setPickupResults([]); setShowPickupDropdown(false) }
  }, [])

  const handleDestChange = useCallback((val) => {
    setDest(val); setDestPos(null); setRoute(null)
    clearTimeout(searchTimer.current)
    if (val.length > 2) {
      searchTimer.current = setTimeout(async () => {
        const r = await searchAddress(val)
        setDestResults(r); setShowDestDropdown(r.length > 0)
      }, 500)
    } else { setDestResults([]); setShowDestDropdown(false) }
  }, [])

  const services = [
    { id: 'taxi', name: 'Taxi', icon: <MdOutlineLocalTaxi size={22} />, price: '1 200 FCFA', time: '3 min' },
    { id: 'delivery', name: 'Livraison', icon: <MdDeliveryDining size={22} />, price: '1 500 FCFA', time: '5 min' },
    { id: 'premium', name: 'Premium', icon: <FiStar size={22} />, price: '2 500 FCFA', time: '2 min' },
  ]

  const handleBook = () => {
    if (!pickupPos || !destPos) { alert('Veuillez sélectionner le départ et la destination dans la liste'); return }
    setShowBooking(true); setBookingStep(0)
    setTimeout(() => {
      setBookingStep(1)
      setAssignedDriver(drivers[0] || { name: 'Amadou D.', vehicle: 'Moto Yamaha', plate: 'DK-2023-A', rating: 4.8, eta: '2 min' })
    }, 3000)
  }

  const priceMap = { taxi: 1200, delivery: 1500, premium: 2500 }
  const estimatedPrice = route ? Math.round(priceMap[selectedService] * parseFloat(route.distance) / 3) : priceMap[selectedService]

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', position: 'relative' }}>

      {/* ── Carte Leaflet réelle ── */}
      <div style={{ flex: 1, position: 'relative', zIndex: 0 }}>
        <MapContainer
          center={userPos} zoom={15}
          style={{ height: '100%', width: '100%' }}
          zoomControl={false}
          attributionControl={false}
        >
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution="© OpenStreetMap"
            maxZoom={19}
          />
          <RecenterMap position={userPos} />

          {/* Position utilisateur */}
          {pickupPos && <Marker position={pickupPos} icon={userMarker}><Popup>📍 Départ</Popup></Marker>}
          {/* Destination */}
          {destPos && <Marker position={destPos} icon={destMarker}><Popup>🏁 Destination</Popup></Marker>}
          {/* Itinéraire */}
          {route && <Polyline positions={route.coords} color={ACCENT} weight={5} opacity={0.85} />}
          {/* Taxis proches */}
          {!destPos && drivers.map(d => (
            <Marker key={d.id} position={d.pos} icon={taxiMarker}>
              <Popup><b>{d.name}</b><br />{d.vehicle}<br />⭐ {d.rating} · {d.eta}</Popup>
            </Marker>
          ))}
        </MapContainer>

        {/* Header overlay */}
        <div style={{
          position: 'absolute', top: 0, left: 0, right: 0, zIndex: 900,
          padding: '14px 16px',
          background: 'linear-gradient(to bottom, rgba(0,0,0,0.55) 0%, transparent 100%)',
          pointerEvents: 'none'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 40, height: 40, borderRadius: '50%', background: ACCENT, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 700 }}>AD</div>
              <div style={{ color: '#fff' }}>
                <div style={{ fontSize: 11, opacity: 0.8 }}>Bonjour</div>
                <div style={{ fontSize: 15, fontWeight: 700 }}>Aïcha</div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'rgba(255,255,255,0.95)', borderRadius: 20, padding: '5px 10px', pointerEvents: 'all' }}>
              <div style={{ width: 7, height: 7, borderRadius: '50%', background: gpsStatus === 'ok' ? ACCENT : ORANGE }} />
              <span style={{ fontSize: 11, fontWeight: 600, color: DARK }}>
                {gpsStatus === 'loading' ? 'GPS...' : gpsStatus === 'ok' ? '3 conducteurs proches' : 'GPS désactivé'}
              </span>
            </div>
          </div>
        </div>

        {/* Info itinéraire */}
        {route && (
          <div style={{
            position: 'absolute', bottom: 16, left: '50%', transform: 'translateX(-50%)',
            background: '#fff', borderRadius: 16, padding: '10px 20px',
            display: 'flex', gap: 20, boxShadow: '0 4px 16px rgba(0,0,0,0.2)', zIndex: 900
          }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 16, fontWeight: 800, color: DARK }}>{route.distance} km</div>
              <div style={{ fontSize: 10, color: '#94a3b8' }}>Distance</div>
            </div>
            <div style={{ width: 1, background: '#e2e8f0' }} />
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 16, fontWeight: 800, color: DARK }}>{route.duration} min</div>
              <div style={{ fontSize: 10, color: '#94a3b8' }}>Durée</div>
            </div>
            <div style={{ width: 1, background: '#e2e8f0' }} />
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 16, fontWeight: 800, color: ACCENT }}>{estimatedPrice} F</div>
              <div style={{ fontSize: 10, color: '#94a3b8' }}>Estimation</div>
            </div>
          </div>
        )}
      </div>

      {/* ── Panneau bas ── */}
      <div style={{
        background: '#fff', borderRadius: '24px 24px 0 0',
        padding: '16px 16px 12px', boxShadow: '0 -6px 24px rgba(0,0,0,0.12)',
        marginTop: '-24px', position: 'relative', zIndex: 10
      }}>
        {/* Poignée */}
        <div style={{ width: 40, height: 4, background: '#e2e8f0', borderRadius: 4, margin: '0 auto 14px' }} />

        {/* Champs de saisie */}
        <div style={{ marginBottom: 12, position: 'relative' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 14px', background: BG, borderRadius: 12, marginBottom: 6, border: pickupPos ? `1.5px solid ${ACCENT}` : '1.5px solid transparent' }}>
            <div style={{ width: 10, height: 10, borderRadius: '50%', background: ACCENT, flexShrink: 0 }} />
            <input
              type="text" placeholder="D'où partez-vous ?"
              value={pickup}
              onChange={e => handlePickupChange(e.target.value)}
              onFocus={() => setShowPickupDropdown(pickupResults.length > 0)}
              style={{ flex: 1, border: 'none', background: 'transparent', fontSize: 13, outline: 'none' }}
            />
            {pickup && <FiX size={14} color="#94a3b8" style={{ cursor: 'pointer', flexShrink: 0 }} onClick={() => { setPickup(''); setPickupPos(null); setPickupResults([]); setShowPickupDropdown(false) }} />}
          </div>

          {showPickupDropdown && (
            <div style={{ position: 'absolute', left: 0, right: 0, background: '#fff', borderRadius: 12, boxShadow: '0 8px 24px rgba(0,0,0,0.15)', zIndex: 200, maxHeight: 180, overflowY: 'auto' }}>
              {pickupResults.map((r, i) => (
                <div key={i} onClick={() => { setPickup(r.label); setPickupPos([r.lat, r.lon]); setShowPickupDropdown(false) }}
                  style={{ padding: '11px 14px', borderBottom: '1px solid #f1f5f9', cursor: 'pointer', fontSize: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <FiMapPin size={13} color={ACCENT} />
                  <span>{r.label}</span>
                </div>
              ))}
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 14px', background: BG, borderRadius: 12, border: destPos ? '1.5px solid #ef4444' : '1.5px solid transparent' }}>
            <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#ef4444', flexShrink: 0 }} />
            <input
              type="text" placeholder="Où allez-vous ?"
              value={dest}
              onChange={e => handleDestChange(e.target.value)}
              onFocus={() => setShowDestDropdown(destResults.length > 0)}
              style={{ flex: 1, border: 'none', background: 'transparent', fontSize: 13, outline: 'none' }}
            />
            {dest && <FiX size={14} color="#94a3b8" style={{ cursor: 'pointer', flexShrink: 0 }} onClick={() => { setDest(''); setDestPos(null); setDestResults([]); setShowDestDropdown(false) }} />}
          </div>

          {showDestDropdown && (
            <div style={{ position: 'absolute', left: 0, right: 0, background: '#fff', borderRadius: 12, boxShadow: '0 8px 24px rgba(0,0,0,0.15)', zIndex: 200, maxHeight: 180, overflowY: 'auto' }}>
              {destResults.map((r, i) => (
                <div key={i} onClick={() => { setDest(r.label); setDestPos([r.lat, r.lon]); setShowDestDropdown(false) }}
                  style={{ padding: '11px 14px', borderBottom: '1px solid #f1f5f9', cursor: 'pointer', fontSize: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <FiMapPin size={13} color="#ef4444" />
                  <span>{r.label}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Services */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 12, overflowX: 'auto', paddingBottom: 2 }}>
          {services.map(s => (
            <button key={s.id} onClick={() => setSelectedService(s.id)} style={{
              flex: '0 0 auto', padding: '10px 14px', borderRadius: 12,
              border: selectedService === s.id ? `2px solid ${ACCENT}` : '1.5px solid #e2e8f0',
              background: selectedService === s.id ? '#dcfce7' : '#fff',
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, cursor: 'pointer', minWidth: 82
            }}>
              <span style={{ color: selectedService === s.id ? ACCENT : '#64748b' }}>{s.icon}</span>
              <span style={{ fontSize: 11, fontWeight: 600 }}>{s.name}</span>
              <span style={{ fontSize: 10, color: ACCENT, fontWeight: 700 }}>{s.price}</span>
            </button>
          ))}
        </div>

        <button onClick={handleBook} style={{
          width: '100%', padding: '15px', borderRadius: 14,
          background: !pickupPos || !destPos ? '#94a3b8' : `linear-gradient(135deg, ${ACCENT}, #16a34a)`,
          color: '#fff', border: 'none', fontSize: 15, fontWeight: 700,
          cursor: !pickupPos || !destPos ? 'not-allowed' : 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8
        }}>
          Commander maintenant <FiArrowRight size={20} />
        </button>
      </div>

      {/* ── Modal réservation ── */}
      {showBooking && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, padding: 20 }}>
          <div style={{ background: '#fff', borderRadius: 24, padding: 28, width: '100%', maxWidth: 320, textAlign: 'center' }}>
            {bookingStep === 0 ? (
              <>
                <div style={{ width: 72, height: 72, borderRadius: '50%', border: `4px solid ${ACCENT}`, borderTopColor: 'transparent', margin: '0 auto 18px', animation: 'spin 1s linear infinite' }} />
                <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
                <h3 style={{ margin: '0 0 6px', fontSize: 17 }}>Recherche en cours…</h3>
                <p style={{ color: '#64748b', fontSize: 13, margin: 0 }}>Connexion avec les conducteurs proches</p>
              </>
            ) : (
              <>
                <div style={{ width: 64, height: 64, borderRadius: '50%', background: '#dcfce7', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
                  <FiCheck size={30} color={ACCENT} />
                </div>
                <h3 style={{ margin: '0 0 4px', color: ACCENT }}>Conducteur trouvé !</h3>
                <div style={{ background: BG, borderRadius: 16, padding: 14, margin: '14px 0', textAlign: 'left' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div style={{ width: 48, height: 48, borderRadius: '50%', background: DARK, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 700, fontSize: 18 }}>
                      {assignedDriver?.name?.split(' ').map(n => n[0]).join('')}
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 15 }}>{assignedDriver?.name}</div>
                      <div style={{ fontSize: 12, color: '#64748b' }}>{assignedDriver?.vehicle}</div>
                      <div style={{ fontSize: 12, color: '#64748b' }}>🚗 {assignedDriver?.plate}</div>
                    </div>
                    <div style={{ marginLeft: 'auto', textAlign: 'right' }}>
                      <div style={{ fontWeight: 800, fontSize: 18, color: ACCENT }}>⭐ {assignedDriver?.rating}</div>
                      <div style={{ fontSize: 11, color: '#94a3b8' }}>Arrivée</div>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>{assignedDriver?.eta || '3 min'}</div>
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button style={{ flex: 1, padding: '12px', borderRadius: 12, background: BG, border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontWeight: 600, fontSize: 13 }}>
                    <FiPhone size={16} /> Appeler
                  </button>
                  <button onClick={() => { setShowBooking(false); onBookRide?.() }}
                    style={{ flex: 1, padding: '12px', borderRadius: 12, background: ACCENT, border: 'none', color: '#fff', cursor: 'pointer', fontWeight: 700, fontSize: 13 }}>
                    Suivre le trajet
                  </button>
                </div>
                <button onClick={() => setShowBooking(false)} style={{ marginTop: 10, width: '100%', padding: '10px', borderRadius: 12, background: 'transparent', border: '1.5px solid #e2e8f0', cursor: 'pointer', color: '#ef4444', fontWeight: 600, fontSize: 13 }}>
                  Annuler la course
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

/* ── Onglet Activité ── */
function ActivityTab() {
  const [activeTab, setActiveTab] = useState('completed')
  const history = [
    { id: 'LIV-2849', from: 'Médina, Dakar', to: 'Plateau, Dakar', price: 1200, date: '21 Mars 2026', status: 'completed', driver: 'Amadou D.', dist: '3.2 km', dur: '12 min' },
    { id: 'LIV-2845', from: 'Ouakam', to: 'Almadies', price: 2000, date: '19 Mars 2026', status: 'completed', driver: 'Fatou N.', dist: '5.1 km', dur: '18 min' },
    { id: 'LIV-2830', from: 'Yoff', to: 'Sacré-Cœur', price: 1800, date: '15 Mars 2026', status: 'completed', driver: 'Moussa K.', dist: '4.4 km', dur: '15 min' },
  ]
  return (
    <div style={{ padding: '16px', overflowY: 'auto', height: '100%', boxSizing: 'border-box' }}>
      <h2 style={{ fontSize: 20, fontWeight: 800, margin: '0 0 14px', color: DARK }}>Mes courses</h2>
      <div style={{ display: 'flex', gap: 8, marginBottom: 18 }}>
        {[{ id: 'upcoming', label: 'À venir' }, { id: 'completed', label: 'Terminées' }, { id: 'cancelled', label: 'Annulées' }].map(t => (
          <button key={t.id} onClick={() => setActiveTab(t.id)} style={{ flex: 1, padding: '9px', borderRadius: 10, background: activeTab === t.id ? ACCENT : '#f1f5f9', color: activeTab === t.id ? '#fff' : '#64748b', border: 'none', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>{t.label}</button>
        ))}
      </div>
      {activeTab === 'completed' ? history.map((ride, i) => (
        <div key={i} style={{ background: '#fff', borderRadius: 16, padding: 14, marginBottom: 10, boxShadow: '0 2px 10px rgba(0,0,0,0.06)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: ACCENT }}>{ride.id}</span>
            <span style={{ fontSize: 11, color: '#94a3b8' }}>{ride.date}</span>
          </div>
          <div style={{ display: 'flex', gap: 8, marginBottom: 4, alignItems: 'center' }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: ACCENT, flexShrink: 0 }} />
            <span style={{ fontSize: 12, color: '#374151' }}>{ride.from}</span>
          </div>
          <div style={{ marginLeft: 3, borderLeft: '1px dashed #e2e8f0', height: 8 }} />
          <div style={{ display: 'flex', gap: 8, marginBottom: 10, alignItems: 'center' }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#ef4444', flexShrink: 0 }} />
            <span style={{ fontSize: 12, color: '#374151' }}>{ride.to}</span>
          </div>
          <div style={{ display: 'flex', gap: 10, padding: '10px 0 0', borderTop: '1px solid #f1f5f9', alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: '#94a3b8' }}>🚗 {ride.driver}</span>
            <span style={{ fontSize: 11, color: '#94a3b8' }}>📏 {ride.dist}</span>
            <span style={{ fontSize: 11, color: '#94a3b8' }}>⏱ {ride.dur}</span>
            <span style={{ marginLeft: 'auto', fontSize: 14, fontWeight: 800, color: DARK }}>{ride.price} F</span>
          </div>
        </div>
      )) : (
        <div style={{ textAlign: 'center', padding: '50px 20px', color: '#94a3b8' }}>
          <MdOutlineLocalTaxi size={52} color="#e2e8f0" />
          <p style={{ marginTop: 12, fontSize: 14 }}>Aucune course dans cette catégorie</p>
        </div>
      )}
    </div>
  )
}

/* ── Onglet Profil ── */
function ProfileTab() {
  const menuItems = [
    { icon: <FiCreditCard size={20} />, label: 'Moyens de paiement', value: 'Orange Money · Wave' },
    { icon: <FiHeart size={20} />, label: 'Adresses favorites', value: '2 enregistrées' },
    { icon: <FiShield size={20} />, label: 'Sécurité & vérification', value: 'Vérifié ✓' },
    { icon: <FiPhone size={20} />, label: 'Support client', value: '24/7 disponible' },
    { icon: <FiStar size={20} />, label: 'Mes évaluations', value: '4.9 ⭐ (47 courses)' },
  ]
  const promotions = [
    { code: 'BIENVENUE', discount: '20%', desc: 'Sur votre première course', color: '#dcfce7', textColor: ACCENT },
    { code: 'WEEKEND', discount: '15%', desc: 'Ce week-end uniquement', color: '#fef3c7', textColor: ORANGE },
  ]
  return (
    <div style={{ overflowY: 'auto', height: '100%', boxSizing: 'border-box', paddingBottom: 20 }}>
      <div style={{ background: `linear-gradient(135deg, ${DARK} 0%, #1e3a5f 100%)`, padding: '28px 20px 24px', color: '#fff', textAlign: 'center' }}>
        <div style={{ width: 80, height: 80, borderRadius: '50%', background: ACCENT, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px', fontSize: 28, fontWeight: 800 }}>AD</div>
        <div style={{ fontSize: 20, fontWeight: 700 }}>Aïcha Diallo</div>
        <div style={{ fontSize: 12, opacity: 0.6, marginTop: 3 }}>+221 77 888 99 00</div>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 32, marginTop: 18 }}>
          {[{ v: '4.9', l: 'Note ⭐' }, { v: '47', l: 'Courses' }, { v: '0', l: 'FCFA' }].map((s, i) => (
            <div key={i} style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 20, fontWeight: 800 }}>{s.v}</div>
              <div style={{ fontSize: 10, opacity: 0.6 }}>{s.l}</div>
            </div>
          ))}
        </div>
      </div>
      <div style={{ padding: '16px' }}>
        {menuItems.map((item, i) => (
          <button key={i} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 14, padding: '14px 12px', background: '#fff', borderRadius: 12, border: 'none', marginBottom: 8, cursor: 'pointer', textAlign: 'left', boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
            <div style={{ width: 38, height: 38, borderRadius: 10, background: '#dcfce7', display: 'flex', alignItems: 'center', justifyContent: 'center', color: ACCENT }}>{item.icon}</div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: DARK }}>{item.label}</div>
              <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 1 }}>{item.value}</div>
            </div>
            <FiArrowRight size={15} color="#cbd5e1" />
          </button>
        ))}
        <div style={{ marginTop: 18 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: DARK, marginBottom: 10 }}>🎁 Promotions actives</div>
          {promotions.map((p, i) => (
            <div key={i} style={{ background: p.color, borderRadius: 12, padding: '12px 14px', marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: p.textColor }}>{p.code}</div>
                <div style={{ fontSize: 11, color: '#374151', marginTop: 2 }}>{p.desc}</div>
              </div>
              <span style={{ background: p.textColor, color: '#fff', padding: '5px 12px', borderRadius: 8, fontSize: 13, fontWeight: 700 }}>-{p.discount}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ── App principale ── */
export default function UserAppComplete() {
  const [tab, setTab] = useState('home')
  const [showSplash, setShowSplash] = useState(true)

  if (showSplash) {
    return (
      <div style={{ minHeight: '100vh', background: `linear-gradient(160deg, ${ACCENT} 0%, #16a34a 60%, #166534 100%)`, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 32, color: '#fff', textAlign: 'center' }}>
        <div style={{ width: 110, height: 110, borderRadius: 28, background: 'rgba(255,255,255,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 24, backdropFilter: 'blur(10px)' }}>
          <MdOutlineLocalTaxi size={58} />
        </div>
        <h1 style={{ fontSize: 40, margin: 0, fontWeight: 900, letterSpacing: -1 }}>LiviGo</h1>
        <p style={{ fontSize: 16, opacity: 0.85, marginTop: 8, lineHeight: 1.5 }}>Votre taxi & livraison<br />partout au Sénégal</p>
        <div style={{ marginTop: 16, padding: '8px 18px', background: 'rgba(255,255,255,0.2)', borderRadius: 20, fontSize: 13, fontWeight: 600 }}>
          🌍 Dakar · Thiès · Saint-Louis
        </div>
        <button onClick={() => setShowSplash(false)} style={{ marginTop: 44, padding: '17px 56px', borderRadius: 32, background: '#fff', color: ACCENT, border: 'none', fontSize: 17, fontWeight: 800, cursor: 'pointer', boxShadow: '0 8px 24px rgba(0,0,0,0.2)' }}>
          Commencer
        </button>
      </div>
    )
  }

  return (
    <div style={{ maxWidth: 480, margin: '0 auto', height: '100dvh', background: BG, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ flex: 1, overflow: 'hidden', position: 'relative' }}>
        {tab === 'home'     && <HomeTab onBookRide={() => setTab('activity')} />}
        {tab === 'activity' && <ActivityTab />}
        {tab === 'profile'  && <ProfileTab />}
      </div>
      <nav style={{ background: '#fff', borderTop: '1px solid #e2e8f0', display: 'flex', padding: '4px 0 env(safe-area-inset-bottom, 8px)', flexShrink: 0 }}>
        {[
          { id: 'home',     icon: <FiHome size={22} />,     label: 'Accueil' },
          { id: 'activity', icon: <FiClock size={22} />,    label: 'Activité' },
          { id: 'profile',  icon: <FiUser size={22} />,     label: 'Profil' },
        ].map(t => (
          <button key={t.id} onClick={() => setTab(t.id)} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, padding: '8px 0', border: 'none', cursor: 'pointer', background: 'transparent', color: tab === t.id ? ACCENT : '#94a3b8', transition: 'color 0.2s' }}>
            {t.icon}
            <span style={{ fontSize: 10, fontWeight: tab === t.id ? 700 : 500 }}>{t.label}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}
