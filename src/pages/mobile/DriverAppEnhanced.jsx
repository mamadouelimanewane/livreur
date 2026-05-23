/**
 * DriverAppEnhanced.jsx - App conducteur complète Uber-like
 * GPS temps réel, heatmap, gains, chat, notifications
 */
import { useState, useEffect, useRef, useCallback } from 'react'
import { MapContainer, TileLayer, Marker, Popup, Circle, Polyline, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { FiHome, FiDollarSign, FiUser, FiMap, FiToggleLeft, FiToggleRight, FiPhone, FiMessageSquare, FiCheck, FiX, FiNavigation, FiAlertTriangle, FiTrendingUp, FiClock, FiStar, FiBell, FiChevronRight, FiShield, FiFileText } from 'react-icons/fi'
import { MdOutlineLocalTaxi, MdTwoWheeler } from 'react-icons/md'
import { getQuickMessages, sendMessage } from '../../services/api/chatService'
import { updateDriverLocation, getPendingRides, acceptRide } from '../../services/api/realtimeService'
import { isOnline, onNetworkChange } from '../../services/api/offlineCacheService'
import { t } from '../../services/api/i18nService'
import {
  startDrivingSession, endSession, pauseSession, resumeSession,
  getDrivingStats, checkFatigueAlert, getFatigueLevel, getRestRecommendation,
  FATIGUE_THRESHOLDS
} from '../../services/api/fatigueAlarmService'

import iconUrl from 'leaflet/dist/images/marker-icon.png'
import iconShadow from 'leaflet/dist/images/marker-shadow.png'
delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({ iconUrl, iconRetinaUrl: iconUrl, shadowUrl: iconShadow })

const ACCENT = '#4680ff'
const GREEN  = '#22c55e'
const ORANGE = '#f59e0b'
const RED    = '#ef4444'
const DARK   = '#1a1d2e'
const BG     = '#f5f7fb'
const DAKAR  = [14.7167, -17.4677]

const driverIcon = new L.DivIcon({
  html: `<div style="width:36px;height:36px;background:${ACCENT};border:3px solid #fff;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:18px;box-shadow:0 3px 10px rgba(70,128,255,.5)">🏍️</div>`,
  iconSize:[36,36], iconAnchor:[18,18], className:''
})
const pickupIcon = new L.DivIcon({
  html: `<div style="width:18px;height:18px;background:${GREEN};border:3px solid #fff;border-radius:50%;box-shadow:0 2px 8px rgba(0,0,0,.4)"></div>`,
  iconSize:[18,18], iconAnchor:[9,9], className:''
})
const destIcon = new L.DivIcon({
  html: `<div style="width:18px;height:18px;background:${RED};border:3px solid #fff;border-radius:50%;box-shadow:0 2px 8px rgba(0,0,0,.4)"></div>`,
  iconSize:[18,18], iconAnchor:[9,9], className:''
})

function RecenterMap({ pos }) {
  const map = useMap()
  useEffect(() => { if (pos) map.flyTo(pos, 15, { duration: 1 }) }, [pos, map])
  return null
}

// Zones de forte demande (heatmap)
const HOTSPOTS = [
  { pos:[14.6951,-17.4437], radius:400, intensity:'high',   label:'Plateau',    color:RED   },
  { pos:[14.7167,-17.4677], radius:350, intensity:'medium', label:'Sacré-Cœur', color:ORANGE },
  { pos:[14.7478,-17.5277], radius:300, intensity:'low',    label:'Almadies',   color:GREEN  },
  { pos:[14.7025,-17.4560], radius:300, intensity:'medium', label:'Médina',     color:ORANGE },
  { pos:[14.7533,-17.4996], radius:250, intensity:'low',    label:'Yoff',       color:GREEN  },
]

/* ─── CHAT CONDUCTEUR ─── */
function DriverChat({ rideId, passengerName, onClose }) {
  const [msgs, setMsgs] = useState([
    { id:1, role:'passenger', text:"Je descends maintenant", ts:new Date() }
  ])
  const [input, setInput] = useState('')
  const bottomRef = useRef(null)
  const quick = getQuickMessages('driver')

  useEffect(() => bottomRef.current?.scrollIntoView({ behavior:'smooth' }), [msgs])

  const send = async (text) => {
    if (!text.trim()) return
    const msg = { id:Date.now(), role:'driver', text:text.trim(), ts:new Date() }
    setMsgs(p => [...p, msg])
    setInput('')
    await sendMessage({ rideId, senderId:'driver', senderRole:'driver', text:text.trim() })
  }

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.7)', zIndex:3000, display:'flex', flexDirection:'column' }}>
      <div style={{ flex:1 }} onClick={onClose} />
      <div style={{ background:'#fff', borderRadius:'20px 20px 0 0', maxHeight:'65vh', display:'flex', flexDirection:'column' }}>
        <div style={{ padding:'14px 18px', borderBottom:'1px solid #f1f5f9', display:'flex', justifyContent:'space-between' }}>
          <div><div style={{ fontWeight:700, fontSize:14 }}>💬 {passengerName}</div><div style={{ fontSize:11, color:'#64748b' }}>Client</div></div>
          <button onClick={onClose} style={{ border:'none', background:'#f1f5f9', borderRadius:'50%', width:30, height:30, cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center' }}><FiX size={14}/></button>
        </div>
        <div style={{ flex:1, overflowY:'auto', padding:'10px 14px', display:'flex', flexDirection:'column', gap:6, minHeight:100, maxHeight:240 }}>
          {msgs.map(m => (
            <div key={m.id} style={{ alignSelf:m.role==='driver'?'flex-end':'flex-start', maxWidth:'80%' }}>
              <div style={{ background:m.role==='driver'?ACCENT:'#f1f5f9', color:m.role==='driver'?'#fff':DARK, borderRadius:m.role==='driver'?'16px 16px 4px 16px':'16px 16px 16px 4px', padding:'9px 13px', fontSize:12 }}>{m.text}</div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>
        <div style={{ padding:'6px 12px', display:'flex', gap:5, overflowX:'auto', borderTop:'1px solid #f1f5f9' }}>
          {quick.map((q,i) => <button key={i} onClick={() => send(q)} style={{ flexShrink:0, padding:'5px 10px', background:'#f1f5f9', border:'none', borderRadius:20, fontSize:11, cursor:'pointer', whiteSpace:'nowrap' }}>{q}</button>)}
        </div>
        <div style={{ padding:'8px 14px 18px', display:'flex', gap:7 }}>
          <input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key==='Enter'&&send(input)} placeholder="Message…" style={{ flex:1, border:'1.5px solid #e2e8f0', borderRadius:20, padding:'9px 14px', fontSize:12, outline:'none' }} />
          <button onClick={() => send(input)} style={{ width:40, height:40, background:ACCENT, border:'none', borderRadius:'50%', color:'#fff', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center' }}><FiNavigation size={16}/></button>
        </div>
      </div>
    </div>
  )
}

/* ─── ONGLET ACCUEIL CONDUCTEUR ─── */
function HomeDriverTab({ driverPos, online, onToggleOnline }) {
  const [incomingRide, setIncomingRide] = useState(null)
  const [activeRide, setActiveRide]     = useState(null)
  const [showChat, setShowChat]         = useState(false)
  const [rideStep, setRideStep]         = useState(0) // 0=going to pickup, 1=passenger aboard, 2=done
  const [accepting, setAccepting]       = useState(false)
  const [stats] = useState({ today: { rides:7, earnings:10500, online_hours:'5h 30m', rating:4.8 } })
  const timerRef = useRef(null)

  // Simulation d'une nouvelle demande quand online
  useEffect(() => {
    if (!online) { setIncomingRide(null); return }
    timerRef.current = setTimeout(() => {
      setIncomingRide({
        id: 'ride-' + Date.now(),
        pickup: 'Marché Sandaga, Plateau',
        destination: 'Almadies, Villa 42',
        price: 2800,
        distance: '8.2 km',
        duration: '22 min',
        passengerName: 'Aïcha D.',
        passengerRating: 4.9,
        service: 'taxi',
        pickupPos: [14.6947, -17.4392],
        destPos: [14.7478, -17.5277],
      })
    }, 4000)
    return () => clearTimeout(timerRef.current)
  }, [online])

  const handleAccept = async () => {
    if (!incomingRide) return
    setAccepting(true)
    await acceptRide(incomingRide.id, 'driver-demo')
    setActiveRide(incomingRide)
    setIncomingRide(null)
    setRideStep(0)
    setAccepting(false)
  }

  const handleDecline = () => setIncomingRide(null)

  const advanceStep = () => {
    if (rideStep < 2) setRideStep(r => r + 1)
    else { setActiveRide(null); setRideStep(0) }
  }

  const stepLabels = ['En route vers le client', 'Client à bord — en route', 'Course terminée !']
  const stepActions = ['Arrivé au point de départ', 'Déposer le client', 'Terminer la course']

  return (
    <div style={{ height:'100%', display:'flex', flexDirection:'column', position:'relative' }}>
      {/* Carte */}
      <div style={{ flex:1, position:'relative' }}>
        <MapContainer center={driverPos} zoom={14} style={{ height:'100%', width:'100%' }} zoomControl={false} attributionControl={false}>
          <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} />
          <RecenterMap pos={driverPos} />
          {/* Position conducteur */}
          <Marker position={driverPos} icon={driverIcon}><Popup>📍 Vous</Popup></Marker>
          {/* Course active */}
          {activeRide && <>
            <Marker position={activeRide.pickupPos} icon={pickupIcon}><Popup>🟢 {activeRide.pickup}</Popup></Marker>
            <Marker position={activeRide.destPos}   icon={destIcon}><Popup>🔴 {activeRide.destination}</Popup></Marker>
            <Polyline positions={[driverPos, activeRide.pickupPos, activeRide.destPos]} color={ACCENT} weight={4} opacity={0.7} dashArray="8 4" />
          </>}
          {/* Heatmap zones demande */}
          {!activeRide && online && HOTSPOTS.map((h, i) => (
            <Circle key={i} center={h.pos} radius={h.radius} pathOptions={{ color:h.color, fillColor:h.color, fillOpacity:0.12, weight:1 }}>
              <Popup>{h.label} — Forte demande</Popup>
            </Circle>
          ))}
        </MapContainer>

        {/* Header */}
        <div style={{ position:'absolute', top:0, left:0, right:0, zIndex:900, padding:'12px 16px', background:'linear-gradient(to bottom,rgba(0,0,0,.5),transparent)', pointerEvents:'none' }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
            <div style={{ color:'#fff' }}>
              <div style={{ fontSize:11, opacity:.8 }}>LiviGo Conducteur</div>
              <div style={{ fontSize:15, fontWeight:700 }}>Amadou Diallo</div>
            </div>
            <div style={{ display:'flex', gap:8, pointerEvents:'all' }}>
              <div style={{ background:'rgba(255,255,255,.95)', borderRadius:20, padding:'5px 12px', display:'flex', alignItems:'center', gap:6, fontSize:12, fontWeight:700, color: online ? GREEN : '#94a3b8', cursor:'pointer' }} onClick={onToggleOnline}>
                {online ? <FiToggleRight size={18} color={GREEN}/> : <FiToggleLeft size={18} color="#94a3b8"/>}
                {online ? t('online') : t('offline')}
              </div>
            </div>
          </div>
        </div>

        {/* Stats rapides */}
        <div style={{ position:'absolute', bottom:16, left:16, right:16, zIndex:900, display:'flex', gap:8 }}>
          {[{v:`${stats.today.rides}`, l:'Courses', c:ACCENT},{v:`${stats.today.earnings}`, l:'FCFA', c:GREEN},{v:`${stats.today.rating}⭐`, l:'Note', c:ORANGE},{v:stats.today.online_hours, l:'En ligne', c:'#64748b'}].map((s,i) => (
            <div key={i} style={{ flex:1, background:'rgba(255,255,255,.95)', borderRadius:12, padding:'8px 4px', textAlign:'center' }}>
              <div style={{ fontSize:13, fontWeight:800, color:s.c }}>{s.v}</div>
              <div style={{ fontSize:9, color:'#94a3b8' }}>{s.l}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Course active */}
      {activeRide && (
        <div style={{ background:'#fff', borderRadius:'20px 20px 0 0', padding:'16px 16px 20px', boxShadow:'0 -6px 24px rgba(0,0,0,.15)', marginTop:'-20px', zIndex:10, position:'relative' }}>
          <div style={{ width:40, height:4, background:'#e2e8f0', borderRadius:4, margin:'0 auto 12px' }} />
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:12 }}>
            <div>
              <div style={{ fontSize:11, color:ACCENT, fontWeight:600 }}>{stepLabels[rideStep]}</div>
              <div style={{ fontSize:14, fontWeight:700, color:DARK }}>{rideStep === 0 ? activeRide.pickup : activeRide.destination}</div>
            </div>
            <div style={{ textAlign:'right' }}>
              <div style={{ fontSize:18, fontWeight:800, color:GREEN }}>{activeRide.price} F</div>
              <div style={{ fontSize:11, color:'#94a3b8' }}>{activeRide.distance}</div>
            </div>
          </div>
          <div style={{ display:'flex', gap:8 }}>
            <button onClick={() => setShowChat(true)} style={{ width:44, height:44, background:BG, border:'none', borderRadius:12, cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center' }}><FiMessageSquare size={18} color={ACCENT}/></button>
            <button onClick={() => window.open(`tel:+221770000000`)} style={{ width:44, height:44, background:BG, border:'none', borderRadius:12, cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center' }}><FiPhone size={18} color={GREEN}/></button>
            <button onClick={advanceStep} style={{ flex:1, padding:'12px', background: rideStep===2 ? GREEN : ACCENT, border:'none', borderRadius:12, color:'#fff', fontWeight:700, fontSize:13, cursor:'pointer' }}>
              {rideStep===2 ? '✓ Terminer' : stepActions[rideStep]}
            </button>
          </div>
        </div>
      )}

      {/* Pas de course active */}
      {!activeRide && (
        <div style={{ background:'#fff', padding:'12px 16px 20px', marginTop:'-8px', zIndex:10, position:'relative', borderRadius:'20px 20px 0 0' }}>
          <div style={{ width:40, height:4, background:'#e2e8f0', borderRadius:4, margin:'0 auto 10px' }} />
          <div style={{ textAlign:'center', padding:'4px 0 8px' }}>
            {online
              ? <p style={{ fontSize:13, color:'#64748b', margin:0 }}>🔍 En attente d'une course… Les zones colorées = forte demande</p>
              : <p style={{ fontSize:13, color:'#94a3b8', margin:0 }}>Activez le mode en ligne pour recevoir des courses</p>
            }
          </div>
        </div>
      )}

      {/* Modal nouvelle course */}
      {incomingRide && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.65)', display:'flex', alignItems:'flex-end', zIndex:2000 }}>
          <div style={{ background:'#fff', borderRadius:'24px 24px 0 0', padding:24, width:'100%' }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:14 }}>
              <div>
                <div style={{ fontWeight:800, fontSize:18, color:DARK }}>🔔 Nouvelle course !</div>
                <div style={{ fontSize:12, color:'#64748b' }}>Répondez dans 20s</div>
              </div>
              <div style={{ textAlign:'right' }}>
                <div style={{ fontSize:22, fontWeight:900, color:GREEN }}>{incomingRide.price} F</div>
                <div style={{ fontSize:11, color:'#94a3b8' }}>{incomingRide.distance} · {incomingRide.duration}</div>
              </div>
            </div>
            <div style={{ background:BG, borderRadius:14, padding:12, marginBottom:14 }}>
              <div style={{ display:'flex', gap:8, marginBottom:4, alignItems:'center' }}>
                <div style={{ width:8, height:8, borderRadius:'50%', background:GREEN, flexShrink:0 }} />
                <span style={{ fontSize:12 }}>{incomingRide.pickup}</span>
              </div>
              <div style={{ marginLeft:2, borderLeft:'1px dashed #e2e8f0', height:6 }} />
              <div style={{ display:'flex', gap:8, alignItems:'center' }}>
                <div style={{ width:8, height:8, borderRadius:'50%', background:RED, flexShrink:0 }} />
                <span style={{ fontSize:12 }}>{incomingRide.destination}</span>
              </div>
            </div>
            <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:14 }}>
              <div style={{ width:40, height:40, borderRadius:'50%', background:'#dbeafe', display:'flex', alignItems:'center', justifyContent:'center', fontWeight:700, color:ACCENT }}>AD</div>
              <div>
                <div style={{ fontWeight:600, fontSize:13 }}>{incomingRide.passengerName}</div>
                <div style={{ fontSize:11, color:'#64748b' }}>⭐ {incomingRide.passengerRating} · Client vérifié</div>
              </div>
            </div>
            <div style={{ display:'flex', gap:10 }}>
              <button onClick={handleDecline} style={{ flex:1, padding:'14px', borderRadius:14, background:'#f1f5f9', border:'none', color:'#64748b', fontWeight:700, fontSize:14, cursor:'pointer' }}><FiX size={16}/> Refuser</button>
              <button onClick={handleAccept} disabled={accepting} style={{ flex:2, padding:'14px', borderRadius:14, background:GREEN, border:'none', color:'#fff', fontWeight:700, fontSize:14, cursor:'pointer', opacity: accepting ? .7 : 1 }}>
                {accepting ? '…' : <><FiCheck size={16}/> Accepter</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {showChat && <DriverChat rideId={activeRide?.id || 'demo'} passengerName={activeRide?.passengerName || 'Client'} onClose={() => setShowChat(false)} />}
    </div>
  )
}

/* ─── GAINS ─── */
function EarningsTab() {
  const [period, setPeriod] = useState('today')
  const data = {
    today:   { total:10500, rides:7,  hours:'5h 30m', bonus:500,  history:[ { time:'08:15', from:'Médina', to:'Plateau',    price:1200, dist:'3.1km' }, { time:'09:40', from:'Almadies', to:'Yoff',      price:1800, dist:'5.2km' }, { time:'11:20', from:'HLM', to:'Sacré-Cœur',     price:1500, dist:'4.0km' }, { time:'14:05', from:'Ouakam', to:'Ngor',        price:2000, dist:'6.1km' }, { time:'16:30', from:'Parcelles', to:'Médina',   price:1800, dist:'5.5km' }, { time:'18:10', from:'UCAD', to:'Almadies',      price:2200, dist:'7.2km' }, ] },
    week:    { total:72000, rides:48, hours:'36h', bonus:3500, history:[] },
    month:   { total:280000, rides:187, hours:'145h', bonus:12000, history:[] },
  }
  const d = data[period]
  return (
    <div style={{ overflowY:'auto', height:'100%', padding:'16px 16px 80px', boxSizing:'border-box' }}>
      <h2 style={{ fontSize:20, fontWeight:800, margin:'0 0 14px', color:DARK }}>💰 Mes gains</h2>
      <div style={{ display:'flex', gap:8, marginBottom:16 }}>
        {[{id:'today',l:"Aujourd'hui"},{id:'week',l:'Semaine'},{id:'month',l:'Mois'}].map(x => (
          <button key={x.id} onClick={() => setPeriod(x.id)} style={{ flex:1, padding:'8px', borderRadius:10, background:period===x.id?ACCENT:'#f1f5f9', color:period===x.id?'#fff':'#64748b', border:'none', fontSize:12, fontWeight:600, cursor:'pointer' }}>{x.l}</button>
        ))}
      </div>
      <div style={{ background:`linear-gradient(135deg,${DARK},#1e3a5f)`, borderRadius:20, padding:'20px', color:'#fff', marginBottom:14, textAlign:'center' }}>
        <div style={{ fontSize:11, opacity:.6, marginBottom:4 }}>Total gagné</div>
        <div style={{ fontSize:36, fontWeight:900 }}>{d.total.toLocaleString('fr-FR')} <span style={{ fontSize:16 }}>FCFA</span></div>
        <div style={{ display:'flex', justifyContent:'center', gap:24, marginTop:14 }}>
          {[{v:d.rides,l:'Courses'},{v:d.hours,l:'En ligne'},{v:d.bonus.toLocaleString(),l:'Bonus FCFA'}].map((s,i) => (
            <div key={i} style={{ textAlign:'center' }}><div style={{ fontSize:16, fontWeight:800 }}>{s.v}</div><div style={{ fontSize:10, opacity:.6 }}>{s.l}</div></div>
          ))}
        </div>
      </div>
      <button style={{ width:'100%', padding:'13px', borderRadius:14, background:GREEN, border:'none', color:'#fff', fontWeight:700, fontSize:14, cursor:'pointer', marginBottom:14, display:'flex', alignItems:'center', justifyContent:'center', gap:8 }}>
        💸 Retrait Orange Money / Wave
      </button>
      {period === 'today' && (
        <>
          <div style={{ fontSize:13, fontWeight:700, color:DARK, marginBottom:10 }}>Détail des courses</div>
          {d.history.map((h, i) => (
            <div key={i} style={{ background:'#fff', borderRadius:14, padding:'12px 14px', marginBottom:8, display:'flex', alignItems:'center', gap:12, boxShadow:'0 1px 4px rgba(0,0,0,.05)' }}>
              <div style={{ width:36, height:36, borderRadius:10, background:BG, display:'flex', alignItems:'center', justifyContent:'center', fontSize:11, fontWeight:700, color:ACCENT, flexShrink:0 }}>{h.time}</div>
              <div style={{ flex:1 }}>
                <div style={{ fontSize:12, fontWeight:600, color:DARK }}>{h.from} → {h.to}</div>
                <div style={{ fontSize:11, color:'#94a3b8' }}>{h.dist}</div>
              </div>
              <div style={{ fontSize:14, fontWeight:800, color:GREEN }}>{h.price} F</div>
            </div>
          ))}
        </>
      )}
    </div>
  )
}

/* ─── PROFIL CONDUCTEUR ─── */
function DriverProfileTab() {
  const docs = [
    { label:"Permis de conduire", expires:"15 Déc 2026", ok:true },
    { label:"Assurance",          expires:"01 Mar 2027", ok:true },
    { label:"Visite technique",   expires:"30 Nov 2026", ok:true },
    { label:"CNI",                expires:"N/A",          ok:true },
  ]
  const menu = [
    { icon:<FiStar size={18}/>, label:'Mes évaluations', val:'4.8 ★ sur 312 courses', c:'#fef3c7', ic:ORANGE },
    { icon:<FiFileText size={18}/>, label:'Documents', val:'Tous à jour ✓', c:'#dcfce7', ic:GREEN },
    { icon:<FiShield size={18}/>, label:'Assurance LiviGo', val:'Couverture accidents', c:'#dbeafe', ic:ACCENT },
    { icon:<FiTrendingUp size={18}/>, label:'LiviPro Premium', val:'Réduisez vos commissions', c:'#ede9fe', ic:'#7c3aed' },
    { icon:<FiPhone size={18}/>, label:'Support conducteur', val:'24/7 dédié', c:'#f3f4f6', ic:'#374151' },
  ]
  return (
    <div style={{ overflowY:'auto', height:'100%', paddingBottom:80 }}>
      <div style={{ background:`linear-gradient(135deg,${DARK},${ACCENT})`, padding:'28px 20px 24px', color:'#fff', textAlign:'center' }}>
        <div style={{ width:80, height:80, borderRadius:'50%', background:'rgba(255,255,255,.2)', display:'flex', alignItems:'center', justifyContent:'center', margin:'0 auto 12px', fontSize:32 }}>🏍️</div>
        <div style={{ fontSize:20, fontWeight:700 }}>Amadou Diallo</div>
        <div style={{ fontSize:12, opacity:.6, marginTop:3 }}>+221 77 111 22 33 · DK-2023-A</div>
        <div style={{ display:'flex', justifyContent:'center', gap:28, marginTop:16 }}>
          {[{v:'4.8',l:'Note ★'},{v:'312',l:'Courses'},{v:'LiviPro',l:'Statut'}].map((s,i) => <div key={i} style={{ textAlign:'center' }}><div style={{ fontSize:18, fontWeight:800 }}>{s.v}</div><div style={{ fontSize:10, opacity:.6 }}>{s.l}</div></div>)}
        </div>
      </div>
      <div style={{ padding:16 }}>
        <div style={{ marginBottom:16 }}>
          <div style={{ fontSize:13, fontWeight:700, color:DARK, marginBottom:8 }}>📋 Documents</div>
          {docs.map((d, i) => (
            <div key={i} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'10px 12px', background:'#fff', borderRadius:12, marginBottom:6, boxShadow:'0 1px 4px rgba(0,0,0,.04)' }}>
              <span style={{ fontSize:12, fontWeight:600, color:DARK }}>{d.label}</span>
              <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                <span style={{ fontSize:11, color:'#94a3b8' }}>Exp: {d.expires}</span>
                <span style={{ color:d.ok?GREEN:RED, fontSize:14 }}>{d.ok?'✓':'⚠'}</span>
              </div>
            </div>
          ))}
        </div>
        {menu.map((item,i) => (
          <button key={i} style={{ width:'100%', display:'flex', alignItems:'center', gap:12, padding:'12px', background:'#fff', borderRadius:12, border:'none', marginBottom:8, cursor:'pointer', textAlign:'left', boxShadow:'0 1px 4px rgba(0,0,0,.04)' }}>
            <div style={{ width:36, height:36, borderRadius:10, background:item.c, display:'flex', alignItems:'center', justifyContent:'center', color:item.ic }}>{item.icon}</div>
            <div style={{ flex:1 }}>
              <div style={{ fontSize:13, fontWeight:600, color:DARK }}>{item.label}</div>
              <div style={{ fontSize:11, color:'#94a3b8', marginTop:1 }}>{item.val}</div>
            </div>
            <FiChevronRight size={14} color="#cbd5e1" />
          </button>
        ))}
      </div>
    </div>
  )
}

/* ─── APP CONDUCTEUR ─── */
export default function DriverAppEnhanced() {
  const [tab, setTab]       = useState('home')
  const [online, setOnline] = useState(false)
  const [driverPos, setDriverPos] = useState(DAKAR)
  const [netOnline, setNetOnline] = useState(isOnline())
  const [drivingStats, setDrivingStats] = useState(null)
  const [fatigueAlert, setFatigueAlert] = useState(null)
  const [showFatigueModal, setShowFatigueModal] = useState(false)

  useEffect(() => {
    // GPS conducteur
    if (!navigator.geolocation) return
    const wid = navigator.geolocation.watchPosition(
      p => { const pos = [p.coords.latitude, p.coords.longitude]; setDriverPos(pos); if (online) updateDriverLocation('driver-demo', pos[0], pos[1], 'online') },
      () => {},
      { enableHighAccuracy:true, timeout:10000, maximumAge:3000 }
    )
    return () => navigator.geolocation.clearWatch(wid)
  }, [online])

  useEffect(() => onNetworkChange(setNetOnline), [])

  // Surveillance fatigue — vérification toutes les 60 secondes
  useEffect(() => {
    if (!online) return
    const iv = setInterval(() => {
      const stats = getDrivingStats()
      setDrivingStats(stats)
      const alert = checkFatigueAlert()
      if (alert) {
        setFatigueAlert(alert)
        setShowFatigueModal(true)
        if (navigator.vibrate) navigator.vibrate([500, 200, 500, 200, 500])
      }
    }, 60000)
    return () => clearInterval(iv)
  }, [online])

  const toggleOnline = useCallback(() => {
    setOnline(prev => {
      const next = !prev
      updateDriverLocation('driver-demo', driverPos[0], driverPos[1], next ? 'online' : 'offline')
      if (next) {
        startDrivingSession()
      } else {
        endSession()
        setDrivingStats(null)
        setFatigueAlert(null)
      }
      return next
    })
  }, [driverPos])

  const navItems = [
    { id:'home',     icon:<FiHome size={22}/>,       label:'Accueil' },
    { id:'earnings', icon:<FiDollarSign size={22}/>,  label:'Gains' },
    { id:'profile',  icon:<FiUser size={22}/>,        label:'Profil' },
  ]

  return (
    <div style={{ maxWidth:480, margin:'0 auto', height:'100dvh', background:BG, display:'flex', flexDirection:'column', overflow:'hidden' }}>
      {!netOnline && <div style={{ background:'#fee2e2', padding:'5px 16px', fontSize:11, fontWeight:600, color:RED, textAlign:'center', flexShrink:0 }}>⚠ Hors ligne</div>}
      <div style={{ flex:1, overflow:'hidden', position:'relative' }}>
        {tab === 'home'     && <HomeDriverTab driverPos={driverPos} online={online} onToggleOnline={toggleOnline} />}
        {tab === 'earnings' && <EarningsTab />}
        {tab === 'profile'  && <DriverProfileTab />}
      </div>
      {/* Barre fatigue quand en ligne */}
      {online && drivingStats && (
        <div onClick={() => setShowFatigueModal(true)} style={{ background: getFatigueLevel().color + '15', borderTop:`2px solid ${getFatigueLevel().color}`, padding:'5px 16px', display:'flex', alignItems:'center', gap:8, cursor:'pointer', flexShrink:0 }}>
          <div style={{ flex:1 }}>
            <div style={{ height:4, background:'rgba(0,0,0,.1)', borderRadius:2, overflow:'hidden' }}>
              <div style={{ height:'100%', width:`${Math.min(getFatigueLevel().pct, 100)}%`, background:getFatigueLevel().color, borderRadius:2, transition:'width .3s' }} />
            </div>
          </div>
          <span style={{ fontSize:10, fontWeight:700, color:getFatigueLevel().color, whiteSpace:'nowrap' }}>
            {getFatigueLevel().level === 'critical' ? '🛑' : getFatigueLevel().level === 'danger' ? '⚠️' : '⏱'} {drivingStats.display} en ligne
          </span>
        </div>
      )}

      <nav style={{ background:'#fff', borderTop:'1px solid #e2e8f0', display:'flex', padding:'4px 0 env(safe-area-inset-bottom,8px)', flexShrink:0 }}>
        {navItems.map(x => (
          <button key={x.id} onClick={() => setTab(x.id)} style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', gap:3, padding:'8px 0', border:'none', cursor:'pointer', background:'transparent', color:tab===x.id?ACCENT:'#94a3b8', transition:'color .2s' }}>
            {x.icon}
            <span style={{ fontSize:10, fontWeight:tab===x.id?700:500 }}>{x.label}</span>
          </button>
        ))}
      </nav>

      {/* Modal alerte fatigue */}
      {showFatigueModal && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.75)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:3000, padding:20 }}>
          <div style={{ background:'#fff', borderRadius:24, padding:28, width:'100%', maxWidth:320, textAlign:'center' }}>
            <div style={{ fontSize:48, marginBottom:12 }}>{fatigueAlert?.icon || '⚠️'}</div>
            <h3 style={{ fontSize:18, fontWeight:800, color: fatigueAlert?.color || '#f59e0b', margin:'0 0 8px' }}>
              Alerte Fatigue
            </h3>
            <p style={{ fontSize:13, color:'#64748b', lineHeight:1.6, marginBottom:16 }}>
              {fatigueAlert?.message || `Vous êtes en ligne depuis ${drivingStats?.display || '...'}. Surveillez votre état de fatigue.`}
            </p>
            {drivingStats && (
              <div style={{ background:'#f8fafc', borderRadius:12, padding:12, marginBottom:16 }}>
                <div style={{ fontSize:24, fontWeight:800, color: fatigueAlert?.color || '#f59e0b' }}>{drivingStats.display}</div>
                <div style={{ fontSize:11, color:'#94a3b8' }}>Temps de conduite actif</div>
                {getRestRecommendation(getDrivingStats()?.hours || 0) && (
                  <div style={{ marginTop:8, fontSize:12, fontWeight:600, color:'#ef4444' }}>
                    🛌 {getRestRecommendation(getDrivingStats()?.hours || 0)?.message}
                  </div>
                )}
              </div>
            )}
            <div style={{ display:'flex', gap:8 }}>
              <button
                onClick={() => { pauseSession(); toggleOnline(); setShowFatigueModal(false) }}
                style={{ flex:1, padding:'12px', borderRadius:12, background:'#ef4444', border:'none', color:'#fff', fontWeight:700, fontSize:13, cursor:'pointer' }}
              >
                🛑 Prendre une pause
              </button>
              <button
                onClick={() => setShowFatigueModal(false)}
                style={{ flex:1, padding:'12px', borderRadius:12, background:'#f1f5f9', border:'none', fontWeight:600, fontSize:13, cursor:'pointer', color:'#64748b' }}
              >
                Continuer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
