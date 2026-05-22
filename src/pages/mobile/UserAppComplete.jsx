import { useState, useEffect, useRef, useCallback } from 'react'
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { FiHome, FiClock, FiUser, FiMapPin, FiNavigation, FiX, FiCheck, FiPhone, FiMessageSquare, FiArrowRight, FiBell, FiCreditCard, FiHeart, FiShield, FiShare2, FiAlertTriangle, FiStar, FiChevronRight, FiWifi, FiWifiOff } from 'react-icons/fi'
import { MdOutlineLocalTaxi, MdDeliveryDining, MdTwoWheeler } from 'react-icons/md'
import { SERVICE_TYPES, calculateFare, DAKAR_LANDMARKS, getAvailableServices } from '../../services/api/livimotoService'
import { triggerSOS, shareTripLink } from '../../services/api/sosService'
import { getQuickMessages, sendMessage } from '../../services/api/chatService'
import { isOnline, onNetworkChange } from '../../services/api/offlineCacheService'
import { t, setLanguage, getLanguage, LANGUAGES } from '../../services/api/i18nService'
import { createRideRequest } from '../../services/api/realtimeService'
import { checkGPSPermission, requestGPSPermission, getCurrentPosition, watchPosition as gpsWatchPosition } from '../../services/api/gpsService'

// Fix leaflet icons
import iconUrl from 'leaflet/dist/images/marker-icon.png'
import iconShadow from 'leaflet/dist/images/marker-shadow.png'
delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({ iconUrl, iconRetinaUrl: iconUrl, shadowUrl: iconShadow })

const ACCENT = '#22c55e'
const DARK   = '#1a1d2e'
const BG     = '#f5f7fb'
const ORANGE = '#f59e0b'
const RED    = '#ef4444'
const BLUE   = '#3b82f6'
const DAKAR  = [14.7167, -17.4677]

// Marqueurs personnalisés
const mkIcon = (color, emoji = '') => new L.DivIcon({
  html: emoji
    ? `<div style="font-size:24px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))">${emoji}</div>`
    : `<div style="width:18px;height:18px;background:${color};border:3px solid #fff;border-radius:50%;box-shadow:0 2px 8px rgba(0,0,0,.4)"></div>`,
  iconSize: emoji ? [28,28] : [18,18], iconAnchor: emoji ? [14,14] : [9,9], className: ''
})

function RecenterMap({ pos }) {
  const map = useMap()
  useEffect(() => { if (pos) map.flyTo(pos, 15, { duration: 1 }) }, [pos, map])
  return null
}

// Conducteurs fictifs animés
function useFakeDrivers(center, service = 'taxi') {
  const [drivers, setDrivers] = useState([])
  useEffect(() => {
    if (!center) return
    const emojis = { taxi:'🚕', moto:'🏍️', premium:'🚙', delivery:'🛵', share:'🚗', pharma:'🚑' }
    const em = emojis[service] || '🚕'
    const gen = () => [
      { id:1, pos:[center[0]+.003+Math.random()*.002, center[1]+.004+Math.random()*.002], name:'Amadou D.', rating:4.8, vehicle:'Moto Yamaha', eta:'2 min', emoji: em },
      { id:2, pos:[center[0]-.004+Math.random()*.002, center[1]+.002+Math.random()*.002], name:'Fatou N.',  rating:4.9, vehicle:'Moto Honda',  eta:'4 min', emoji: em },
      { id:3, pos:[center[0]+.002+Math.random()*.002, center[1]-.005+Math.random()*.002], name:'Moussa K.',rating:4.7, vehicle:'Bajaj',        eta:'5 min', emoji: em },
    ]
    setDrivers(gen())
    const iv = setInterval(() => setDrivers(gen()), 3500)
    return () => clearInterval(iv)
  }, [center?.[0], center?.[1], service])
  return drivers
}

// Geocoding Nominatim
async function searchAddress(q) {
  if (q.length < 2) return []
  // D'abord chercher dans les lieux connus de Dakar
  const localMatches = DAKAR_LANDMARKS.filter(l => l.name.toLowerCase().includes(q.toLowerCase())).slice(0, 3)
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q + ' Dakar Sénégal')}&format=json&limit=4&addressdetails=1`, { headers: { 'Accept-Language': 'fr', 'User-Agent': 'LiviGoApp/2.0' } })
    const data = await res.json()
    const apiResults = data.map(p => ({ label: p.display_name.split(',').slice(0,3).join(', '), lat: parseFloat(p.lat), lon: parseFloat(p.lon) }))
    const localResults = localMatches.map(l => ({ label: l.name, lat: l.lat, lon: l.lng }))
    return [...localResults, ...apiResults].slice(0, 6)
  } catch {
    return localMatches.map(l => ({ label: l.name, lat: l.lat, lon: l.lng }))
  }
}

// Itinéraire OSRM
async function getRoute(from, to) {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson`
    const data = await (await fetch(url)).json()
    if (data.routes?.[0]) {
      const route = data.routes[0]
      return {
        coords: route.geometry.coordinates.map(c => [c[1], c[0]]),
        distance: (route.distance / 1000).toFixed(1),
        duration: Math.round(route.duration / 60)
      }
    }
  } catch {}
  return null
}

/* ─── CHAT IN-APP ─── */
function ChatModal({ rideId, onClose, driverName }) {
  const [messages, setMessages] = useState([
    { id: 1, role: 'driver', text: "J'arrive dans 2 minutes", ts: new Date() }
  ])
  const [input, setInput] = useState('')
  const bottomRef = useRef(null)
  const quick = getQuickMessages('passenger')

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages])

  const send = async (text) => {
    if (!text.trim()) return
    const msg = { id: Date.now(), role: 'passenger', text: text.trim(), ts: new Date() }
    setMessages(prev => [...prev, msg])
    setInput('')
    await sendMessage({ rideId, senderId: 'user', senderRole: 'passenger', text: text.trim() })
  }

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.7)', zIndex:3000, display:'flex', flexDirection:'column' }}>
      <div style={{ flex:1 }} onClick={onClose} />
      <div style={{ background:'#fff', borderRadius:'24px 24px 0 0', maxHeight:'70vh', display:'flex', flexDirection:'column' }}>
        <div style={{ padding:'16px 20px', borderBottom:`1px solid #f1f5f9`, display:'flex', justifyContent:'space-between', alignItems:'center' }}>
          <div>
            <div style={{ fontWeight:700, fontSize:15 }}>💬 Chat avec {driverName}</div>
            <div style={{ fontSize:11, color:'#64748b' }}>Messages anonymisés</div>
          </div>
          <button onClick={onClose} style={{ border:'none', background:'#f1f5f9', borderRadius:'50%', width:32, height:32, cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center' }}><FiX size={16} /></button>
        </div>
        <div style={{ flex:1, overflowY:'auto', padding:'12px 16px', display:'flex', flexDirection:'column', gap:8, minHeight:120, maxHeight:280 }}>
          {messages.map(m => (
            <div key={m.id} style={{ alignSelf: m.role === 'passenger' ? 'flex-end' : 'flex-start', maxWidth:'80%' }}>
              <div style={{ background: m.role === 'passenger' ? ACCENT : '#f1f5f9', color: m.role === 'passenger' ? '#fff' : DARK, borderRadius: m.role === 'passenger' ? '16px 16px 4px 16px' : '16px 16px 16px 4px', padding:'10px 14px', fontSize:13 }}>
                {m.text}
              </div>
              <div style={{ fontSize:10, color:'#94a3b8', marginTop:2, textAlign: m.role === 'passenger' ? 'right' : 'left' }}>
                {m.ts.toLocaleTimeString('fr-FR', { hour:'2-digit', minute:'2-digit' })}
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>
        <div style={{ padding:'8px 12px', display:'flex', gap:6, overflowX:'auto', borderTop:'1px solid #f1f5f9' }}>
          {quick.map((q, i) => (
            <button key={i} onClick={() => send(q)} style={{ flexShrink:0, padding:'6px 12px', background:'#f1f5f9', border:'none', borderRadius:20, fontSize:11, cursor:'pointer', whiteSpace:'nowrap' }}>{q}</button>
          ))}
        </div>
        <div style={{ padding:'10px 16px 20px', display:'flex', gap:8 }}>
          <input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && send(input)} placeholder="Votre message…" style={{ flex:1, border:'1.5px solid #e2e8f0', borderRadius:24, padding:'10px 16px', fontSize:13, outline:'none' }} />
          <button onClick={() => send(input)} style={{ width:44, height:44, background:ACCENT, border:'none', borderRadius:'50%', color:'#fff', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center' }}><FiArrowRight size={18} /></button>
        </div>
      </div>
    </div>
  )
}

/* ─── SOS MODAL ─── */
function SOSModal({ pos, onClose }) {
  const [step, setStep] = useState(0)
  const [contact, setContact] = useState('')

  const doSOS = async () => {
    setStep(1)
    await triggerSOS({ userId: 'user-demo', rideId: 'ride-demo', lat: pos?.[0], lng: pos?.[1], message: 'SOS depuis LiviGo' })
    setStep(2)
  }

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.8)', zIndex:3000, display:'flex', alignItems:'center', justifyContent:'center', padding:20 }}>
      <div style={{ background:'#fff', borderRadius:24, padding:28, width:'100%', maxWidth:320, textAlign:'center' }}>
        {step === 0 && (<>
          <div style={{ width:72, height:72, background:'#fee2e2', borderRadius:'50%', display:'flex', alignItems:'center', justifyContent:'center', margin:'0 auto 16px' }}>
            <FiAlertTriangle size={34} color={RED} />
          </div>
          <h3 style={{ color:RED, fontSize:20, margin:'0 0 8px' }}>🆘 SOS Urgence</h3>
          <p style={{ color:'#64748b', fontSize:13, marginBottom:20 }}>Votre position sera envoyée aux secours et à vos contacts d'urgence.</p>
          <input placeholder="Numéro contact d'urgence (facultatif)" value={contact} onChange={e => setContact(e.target.value)} style={{ width:'100%', border:'1.5px solid #e2e8f0', borderRadius:12, padding:'10px 14px', fontSize:13, marginBottom:12, boxSizing:'border-box', outline:'none' }} />
          <button onClick={doSOS} style={{ width:'100%', padding:14, background:RED, color:'#fff', border:'none', borderRadius:14, fontSize:16, fontWeight:700, cursor:'pointer', marginBottom:10 }}>🆘 Déclencher l'alerte</button>
          <button onClick={onClose} style={{ width:'100%', padding:12, background:'transparent', border:'1.5px solid #e2e8f0', borderRadius:14, fontSize:14, cursor:'pointer', color:'#64748b' }}>Annuler</button>
        </>)}
        {step === 1 && (<>
          <div style={{ width:64, height:64, borderRadius:'50%', border:`4px solid ${RED}`, borderTopColor:'transparent', margin:'0 auto 16px', animation:'spin 1s linear infinite' }} />
          <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
          <p style={{ fontWeight:600 }}>Envoi de l'alerte…</p>
        </>)}
        {step === 2 && (<>
          <div style={{ width:64, height:64, background:'#fee2e2', borderRadius:'50%', display:'flex', alignItems:'center', justifyContent:'center', margin:'0 auto 16px' }}>
            <FiCheck size={30} color={RED} />
          </div>
          <h3 style={{ color:RED }}>Alerte envoyée !</h3>
          <p style={{ color:'#64748b', fontSize:13, margin:'8px 0 20px' }}>Les secours et vos contacts ont été notifiés. Restez calme.</p>
          <div style={{ background:'#fee2e2', borderRadius:12, padding:12, marginBottom:16, fontSize:12 }}>
            📍 Position transmise<br/>📱 SMS envoyé<br/>🚨 Équipe support alertée
          </div>
          <button onClick={onClose} style={{ width:'100%', padding:12, background:RED, color:'#fff', border:'none', borderRadius:14, fontSize:14, fontWeight:700, cursor:'pointer' }}>Fermer</button>
        </>)}
      </div>
    </div>
  )
}

/* ─── ONGLET ACCUEIL ─── */
function HomeTab({ onBookRide }) {
  const [userPos, setUserPos]   = useState(DAKAR)
  const [gpsOk, setGpsOk]       = useState(false)
  const [online, setOnline]      = useState(isOnline())
  const [pickup, setPickup]      = useState('')
  const [dest, setDest]          = useState('')
  const [pickupPos, setPickupPos] = useState(null)
  const [destPos, setDestPos]    = useState(null)
  const [pickupRes, setPickupRes] = useState([])
  const [destRes, setDestRes]    = useState([])
  const [showPickup, setShowPickup] = useState(false)
  const [showDest, setShowDest]  = useState(false)
  const [route, setRoute]        = useState(null)
  const [service, setService]    = useState('taxi')
  const [showBooking, setShowBooking] = useState(false)
  const [bookStep, setBookStep]  = useState(0) // 0=search, 1=found
  const [driver, setDriver]      = useState(null)
  const [showSOS, setShowSOS]    = useState(false)
  const [showChat, setShowChat]  = useState(false)
  const [shareUrl, setShareUrl]  = useState('')
  const [showShare, setShowShare] = useState(false)
  const timer = useRef(null)
  const drivers = useFakeDrivers(userPos, service)
  const services = Object.values(SERVICE_TYPES)

  // GPS : récupère la position avec watchPosition pour mise à jour continue
  useEffect(() => {
    let mounted = true
    let watchId = null

    const applyPos = (lat, lng) => {
      if (!mounted) return
      const arr = [lat, lng]
      setUserPos(arr)
      setPickupPos(arr)
      setPickup('📍 Ma position (GPS)')
      setGpsOk(true)
    }

    const startWatch = () => {
      if (!navigator.geolocation) {
        setPickupPos(DAKAR)
        setPickup('Sacré-Cœur, Dakar')
        return
      }
      // Utiliser watchPosition pour tracking continu
      watchId = navigator.geolocation.watchPosition(
        (pos) => applyPos(pos.coords.latitude, pos.coords.longitude),
        () => {
          // En cas d'erreur, position par défaut
          if (mounted && !window._livigo_gps) {
            setPickupPos(DAKAR)
            setPickup('Sacré-Cœur, Dakar')
          }
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }
      )
    }

    // Si position déjà capturée sur l'écran GPS, l'utiliser immédiatement
    if (window._livigo_gps) {
      applyPos(window._livigo_gps.lat, window._livigo_gps.lng)
    }
    // Démarrer le tracking continu dans tous les cas
    startWatch()

    const unsub = onNetworkChange(setOnline)
    return () => {
      mounted = false
      if (watchId !== null) navigator.geolocation.clearWatch(watchId)
      unsub?.()
    }
  }, [])

  // Itinéraire
  useEffect(() => {
    if (pickupPos && destPos) getRoute(pickupPos, destPos).then(setRoute)
    else setRoute(null)
  }, [pickupPos, destPos])

  const doSearch = (val, setRes, setShow) => {
    clearTimeout(timer.current)
    if (val.length > 1) {
      timer.current = setTimeout(async () => {
        const r = await searchAddress(val)
        setRes(r); setShow(r.length > 0)
      }, 400)
    } else { setRes([]); setShow(false) }
  }

  const estPrice = route ? calculateFare(service, parseFloat(route.distance)) : SERVICE_TYPES[service]?.minFare || 1200

  const handleBook = async () => {
    if (!pickupPos || !destPos) { alert('Sélectionnez départ et destination'); return }
    setShowBooking(true); setBookStep(0)
    await createRideRequest({ pickup_address: pickup, destination_address: dest, service_type: service, pickup_lat: pickupPos[0], pickup_lng: pickupPos[1], dest_lat: destPos[0], dest_lng: destPos[1], price: estPrice })
    setTimeout(() => { setBookStep(1); setDriver(drivers[0] || { name: 'Amadou D.', vehicle: 'Moto Yamaha', plate:'DK-2023-A', rating:4.8, eta:'3 min' }) }, 2800)
  }

  const handleShareTrip = async () => {
    const url = await shareTripLink({ rideId: 'ride-demo', passengerName: 'Aïcha' })
    setShareUrl(url)
    setShowShare(true)
    if (navigator.share) navigator.share({ title: 'Suivre mon trajet LiviGo', url })
  }

  const svcIcon = { taxi:<MdOutlineLocalTaxi size={20}/>, moto:<MdTwoWheeler size={20}/>, premium:<MdOutlineLocalTaxi size={20}/>, delivery:<MdDeliveryDining size={20}/>, share:<FiShare2 size={20}/>, pharma:<FiHeart size={20}/> }

  return (
    <div style={{ height:'100%', display:'flex', flexDirection:'column', position:'relative' }}>
      {/* Carte */}
      <div style={{ flex:1, position:'relative', zIndex:0, minHeight:200 }}>
        <MapContainer center={userPos} zoom={15} style={{ height:'100%', width:'100%' }} zoomControl={false} attributionControl={false}>
          <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} />
          <RecenterMap pos={pickupPos || userPos} />
          {pickupPos && <Marker position={pickupPos} icon={mkIcon(ACCENT)}><Popup>📍 Départ</Popup></Marker>}
          {destPos   && <Marker position={destPos}   icon={mkIcon(RED)}><Popup>🏁 Destination</Popup></Marker>}
          {route     && <Polyline positions={route.coords} color={ACCENT} weight={5} opacity={0.85} />}
          {!destPos  && drivers.map(d => <Marker key={d.id} position={d.pos} icon={mkIcon('', d.emoji)}><Popup><b>{d.name}</b><br/>⭐{d.rating} · {d.eta}</Popup></Marker>)}
        </MapContainer>

        {/* Header overlay */}
        <div style={{ position:'absolute', top:0, left:0, right:0, zIndex:900, padding:'14px 16px', background:'linear-gradient(to bottom,rgba(0,0,0,.55),transparent)', pointerEvents:'none' }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
            <div style={{ display:'flex', alignItems:'center', gap:8 }}>
              <div style={{ width:38, height:38, borderRadius:'50%', background:ACCENT, display:'flex', alignItems:'center', justifyContent:'center', color:'#fff', fontWeight:700 }}>AD</div>
              <div style={{ color:'#fff' }}>
                <div style={{ fontSize:11, opacity:.8 }}>{t('hello')}</div>
                <div style={{ fontSize:15, fontWeight:700 }}>Aïcha</div>
              </div>
            </div>
            <div style={{ display:'flex', gap:8, pointerEvents:'all' }}>
              {!online && <div style={{ background:'#fee2e2', borderRadius:20, padding:'5px 10px', fontSize:11, fontWeight:600, color:RED, display:'flex', alignItems:'center', gap:4 }}><FiWifiOff size={12} />Hors ligne</div>}
              <div style={{ background:'rgba(255,255,255,.95)', borderRadius:20, padding:'5px 10px', display:'flex', alignItems:'center', gap:5, fontSize:11, fontWeight:600, color:DARK }}>
                <div style={{ width:7, height:7, borderRadius:'50%', background: gpsOk ? ACCENT : '#f59e0b', animation: gpsOk ? 'none' : 'pulse 2s infinite' }} />
                {gpsOk ? `${drivers.length} conducteurs proches` : 'Localisation en cours...'}
              </div>
            </div>
          </div>
        </div>

        {/* Bouton SOS */}
        <button onClick={() => setShowSOS(true)} style={{ position:'absolute', bottom:80, right:16, zIndex:900, width:48, height:48, background:RED, border:'none', borderRadius:'50%', color:'#fff', fontWeight:800, fontSize:13, cursor:'pointer', boxShadow:'0 4px 16px rgba(239,68,68,.5)', display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', lineHeight:1 }}>
          <FiAlertTriangle size={18} />
          <span style={{ fontSize:8, marginTop:1 }}>SOS</span>
        </button>

        {/* Info trajet */}
        {route && (
          <div style={{ position:'absolute', bottom:10, left:'50%', transform:'translateX(-50%)', background:'#fff', borderRadius:16, padding:'10px 18px', display:'flex', gap:16, boxShadow:'0 4px 20px rgba(0,0,0,.2)', zIndex:900 }}>
            {[{ v: route.distance + ' km', l: t('distance') }, { v: route.duration + ' ' + t('minutes'), l: t('duration') }, { v: estPrice + ' ' + t('fcfa'), l: t('est_price'), color: ACCENT }].map((s, i) => (
              <div key={i} style={{ textAlign:'center' }}>
                <div style={{ fontSize:15, fontWeight:800, color: s.color || DARK }}>{s.v}</div>
                <div style={{ fontSize:10, color:'#94a3b8' }}>{s.l}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Panneau bas */}
      <div style={{ background:'#fff', borderRadius:'24px 24px 0 0', padding:'14px 16px 12px', boxShadow:'0 -6px 24px rgba(0,0,0,.12)', marginTop:'-22px', position:'relative', zIndex:10 }}>
        <div style={{ width:40, height:4, background:'#e2e8f0', borderRadius:4, margin:'0 auto 12px' }} />

        {/* Champs */}
        <div style={{ marginBottom:10, position:'relative' }}>
          <div style={{ display:'flex', alignItems:'center', gap:10, padding:'10px 14px', background:BG, borderRadius:12, marginBottom:6, border: pickupPos ? `1.5px solid ${ACCENT}` : '1.5px solid transparent' }}>
            <div style={{ width:9, height:9, borderRadius:'50%', background:ACCENT, flexShrink:0 }} />
            <input type="text" placeholder={t('pickup')} value={pickup} onChange={e => { setPickup(e.target.value); doSearch(e.target.value, setPickupRes, setShowPickup) }} onFocus={() => setShowPickup(pickupRes.length > 0)} style={{ flex:1, border:'none', background:'transparent', fontSize:13, outline:'none' }} />
            {pickup && <FiX size={13} color="#94a3b8" style={{ cursor:'pointer' }} onClick={() => { setPickup(''); setPickupPos(null); setPickupRes([]); setShowPickup(false) }} />}
          </div>
          {showPickup && (
            <div style={{ position:'absolute', left:0, right:0, background:'#fff', borderRadius:12, boxShadow:'0 8px 24px rgba(0,0,0,.15)', zIndex:200, maxHeight:180, overflowY:'auto' }}>
              {pickupRes.map((r, i) => <div key={i} onClick={() => { setPickup(r.label); setPickupPos([r.lat, r.lon]); setShowPickup(false) }} style={{ padding:'10px 14px', borderBottom:'1px solid #f1f5f9', cursor:'pointer', fontSize:12, display:'flex', alignItems:'center', gap:8 }}><FiMapPin size={12} color={ACCENT} />{r.label}</div>)}
            </div>
          )}

          <div style={{ display:'flex', alignItems:'center', gap:10, padding:'10px 14px', background:BG, borderRadius:12, border: destPos ? `1.5px solid ${RED}` : '1.5px solid transparent' }}>
            <div style={{ width:9, height:9, borderRadius:'50%', background:RED, flexShrink:0 }} />
            <input type="text" placeholder={t('destination')} value={dest} onChange={e => { setDest(e.target.value); doSearch(e.target.value, setDestRes, setShowDest) }} onFocus={() => setShowDest(destRes.length > 0)} style={{ flex:1, border:'none', background:'transparent', fontSize:13, outline:'none' }} />
            {dest && <FiX size={13} color="#94a3b8" style={{ cursor:'pointer' }} onClick={() => { setDest(''); setDestPos(null); setDestRes([]); setShowDest(false) }} />}
          </div>
          {showDest && (
            <div style={{ position:'absolute', left:0, right:0, background:'#fff', borderRadius:12, boxShadow:'0 8px 24px rgba(0,0,0,.15)', zIndex:200, maxHeight:180, overflowY:'auto', top:'auto' }}>
              {destRes.map((r, i) => <div key={i} onClick={() => { setDest(r.label); setDestPos([r.lat, r.lon]); setShowDest(false) }} style={{ padding:'10px 14px', borderBottom:'1px solid #f1f5f9', cursor:'pointer', fontSize:12, display:'flex', alignItems:'center', gap:8 }}><FiMapPin size={12} color={RED} />{r.label}</div>)}
            </div>
          )}
        </div>

        {/* Services */}
        <div style={{ display:'flex', gap:7, marginBottom:12, overflowX:'auto', paddingBottom:2 }}>
          {services.map(s => (
            <button key={s.id} onClick={() => setService(s.id)} style={{ flexShrink:0, padding:'9px 12px', borderRadius:12, border: service === s.id ? `2px solid ${s.color}` : '1.5px solid #e2e8f0', background: service === s.id ? s.color + '18' : '#fff', display:'flex', flexDirection:'column', alignItems:'center', gap:3, cursor:'pointer', minWidth:72 }}>
              <span style={{ color: service === s.id ? s.color : '#64748b' }}>{svcIcon[s.id]}</span>
              <span style={{ fontSize:10, fontWeight:600, color: service === s.id ? s.color : DARK }}>{s.name}</span>
              <span style={{ fontSize:9, color: service === s.id ? s.color : '#94a3b8', fontWeight:700 }}>{SERVICE_TYPES[s.id].minFare}+</span>
            </button>
          ))}
        </div>

        <button onClick={handleBook} style={{ width:'100%', padding:'14px', borderRadius:14, background: !pickupPos || !destPos ? '#94a3b8' : `linear-gradient(135deg,${ACCENT},#16a34a)`, color:'#fff', border:'none', fontSize:15, fontWeight:700, cursor: !pickupPos || !destPos ? 'not-allowed' : 'pointer', display:'flex', alignItems:'center', justifyContent:'center', gap:8 }}>
          {t('book_now')} <FiArrowRight size={20} />
        </button>
      </div>

      {/* Modal réservation */}
      {showBooking && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.75)', display:'flex', alignItems:'flex-end', zIndex:2000 }}>
          <div style={{ background:'#fff', borderRadius:'24px 24px 0 0', padding:28, width:'100%' }}>
            {bookStep === 0 ? (
              <div style={{ textAlign:'center', paddingBottom:8 }}>
                <div style={{ width:64, height:64, borderRadius:'50%', border:`4px solid ${ACCENT}`, borderTopColor:'transparent', margin:'0 auto 16px', animation:'spin 1s linear infinite' }} />
                <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
                <h3 style={{ margin:'0 0 6px' }}>{t('searching')}</h3>
                <p style={{ color:'#64748b', fontSize:13 }}>Connexion avec les conducteurs proches de {pickup}</p>
                <button onClick={() => setShowBooking(false)} style={{ marginTop:20, padding:'10px 24px', borderRadius:12, background:'#f1f5f9', border:'none', cursor:'pointer', fontSize:13 }}>{t('cancel')}</button>
              </div>
            ) : (
              <>
                <div style={{ display:'flex', alignItems:'center', gap:12, marginBottom:16 }}>
                  <div style={{ width:56, height:56, borderRadius:'50%', background:DARK, display:'flex', alignItems:'center', justifyContent:'center', color:'#fff', fontWeight:800, fontSize:18 }}>
                    {driver?.name?.split(' ').map(n=>n[0]).join('')}
                  </div>
                  <div style={{ flex:1 }}>
                    <div style={{ fontWeight:700, fontSize:16 }}>{driver?.name}</div>
                    <div style={{ fontSize:12, color:'#64748b' }}>{driver?.vehicle} · {driver?.plate}</div>
                    <div style={{ fontSize:13, fontWeight:700, color:ACCENT }}>⭐ {driver?.rating} · Arrivée {driver?.eta}</div>
                  </div>
                  <div style={{ textAlign:'right' }}>
                    <div style={{ fontSize:20, fontWeight:800, color:ACCENT }}>{estPrice}</div>
                    <div style={{ fontSize:10, color:'#94a3b8' }}>FCFA</div>
                  </div>
                </div>

                <div style={{ background:BG, borderRadius:14, padding:12, marginBottom:14, fontSize:12 }}>
                  <div style={{ display:'flex', gap:8, marginBottom:4 }}>
                    <div style={{ width:8, height:8, borderRadius:'50%', background:ACCENT, marginTop:3, flexShrink:0 }} />
                    <span style={{ color:'#374151' }}>{pickup}</span>
                  </div>
                  <div style={{ marginLeft:3, borderLeft:'1px dashed #e2e8f0', height:8 }} />
                  <div style={{ display:'flex', gap:8 }}>
                    <div style={{ width:8, height:8, borderRadius:'50%', background:RED, marginTop:3, flexShrink:0 }} />
                    <span style={{ color:'#374151' }}>{dest}</span>
                  </div>
                </div>

                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:8, marginBottom:14 }}>
                  <button onClick={() => setShowChat(true)} style={{ padding:'11px 8px', background:BG, border:'none', borderRadius:12, cursor:'pointer', display:'flex', flexDirection:'column', alignItems:'center', gap:4, fontSize:11, fontWeight:600 }}>
                    <FiMessageSquare size={18} color={BLUE} />{t('send')}
                  </button>
                  <button onClick={handleShareTrip} style={{ padding:'11px 8px', background:BG, border:'none', borderRadius:12, cursor:'pointer', display:'flex', flexDirection:'column', alignItems:'center', gap:4, fontSize:11, fontWeight:600 }}>
                    <FiShare2 size={18} color={ACCENT} />Partager
                  </button>
                  <button onClick={() => setShowSOS(true)} style={{ padding:'11px 8px', background:'#fee2e2', border:'none', borderRadius:12, cursor:'pointer', display:'flex', flexDirection:'column', alignItems:'center', gap:4, fontSize:11, fontWeight:600, color:RED }}>
                    <FiAlertTriangle size={18} />SOS
                  </button>
                </div>

                <div style={{ display:'flex', gap:8 }}>
                  <button onClick={() => { setShowBooking(false); onBookRide?.() }} style={{ flex:2, padding:'13px', borderRadius:12, background:ACCENT, border:'none', color:'#fff', fontWeight:700, fontSize:14, cursor:'pointer' }}>Suivre le trajet</button>
                  <button onClick={() => setShowBooking(false)} style={{ flex:1, padding:'13px', borderRadius:12, background:'#f1f5f9', border:'none', color:'#64748b', fontWeight:600, fontSize:13, cursor:'pointer' }}>Annuler</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {showSOS  && <SOSModal pos={userPos} onClose={() => setShowSOS(false)} />}
      {showChat && <ChatModal rideId="demo" onClose={() => setShowChat(false)} driverName={driver?.name || 'Amadou D.'} />}
      {showShare && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.6)', zIndex:3000, display:'flex', alignItems:'center', justifyContent:'center', padding:20 }}>
          <div style={{ background:'#fff', borderRadius:20, padding:24, width:'100%', maxWidth:300, textAlign:'center' }}>
            <FiShare2 size={32} color={ACCENT} style={{ marginBottom:12 }} />
            <h3 style={{ margin:'0 0 8px' }}>Lien de suivi partagé</h3>
            <div style={{ background:BG, borderRadius:10, padding:'10px 14px', fontSize:11, marginBottom:16, wordBreak:'break-all', color:BLUE }}>{shareUrl}</div>
            <button onClick={() => { navigator.clipboard?.writeText(shareUrl); setShowShare(false) }} style={{ width:'100%', padding:12, background:ACCENT, color:'#fff', border:'none', borderRadius:12, fontWeight:700, cursor:'pointer' }}>Copier le lien</button>
            <button onClick={() => setShowShare(false)} style={{ width:'100%', padding:10, marginTop:8, background:'transparent', border:'none', color:'#94a3b8', cursor:'pointer' }}>Fermer</button>
          </div>
        </div>
      )}
    </div>
  )
}

/* ─── ACTIVITÉ ─── */
function ActivityTab() {
  const [tab, setTab] = useState('completed')
  const history = [
    { id:'LIV-2849', from:'Médina, Dakar', to:'Plateau, Dakar', price:1200, date:'21 Mar 2026', driver:'Amadou D.', dist:'3.2 km', dur:'12 min', service:'taxi', rating:5 },
    { id:'LIV-2845', from:'Ouakam', to:'Almadies', price:2000, date:'19 Mar 2026', driver:'Fatou N.', dist:'5.1 km', dur:'18 min', service:'premium', rating:4 },
    { id:'LIV-2830', from:'Yoff', to:'Sacré-Cœur', price:1800, date:'15 Mar 2026', driver:'Moussa K.', dist:'4.4 km', dur:'15 min', service:'moto', rating:5 },
    { id:'LIV-2815', from:'Parcelles', to:'UCAD', price:1500, date:'12 Mar 2026', driver:'Ibou S.', dist:'6.2 km', dur:'22 min', service:'taxi', rating:4 },
  ]
  const svcColor = { taxi: ACCENT, moto: ORANGE, premium: '#8b5cf6', delivery: BLUE }
  const svcLabel = { taxi:'🚕 Taxi', moto:'🏍️ LiviMoto', premium:'🚙 Premium', delivery:'📦 LiviBag' }
  return (
    <div style={{ overflowY:'auto', height:'100%', padding:'16px 16px 80px', boxSizing:'border-box' }}>
      <h2 style={{ fontSize:20, fontWeight:800, margin:'0 0 14px', color:DARK }}>{t('my_rides')}</h2>
      <div style={{ display:'flex', gap:8, marginBottom:18 }}>
        {[{id:'upcoming',l:t('upcoming')},{id:'completed',l:t('completed')},{id:'cancelled',l:t('cancelled')}].map(x => (
          <button key={x.id} onClick={() => setTab(x.id)} style={{ flex:1, padding:'9px', borderRadius:10, background: tab===x.id ? ACCENT : '#f1f5f9', color: tab===x.id ? '#fff' : '#64748b', border:'none', fontSize:12, fontWeight:600, cursor:'pointer' }}>{x.l}</button>
        ))}
      </div>
      {tab === 'completed' ? history.map((r, i) => (
        <div key={i} style={{ background:'#fff', borderRadius:16, padding:14, marginBottom:10, boxShadow:'0 2px 10px rgba(0,0,0,.06)' }}>
          <div style={{ display:'flex', justifyContent:'space-between', marginBottom:8 }}>
            <span style={{ fontSize:11, fontWeight:700, color:svcColor[r.service] || ACCENT }}>{svcLabel[r.service]}</span>
            <span style={{ fontSize:11, color:'#94a3b8' }}>{r.date}</span>
          </div>
          <div style={{ display:'flex', gap:8, marginBottom:3, alignItems:'center' }}><div style={{ width:7, height:7, borderRadius:'50%', background:ACCENT, flexShrink:0 }} /><span style={{ fontSize:12 }}>{r.from}</span></div>
          <div style={{ marginLeft:2, borderLeft:'1px dashed #e2e8f0', height:6 }} />
          <div style={{ display:'flex', gap:8, marginBottom:10, alignItems:'center' }}><div style={{ width:7, height:7, borderRadius:'50%', background:RED, flexShrink:0 }} /><span style={{ fontSize:12 }}>{r.to}</span></div>
          <div style={{ display:'flex', gap:12, padding:'10px 0 0', borderTop:'1px solid #f1f5f9', alignItems:'center' }}>
            <span style={{ fontSize:11, color:'#94a3b8' }}>👤 {r.driver}</span>
            <span style={{ fontSize:11, color:'#94a3b8' }}>📏 {r.dist}</span>
            <span style={{ fontSize:11, color:'#94a3b8' }}>⏱ {r.dur}</span>
            <span style={{ marginLeft:'auto', fontSize:14, fontWeight:800, color:DARK }}>{r.price} F</span>
          </div>
          <div style={{ display:'flex', marginTop:6, gap:4 }}>
            {[1,2,3,4,5].map(s => <span key={s} style={{ color: s <= r.rating ? ORANGE : '#e2e8f0', fontSize:14 }}>★</span>)}
          </div>
        </div>
      )) : (
        <div style={{ textAlign:'center', padding:'50px 20px', color:'#94a3b8' }}>
          <MdOutlineLocalTaxi size={52} color="#e2e8f0" />
          <p style={{ marginTop:12, fontSize:14 }}>Aucune course dans cette catégorie</p>
        </div>
      )}
    </div>
  )
}

/* ─── PROFIL ─── */
function ProfileTab() {
  const [lang, setLang] = useState(getLanguage())
  const menu = [
    { icon:<FiCreditCard size={18}/>, label:'Moyens de paiement', val:'OM · Wave · Free Money', color:'#dcfce7', ic:ACCENT },
    { icon:<FiHeart size={18}/>, label:'Adresses favorites', val:'2 enregistrées', color:'#fce7f3', ic:'#db2777' },
    { icon:<FiShield size={18}/>, label:'Sécurité & vérification', val:'Compte vérifié ✓', color:'#dbeafe', ic:BLUE },
    { icon:<FiPhone size={18}/>, label:'Support 24/7', val:'Chat · Téléphone · SMS', color:'#f3f4f6', ic:'#374151' },
    { icon:<FiStar size={18}/>, label:'LiviStars', val:'247 points', color:'#fef3c7', ic:ORANGE },
    { icon:<FiBell size={18}/>, label:'Notifications', val:'Push activées', color:'#ede9fe', ic:'#7c3aed' },
  ]
  const stats = [{ v:'4.9', l:'Note ⭐' },{ v:'47', l:'Courses' },{ v:'0', l:'FCFA' }]

  const changeLang = (code) => { setLanguage(code); setLang(code) }

  return (
    <div style={{ overflowY:'auto', height:'100%', paddingBottom:80 }}>
      <div style={{ background:`linear-gradient(135deg,${DARK},#1e3a5f)`, padding:'28px 20px 24px', color:'#fff', textAlign:'center' }}>
        <div style={{ width:80, height:80, borderRadius:'50%', background:ACCENT, display:'flex', alignItems:'center', justifyContent:'center', margin:'0 auto 12px', fontSize:28, fontWeight:800 }}>AD</div>
        <div style={{ fontSize:20, fontWeight:700 }}>Aïcha Diallo</div>
        <div style={{ fontSize:12, opacity:.6, marginTop:3 }}>+221 77 888 99 00</div>
        <div style={{ display:'flex', justifyContent:'center', gap:28, marginTop:16 }}>
          {stats.map((s,i) => <div key={i} style={{ textAlign:'center' }}><div style={{ fontSize:20, fontWeight:800 }}>{s.v}</div><div style={{ fontSize:10, opacity:.6 }}>{s.l}</div></div>)}
        </div>
        {/* Sélecteur langue */}
        <div style={{ display:'flex', gap:8, justifyContent:'center', marginTop:16 }}>
          {LANGUAGES.map(l => (
            <button key={l.code} onClick={() => changeLang(l.code)} style={{ padding:'5px 12px', borderRadius:20, border: lang===l.code ? '2px solid #fff' : '1px solid rgba(255,255,255,.3)', background: lang===l.code ? 'rgba(255,255,255,.2)' : 'transparent', color:'#fff', fontSize:12, cursor:'pointer', fontWeight: lang===l.code ? 700 : 400 }}>
              {l.flag} {l.label}
            </button>
          ))}
        </div>
      </div>
      <div style={{ padding:16 }}>
        {menu.map((item, i) => (
          <button key={i} style={{ width:'100%', display:'flex', alignItems:'center', gap:12, padding:'13px 12px', background:'#fff', borderRadius:12, border:'none', marginBottom:8, cursor:'pointer', textAlign:'left', boxShadow:'0 1px 4px rgba(0,0,0,.05)' }}>
            <div style={{ width:36, height:36, borderRadius:10, background:item.color, display:'flex', alignItems:'center', justifyContent:'center', color:item.ic }}>{item.icon}</div>
            <div style={{ flex:1 }}>
              <div style={{ fontSize:13, fontWeight:600, color:DARK }}>{item.label}</div>
              <div style={{ fontSize:11, color:'#94a3b8', marginTop:1 }}>{item.val}</div>
            </div>
            <FiChevronRight size={15} color="#cbd5e1" />
          </button>
        ))}
        <div style={{ marginTop:20 }}>
          <div style={{ fontSize:14, fontWeight:700, color:DARK, marginBottom:10 }}>🎁 Promotions actives</div>
          {[
            { code:'BIENVENUE', pct:'20%', desc:'Sur votre première course', bg:'#dcfce7', c:ACCENT },
            { code:'WEEKEND',   pct:'15%', desc:'Ce week-end uniquement', bg:'#fef3c7', c:ORANGE },
            { code:'MOTO10',    pct:'10%', desc:'LiviMoto – tout juillet', bg:'#dbeafe', c:BLUE },
          ].map((p, i) => (
            <div key={i} style={{ background:p.bg, borderRadius:12, padding:'12px 14px', marginBottom:8, display:'flex', justifyContent:'space-between', alignItems:'center' }}>
              <div><div style={{ fontSize:13, fontWeight:700, color:p.c }}>{p.code}</div><div style={{ fontSize:11, color:'#374151', marginTop:2 }}>{p.desc}</div></div>
              <span style={{ background:p.c, color:'#fff', padding:'5px 12px', borderRadius:8, fontSize:13, fontWeight:700 }}>-{p.pct}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ─── APP PRINCIPALE ─── */
export default function UserAppComplete() {
  const [tab, setTab]           = useState('home')
  const [showSplash, setShowSplash] = useState(true)
  const [gpsStep, setGpsStep]   = useState('splash') // 'splash' | 'gps_request' | 'app'
  const [online, setOnline]     = useState(isOnline())

  useEffect(() => onNetworkChange(setOnline), [])

  const requestGPS = async () => {
    // Vérifier si la permission GPS est déjà accordée
    const existing = await checkGPSPermission()
    if (existing === 'granted') {
      // Déjà accordée : récupérer la position directement et ouvrir l'app
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            window._livigo_gps = { lat: pos.coords.latitude, lng: pos.coords.longitude }
            setGpsStep('app')
          },
          () => setGpsStep('app'),
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
        )
      } else {
        setGpsStep('app')
      }
    } else {
      // Pas encore accordée : afficher l'écran de demande
      setGpsStep('gps_request')
    }
  }

  if (gpsStep === 'splash') {
    return (
      <div style={{ minHeight:'100vh', background:`linear-gradient(160deg,${ACCENT} 0%,#16a34a 60%,#166534 100%)`, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:32, color:'#fff', textAlign:'center' }}>
        <div style={{ width:110, height:110, borderRadius:28, background:'rgba(255,255,255,.2)', display:'flex', alignItems:'center', justifyContent:'center', marginBottom:24 }}>
          <MdOutlineLocalTaxi size={58} />
        </div>
        <h1 style={{ fontSize:40, margin:0, fontWeight:900, letterSpacing:-1 }}>LiviGo</h1>
        <p style={{ fontSize:15, opacity:.85, marginTop:8, lineHeight:1.6 }}>Taxi · Moto · Livraison · Covoiturage<br/>partout au Sénégal 🇸🇳</p>
        <div style={{ display:'flex', gap:8, marginTop:16, flexWrap:'wrap', justifyContent:'center' }}>
          {['🚕 Taxi','🏍️ Moto','📦 LiviBag','👥 LiviShare'].map((s,i) => (
            <div key={i} style={{ padding:'6px 14px', background:'rgba(255,255,255,.2)', borderRadius:20, fontSize:12, fontWeight:600 }}>{s}</div>
          ))}
        </div>
        {!online && <div style={{ marginTop:12, padding:'6px 16px', background:'rgba(255,255,255,.15)', borderRadius:20, fontSize:12, display:'flex', alignItems:'center', gap:6 }}><FiWifiOff size={13} /> Mode hors-ligne disponible</div>}
        <div style={{ display:'flex', gap:8, marginTop:16, justifyContent:'center' }}>
          {LANGUAGES.map(l => (
            <button key={l.code} onClick={() => setLanguage(l.code)} style={{ padding:'5px 12px', borderRadius:20, border:'1px solid rgba(255,255,255,.4)', background:'transparent', color:'#fff', fontSize:12, cursor:'pointer' }}>{l.flag} {l.label}</button>
          ))}
        </div>
        <button onClick={requestGPS} style={{ marginTop:36, padding:'17px 56px', borderRadius:32, background:'#fff', color:ACCENT, border:'none', fontSize:17, fontWeight:800, cursor:'pointer', boxShadow:'0 8px 24px rgba(0,0,0,.2)' }}>
          {t('start')}
        </button>
      </div>
    )
  }

  if (gpsStep === 'gps_request') {
    const doRequestGPS = () => {
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            window._livigo_gps = { lat: pos.coords.latitude, lng: pos.coords.longitude }
            setGpsStep('app')
          },
          () => setGpsStep('app'),
          { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
        )
      } else {
        setGpsStep('app')
      }
    }
    const items = [
      { txt: 'Afficher votre position sur la carte', ic: '\u{1F4CD}' },
      { txt: 'Trouver les conducteurs proches',       ic: '\u{1F695}' },
      { txt: 'Calculer votre itineraire optimal',     ic: '\u{1F30D}' },
      { txt: 'Position non partagee sans course',     ic: '\u{1F512}' },
    ]
    return (
      <div style={{ minHeight:'100vh', background:'linear-gradient(160deg,#22c55e 0%,#16a34a 60%,#166534 100%)', display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:32, color:'#fff', textAlign:'center' }}>
        <div style={{ width:120, height:120, borderRadius:'50%', background:'rgba(255,255,255,.15)', display:'flex', alignItems:'center', justifyContent:'center', marginBottom:28, border:'3px solid rgba(255,255,255,.4)' }}>
          <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="10" r="3"/>
            <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/>
          </svg>
        </div>
        <h2 style={{ fontSize:24, margin:'0 0 12px', fontWeight:900 }}>Activer la localisation</h2>
        <p style={{ fontSize:14, opacity:.9, lineHeight:1.7, maxWidth:280, margin:'0 auto 28px' }}>
          LiviGo a besoin de votre position GPS pour trouver les conducteurs proches et calculer votre itineraire.
        </p>
        <div style={{ background:'rgba(255,255,255,.12)', borderRadius:16, padding:'16px 20px', marginBottom:28, width:'100%', maxWidth:320, textAlign:'left' }}>
          {items.map((item, i) => (
            <div key={i} style={{ display:'flex', alignItems:'center', gap:12, marginBottom: i < 3 ? 12 : 0 }}>
              <span style={{ fontSize:22, lineHeight:1 }}>{item.ic}</span>
              <span style={{ fontSize:13, opacity:.95, lineHeight:1.4 }}>{item.txt}</span>
            </div>
          ))}
        </div>
        <button
          onClick={doRequestGPS}
          style={{ width:'100%', maxWidth:320, padding:'17px 0', borderRadius:32, background:'#fff', color:'#16a34a', border:'none', fontSize:16, fontWeight:800, cursor:'pointer', boxShadow:'0 8px 28px rgba(0,0,0,.25)', marginBottom:12, display:'flex', alignItems:'center', justifyContent:'center', gap:8 }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polygon points="3 11 22 2 13 21 11 13 3 11"/>
          </svg>
          Autoriser la localisation
        </button>
        <button
          onClick={() => setGpsStep('app')}
          style={{ background:'transparent', border:'1.5px solid rgba(255,255,255,.5)', borderRadius:32, padding:'12px 32px', color:'#fff', fontSize:14, cursor:'pointer', opacity:.85 }}
        >
          Continuer sans GPS
        </button>
        <p style={{ fontSize:11, opacity:.55, marginTop:20, lineHeight:1.5 }}>
          Vous pouvez modifier ce choix a tout moment dans les parametres de votre telephone.
        </p>
      </div>
    )
  }

  const navItems = [
    { id:'home',     icon:<FiHome size={22}/>,    label:t('home') },
    { id:'activity', icon:<FiClock size={22}/>,   label:t('activity') },
    { id:'profile',  icon:<FiUser size={22}/>,    label:t('profile') },
  ]

  return (
    <div style={{ maxWidth:480, margin:'0 auto', height:'100dvh', background:BG, display:'flex', flexDirection:'column', overflow:'hidden' }}>
      {!online && <div style={{ background:'#fee2e2', padding:'6px 16px', fontSize:11, fontWeight:600, color:RED, textAlign:'center', display:'flex', alignItems:'center', justifyContent:'center', gap:6, flexShrink:0 }}><FiWifiOff size={12} />Hors ligne — fonctionnalités limitées</div>}
      <div style={{ flex:1, overflow:'hidden', position:'relative' }}>
        {tab === 'home'     && <HomeTab onBookRide={() => setTab('activity')} />}
        {tab === 'activity' && <ActivityTab />}
        {tab === 'profile'  && <ProfileTab />}
      </div>
      <nav style={{ background:'#fff', borderTop:'1px solid #e2e8f0', display:'flex', padding:'4px 0 env(safe-area-inset-bottom,8px)', flexShrink:0 }}>
        {navItems.map(x => (
          <button key={x.id} onClick={() => setTab(x.id)} style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', gap:3, padding:'8px 0', border:'none', cursor:'pointer', background:'transparent', color: tab===x.id ? ACCENT : '#94a3b8', transition:'color .2s' }}>
            {x.icon}
            <span style={{ fontSize:10, fontWeight: tab===x.id ? 700 : 500 }}>{x.label}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}
