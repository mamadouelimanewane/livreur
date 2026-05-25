import React, { useState, useEffect, useRef, useCallback } from 'react'
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import {
  FiHome, FiClock, FiUser, FiMapPin, FiNavigation, FiX,
  FiCheck, FiPhone, FiMessageSquare, FiBell, FiCreditCard,
  FiHeart, FiShield, FiShare2, FiAlertTriangle, FiStar,
  FiChevronRight, FiWifiOff, FiArrowRight, FiSearch,
  FiRotateCcw, FiMic
} from 'react-icons/fi'
import { MdOutlineLocalTaxi, MdDeliveryDining, MdTwoWheeler } from 'react-icons/md'
import { SERVICE_TYPES, calculateFare, DAKAR_LANDMARKS } from '../../services/api/livimotoService'
import { triggerSOS, shareTripLink } from '../../services/api/sosService'
import { getQuickMessages, sendMessage } from '../../services/api/chatService'
import { isOnline, onNetworkChange } from '../../services/api/offlineCacheService'
import { t, setLanguage, getLanguage, LANGUAGES } from '../../services/api/i18nService'
import { createRideRequest } from '../../services/api/realtimeService'
import { locationService, decodePolyline } from '../../services/api/locationService'
import { getUserReferralCode, getReferralStats, buildShareMessage } from '../../services/api/referralService'
import { TIP_OPTIONS, sendTip, createSplitRequest, buildSplitMessage, submitRating, RATING_TAGS } from '../../services/api/tipSplitService'
import LiviBrain from '../../services/api/livibrainService'
import { addFavoriteDriver, getFavoriteDrivers, removeFavoriteDriver } from '../../services/api/favoritesService'
import { LIVIPASS_PLANS, subscribeLiviPass, applyPassPricing, daysRemaining } from '../../services/api/livipassService'

// Fix Leaflet icons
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
const LIQ_KEY = import.meta.env.VITE_LOCATIONIQ_API_KEY || ''

// Marqueurs
const mkIcon = (color, emoji) => new L.DivIcon({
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

function useFakeDrivers(center, service = 'taxi') {
  const [drivers, setDrivers] = useState([])
  useEffect(() => {
    if (!center) return
    const emojis = { taxi:'🚕', moto:'🏍️', premium:'🚙', delivery:'🛵', share:'🚗', pharma:'🚑' }
    const em = emojis[service] || '🚕'
    const gen = () => [
      { id:1, pos:[center[0]+.003+Math.random()*.002, center[1]+.004+Math.random()*.002], name:'Amadou D.', rating:4.8, vehicle:'Moto Yamaha', eta:'2 min', emoji:em },
      { id:2, pos:[center[0]-.004+Math.random()*.002, center[1]+.002+Math.random()*.002], name:'Fatou N.',  rating:4.9, vehicle:'Honda CB',     eta:'4 min', emoji:em },
      { id:3, pos:[center[0]+.002+Math.random()*.002, center[1]-.005+Math.random()*.002], name:'Moussa K.',rating:4.7, vehicle:'Bajaj',          eta:'5 min', emoji:em },
    ]
    setDrivers(gen())
    const iv = setInterval(() => setDrivers(gen()), 3500)
    return () => clearInterval(iv)
  }, [center?.[0], center?.[1], service])
  return drivers
}

// Geocoding via LocationIQ avec fallback Nominatim
async function searchAddress(q) {
  if (q.length < 2) return []
  const localMatches = DAKAR_LANDMARKS
    .filter(l => l.name.toLowerCase().includes(q.toLowerCase()))
    .slice(0, 3)
    .map(l => ({ label: l.name, lat: l.lat, lon: l.lng, local: true }))

  try {
    const url = LIQ_KEY && LIQ_KEY !== 'placeholder'
      ? `https://us1.locationiq.com/v1/autocomplete?key=${LIQ_KEY}&q=${encodeURIComponent(q + ' Dakar')}&limit=5&format=json&countrycodes=sn`
      : `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q + ' Dakar Sénégal')}&format=json&limit=5&addressdetails=1`

    const headers = LIQ_KEY && LIQ_KEY !== 'placeholder'
      ? {}
      : { 'Accept-Language': 'fr', 'User-Agent': 'LiviGoApp/2.0' }

    const res = await fetch(url, { headers })
    const data = await res.json()
    const apiResults = data.map(p => ({
      label: p.display_name?.split(',').slice(0,3).join(', ') || p.display_place || p.display_name || '',
      lat: parseFloat(p.lat),
      lon: parseFloat(p.lon)
    }))
    return [...localMatches, ...apiResults].slice(0, 6)
  } catch {
    return localMatches
  }
}

// Reverse geocoding — adresse depuis coordonnées
async function reverseGeocode(lat, lng) {
  try {
    if (LIQ_KEY && LIQ_KEY !== 'placeholder') {
      const res = await fetch(`https://us1.locationiq.com/v1/reverse?key=${LIQ_KEY}&lat=${lat}&lon=${lng}&format=json&accept-language=fr`)
      const data = await res.json()
      const addr = data.address
      if (addr) {
        const parts = [addr.road || addr.pedestrian, addr.suburb || addr.neighbourhood || addr.quarter, addr.city || addr.town].filter(Boolean)
        return parts.slice(0,2).join(', ') || data.display_name?.split(',').slice(0,2).join(', ')
      }
    }
    // Fallback Nominatim
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&accept-language=fr`, { headers:{ 'User-Agent':'LiviGoApp/2.0' } })
    const data = await res.json()
    const addr = data.address || {}
    const parts = [addr.road || addr.pedestrian, addr.suburb || addr.neighbourhood, addr.city || addr.town].filter(Boolean)
    return parts.slice(0,2).join(', ') || 'Ma position actuelle'
  } catch {
    return 'Ma position actuelle'
  }
}

// Calcul itinéraire via LocationIQ avec fallback OSRM
async function getRoute(from, to) {
  try {
    if (LIQ_KEY && LIQ_KEY !== 'placeholder') {
      const url = `https://us1.locationiq.com/v1/directions/driving/${from[1]},${from[0]};${to[1]},${to[0]}?key=${LIQ_KEY}&overview=full&geometries=polyline`
      const data = await (await fetch(url)).json()
      if (data.routes?.[0]) {
        const r = data.routes[0]
        return {
          coords: decodePolyline(r.geometry),
          distance: (r.distance / 1000).toFixed(1),
          duration: Math.round(r.duration / 60)
        }
      }
    }
  } catch {}
  // Fallback OSRM
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson`
    const data = await (await fetch(url)).json()
    if (data.routes?.[0]) {
      const r = data.routes[0]
      return {
        coords: r.geometry.coordinates.map(c => [c[1], c[0]]),
        distance: (r.distance / 1000).toFixed(1),
        duration: Math.round(r.duration / 60)
      }
    }
  } catch {}
  return null
}

/* ── SWIPE TO CONFIRM ── */
function SwipeButton({ onConfirm, label = 'Glissez pour commander', color = ACCENT }) {
  const [x, setX] = useState(0)
  const [done, setDone] = useState(false)
  const trackW = useRef(0)
  const trackRef = useRef(null)
  const btnW = 56

  const getMax = () => (trackRef.current?.offsetWidth || 280) - btnW - 4

  const handleMove = useCallback((clientX, startX) => {
    const dx = Math.min(Math.max(clientX - startX, 0), getMax())
    setX(dx)
    if (dx >= getMax() - 4) {
      setDone(true)
      if (navigator.vibrate) navigator.vibrate(60)
      setTimeout(() => onConfirm(), 150)
    }
  }, [onConfirm])

  const onTouchStart = (e) => {
    const startX = e.touches[0].clientX - x
    const onMove = (ev) => handleMove(ev.touches[0].clientX, startX)
    const onEnd = () => {
      if (!done) setX(0)
      window.removeEventListener('touchmove', onMove)
      window.removeEventListener('touchend', onEnd)
    }
    window.addEventListener('touchmove', onMove, { passive: true })
    window.addEventListener('touchend', onEnd)
  }

  const progress = getMax() > 0 ? x / getMax() : 0

  return (
    <div ref={trackRef} style={{ position:'relative', background: done ? color : `${color}22`, borderRadius:16, height:56, overflow:'hidden', userSelect:'none' }}>
      <div style={{ position:'absolute', inset:0, display:'flex', alignItems:'center', justifyContent:'center', fontSize:13, fontWeight:700, color: done ? '#fff' : color, opacity: 1 - progress * 0.8 }}>
        {done ? <><FiCheck size={18} style={{ marginRight:6 }} />Commande envoyée !</> : label}
      </div>
      <div
        onTouchStart={onTouchStart}
        style={{ position:'absolute', left:2+x, top:2, width:btnW, height:52, background:done?'rgba(255,255,255,.3)':color, borderRadius:14, display:'flex', alignItems:'center', justifyContent:'center', cursor:'grab', transition: done?'none':'transform .1s', boxShadow:'0 2px 8px rgba(0,0,0,.2)' }}
      >
        {done ? <FiCheck size={22} color="#fff" /> : <FiArrowRight size={22} color="#fff" />}
      </div>
    </div>
  )
}

/* ── CHAT ── */
function ChatModal({ rideId, onClose, driverName }) {
  const [messages, setMessages] = useState([{ id:1, role:'driver', text:"J'arrive dans 2 minutes", ts:new Date() }])
  const [input, setInput] = useState('')
  const bottomRef = useRef(null)
  const quick = getQuickMessages('passenger')
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior:'smooth' }) }, [messages])
  const send = async (text) => {
    if (!text.trim()) return
    setMessages(p => [...p, { id:Date.now(), role:'passenger', text:text.trim(), ts:new Date() }])
    setInput('')
    await sendMessage({ rideId, senderId:'user', senderRole:'passenger', text:text.trim() })
  }
  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.7)', zIndex:3000, display:'flex', flexDirection:'column' }}>
      <div style={{ flex:1 }} onClick={onClose} />
      <div style={{ background:'#fff', borderRadius:'24px 24px 0 0', maxHeight:'70vh', display:'flex', flexDirection:'column' }}>
        <div style={{ padding:'14px 18px', borderBottom:'1px solid #f1f5f9', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
          <div><div style={{ fontWeight:700, fontSize:14 }}>💬 {driverName}</div><div style={{ fontSize:11, color:'#64748b' }}>Numéros masqués</div></div>
          <button onClick={onClose} style={{ border:'none', background:'#f1f5f9', borderRadius:'50%', width:30, height:30, cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center' }}><FiX size={14}/></button>
        </div>
        <div style={{ flex:1, overflowY:'auto', padding:'10px 14px', display:'flex', flexDirection:'column', gap:6, minHeight:100, maxHeight:240 }}>
          {messages.map(m => (
            <div key={m.id} style={{ alignSelf:m.role==='passenger'?'flex-end':'flex-start', maxWidth:'80%' }}>
              <div style={{ background:m.role==='passenger'?ACCENT:'#f1f5f9', color:m.role==='passenger'?'#fff':DARK, borderRadius:m.role==='passenger'?'16px 16px 4px 16px':'16px 16px 16px 4px', padding:'9px 13px', fontSize:12 }}>{m.text}</div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>
        <div style={{ padding:'6px 12px', display:'flex', gap:5, overflowX:'auto', borderTop:'1px solid #f1f5f9' }}>
          {quick.map((q,i) => <button key={i} onClick={() => send(q)} style={{ flexShrink:0, padding:'5px 10px', background:'#f1f5f9', border:'none', borderRadius:20, fontSize:11, cursor:'pointer', whiteSpace:'nowrap' }}>{q}</button>)}
        </div>
        <div style={{ padding:'8px 14px 18px', display:'flex', gap:7 }}>
          <input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key==='Enter'&&send(input)} placeholder="Message..." style={{ flex:1, border:'1.5px solid #e2e8f0', borderRadius:20, padding:'9px 14px', fontSize:12, outline:'none' }} />
          <button onClick={() => send(input)} style={{ width:40, height:40, background:ACCENT, border:'none', borderRadius:'50%', color:'#fff', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center' }}><FiNavigation size={16}/></button>
        </div>
      </div>
    </div>
  )
}

/* ── SOS ── */
function SOSModal({ pos, onClose }) {
  const [step, setStep] = useState(0)
  const doSOS = async () => {
    setStep(1)
    await triggerSOS({ userId:'user-demo', rideId:'ride-demo', lat:pos?.[0], lng:pos?.[1], message:'SOS LiviGo' })
    setStep(2)
  }
  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.8)', zIndex:3000, display:'flex', alignItems:'center', justifyContent:'center', padding:20 }}>
      <div style={{ background:'#fff', borderRadius:24, padding:28, width:'100%', maxWidth:320, textAlign:'center' }}>
        {step===0 && (<>
          <div style={{ width:72, height:72, background:'#fee2e2', borderRadius:'50%', display:'flex', alignItems:'center', justifyContent:'center', margin:'0 auto 16px' }}><FiAlertTriangle size={34} color={RED}/></div>
          <h3 style={{ color:RED, fontSize:20, margin:'0 0 8px' }}>🆘 SOS Urgence</h3>
          <p style={{ color:'#64748b', fontSize:13, marginBottom:20 }}>Votre position sera envoyée aux secours et à vos contacts d'urgence.</p>
          <button onClick={doSOS} style={{ width:'100%', padding:14, background:RED, color:'#fff', border:'none', borderRadius:14, fontSize:16, fontWeight:700, cursor:'pointer', marginBottom:10 }}>Déclencher l'alerte</button>
          <button onClick={onClose} style={{ width:'100%', padding:12, background:'transparent', border:'1.5px solid #e2e8f0', borderRadius:14, fontSize:14, cursor:'pointer', color:'#64748b' }}>Annuler</button>
        </>)}
        {step===1 && (<><div style={{ width:64, height:64, borderRadius:'50%', border:`4px solid ${RED}`, borderTopColor:'transparent', margin:'0 auto 16px', animation:'spin 1s linear infinite' }} /><style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style><p style={{ fontWeight:600 }}>Envoi de l'alerte…</p></>)}
        {step===2 && (<>
          <div style={{ width:64, height:64, background:'#fee2e2', borderRadius:'50%', display:'flex', alignItems:'center', justifyContent:'center', margin:'0 auto 16px' }}><FiCheck size={30} color={RED}/></div>
          <h3 style={{ color:RED }}>Alerte envoyée !</h3>
          <p style={{ color:'#64748b', fontSize:13, margin:'8px 0 16px' }}>Position transmise. Équipe support alertée.</p>
          <button onClick={onClose} style={{ width:'100%', padding:12, background:RED, color:'#fff', border:'none', borderRadius:14, fontSize:14, fontWeight:700, cursor:'pointer' }}>Fermer</button>
        </>)}
      </div>
    </div>
  )
}

/* ── ÉCRAN POST-COURSE ── */
function PostRideScreen({ ride, driver, onClose }) {
  const [step, setStep]     = useState('rating')   // rating | tip | done
  const [stars, setStars]   = useState(0)
  const [hovStar, setHovStar] = useState(0)
  const [tags, setTags]     = useState([])
  const [tip, setTip]       = useState(null)
  const [sending, setSending] = useState(false)
  const [showSplit, setShowSplit] = useState(false)
  const [splitDone, setSplitDone] = useState(false)

  const rateTags = RATING_TAGS[stars] || []

  const handleRating = async () => {
    if (stars === 0) return
    setSending(true)
    await submitRating({ rideId: ride?.id || 'demo', driverId: driver?.id || 'drv-demo', stars, tags })
    setSending(false)
    setStep('tip')
  }

  const handleTip = async (amount) => {
    setTip(amount)
    setSending(true)
    await sendTip({ rideId: ride?.id || 'demo', driverId: driver?.id || 'drv-demo', amount })
    setSending(false)
    setStep('done')
  }

  const handleSplit = async () => {
    const result = await createSplitRequest({ rideId: ride?.id || 'demo', totalAmount: ride?.price || 1200, initiatorId: 'user-demo', participants: [] })
    const msg = buildSplitMessage({ share: result.share, totalAmount: ride?.price || 1200, participants: [], link: result.link })
    if (navigator.share) navigator.share({ title: 'Partage de frais LiviGo', text: msg })
    else navigator.clipboard?.writeText(msg)
    setSplitDone(true)
  }

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.75)', display:'flex', alignItems:'flex-end', zIndex:3000 }}>
      <div style={{ background:'#fff', borderRadius:'24px 24px 0 0', padding:'20px 20px 28px', width:'100%' }}>
        <div style={{ width:40, height:4, background:'#e2e8f0', borderRadius:4, margin:'0 auto 16px' }} />

        {step === 'rating' && (
          <>
            <div style={{ textAlign:'center', marginBottom:16 }}>
              <div style={{ fontSize:13, color:'#64748b' }}>Course terminée · {ride?.price?.toLocaleString('fr-FR') || '1 200'} FCFA</div>
              <div style={{ fontSize:16, fontWeight:700, color:'#1a1d2e', marginTop:4 }}>Comment s'est passée votre course ?</div>
            </div>
            {/* Étoiles */}
            <div style={{ display:'flex', justifyContent:'center', gap:10, marginBottom:16 }}>
              {[1,2,3,4,5].map(s => (
                <button key={s} onMouseEnter={() => setHovStar(s)} onMouseLeave={() => setHovStar(0)} onClick={() => setStars(s)}
                  style={{ fontSize:36, background:'transparent', border:'none', cursor:'pointer', transition:'transform .1s', transform: (hovStar||stars) >= s ? 'scale(1.2)' : 'scale(1)', filter: (hovStar||stars) >= s ? 'none' : 'grayscale(1)' }}>
                  ⭐
                </button>
              ))}
            </div>
            {/* Tags contextuels */}
            {stars > 0 && rateTags.length > 0 && (
              <div style={{ display:'flex', flexWrap:'wrap', gap:6, justifyContent:'center', marginBottom:14 }}>
                {rateTags.map(tag => (
                  <button key={tag} onClick={() => setTags(p => p.includes(tag) ? p.filter(t => t !== tag) : [...p, tag])}
                    style={{ padding:'6px 12px', borderRadius:20, border:`1.5px solid ${tags.includes(tag) ? '#22c55e' : '#e2e8f0'}`, background: tags.includes(tag) ? '#dcfce7' : '#fff', fontSize:12, fontWeight:600, color: tags.includes(tag) ? '#16a34a' : '#374151', cursor:'pointer' }}>
                    {tag}
                  </button>
                ))}
              </div>
            )}
            {/* Conducteur info */}
            <div style={{ display:'flex', alignItems:'center', gap:10, padding:'10px 12px', background:'#f8fafc', borderRadius:12, marginBottom:14 }}>
              <div style={{ width:40, height:40, borderRadius:'50%', background:'#1a1d2e', display:'flex', alignItems:'center', justifyContent:'center', color:'#fff', fontWeight:700 }}>
                {driver?.name?.split(' ').map(n=>n[0]).join('') || 'AD'}
              </div>
              <div style={{ flex:1 }}>
                <div style={{ fontSize:13, fontWeight:700 }}>{driver?.name || 'Amadou D.'}</div>
                <div style={{ fontSize:11, color:'#64748b' }}>{driver?.vehicle || 'Moto Yamaha'}</div>
              </div>
              <div style={{ fontSize:11, color:'#22c55e', fontWeight:600 }}>⭐ {driver?.rating || '4.8'}</div>
            </div>
            {/* Split fare */}
            <button onClick={handleSplit} style={{ width:'100%', padding:'10px', borderRadius:12, background:'#f0fdf4', border:'1.5px solid #86efac', color:'#16a34a', fontWeight:600, fontSize:13, cursor:'pointer', marginBottom:10, display:'flex', alignItems:'center', justifyContent:'center', gap:8 }}>
              {splitDone ? '✅ Lien de partage copié !' : '👥 Partager les frais entre amis'}
            </button>
            <button onClick={handleRating} disabled={stars === 0 || sending} style={{ width:'100%', padding:'14px', borderRadius:14, background: stars === 0 ? '#94a3b8' : '#22c55e', border:'none', color:'#fff', fontWeight:700, fontSize:15, cursor: stars === 0 ? 'not-allowed' : 'pointer' }}>
              {sending ? 'Envoi...' : stars === 0 ? 'Donnez une note' : 'Valider ma note →'}
            </button>
          </>
        )}

        {step === 'tip' && (
          <>
            <div style={{ textAlign:'center', marginBottom:20 }}>
              <div style={{ fontSize:24 }}>💝</div>
              <div style={{ fontSize:16, fontWeight:700, color:'#1a1d2e', marginTop:6 }}>Laisser un pourboire ?</div>
              <div style={{ fontSize:12, color:'#64748b', marginTop:4 }}>100% reversé à {driver?.name || 'votre conducteur'}</div>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:8, marginBottom:16 }}>
              {TIP_OPTIONS.map(opt => (
                <button key={opt.amount} onClick={() => handleTip(opt.amount)}
                  style={{ padding:'12px 4px', borderRadius:12, border:`1.5px solid ${tip===opt.amount?'#22c55e':'#e2e8f0'}`, background: tip===opt.amount?'#dcfce7':'#fff', cursor:'pointer', textAlign:'center' }}>
                  {opt.emoji && <div style={{ fontSize:16 }}>{opt.emoji}</div>}
                  <div style={{ fontSize:11, fontWeight:700, color: tip===opt.amount?'#16a34a':'#374151', marginTop:2 }}>{opt.label}</div>
                </button>
              ))}
            </div>
            <button onClick={() => setStep('done')} style={{ width:'100%', padding:'12px', borderRadius:12, background:'transparent', border:'1.5px solid #e2e8f0', cursor:'pointer', color:'#64748b', fontSize:13 }}>
              Ignorer
            </button>
          </>
        )}

        {step === 'done' && (
          <div style={{ textAlign:'center', padding:'8px 0' }}>
            <div style={{ fontSize:48 }}>🎉</div>
            <h3 style={{ fontSize:18, fontWeight:800, color:'#22c55e', margin:'8px 0 4px' }}>Merci !</h3>
            <p style={{ fontSize:13, color:'#64748b', marginBottom:16 }}>
              {tip > 0 ? `Pourboire de ${tip} FCFA envoyé à ${driver?.name || 'votre conducteur'}.` : 'Votre avis a été transmis.'}
              {' '}Vous avez gagné <b>+15 LiviStars</b> !
            </p>
            <div style={{ background:'#f0fdf4', borderRadius:14, padding:12, marginBottom:16 }}>
              <div style={{ fontSize:12, color:'#16a34a', fontWeight:600 }}>🏆 +15 LiviStars ajoutés à votre compte</div>
            </div>
            <button onClick={onClose} style={{ width:'100%', padding:'14px', borderRadius:14, background:'#22c55e', border:'none', color:'#fff', fontWeight:700, fontSize:15, cursor:'pointer' }}>
              Retour à l'accueil
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

/* ── BARRE DE RECHERCHE DESTINATION ── */
const SHORTCUTS = [
  { label:'Maison',   icon:'🏠', key:'home' },
  { label:'Travail',  icon:'💼', key:'work' },
  { label:'Mosquée',  icon:'🕌', key:'mosque' },
  { label:'Aéroport', icon:'✈️', key:'airport' },
]
const SHORTCUT_DEST = {
  home:    { label:'Médina, Dakar',          lat:14.6997, lon:-17.4537 },
  work:    { label:'Plateau, Dakar',          lat:14.6951, lon:-17.4437 },
  mosque:  { label:'Grande Mosquée, Dakar',   lat:14.7025, lon:-17.4560 },
  airport: { label:'Aéroport Blaise Diagne',  lat:14.6709, lon:-17.0731 },
}

function DestinationSearch({ onSelect }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const timer = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => { setTimeout(() => inputRef.current?.focus(), 100) }, [])

  const doSearch = (val) => {
    setQuery(val)
    clearTimeout(timer.current)
    if (val.length < 2) { setResults([]); return }
    setLoading(true)
    timer.current = setTimeout(async () => {
      const r = await searchAddress(val)
      setResults(r)
      setLoading(false)
    }, 350)
  }

  return (
    <div style={{ position:'fixed', inset:0, background:'#fff', zIndex:2000, display:'flex', flexDirection:'column' }}>
      {/* Header */}
      <div style={{ background:ACCENT, padding:'12px 16px', paddingTop:'max(12px, env(safe-area-inset-top))' }}>
        <div style={{ display:'flex', alignItems:'center', gap:10 }}>
          <div style={{ flex:1, background:'rgba(255,255,255,.2)', borderRadius:12, padding:'10px 14px', display:'flex', alignItems:'center', gap:8 }}>
            <FiSearch size={16} color="#fff" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={e => doSearch(e.target.value)}
              placeholder="Où allez-vous ?"
              style={{ flex:1, border:'none', background:'transparent', fontSize:15, color:'#fff', outline:'none' }}
            />
            {query && <FiX size={16} color="#fff" style={{ cursor:'pointer' }} onClick={() => { setQuery(''); setResults([]) }} />}
          </div>
          <button onClick={() => onSelect(null)} style={{ color:'#fff', background:'transparent', border:'none', fontSize:13, fontWeight:600, cursor:'pointer', padding:'4px 8px' }}>Annuler</button>
        </div>
      </div>

      {/* Raccourcis */}
      {!query && (
        <div style={{ padding:'14px 16px' }}>
          <div style={{ fontSize:11, fontWeight:600, color:'#94a3b8', marginBottom:10, textTransform:'uppercase', letterSpacing:'.05em' }}>Raccourcis</div>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:8, marginBottom:18 }}>
            {SHORTCUTS.map(s => (
              <button key={s.key} onClick={() => onSelect(SHORTCUT_DEST[s.key])} style={{ padding:'10px 4px', background:BG, border:'none', borderRadius:12, cursor:'pointer', textAlign:'center' }}>
                <div style={{ fontSize:22, marginBottom:4 }}>{s.icon}</div>
                <div style={{ fontSize:10, fontWeight:600, color:DARK }}>{s.label}</div>
              </button>
            ))}
          </div>
          <div style={{ fontSize:11, fontWeight:600, color:'#94a3b8', marginBottom:10, textTransform:'uppercase', letterSpacing:'.05em' }}>Lieux populaires</div>
          {DAKAR_LANDMARKS.slice(0, 5).map((l, i) => (
            <button key={i} onClick={() => onSelect({ label:l.name, lat:l.lat, lon:l.lng })}
              style={{ width:'100%', display:'flex', alignItems:'center', gap:12, padding:'11px 0', background:'transparent', border:'none', borderBottom:'1px solid #f1f5f9', cursor:'pointer', textAlign:'left' }}>
              <div style={{ width:36, height:36, borderRadius:10, background:'#dcfce7', display:'flex', alignItems:'center', justifyContent:'center' }}>
                <FiMapPin size={16} color={ACCENT} />
              </div>
              <div>
                <div style={{ fontSize:13, fontWeight:600, color:DARK }}>{l.name}</div>
                <div style={{ fontSize:11, color:'#94a3b8' }}>Dakar, Sénégal</div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Résultats */}
      {query && (
        <div style={{ flex:1, overflowY:'auto' }}>
          {loading && <div style={{ padding:'20px', textAlign:'center', color:'#94a3b8', fontSize:13 }}>Recherche en cours...</div>}
          {!loading && results.length === 0 && query.length > 1 && (
            <div style={{ padding:'20px', textAlign:'center', color:'#94a3b8', fontSize:13 }}>Aucun résultat pour "{query}"</div>
          )}
          {results.map((r, i) => (
            <button key={i} onClick={() => onSelect(r)}
              style={{ width:'100%', display:'flex', alignItems:'center', gap:12, padding:'13px 16px', background:'transparent', border:'none', borderBottom:'1px solid #f1f5f9', cursor:'pointer', textAlign:'left' }}>
              <div style={{ width:36, height:36, borderRadius:10, background: r.local ? '#dcfce7' : BG, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                <FiMapPin size={16} color={r.local ? ACCENT : '#64748b'} />
              </div>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize:13, fontWeight:600, color:DARK, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{r.label}</div>
                <div style={{ fontSize:11, color:'#94a3b8' }}>Dakar, Sénégal</div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/* ── MAP CLICK HANDLER ── */
function MapClickHandler({ onMapClick }) {
  const map = useMap()
  useEffect(() => {
    if (!onMapClick) return
    const handler = (e) => onMapClick(e.latlng.lat, e.latlng.lng)
    map.on('click', handler)
    return () => map.off('click', handler)
  }, [map, onMapClick])
  return null
}

/* ── ONGLET ACCUEIL ── */
function HomeTab({ onBookRide }) {
  const [userPos, setUserPos]       = useState(DAKAR)
  const [gpsOk, setGpsOk]           = useState(false)
  const [pickupLabel, setPickupLabel] = useState('Localisation...')
  const [pickupPos, setPickupPos]   = useState(null)
  const [destLabel, setDestLabel]   = useState('')
  const [destPos, setDestPos]       = useState(null)
  const [route, setRoute]           = useState(null)
  const [service, setService]       = useState('taxi')
  const [showDestSearch, setShowDestSearch] = useState(false)
  const [showPickupSearch, setShowPickupSearch] = useState(false)
  const [showBooking, setShowBooking] = useState(false)
  const [bookStep, setBookStep]     = useState(0)
  const [driver, setDriver]         = useState(null)
  const [showSOS, setShowSOS]       = useState(false)
  const [showChat, setShowChat]     = useState(false)
  const [online, setOnline]         = useState(isOnline())
  const drivers = useFakeDrivers(userPos, service)

  // Pré-remplir depuis "Refaire ce trajet" (onglet Activité)
  useEffect(() => {
    if (window._livigo_rebook) {
      const rb = window._livigo_rebook
      setDestLabel(rb.label)
      if (rb.pos) setDestPos(rb.pos)
      window._livigo_rebook = null
    }
  }, [])
  const [surgeInfo, setSurgeInfo] = useState(null)
  const [showGpsHelp, setShowGpsHelp] = useState(false)

  // Ouvrir automatiquement la modale si GPS système était éteint au lancement
  useEffect(() => {
    if (window._livigo_show_gps_help) {
      window._livigo_show_gps_help = false
      setTimeout(() => setShowGpsHelp(true), 600)
    }
  }, [])
  const [surgeTimer, setSurgeTimer] = useState(60)
  const [showPostRide, setShowPostRide] = useState(false)
  const [completedRide, setCompletedRide] = useState(null)
  const [favoriteDrivers, setFavoriteDrivers] = useState([])
  const [mapFullscreen, setMapFullscreen] = useState(false)
  const [selectingOn, setSelectingOn] = useState(null)  // 'pickup' | 'dest' | null
  const [selectPos, setSelectPos] = useState(null)

  // Calcul prix dynamique LiviBrain au chargement
  useEffect(() => {
    const brain = LiviBrain
    const hour = new Date().getHours()
    const isRush = (hour >= 7 && hour <= 9) || (hour >= 17 && hour <= 20)
    const isNight = hour >= 22 || hour < 5
    const weather = 'sunny' // En prod: récupérer météo réelle
    const zone = 'dakar_centre'
    try {
      const pricing = brain.calculateDynamicPrice(1200, zone, weather)
      const mult = parseFloat(pricing.breakdown?.total || '1.0')
      if (mult > 1.1) {
        setSurgeInfo({
          multiplier: mult,
          pct: Math.round((mult - 1) * 100),
          reason: isRush ? 'Heure de pointe' : isNight ? 'Tarif nuit' : 'Forte demande',
          weather: weather === 'rainy' ? '🌧️' : weather === 'cloudy' ? '☁️' : '☀️'
        })
        let t = 60
        const iv = setInterval(() => { t--; setSurgeTimer(t); if (t <= 0) { clearInterval(iv); setSurgeInfo(null) } }, 1000)
        return () => clearInterval(iv)
      }
    } catch {}
  }, [])

  // Charger conducteurs favoris
  useEffect(() => {
    getFavoriteDrivers('user-demo').then(fav => setFavoriteDrivers(fav || [])).catch(() => {})
  }, [])
  const services = Object.values(SERVICE_TYPES)

  // GPS + Reverse Geocoding — récupère la VRAIE position actuelle
  useEffect(() => {
    let mounted = true
    let watchId = null

    const applyPos = async (lat, lng) => {
      if (!mounted) return
      const arr = [lat, lng]
      setUserPos(arr)
      setPickupPos(arr)
      setGpsOk(true)
      window._livigo_gps_fresh = null  // position consommée
      window._livigo_gps = { lat, lng }  // garder aussi pour compatibilité
      // Reverse geocoding pour afficher l'adresse réelle
      setPickupLabel('📍 Position actuelle')
      try {
        const label = await reverseGeocode(lat, lng)
        if (mounted && label && label !== 'Ma position actuelle') {
          setPickupLabel('📍 ' + label)
        }
      } catch {}
    }

    if (!navigator.geolocation) {
      setPickupPos(DAKAR)
      setPickupLabel('Dakar (GPS non disponible)')
      setGpsOk(false)
      return () => { mounted = false }
    }

    // Position fraîche capturée sur l'écran d'accueil (_fresh = garantie récente)
    if (window._livigo_gps_fresh) {
      applyPos(window._livigo_gps_fresh.lat, window._livigo_gps_fresh.lng)
      window._livigo_gps_fresh = null  // consommer une seule fois
    } else {
      setPickupLabel('📍 Localisation en cours...')
    }

    // watchPosition sans cache (maximumAge:0) — obtient la position fraîche
    // Tentative 1: haute précision GPS (satellites)
    let gotAccurate = false
    const highAccId = navigator.geolocation.watchPosition(
      (pos) => {
        if (!mounted) return
        gotAccurate = true
        applyPos(pos.coords.latitude, pos.coords.longitude)
      },
      () => {
        // GPS haute précision indisponible — fallback réseau
        if (!mounted || gotAccurate) return
        watchId = navigator.geolocation.watchPosition(
          (pos) => { if (mounted) applyPos(pos.coords.latitude, pos.coords.longitude) },
          () => {
            // Aucun GPS → position par défaut centre Dakar SANS nom "Sacré-Cœur"
            if (mounted && !window._livigo_gps) {
              setPickupPos(DAKAR)
              setPickupLabel('Dakar, Sénégal')
              setGpsOk(false)
            }
          },
          { enableHighAccuracy: false, maximumAge: 0, timeout: 15000 }
        )
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 12000 }
    )

    const unsub = onNetworkChange(setOnline)
    return () => {
      mounted = false
      navigator.geolocation.clearWatch(highAccId)
      if (watchId !== null) navigator.geolocation.clearWatch(watchId)
      unsub?.()
    }
  }, [])

  // Calcul itinéraire
  useEffect(() => {
    if (pickupPos && destPos) getRoute(pickupPos, destPos).then(setRoute)
    else setRoute(null)
  }, [pickupPos, destPos])

  const estPrice = route ? calculateFare(service, parseFloat(route.distance)) : SERVICE_TYPES[service]?.minFare || 1200

  const handleDestSelect = (result) => {
    setShowDestSearch(false)
    if (!result) return
    setDestLabel(result.label)
    setDestPos([result.lat, result.lon])
  }

  const handlePickupSelect = (result) => {
    setShowPickupSearch(false)
    if (!result) return
    // Bouton "Ma position actuelle" → nouvelle requête GPS fraîche
    if (result.useGPS) {
      setPickupLabel('📍 Localisation...')
      navigator.geolocation?.getCurrentPosition(
        async (pos) => {
          const arr = [pos.coords.latitude, pos.coords.longitude]
          setPickupPos(arr)
          setUserPos(arr)
          setGpsOk(true)
          try {
            const label = await reverseGeocode(pos.coords.latitude, pos.coords.longitude)
            setPickupLabel('📍 ' + (label || 'Position actuelle'))
          } catch { setPickupLabel('📍 Position actuelle') }
        },
        () => { setPickupLabel('📍 GPS indisponible') },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 12000 }
      )
      return
    }
    setPickupLabel('📍 ' + result.label)
    setPickupPos([result.lat, result.lon])
    setGpsOk(false) // position manuelle, pas GPS
  }

  const handleBook = async () => {
    if (!pickupPos || !destPos) return
    setShowBooking(true)
    setBookStep(0)
    await createRideRequest({ pickup_address: pickupLabel, destination_address: destLabel, service_type: service, price: estPrice })
    setTimeout(() => {
      setBookStep(1)
      setDriver(drivers[0] || { name:'Amadou D.', vehicle:'Moto Yamaha', plate:'DK-2023-A', rating:4.8, eta:'3 min' })
    }, 2500)
  }

  const svcIcon = { taxi:<MdOutlineLocalTaxi size={20}/>, moto:<MdTwoWheeler size={20}/>, premium:<MdOutlineLocalTaxi size={20}/>, delivery:<MdDeliveryDining size={20}/>, share:<FiShare2 size={20}/>, pharma:<FiHeart size={20}/> }

  return (
    <div style={{ height:'100%', display:'flex', flexDirection:'column', position:'relative' }}>

      {/* Carte — normale ou plein écran */}
      <div style={{ flex: mapFullscreen ? '1 1 100vh' : 1, position:'relative', zIndex:0, minHeight:200 }}>
        <MapContainer center={userPos} zoom={15} style={{ height:'100%', width:'100%' }} zoomControl={mapFullscreen} attributionControl={false}
          >
          <TileLayer
            url={LIQ_KEY && LIQ_KEY !== 'placeholder'
              ? `https://{s}-tiles.locationiq.com/v3/streets/r/{z}/{x}/{y}.png?key=${LIQ_KEY}`
              : `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`}
            maxZoom={19}
          />
          <RecenterMap pos={pickupPos || userPos} />
          {/* Sélection position sur la carte */}
          <MapClickHandler onMapClick={selectingOn ? async (lat, lng) => {
            const label = await reverseGeocode(lat, lng)
            if (selectingOn === 'pickup') {
              setPickupPos([lat, lng]); setPickupLabel('📍 ' + label)
            } else {
              setDestPos([lat, lng]); setDestLabel(label)
            }
            setSelectingOn(null)
          } : null} />
          {/* Overlay transparent sur la carte quand on n'est PAS en mode sélection
              Empêche la carte de capturer les taps du panneau bas */}
          {pickupPos && <Marker position={pickupPos} icon={mkIcon(ACCENT, null)}><Popup>📍 Départ</Popup></Marker>}
          {destPos   && <Marker position={destPos}   icon={mkIcon(RED, null)}><Popup>🏁 Destination</Popup></Marker>}
          {route     && <Polyline positions={route.coords} color={ACCENT} weight={5} opacity={0.85} />}
          {!destPos  && drivers.map(d => <Marker key={d.id} position={d.pos} icon={mkIcon('', d.emoji)}><Popup><b>{d.name}</b><br/>⭐{d.rating} · {d.eta}</Popup></Marker>)}
        </MapContainer>

        {/* Header */}
        <div style={{ position:'absolute', top:0, left:0, right:0, zIndex:900, padding:'12px 16px', background:'linear-gradient(to bottom,rgba(0,0,0,.5),transparent)', pointerEvents:'none' }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
            <div style={{ display:'flex', alignItems:'center', gap:8 }}>
              <div style={{ width:38, height:38, borderRadius:'50%', background:ACCENT, display:'flex', alignItems:'center', justifyContent:'center', color:'#fff', fontWeight:700 }}>AD</div>
              <div style={{ color:'#fff' }}>
                <div style={{ fontSize:11, opacity:.8 }}>Bonjour</div>
                <div style={{ fontSize:15, fontWeight:700 }}>Aïcha</div>
              </div>
            </div>
            <div style={{ display:'flex', gap:7, pointerEvents:'all' }}>
              {!online && <div style={{ background:'#fee2e2', borderRadius:20, padding:'5px 10px', fontSize:11, fontWeight:600, color:RED, display:'flex', alignItems:'center', gap:4 }}><FiWifiOff size={12} />Hors ligne</div>}
              <div style={{ background:'rgba(255,255,255,.95)', borderRadius:20, padding:'5px 10px', display:'flex', alignItems:'center', gap:5, fontSize:11, fontWeight:600 }}>
                <div style={{ width:7, height:7, borderRadius:'50%', background: gpsOk ? ACCENT : ORANGE }} />
                {gpsOk
                  ? `${drivers.length} conducteurs proches`
                  : <span onClick={() => setShowGpsHelp(true)} style={{ cursor:'pointer' }}>⚙️ Activer GPS système ›</span>
                }
              </div>
            </div>
          </div>
        </div>

        {/* Boutons flottants droite */}
        {/* Plein écran */}
        <button onClick={() => setMapFullscreen(f => !f)} style={{ position:'absolute', right:16, bottom: mapFullscreen ? 16 : 195, zIndex:900, width:40, height:40, background:'#fff', border:'none', borderRadius:'50%', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', boxShadow:'0 2px 8px rgba(0,0,0,.25)' }}>
          {mapFullscreen
            ? <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#374151" strokeWidth="2"><path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3"/></svg>
            : <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#374151" strokeWidth="2"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>
          }
        </button>

        {/* Recentrer GPS */}
        <button onClick={() => {
          if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
              (p) => { const arr = [p.coords.latitude, p.coords.longitude]; setUserPos(arr); setPickupPos(arr); setGpsOk(true) },
              () => {},
              { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
            )
          }
        }} style={{ position:'absolute', right:16, bottom: mapFullscreen ? 66 : 245, zIndex:900, width:40, height:40, background:'#fff', border:'none', borderRadius:'50%', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', boxShadow:'0 2px 8px rgba(0,0,0,.2)' }}>
          <FiNavigation size={18} color={gpsOk ? ACCENT : ORANGE} />
        </button>

        {/* Bouton compact "Épingler sur carte" — visible seulement si pas en mode sélection */}
        {!selectingOn && !mapFullscreen && (
          <div style={{ position:'absolute', left:12, bottom:205, zIndex:900, display:'flex', flexDirection:'column', gap:6 }}>
            <button
              onClick={() => setSelectingOn('pickup')}
              title="Choisir le départ sur la carte"
              style={{ width:36, height:36, background:'#fff', border:`2px solid ${ACCENT}`, borderRadius:'50%', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', boxShadow:'0 2px 8px rgba(0,0,0,.2)' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill={ACCENT}><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>
            </button>
            <button
              onClick={() => setSelectingOn('dest')}
              title="Choisir la destination sur la carte"
              style={{ width:36, height:36, background:'#fff', border:`2px solid ${RED}`, borderRadius:'50%', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', boxShadow:'0 2px 8px rgba(0,0,0,.2)' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill={RED}><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>
            </button>
          </div>
        )}

        {/* Curseur de sélection sur la carte */}
        {selectingOn && (
          <>
            {/* Bandeau instruction en haut */}
            <div style={{ position:'absolute', top:70, left:'50%', transform:'translateX(-50%)', zIndex:1000, background: selectingOn === 'pickup' ? ACCENT : RED, color:'#fff', padding:'10px 20px', borderRadius:24, fontWeight:700, fontSize:13, whiteSpace:'nowrap', boxShadow:'0 4px 16px rgba(0,0,0,.3)', pointerEvents:'none' }}>
              {selectingOn === 'pickup' ? '📍 Tapez votre point de départ' : '🏁 Tapez votre destination'}
            </div>
            {/* Croix centrale */}
            <div style={{ position:'absolute', top:'50%', left:'50%', transform:'translate(-50%,-50%)', zIndex:901, pointerEvents:'none' }}>
              <div style={{ width:28, height:28, borderRadius:'50%', background: selectingOn === 'pickup' ? ACCENT : RED, border:'3px solid #fff', boxShadow:'0 2px 8px rgba(0,0,0,.4)', animation:'ping 1.5s ease-in-out infinite' }} />
            </div>
            <style>{`@keyframes ping{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(1.4);opacity:.7}}`}</style>
            {/* Bouton annuler */}
            <button
              onClick={() => setSelectingOn(null)}
              style={{ position:'absolute', bottom:20, left:'50%', transform:'translateX(-50%)', zIndex:1000, padding:'10px 24px', background:'rgba(0,0,0,.7)', border:'none', borderRadius:24, color:'#fff', fontSize:13, fontWeight:600, cursor:'pointer' }}>
              ✕ Annuler
            </button>
          </>
        )}

        {/* Bouton SOS */}
        <button onClick={() => setShowSOS(true)} style={{ position:'absolute', right:16, bottom: mapFullscreen ? 120 : 300, zIndex:900, width:44, height:44, background:RED, border:'none', borderRadius:'50%', cursor:'pointer', display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', boxShadow:'0 4px 16px rgba(239,68,68,.5)', lineHeight:1 }}>
          <FiAlertTriangle size={17} color="#fff" />
          <span style={{ fontSize:8, color:'#fff', marginTop:1, fontWeight:700 }}>SOS</span>
        </button>

        {/* Info itinéraire */}
        {route && (
          <div style={{ position:'absolute', bottom:10, left:'50%', transform:'translateX(-50%)', background:'#fff', borderRadius:16, padding:'10px 18px', display:'flex', gap:16, boxShadow:'0 4px 20px rgba(0,0,0,.2)', zIndex:900 }}>
            {[{ v:route.distance+' km', l:'Distance' },{ v:route.duration+' min', l:'Durée' },{ v:estPrice+' F', l:'Estimation', c:ACCENT }].map((s,i) => (
              <div key={i} style={{ textAlign:'center' }}>
                <div style={{ fontSize:15, fontWeight:800, color:s.c||DARK }}>{s.v}</div>
                <div style={{ fontSize:10, color:'#94a3b8' }}>{s.l}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Panneau bas — caché en plein écran */}
      {mapFullscreen && (
        <button onClick={() => setMapFullscreen(false)}
          style={{ position:'fixed', bottom:20, left:'50%', transform:'translateX(-50%)', zIndex:1000, padding:'12px 24px', background:'#1a1d2e', border:'none', borderRadius:30, color:'#fff', fontWeight:700, fontSize:13, cursor:'pointer', boxShadow:'0 4px 20px rgba(0,0,0,.4)' }}>
          ✓ Confirmer — fermer la carte
        </button>
      )}
      <div
        onTouchStart={e => e.stopPropagation()}
        onTouchMove={e => e.stopPropagation()}
        onTouchEnd={e => e.stopPropagation()}
        style={{ background:'#fff', borderRadius:'24px 24px 0 0', padding:'14px 16px 12px', boxShadow:'0 -6px 24px rgba(0,0,0,.12)', marginTop:'-22px', position:'relative', zIndex:20, display: mapFullscreen ? 'none' : 'block' }}>
        <div style={{ width:40, height:4, background:'#e2e8f0', borderRadius:4, margin:'0 auto 12px' }} />

        {/* Départ — cliquable pour modifier */}
        <div
          onClick={() => setShowPickupSearch(true)}
          style={{ display:'flex', alignItems:'center', gap:10, padding:'10px 14px', background:BG, borderRadius:12, marginBottom:6, border:`1.5px solid ${gpsOk ? ACCENT : '#e2e8f0'}`, cursor:'pointer' }}>
          <div style={{ width:9, height:9, borderRadius:'50%', background: gpsOk ? ACCENT : ORANGE, flexShrink:0 }} />
          <span style={{ flex:1, fontSize:13, color: gpsOk ? DARK : '#94a3b8', fontWeight: gpsOk ? 600 : 400 }}>
            {gpsOk ? pickupLabel : 'Tapez votre adresse de départ'}
          </span>
          {gpsOk ? <FiNavigation size={14} color={ACCENT} /> : <FiSearch size={14} color="#94a3b8" />}
          {/* Icône épingle pour choisir sur carte */}
          <button
            onClick={(e) => { e.stopPropagation(); setSelectingOn('pickup') }}
            onTouchEnd={(e) => { e.preventDefault(); e.stopPropagation(); setSelectingOn('pickup') }}
            title="Choisir sur la carte"
            style={{ background:'transparent', border:'none', padding:2, cursor:'pointer', flexShrink:0 }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill={ACCENT} opacity={0.6}><path d="M20.5 3l-.16.03L15 5.1 9 3 3.36 4.9c-.21.07-.36.25-.36.48V20.5c0 .28.22.5.5.5l.16-.03L9 18.9l6 2.1 5.64-1.9c.21-.07.36-.25.36-.48V3.5c0-.28-.22-.5-.5-.5zM15 19l-6-2.11V5l6 2.11V19z"/></svg>
          </button>
        </div>

        {/* Destination — tap pour ouvrir recherche */}
        <button
          onClick={() => setShowDestSearch(true)}
          onTouchEnd={(e) => { e.preventDefault(); e.stopPropagation(); setShowDestSearch(true) }}
          style={{ width:'100%', display:'flex', alignItems:'center', gap:10, padding:'10px 14px', background: destPos ? BG : '#fff', borderRadius:12, marginBottom:12, border: destPos ? `1.5px solid ${RED}` : `1.5px dashed #cbd5e1`, cursor:'pointer', textAlign:'left' }}
        >
          <div style={{ width:9, height:9, borderRadius:'50%', background: destPos ? RED : '#cbd5e1', flexShrink:0 }} />
          <span style={{ flex:1, fontSize:13, color: destPos ? DARK : '#94a3b8', fontWeight: destPos ? 600 : 400 }}>
            {destPos ? destLabel : 'Où allez-vous ?'}
          </span>
          <FiSearch size={16} color={destPos ? RED : '#94a3b8'} />
          {/* Icône épingle pour choisir sur carte */}
          <button
            onClick={(e) => { e.stopPropagation(); setSelectingOn('dest') }}
            onTouchEnd={(e) => { e.preventDefault(); e.stopPropagation(); setSelectingOn('dest') }}
            title="Choisir sur la carte"
            style={{ background:'transparent', border:'none', padding:2, cursor:'pointer', flexShrink:0 }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill={RED} opacity={0.6}><path d="M20.5 3l-.16.03L15 5.1 9 3 3.36 4.9c-.21.07-.36.25-.36.48V20.5c0 .28.22.5.5.5l.16-.03L9 18.9l6 2.1 5.64-1.9c.21-.07.36-.25.36-.48V3.5c0-.28-.22-.5-.5-.5zM15 19l-6-2.11V5l6 2.11V19z"/></svg>
          </button>
        </button>

        {/* Badge Surge pricing */}
        {surgeInfo && (
          <div style={{ background:'#fff7ed', border:'1.5px solid #f59e0b', borderRadius:12, padding:'8px 12px', marginBottom:10, display:'flex', alignItems:'center', gap:10 }}>
            <span style={{ fontSize:18 }}>{surgeInfo.weather}</span>
            <div style={{ flex:1 }}>
              <div style={{ fontSize:12, fontWeight:700, color:'#92400e' }}>
                Forte demande — +{surgeInfo.pct}% {surgeInfo.reason}
              </div>
              <div style={{ fontSize:10, color:'#b45309' }}>
                Prix garanti si vous commandez dans {surgeTimer}s
              </div>
            </div>
            <div style={{ textAlign:'right' }}>
              <div style={{ fontSize:13, fontWeight:800, color:'#92400e' }}>x{surgeInfo.multiplier.toFixed(1)}</div>
              <div style={{ width:40, height:3, background:'#fde68a', borderRadius:2, marginTop:2 }}>
                <div style={{ height:'100%', width:`${(surgeTimer/60)*100}%`, background:'#f59e0b', borderRadius:2, transition:'width 1s linear' }} />
              </div>
            </div>
          </div>
        )}

        {/* Services */}
        <div style={{ display:'flex', gap:7, marginBottom:12, overflowX:'auto', paddingBottom:2 }}>
          {services.map(s => (
            <button key={s.id} onClick={() => setService(s.id)} style={{ flexShrink:0, padding:'8px 10px', borderRadius:12, border: service===s.id ? `2px solid ${s.color}` : '1.5px solid #e2e8f0', background: service===s.id ? s.color+'18' : '#fff', display:'flex', flexDirection:'column', alignItems:'center', gap:2, cursor:'pointer', minWidth:68 }}>
              <span style={{ color:service===s.id?s.color:'#64748b' }}>{svcIcon[s.id]}</span>
              <span style={{ fontSize:10, fontWeight:600, color:service===s.id?s.color:DARK }}>{s.name}</span>
              <span style={{ fontSize:9, color:service===s.id?s.color:'#94a3b8', fontWeight:700 }}>{route ? calculateFare(s.id, parseFloat(route.distance))+' F' : s.minFare+'+'}</span>
            </button>
          ))}
        </div>

        {/* Swipe to confirm ou bouton désactivé */}
        {pickupPos && destPos
          ? <SwipeButton onConfirm={handleBook} label={`Glissez pour commander · ${estPrice} FCFA`} />
          : <div style={{ padding:'16px', borderRadius:14, background:'#f1f5f9', textAlign:'center', fontSize:13, color:'#94a3b8', fontWeight:500 }}>
              {!gpsOk ? (
                <div style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:4 }}>
                  <span style={{ fontSize:13, fontWeight:700, color:'#92400e' }}>⚙️ GPS non activé</span>
                  <span style={{ fontSize:11, color:'#92400e', opacity:.8 }}>
                    Paramètres → Localisation → Activer
                  </span>
                </div>
              ) : !destPos ? '👆 Tapez votre destination pour commander' : ''}
            </div>
        }
      </div>

      {/* Modals */}
      {showDestSearch && <DestinationSearch onSelect={handleDestSelect} />}
      {showPickupSearch && (
        <div style={{ position:'fixed', inset:0, background:'#fff', zIndex:2000, display:'flex', flexDirection:'column' }}>
          <div style={{ display:'flex', alignItems:'center', gap:12, padding:'16px 16px 0', borderBottom:'1px solid #e2e8f0', paddingBottom:12 }}>
            <button onClick={() => setShowPickupSearch(false)} style={{ background:'none', border:'none', cursor:'pointer', padding:4 }}><FiX size={22} /></button>
            <span style={{ fontWeight:700, fontSize:16 }}>Modifier le point de départ</span>
          </div>
          {/* Bouton GPS ma position */}
          <button
            onClick={() => handlePickupSelect({ useGPS: true })}
            style={{ display:'flex', alignItems:'center', gap:12, padding:'14px 16px', background:'#f0fdf4', border:'none', borderBottom:'1px solid #dcfce7', cursor:'pointer', textAlign:'left' }}>
            <div style={{ width:36, height:36, borderRadius:'50%', background:ACCENT, display:'flex', alignItems:'center', justifyContent:'center' }}>
              <FiNavigation size={16} color='#fff' />
            </div>
            <div>
              <div style={{ fontWeight:700, fontSize:14, color:DARK }}>📍 Ma position actuelle</div>
              <div style={{ fontSize:12, color:'#64748b' }}>Utiliser votre localisation GPS</div>
            </div>
          </button>
          <div style={{ flex:1, overflow:'auto' }}>
            <DestinationSearch onSelect={handlePickupSelect} />
          </div>
        </div>
      )}

      {showBooking && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.75)', display:'flex', alignItems:'flex-end', zIndex:2000 }}>
          <div style={{ background:'#fff', borderRadius:'24px 24px 0 0', padding:24, width:'100%' }}>
            {bookStep===0 ? (
              <div style={{ textAlign:'center', padding:'8px 0' }}>
                <div style={{ width:56, height:56, borderRadius:'50%', border:`4px solid ${ACCENT}`, borderTopColor:'transparent', margin:'0 auto 14px', animation:'spin 1s linear infinite' }} />
                <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
                <h3 style={{ margin:'0 0 6px' }}>Recherche en cours…</h3>
                <p style={{ color:'#64748b', fontSize:13 }}>Connexion avec les conducteurs proches</p>
                <button onClick={() => setShowBooking(false)} style={{ marginTop:18, padding:'10px 24px', borderRadius:12, background:'#f1f5f9', border:'none', cursor:'pointer', fontSize:13 }}>Annuler</button>
              </div>
            ) : (
              <>
                <div style={{ display:'flex', alignItems:'center', gap:12, marginBottom:14 }}>
                  <div style={{ width:54, height:54, borderRadius:'50%', background:DARK, display:'flex', alignItems:'center', justifyContent:'center', color:'#fff', fontWeight:800, fontSize:18, flexShrink:0 }}>{driver?.name?.split(' ').map(n=>n[0]).join('')}</div>
                  <div style={{ flex:1 }}>
                    <div style={{ fontWeight:700, fontSize:16 }}>{driver?.name}</div>
                    <div style={{ fontSize:12, color:'#64748b' }}>{driver?.vehicle} · {driver?.plate}</div>
                    <div style={{ fontSize:13, fontWeight:700, color:ACCENT }}>⭐ {driver?.rating} · {driver?.eta}</div>
                  </div>
                  <div style={{ textAlign:'right' }}>
                    <div style={{ fontSize:20, fontWeight:800, color:ACCENT }}>{estPrice}</div>
                    <div style={{ fontSize:10, color:'#94a3b8' }}>FCFA</div>
                  </div>
                </div>
                <div style={{ background:BG, borderRadius:14, padding:12, marginBottom:14, fontSize:12 }}>
                  <div style={{ display:'flex', gap:8, marginBottom:4, alignItems:'center' }}><div style={{ width:8, height:8, borderRadius:'50%', background:ACCENT }} />{pickupLabel}</div>
                  <div style={{ marginLeft:3, borderLeft:'1px dashed #e2e8f0', height:8 }} />
                  <div style={{ display:'flex', gap:8, alignItems:'center' }}><div style={{ width:8, height:8, borderRadius:'50%', background:RED }} />{destLabel}</div>
                </div>
                <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:8, marginBottom:14 }}>
                  <button onClick={() => setShowChat(true)} style={{ padding:'10px 0', background:BG, border:'none', borderRadius:12, cursor:'pointer', display:'flex', flexDirection:'column', alignItems:'center', gap:4, fontSize:11, fontWeight:600 }}><FiMessageSquare size={18} color={BLUE} />Chat</button>
                  <button onClick={async () => { const url = await shareTripLink({ rideId:'demo', passengerName:'Aïcha' }); navigator.share?.({ title:'Mon trajet LiviGo', url }) || navigator.clipboard?.writeText(url) }} style={{ padding:'10px 0', background:BG, border:'none', borderRadius:12, cursor:'pointer', display:'flex', flexDirection:'column', alignItems:'center', gap:4, fontSize:11, fontWeight:600 }}><FiShare2 size={18} color={ACCENT} />Partager</button>
                  <button onClick={() => { setShowBooking(false); setShowSOS(true) }} style={{ padding:'10px 0', background:'#fee2e2', border:'none', borderRadius:12, cursor:'pointer', display:'flex', flexDirection:'column', alignItems:'center', gap:4, fontSize:11, fontWeight:600, color:RED }}><FiAlertTriangle size={18} />SOS</button>
                </div>
                <div style={{ display:'flex', gap:8 }}>
                  <button onClick={() => { setShowBooking(false); setCompletedRide({ id:'ride-demo', price: estPrice }); setTimeout(() => setShowPostRide(true), 8000); onBookRide?.() }} style={{ flex:2, padding:'13px', borderRadius:12, background:ACCENT, border:'none', color:'#fff', fontWeight:700, fontSize:14, cursor:'pointer' }}>Suivre le trajet</button>
                  <button
                    onClick={async () => {
                      const isFav = favoriteDrivers.some(f => f.driver_id === driver?.id)
                      if (isFav) { await removeFavoriteDriver('user-demo', driver?.id); setFavoriteDrivers(p => p.filter(f => f.driver_id !== driver?.id)) }
                      else { await addFavoriteDriver('user-demo', driver?.id || 'drv-demo'); setFavoriteDrivers(p => [...p, { driver_id: driver?.id || 'drv-demo' }]) }
                    }}
                    style={{ width:46, height:46, borderRadius:12, background: favoriteDrivers.some(f => f.driver_id === driver?.id) ? '#fee2e2' : '#f1f5f9', border:'none', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', fontSize:20 }}
                    title="Conducteur favori"
                  >
                    {favoriteDrivers.some(f => f.driver_id === driver?.id) ? '❤️' : '🤍'}
                  </button>
                  <button onClick={() => setShowBooking(false)} style={{ flex:1, padding:'13px', borderRadius:12, background:'#f1f5f9', border:'none', fontWeight:600, fontSize:13, cursor:'pointer' }}>Annuler</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {showSOS  && <SOSModal pos={userPos} onClose={() => setShowSOS(false)} />}

      {/* Modal guide GPS */}
      {showGpsHelp && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.7)', zIndex:3000, display:'flex', alignItems:'flex-end' }}>
          <div style={{ background:'#fff', borderRadius:'24px 24px 0 0', padding:24, width:'100%' }}>
            <div style={{ width:40, height:4, background:'#e2e8f0', borderRadius:4, margin:'0 auto 16px' }} />
            <div style={{ textAlign:'center', marginBottom:16 }}>
              <div style={{ fontSize:36, marginBottom:8 }}>📍</div>
              <h3 style={{ fontSize:18, fontWeight:800, color:DARK, margin:'0 0 6px' }}>Activer la localisation</h3>
              <p style={{ fontSize:13, color:'#64748b', lineHeight:1.6 }}>Le GPS de votre téléphone est désactivé ou non autorisé pour LiviGo.</p>
            </div>
            {/* Étape 1 — GPS système */}
            <div style={{ background:'#fff7ed', borderRadius:14, padding:'14px 16px', marginBottom:10 }}>
              <div style={{ fontSize:12, fontWeight:700, color:'#92400e', marginBottom:8 }}>⚡ Étape 1 — Activer le GPS système</div>
              {[
                { n:'A', t:"Glissez vers le bas depuis le haut de l'écran" },
                { n:'B', t:"Appuyez sur l'icône 📍 Localisation pour l'allumer (bleue)" },
                { n:'C', t:"OU : Paramètres → Localisation → activer le bouton" },
              ].map((s,i) => (
                <div key={i} style={{ display:'flex', gap:10, marginBottom: i<2?8:0, alignItems:'flex-start' }}>
                  <div style={{ width:22, height:22, borderRadius:'50%', background:'#f59e0b', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                    <span style={{ fontSize:11, fontWeight:800, color:'#fff' }}>{s.n}</span>
                  </div>
                  <span style={{ fontSize:12, color:'#92400e', lineHeight:1.5 }}>{s.t}</span>
                </div>
              ))}
            </div>
            {/* Étape 2 — Permission app */}
            <div style={{ background:'#eff6ff', borderRadius:14, padding:'14px 16px', marginBottom:16 }}>
              <div style={{ fontSize:12, fontWeight:700, color:'#1e40af', marginBottom:8 }}>🔐 Étape 2 — Autoriser LiviGo (une seule fois)</div>
              {[
                { n:'1', t:'Paramètres → Gestion des applis → LiviGo' },
                { n:'2', t:'Autorisations → Localisation' },
                { n:'3', t:'Choisir "Autoriser en permanence" ou "Pendant utilisation"' },
              ].map((s,i) => (
                <div key={i} style={{ display:'flex', gap:10, marginBottom: i<2?8:0, alignItems:'flex-start' }}>
                  <div style={{ width:22, height:22, borderRadius:'50%', background:'#3b82f6', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                    <span style={{ fontSize:11, fontWeight:800, color:'#fff' }}>{s.n}</span>
                  </div>
                  <span style={{ fontSize:12, color:'#1e40af', lineHeight:1.5 }}>{s.t}</span>
                </div>
              ))}
            </div>
            <button
              onClick={() => {
                setShowGpsHelp(false)
                // Réessayer immédiatement après fermeture
                if (navigator.geolocation) {
                  navigator.geolocation.getCurrentPosition(
                    (pos) => {
                      const arr = [pos.coords.latitude, pos.coords.longitude]
                      setUserPos(arr); setPickupPos(arr); setGpsOk(true)
                      setPickupLabel('📍 Position actuelle')
                      reverseGeocode(pos.coords.latitude, pos.coords.longitude).then(label => setPickupLabel('📍 ' + label))
                    },
                    () => {},
                    { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 }
                  )
                }
              }}
              style={{ width:'100%', padding:'14px', borderRadius:14, background:ACCENT, border:'none', color:'#fff', fontWeight:700, fontSize:14, cursor:'pointer', marginBottom:10 }}>
              📍 Réessayer la localisation
            </button>
            <button onClick={() => setShowGpsHelp(false)} style={{ width:'100%', padding:'11px', borderRadius:14, background:'transparent', border:'1.5px solid #e2e8f0', color:'#64748b', fontSize:13, cursor:'pointer' }}>
              Fermer
            </button>
          </div>
        </div>
      )}
      {showPostRide && <PostRideScreen ride={completedRide} driver={driver} onClose={() => { setShowPostRide(false); setCompletedRide(null) }} />}
      {showChat && <ChatModal rideId="demo" onClose={() => setShowChat(false)} driverName={driver?.name||'Conducteur'} />}
    </div>
  )
}

/* ── ACTIVITÉ ── */
function ActivityTab({ onRebook }) {
  const [tab, setTab] = useState('completed')
  const history = [
    { id:'LIV-2849', from:'Médina, Dakar', to:'Plateau, Dakar', price:1200, date:'21 Mar 2026', driver:'Amadou D.', dist:'3.2 km', dur:'12 min', service:'taxi', rating:5, destPos:[14.6951,-17.4437] },
    { id:'LIV-2845', from:'Ouakam', to:'Almadies', price:2000, date:'19 Mar 2026', driver:'Fatou N.', dist:'5.1 km', dur:'18 min', service:'premium', rating:4, destPos:[14.7478,-17.5277] },
    { id:'LIV-2830', from:'Yoff', to:'Grand Dakar', price:1800, date:'15 Mar 2026', driver:'Moussa K.', dist:'4.4 km', dur:'15 min', service:'moto', rating:5, destPos:[14.7034,-17.4456] },
  ]
  const svcColor = { taxi:ACCENT, moto:ORANGE, premium:'#8b5cf6', delivery:BLUE }
  const svcLabel = { taxi:'🚕 Taxi', moto:'🏍️ LiviMoto', premium:'🚙 Premium', delivery:'📦 LiviBag' }
  return (
    <div style={{ overflowY:'auto', height:'100%', padding:'16px 16px 80px', boxSizing:'border-box' }}>
      <h2 style={{ fontSize:20, fontWeight:800, margin:'0 0 14px', color:DARK }}>Mes courses</h2>
      <div style={{ display:'flex', gap:8, marginBottom:18 }}>
        {[{id:'upcoming',l:'À venir'},{id:'completed',l:'Terminées'},{id:'cancelled',l:'Annulées'}].map(x => (
          <button key={x.id} onClick={() => setTab(x.id)} style={{ flex:1, padding:'9px', borderRadius:10, background:tab===x.id?ACCENT:'#f1f5f9', color:tab===x.id?'#fff':'#64748b', border:'none', fontSize:12, fontWeight:600, cursor:'pointer' }}>{x.l}</button>
        ))}
      </div>
      {tab==='completed' ? history.map((r,i) => (
        <div key={i} style={{ background:'#fff', borderRadius:16, padding:14, marginBottom:10, boxShadow:'0 2px 10px rgba(0,0,0,.06)' }}>
          <div style={{ display:'flex', justifyContent:'space-between', marginBottom:8 }}>
            <span style={{ fontSize:11, fontWeight:700, color:svcColor[r.service]||ACCENT }}>{svcLabel[r.service]}</span>
            <span style={{ fontSize:11, color:'#94a3b8' }}>{r.date}</span>
          </div>
          <div style={{ display:'flex', gap:8, marginBottom:3, alignItems:'center' }}><div style={{ width:7, height:7, borderRadius:'50%', background:ACCENT }} /><span style={{ fontSize:12 }}>{r.from}</span></div>
          <div style={{ marginLeft:2, borderLeft:'1px dashed #e2e8f0', height:6 }} />
          <div style={{ display:'flex', gap:8, marginBottom:10, alignItems:'center' }}><div style={{ width:7, height:7, borderRadius:'50%', background:RED }} /><span style={{ fontSize:12 }}>{r.to}</span></div>
          <div style={{ display:'flex', gap:12, padding:'10px 0 0', borderTop:'1px solid #f1f5f9', alignItems:'center' }}>
            <span style={{ fontSize:11, color:'#94a3b8' }}>👤 {r.driver}</span>
            <span style={{ fontSize:11, color:'#94a3b8' }}>📏 {r.dist}</span>
            <span style={{ fontSize:11, color:'#94a3b8' }}>⏱ {r.dur}</span>
            <span style={{ marginLeft:'auto', fontSize:14, fontWeight:800, color:DARK }}>{r.price} F</span>
          </div>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginTop:8 }}>
            <div style={{ display:'flex', gap:2 }}>
              {[1,2,3,4,5].map(s => <span key={s} style={{ color:s<=r.rating?ORANGE:'#e2e8f0', fontSize:13 }}>★</span>)}
            </div>
            <div style={{ display:'flex', gap:6 }}>
              <button
                onClick={() => {
                  const msg = `🧾 Reçu LiviGo — ${r.id}\nDate: ${r.date}\n${r.from} → ${r.to}\nDistance: ${r.dist} · ${r.dur}\nPrix: ${r.price} FCFA\nConducteur: ${r.driver}`
                  if(navigator.share) navigator.share({title:'Reçu LiviGo', text:msg})
                  else navigator.clipboard?.writeText(msg)
                }}
                style={{ padding:'4px 9px', borderRadius:8, background:'#f1f5f9', border:'none', fontSize:10, fontWeight:600, cursor:'pointer', color:'#64748b' }}>
                📄 Reçu
              </button>
              <button
                onClick={() => { window._livigo_rebook = { label: r.to, pos: r.destPos }; onRebook?.() }}
                style={{ padding:'4px 9px', borderRadius:8, background:'#dcfce7', border:'none', fontSize:10, fontWeight:600, cursor:'pointer', color:ACCENT }}>
                🔄 Refaire
              </button>
            </div>
          </div>
        </div>
      )) : <div style={{ textAlign:'center', padding:'50px 20px', color:'#94a3b8' }}><MdOutlineLocalTaxi size={52} color="#e2e8f0" /><p style={{ marginTop:12 }}>Aucune course</p></div>}
    </div>
  )
}

/* ── PROFIL ── */
function ProfileTab() {
  const [lang, setLang] = useState(getLanguage())
  const [showLiviPass, setShowLiviPass] = useState(false)
  const [showReferral, setShowReferral] = useState(false)
  const [referralCode, setReferralCode] = useState('')
  const [referralStats, setReferralStats] = useState({ count:0, earned:0 })

  useEffect(() => {
    getUserReferralCode('user-demo', 'Aïcha Diallo').then(code => setReferralCode(code))
    getReferralStats('user-demo').then(stats => setReferralStats(stats))
  }, [])
  const [hasPass, setHasPass] = useState(false)
  const [passExpiry, setPassExpiry] = useState(null)
  const [subscribing, setSubscribing] = useState(false)

  const handleSubscribe = async (planId) => {
    setSubscribing(true)
    const res = await subscribeLiviPass('user-demo', planId)
    if (res.success) {
      setHasPass(true)
      setPassExpiry(res.pass.expires_at)
      setShowLiviPass(false)
    }
    setSubscribing(false)
  }
  const menu = [
    { icon:<FiCreditCard size={18}/>, label:'Moyens de paiement', val:'OM · Wave · Free Money', c:'#dcfce7', ic:ACCENT },
    { icon:<FiStar size={18}/>, label:'LiviPass', val: hasPass ? `Actif — ${daysRemaining(passExpiry)} jours restants` : 'Non abonné — 5 000 FCFA/mois', c:'#ede9fe', ic:'#7c3aed', action:() => setShowLiviPass(true) },
    { icon:<FiHeart size={18}/>, label:'Adresses favorites', val:'2 enregistrées', c:'#fce7f3', ic:'#db2777' },
    { icon:<FiShield size={18}/>, label:'Sécurité', val:'Compte vérifié ✓', c:'#dbeafe', ic:BLUE },
    { icon:<FiPhone size={18}/>, label:'Support 24/7', c:'#f3f4f6', ic:'#374151' },
    { icon:<FiStar size={18}/>, label:'LiviStars', val:'247 points', c:'#fef3c7', ic:ORANGE },
    { icon:<FiShare2 size={18}/>, label:'Parrainage', val: referralStats.count > 0 ? `${referralStats.count} ami(s) parrainé(s) · +${referralStats.earned.toLocaleString('fr-FR')} FCFA` : 'Invitez vos amis — +1 000 FCFA', c:'#f0fdf4', ic:'#16a34a', action:() => setShowReferral(true) },
    { icon:<FiBell size={18}/>, label:'Notifications', val:'Push activées', c:'#ede9fe', ic:'#7c3aed' },
  ]
  return (
    <div style={{ overflowY:'auto', height:'100%', paddingBottom:80 }}>
      <div style={{ background:`linear-gradient(135deg,${DARK},#1e3a5f)`, padding:'28px 20px 24px', color:'#fff', textAlign:'center' }}>
        <div style={{ width:80, height:80, borderRadius:'50%', background:ACCENT, display:'flex', alignItems:'center', justifyContent:'center', margin:'0 auto 12px', fontSize:28, fontWeight:800 }}>AD</div>
        <div style={{ fontSize:20, fontWeight:700 }}>Aïcha Diallo</div>
        <div style={{ fontSize:12, opacity:.6, marginTop:3 }}>+221 77 888 99 00</div>
        <div style={{ display:'flex', justifyContent:'center', gap:28, marginTop:16 }}>
          {[{v:'4.9',l:'Note ⭐'},{v:'47',l:'Courses'},{v:'0',l:'FCFA'}].map((s,i) => <div key={i} style={{ textAlign:'center' }}><div style={{ fontSize:20, fontWeight:800 }}>{s.v}</div><div style={{ fontSize:10, opacity:.6 }}>{s.l}</div></div>)}
        </div>
        <div style={{ display:'flex', gap:8, justifyContent:'center', marginTop:16 }}>
          {LANGUAGES.map(l => <button key={l.code} onClick={() => { setLanguage(l.code); setLang(l.code) }} style={{ padding:'5px 12px', borderRadius:20, border: lang===l.code?'2px solid #fff':'1px solid rgba(255,255,255,.3)', background:lang===l.code?'rgba(255,255,255,.2)':'transparent', color:'#fff', fontSize:12, cursor:'pointer', fontWeight:lang===l.code?700:400 }}>{l.flag} {l.label}</button>)}
        </div>
      </div>
      <div style={{ padding:16 }}>
        {menu.map((item,i) => (
          <button key={i} onClick={() => item.action?.()} style={{ width:'100%', display:'flex', alignItems:'center', gap:12, padding:'13px 12px', background:'#fff', borderRadius:12, border:'none', marginBottom:8, cursor:'pointer', textAlign:'left', boxShadow:'0 1px 4px rgba(0,0,0,.05)' }}>
            <div style={{ width:36, height:36, borderRadius:10, background:item.c, display:'flex', alignItems:'center', justifyContent:'center', color:item.ic }}>{item.icon}</div>
            <div style={{ flex:1 }}>
              <div style={{ fontSize:13, fontWeight:600, color:DARK }}>{item.label}</div>
              {item.val && <div style={{ fontSize:11, color:'#94a3b8', marginTop:1 }}>{item.val}</div>}
            </div>
            <FiChevronRight size={15} color="#cbd5e1" />
          </button>
        ))}
        <div style={{ marginTop:16 }}>
          <div style={{ fontSize:14, fontWeight:700, color:DARK, marginBottom:10 }}>🎁 Promotions actives</div>
          {[{ code:'BIENVENUE', pct:'20%', desc:'1ère course', bg:'#dcfce7', c:ACCENT },{ code:'WEEKEND', pct:'15%', desc:'Ce week-end', bg:'#fef3c7', c:ORANGE },{ code:'MOTO10', pct:'10%', desc:'LiviMoto juillet', bg:'#dbeafe', c:BLUE }].map((p,i) => (
            <div key={i} style={{ background:p.bg, borderRadius:12, padding:'12px 14px', marginBottom:8, display:'flex', justifyContent:'space-between', alignItems:'center' }}>
              <div><div style={{ fontSize:13, fontWeight:700, color:p.c }}>{p.code}</div><div style={{ fontSize:11, color:'#374151' }}>{p.desc}</div></div>
              <span style={{ background:p.c, color:'#fff', padding:'5px 12px', borderRadius:8, fontSize:13, fontWeight:700 }}>-{p.pct}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Modal LiviPass */}
      {showLiviPass && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.7)', zIndex:3000, display:'flex', flexDirection:'column', overflowY:'auto' }}>
          <div style={{ flex:1 }} onClick={() => setShowLiviPass(false)} />
          <div style={{ background:'#fff', borderRadius:'24px 24px 0 0', padding:24 }}>
            <div style={{ width:40, height:4, background:'#e2e8f0', borderRadius:4, margin:'0 auto 16px' }} />
            <div style={{ textAlign:'center', marginBottom:20 }}>
              <div style={{ fontSize:28, marginBottom:6 }}>🏆</div>
              <h2 style={{ fontSize:20, fontWeight:800, color:'#7c3aed', margin:'0 0 4px' }}>LiviPass</h2>
              <p style={{ fontSize:13, color:'#64748b' }}>Économisez jusqu'à 15 000 FCFA/mois</p>
            </div>
            {hasPass && (
              <div style={{ background:'#f5f3ff', borderRadius:14, padding:14, marginBottom:16, textAlign:'center' }}>
                <div style={{ fontSize:13, fontWeight:700, color:'#7c3aed' }}>✅ LiviPass actif</div>
                <div style={{ fontSize:11, color:'#a78bfa' }}>{daysRemaining(passExpiry)} jours restants</div>
              </div>
            )}
            {Object.values(LIVIPASS_PLANS).map(plan => (
              <div key={plan.id} style={{ border:`1.5px solid ${plan.color}33`, borderRadius:16, padding:16, marginBottom:12, background:`${plan.color}08` }}>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:12 }}>
                  <div>
                    <div style={{ fontSize:15, fontWeight:700, color:plan.color }}>{plan.badge} {plan.name}</div>
                    {plan.discount && <div style={{ fontSize:11, background:plan.color, color:'#fff', padding:'2px 8px', borderRadius:10, display:'inline-block', marginTop:2 }}>{plan.discount}</div>}
                  </div>
                  <div style={{ textAlign:'right' }}>
                    <div style={{ fontSize:20, fontWeight:800, color:plan.color }}>{plan.price.toLocaleString('fr-FR')}</div>
                    <div style={{ fontSize:10, color:'#94a3b8' }}>FCFA / {plan.duration} jours</div>
                  </div>
                </div>
                <div style={{ marginBottom:12 }}>
                  {plan.benefits.slice(0,4).map((b,i) => (
                    <div key={i} style={{ display:'flex', gap:8, alignItems:'center', marginBottom:5, fontSize:12 }}>
                      <span>{b.icon}</span>
                      <span style={{ fontWeight:600, color:'#374151' }}>{b.label}</span>
                      <span style={{ color:'#94a3b8' }}>— {b.desc}</span>
                    </div>
                  ))}
                </div>
                <div style={{ fontSize:11, color:plan.color, fontWeight:600, marginBottom:10 }}>💡 {plan.savings_estimate}</div>
                <button
                  onClick={() => handleSubscribe(plan.id)}
                  disabled={subscribing}
                  style={{ width:'100%', padding:'12px', borderRadius:12, background:plan.color, border:'none', color:'#fff', fontWeight:700, fontSize:14, cursor:'pointer', opacity: subscribing ? 0.7 : 1 }}
                >
                  {subscribing ? 'Traitement...' : `S'abonner — ${plan.price.toLocaleString('fr-FR')} FCFA`}
                </button>
              </div>
            ))}
            <button onClick={() => setShowLiviPass(false)} style={{ width:'100%', padding:12, background:'transparent', border:'1.5px solid #e2e8f0', borderRadius:12, cursor:'pointer', color:'#64748b', fontSize:13 }}>Fermer</button>
          </div>
        </div>
      )}

      {/* Modal Parrainage */}
      {showReferral && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.7)', zIndex:3000, display:'flex', flexDirection:'column' }}>
          <div style={{ flex:1 }} onClick={() => setShowReferral(false)} />
          <div style={{ background:'#fff', borderRadius:'24px 24px 0 0', padding:24 }}>
            <div style={{ width:40, height:4, background:'#e2e8f0', borderRadius:4, margin:'0 auto 16px' }} />
            <div style={{ textAlign:'center', marginBottom:20 }}>
              <div style={{ fontSize:32 }}>🎁</div>
              <h2 style={{ fontSize:20, fontWeight:800, color:'#16a34a', margin:'6px 0 4px' }}>Parrainez vos amis</h2>
              <p style={{ fontSize:13, color:'#64748b' }}>Vous gagnez 1 000 FCFA · Votre ami -20% sur sa 1ère course</p>
            </div>
            <div style={{ background:'#f0fdf4', border:'2px dashed #86efac', borderRadius:16, padding:'16px', textAlign:'center', marginBottom:16 }}>
              <div style={{ fontSize:11, color:'#64748b', marginBottom:4 }}>Votre code parrain</div>
              <div style={{ fontSize:28, fontWeight:900, color:'#16a34a', letterSpacing:4 }}>{referralCode || '...'}</div>
              <button onClick={() => navigator.clipboard?.writeText(referralCode)} style={{ marginTop:8, padding:'5px 14px', borderRadius:20, background:'#16a34a', border:'none', color:'#fff', fontSize:11, fontWeight:700, cursor:'pointer' }}>Copier</button>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, marginBottom:16 }}>
              <div style={{ background:'#f8fafc', borderRadius:12, padding:12, textAlign:'center' }}>
                <div style={{ fontSize:22, fontWeight:800, color:'#16a34a' }}>{referralStats.count}</div>
                <div style={{ fontSize:11, color:'#64748b' }}>Amis parrainés</div>
              </div>
              <div style={{ background:'#f8fafc', borderRadius:12, padding:12, textAlign:'center' }}>
                <div style={{ fontSize:22, fontWeight:800, color:'#16a34a' }}>{(referralStats.earned||0).toLocaleString('fr-FR')}</div>
                <div style={{ fontSize:11, color:'#64748b' }}>FCFA gagnés</div>
              </div>
            </div>
            <button onClick={() => { const msg = buildShareMessage(referralCode); if(navigator.share) navigator.share({title:'LiviGo',text:msg}); else navigator.clipboard?.writeText(msg) }} style={{ width:'100%', padding:'14px', borderRadius:14, background:'#16a34a', border:'none', color:'#fff', fontWeight:700, fontSize:14, cursor:'pointer', marginBottom:10 }}>
              📲 Partager sur WhatsApp
            </button>
            <button onClick={() => setShowReferral(false)} style={{ width:'100%', padding:12, background:'transparent', border:'1.5px solid #e2e8f0', borderRadius:12, cursor:'pointer', color:'#64748b', fontSize:13 }}>Fermer</button>
          </div>
        </div>
      )}
    </div>
  )
}

/* ── APP PRINCIPALE ── */
export default function UserAppComplete() {
  const [tab, setTab]         = useState('home')
  // 'splash' → belle page de garde, 'locating' → recherche GPS en cours, 'app' → app
  const [gpsStep, setGpsStep] = useState('splash')
  const [gpsLoading, setGpsLoading] = useState(false)
  const [online, setOnline]   = useState(isOnline())

  useEffect(() => onNetworkChange(setOnline), [])

  // ── Déclenchement GPS sur tap — RESTE sur le splash jusqu'à réponse ──
  const handleCommencer = () => {
    if (!navigator.geolocation) { setGpsStep('app'); return }

    // On reste sur le splash (gpsStep reste 'splash')
    // On change juste le label du bouton pour montrer l'attente
    setGpsLoading(true)

    // Safety timer — si Android ne répond pas en 30s, on entre quand même
    const timer = setTimeout(() => {
      setGpsLoading(false)
      setGpsStep('app')
    }, 30000)

    // getCurrentPosition déclenche la popup native Android
    // On NE change PAS d'écran avant d'avoir la réponse
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        clearTimeout(timer)
        // Stocker comme position FRAICHE (pas de cache — utilisée une seule fois dans HomeTab)
        window._livigo_gps_fresh = { lat: pos.coords.latitude, lng: pos.coords.longitude }
        window._livigo_gps = null  // vider l'ancien cache
        setGpsLoading(false)
        setGpsStep('app')  // → seulement APRÈS autorisation
      },
      (err) => {
        clearTimeout(timer)
        setGpsLoading(false)
        if (err.code === 1) {
          // Permission refusée → écran d'explication
          setGpsStep('gps_explain')
        } else if (err.code === 2) {
          // GPS système éteint → entrer dans l'app avec flag pour ouvrir la modale GPS
          window._livigo_show_gps_help = true
          setGpsStep('app')
        } else {
          // Timeout → entrer dans l'app sans GPS
          setGpsStep('app')
        }
      },
      // PAS de timeout JS — on laisse Android afficher la popup sans la fermer prématurément
      // Le timer de 30s ci-dessus gère le cas où l'utilisateur ignore la popup
      { enableHighAccuracy: true, maximumAge: 0, timeout: 60000 }
    )
  }

  // ── BELLE PAGE DE GARDE ─────────────────────────────────────────
  if (gpsStep === 'splash') {
    return (
      <div style={{
        minHeight:'100vh', minWidth:'100vw',
        background:'linear-gradient(175deg,#0f2027 0%,#1a3a2a 40%,#16a34a 100%)',
        display:'flex', flexDirection:'column',
        position:'relative', overflow:'hidden'
      }}>
        <style>{`
          @keyframes float { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-12px)} }
          @keyframes pulse-ring { 0%{transform:scale(.9);opacity:.8} 100%{transform:scale(1.4);opacity:0} }
          @keyframes fade-up { from{opacity:0;transform:translateY(24px)} to{opacity:1;transform:translateY(0)} }
          @keyframes spin-slow { from{transform:rotate(0deg)} to{transform:rotate(360deg)} }
        `}</style>

        {/* Cercles décoratifs fond */}
        <div style={{ position:'absolute', top:-80, right:-80, width:300, height:300, borderRadius:'50%', background:'rgba(34,197,94,.12)', pointerEvents:'none' }} />
        <div style={{ position:'absolute', bottom:-60, left:-60, width:240, height:240, borderRadius:'50%', background:'rgba(34,197,94,.08)', pointerEvents:'none' }} />
        <div style={{ position:'absolute', top:'35%', left:-40, width:120, height:120, borderRadius:'50%', background:'rgba(255,255,255,.04)', pointerEvents:'none' }} />

        {/* Header */}
        <div style={{ padding:'52px 28px 0', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
          <div style={{ display:'flex', alignItems:'center', gap:10 }}>
            <div style={{ width:36, height:36, borderRadius:10, background:'#22c55e', display:'flex', alignItems:'center', justifyContent:'center' }}>
              <MdOutlineLocalTaxi size={22} color='#fff' />
            </div>
            <span style={{ color:'#fff', fontWeight:900, fontSize:22, letterSpacing:-.5 }}>LiviGo</span>
          </div>
          <div style={{ display:'flex', gap:6 }}>
            {LANGUAGES.map(l => (
              <button key={l.code} onClick={() => setLanguage(l.code)}
                style={{ padding:'4px 10px', borderRadius:16, border:'1px solid rgba(255,255,255,.25)',
                  background:'rgba(255,255,255,.08)', color:'rgba(255,255,255,.85)', fontSize:11, cursor:'pointer' }}>
                {l.flag}
              </button>
            ))}
          </div>
        </div>

        {/* Illustration centrale */}
        <div style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:'0 28px', animation:'fade-up .7s ease both' }}>

          {/* Icône taxi animée */}
          <div style={{ position:'relative', marginBottom:32 }}>
            <div style={{ position:'absolute', inset:-20, borderRadius:'50%', border:'2px solid rgba(34,197,94,.3)', animation:'pulse-ring 2s ease-out infinite' }} />
            <div style={{ position:'absolute', inset:-10, borderRadius:'50%', border:'2px solid rgba(34,197,94,.2)', animation:'pulse-ring 2s ease-out infinite .5s' }} />
            <div style={{ width:100, height:100, borderRadius:'50%', background:'linear-gradient(135deg,#22c55e,#16a34a)',
              display:'flex', alignItems:'center', justifyContent:'center',
              boxShadow:'0 12px 40px rgba(34,197,94,.4)', animation:'float 3s ease-in-out infinite' }}>
              <MdOutlineLocalTaxi size={52} color='#fff' />
            </div>
          </div>

          <h1 style={{ fontSize:36, fontWeight:900, color:'#fff', margin:'0 0 8px', textAlign:'center', letterSpacing:-1 }}>
            Votre taxi,<br/>en 2 minutes ⚡
          </h1>
          <p style={{ fontSize:14, color:'rgba(255,255,255,.7)', textAlign:'center', lineHeight:1.7, margin:'0 0 32px', maxWidth:280 }}>
            Taxi · Moto · Livraison · Covoiturage<br/>partout au Sénégal 🇸🇳
          </p>

          {/* Services pills */}
          <div style={{ display:'flex', gap:8, flexWrap:'wrap', justifyContent:'center', marginBottom:16 }}>
            {[
              { icon:'🚕', label:'Taxi', color:'#fbbf24' },
              { icon:'🏍️', label:'Moto', color:'#f97316' },
              { icon:'📦', label:'LiviBag', color:'#3b82f6' },
              { icon:'👥', label:'LiviShare', color:'#a855f7' },
              { icon:'💊', label:'LiviPharma', color:'#ef4444' },
            ].map((s,i) => (
              <div key={i} style={{ display:'flex', alignItems:'center', gap:5, padding:'6px 12px',
                background:'rgba(255,255,255,.1)', borderRadius:20, border:'1px solid rgba(255,255,255,.15)' }}>
                <span style={{ fontSize:14 }}>{s.icon}</span>
                <span style={{ fontSize:12, fontWeight:600, color:'rgba(255,255,255,.9)' }}>{s.label}</span>
              </div>
            ))}
          </div>

          {/* Stats */}
          <div style={{ display:'flex', gap:20, marginBottom:40 }}>
            {[['500+','Conducteurs'],['98%','Satisfaction'],['2 min','Délai moyen']].map(([v,l],i) => (
              <div key={i} style={{ textAlign:'center' }}>
                <div style={{ fontSize:18, fontWeight:900, color:'#22c55e' }}>{v}</div>
                <div style={{ fontSize:11, color:'rgba(255,255,255,.5)' }}>{l}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Bouton bas */}
        <div style={{ padding:'0 28px 48px' }}>
          {!online && (
            <div style={{ display:'flex', alignItems:'center', gap:8, justifyContent:'center', marginBottom:12,
              padding:'8px 16px', background:'rgba(255,255,255,.08)', borderRadius:20 }}>
              <FiWifiOff size={13} color='rgba(255,255,255,.6)' />
              <span style={{ fontSize:12, color:'rgba(255,255,255,.6)' }}>Mode hors-ligne disponible</span>
            </div>
          )}
          {/* État du bouton selon gpsLoading */}
          {!gpsLoading ? (
            <button
              onClick={handleCommencer}
              style={{ width:'100%', padding:'18px 0', borderRadius:28,
                background:'linear-gradient(90deg,#22c55e,#16a34a)',
                border:'none', fontSize:17, fontWeight:900, color:'#fff', cursor:'pointer', letterSpacing:.3,
                boxShadow:'0 8px 32px rgba(34,197,94,.45)', display:'flex', alignItems:'center', justifyContent:'center', gap:10 }}>
              <span>Commencer</span>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>
              </svg>
            </button>
          ) : (
            /* Écran d'attente GPS — DANS le splash, pas de changement d'écran */
            <div style={{ textAlign:'center' }}>
              <div style={{ background:'rgba(255,255,255,.08)', border:'1.5px solid rgba(34,197,94,.4)', borderRadius:24, padding:'20px 24px', marginBottom:14 }}>
                <div style={{ display:'flex', alignItems:'center', justifyContent:'center', gap:12, marginBottom:12 }}>
                  <div style={{ width:20, height:20, borderRadius:'50%', border:'2.5px solid rgba(255,255,255,.2)', borderTopColor:'#22c55e', animation:'spin-slow .8s linear infinite' }} />
                  <span style={{ fontSize:15, fontWeight:700, color:'#fff' }}>Activation du GPS…</span>
                </div>
                <p style={{ fontSize:13, color:'rgba(255,255,255,.7)', margin:'0 0 10px', lineHeight:1.7 }}>
                  Si une popup apparaît, appuyez sur<br/>
                  <b style={{ color:'#22c55e', fontSize:14 }}>✅ "Autoriser"</b> pour continuer.
                </p>
                <div style={{ background:'rgba(255,255,255,.06)', borderRadius:10, padding:'10px 12px', marginBottom:8, textAlign:'left' }}>
                  <div style={{ fontSize:12, color:'rgba(255,255,255,.5)', marginBottom:6 }}>Si la popup n'apparaît pas :</div>
                  <div style={{ fontSize:12, color:'rgba(255,255,255,.8)', lineHeight:1.7 }}>
                    📱 Allez dans <b>Paramètres</b> → <b>Applications</b> → <b>LiviGo</b><br/>
                    → <b>Autorisations</b> → <b>Position</b> → <b>Autoriser</b>
                  </div>
                </div>
              </div>
              <button onClick={() => { setGpsLoading(false); setGpsStep('app') }}
                style={{ padding:'10px 24px', borderRadius:20, background:'transparent',
                  border:'1px solid rgba(255,255,255,.25)', color:'rgba(255,255,255,.6)', fontSize:12, cursor:'pointer' }}>
                Continuer sans GPS
              </button>
            </div>
          )}
          <p style={{ textAlign:'center', fontSize:11, color:'rgba(255,255,255,.3)', marginTop:10, lineHeight:1.5 }}>
            En continuant, vous acceptez nos CGU · LiviGo SN © 2026
          </p>
        </div>
      </div>
    )
  }

  // ── ÉCRAN EXPLICATION GPS (si permission refusée) ──────────────
  if (gpsStep === 'gps_explain') {
    return (
      <div style={{ minHeight:'100vh', background:'linear-gradient(175deg,#0f2027 0%,#1a3a2a 40%,#16a34a 100%)',
        display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center',
        color:'#fff', textAlign:'center', padding:32 }}>

        <div style={{ width:100, height:100, borderRadius:'50%', background:'rgba(34,197,94,.15)',
          border:'2px solid rgba(34,197,94,.4)', display:'flex', alignItems:'center', justifyContent:'center', marginBottom:28 }}>
          <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="10" r="3"/><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/>
          </svg>
        </div>

        <h2 style={{ fontSize:22, fontWeight:900, margin:'0 0 10px' }}>Activer la localisation</h2>
        <p style={{ fontSize:13, opacity:.8, lineHeight:1.7, maxWidth:280, margin:'0 auto 24px' }}>
          LiviGo a besoin de votre position pour trouver les conducteurs proches.
        </p>

        <div style={{ background:'rgba(255,255,255,.08)', borderRadius:18, padding:'16px 20px', marginBottom:24, width:'100%', maxWidth:300, textAlign:'left' }}>
          {[
            { ic:'📍', t:'Afficher votre position sur la carte' },
            { ic:'🚕', t:'Trouver les conducteurs à proximité' },
            { ic:'🗺️', t:'Calculer votre itinéraire' },
            { ic:'🔒', t:'Position jamais partagée sans course' },
          ].map((item, i) => (
            <div key={i} style={{ display:'flex', gap:12, alignItems:'center', marginBottom: i<3?12:0 }}>
              <span style={{ fontSize:20 }}>{item.ic}</span>
              <span style={{ fontSize:13, opacity:.9 }}>{item.t}</span>
            </div>
          ))}
        </div>

        <div style={{ fontSize:12, opacity:.6, marginBottom:20, lineHeight:1.6, maxWidth:280 }}>
          Allez dans <b style={{ color:'#22c55e' }}>Paramètres → Applications → LiviGo → Autorisations → Localisation</b> et activez-la.
        </div>

        <button
          onClick={() => {
            // Réessayer la demande GPS
            setGpsLoading(true)
            navigator.geolocation.getCurrentPosition(
              (pos) => {
                window._livigo_gps_fresh = { lat: pos.coords.latitude, lng: pos.coords.longitude }
                window._livigo_gps = null
                setGpsLoading(false)
                setGpsStep('app')
              },
              () => { setGpsLoading(false); setGpsStep('app') },
              { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
            )
          }}
          style={{ width:'100%', maxWidth:300, padding:'15px 0', borderRadius:24, background:'#22c55e',
            border:'none', color:'#fff', fontSize:15, fontWeight:800, cursor:'pointer', marginBottom:12 }}>
          {gpsLoading ? 'Demande en cours…' : '📍 Réessayer la localisation'}
        </button>
        <button onClick={() => setGpsStep('app')}
          style={{ padding:'10px 24px', borderRadius:20, background:'transparent',
            border:'1px solid rgba(255,255,255,.25)', color:'rgba(255,255,255,.6)', fontSize:12, cursor:'pointer' }}>
          Continuer sans GPS
        </button>
      </div>
    )
  }

  const navItems = [
    { id:'home',     icon:<FiHome size={22}/>,  label:'Accueil' },
    { id:'activity', icon:<FiClock size={22}/>, label:'Activité' },
    { id:'profile',  icon:<FiUser size={22}/>,  label:'Profil' },
  ]

  return (
    <div style={{ maxWidth:480, margin:'0 auto', height:'100dvh', background:BG, display:'flex', flexDirection:'column', overflow:'hidden', position:'relative' }}>
      {!online && <div style={{ background:'#fee2e2', padding:'5px 16px', fontSize:11, fontWeight:600, color:RED, textAlign:'center', flexShrink:0, display:'flex', alignItems:'center', justifyContent:'center', gap:6 }}><FiWifiOff size={12} />Hors ligne</div>}
      <div style={{ flex:1, overflow:'hidden', position:'relative' }}>
        {tab==='home'     && <HomeTab onBookRide={() => setTab('activity')} />}
        {tab==='activity' && <ActivityTab onRebook={() => setTab('home')} />}
        {tab==='profile'  && <ProfileTab />}
      </div>
      <nav style={{ background:'#fff', borderTop:'1px solid #e2e8f0', display:'flex', padding:'4px 0 env(safe-area-inset-bottom,8px)', flexShrink:0 }}>
        {navItems.map(x => (
          <button key={x.id} onClick={() => setTab(x.id)} style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', gap:3, padding:'8px 0', border:'none', cursor:'pointer', background:'transparent', color:tab===x.id?ACCENT:'#94a3b8', transition:'color .2s' }}>
            {x.icon}
            <span style={{ fontSize:10, fontWeight:tab===x.id?700:500 }}>{x.label}</span>
          </button>
        ))}
      </nav>

      {/* Bouton support LiviGo — draggable pour ne pas gêner */}
      <DraggableFAB />
    </div>
  )
}

/* ── BOUTON FAB DRAGGABLE ── */
function DraggableFAB() {
  const [pos, setPos]         = React.useState(null)
  const [dragging, setDragging] = React.useState(false)
  const [show, setShow]       = React.useState(false)
  const startRef  = React.useRef(null)
  const posRef    = React.useRef(null)
  const btnRef    = React.useRef(null)
  const movedRef  = React.useRef(false)

  const getDefault = () => ({
    x: (window.innerWidth  || 380) - 72,
    y: (window.innerHeight || 700) - 140
  })

  // Enregistrer le listener touch avec passive:false pour pouvoir faire preventDefault
  React.useEffect(() => {
    const el = btnRef.current
    if (!el) return

    const onTouchMove = (e) => {
      if (!startRef.current) return
      const t = e.touches[0]
      const dx = t.clientX - startRef.current.x
      const dy = t.clientY - startRef.current.y
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
        movedRef.current = true
        setDragging(true)
        const W = window.innerWidth  || 380
        const H = window.innerHeight || 700
        const base = posRef.current || getDefault()
        setPos({
          x: Math.max(8, Math.min(W - 64, base.x + dx)),
          y: Math.max(8, Math.min(H - 64, base.y + dy))
        })
      }
      e.preventDefault() // Fonctionne seulement avec passive:false
    }

    // passive:false requis pour que preventDefault marche sur Android
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    return () => el.removeEventListener('touchmove', onTouchMove)
  }, [])

  const onTouchStart = (e) => {
    const t = e.touches[0]
    startRef.current = { x: t.clientX, y: t.clientY }
    posRef.current = pos || getDefault()
    movedRef.current = false
    setDragging(false)
  }

  const onTouchEnd = () => {
    startRef.current = null
    if (!movedRef.current) setShow(s => !s) // Tap = toggle popup
    setTimeout(() => setDragging(false), 50)
    movedRef.current = false
  }

  const { x, y } = pos || getDefault()
  const leftSide = x > (window.innerWidth || 380) / 2

  return (
    <>
      <div
        ref={btnRef}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        style={{
          position: 'fixed', left: x, top: y,
          width: 56, height: 56, borderRadius: '50%',
          background: 'linear-gradient(135deg,#22c55e,#16a34a)',
          boxShadow: dragging ? '0 8px 28px rgba(34,197,94,.7)' : '0 4px 16px rgba(34,197,94,.5)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 9999, cursor: dragging ? 'grabbing' : 'grab',
          userSelect: 'none', touchAction: 'none',
          transform: dragging ? 'scale(1.1)' : 'scale(1)',
          transition: dragging ? 'box-shadow .1s, transform .1s' : 'box-shadow .2s, transform .2s',
        }}>
        <span style={{ fontSize: 22, pointerEvents:'none' }}>🚕</span>
        <span style={{ position:'absolute', top:0, right:0, width:16, height:16, background:'#fff',
          borderRadius:'50%', display:'flex', alignItems:'center', justifyContent:'center',
          fontSize:9, fontWeight:800, color:'#22c55e', pointerEvents:'none' }}>IA</span>
      </div>
      {show && !dragging && (
        <div style={{ position:'fixed',
          left: leftSide ? x - 210 : x + 62,
          top: Math.max(10, Math.min(y - 20, (window.innerHeight||700) - 160)),
          width: 205, background:'#fff', borderRadius:18, padding:'14px 16px',
          boxShadow:'0 8px 32px rgba(0,0,0,.22)', zIndex:9998,
          border:'1px solid #e2e8f0' }}>
          <div style={{ fontSize:14, fontWeight:800, color:'#1a1d2e', marginBottom:4 }}>🚕 LiviGo Support</div>
          <div style={{ fontSize:12, color:'#64748b', lineHeight:1.6, marginBottom:10 }}>
            Besoin d'aide ? Notre équipe est disponible 24h/24.
          </div>
          <a href="tel:+221330000000"
            style={{ display:'block', padding:'8px', borderRadius:10, background:'#f0fdf4',
              color:'#16a34a', fontWeight:700, fontSize:12, textAlign:'center',
              textDecoration:'none', marginBottom:6 }}>
            📞 +221 33 000 00 00
          </a>
          <button onClick={() => setShow(false)}
            style={{ width:'100%', padding:'7px', borderRadius:8, background:'#f1f5f9',
              border:'none', fontSize:11, cursor:'pointer', color:'#64748b' }}>
            Fermer
          </button>
        </div>
      )}
    </>
  )
}
