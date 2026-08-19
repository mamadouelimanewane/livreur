import { useEffect, useState } from 'react'
import { FiHome, FiMapPin, FiDollarSign, FiUser, FiCheckCircle, FiXCircle, FiToggleLeft, FiToggleRight, FiTruck, FiPhone, FiStar, FiFileText, FiAlertCircle, FiCamera, FiList, FiClock, FiTrendingUp, FiNavigation, FiMessageSquare } from 'react-icons/fi'
import { MdOutlineLocalTaxi } from 'react-icons/md'
import MapView from '../../components/MapView'
import { decodePolyline } from '../../services/api/locationService'
import { getAllRides, updateRide } from '../../services/api/ridesService'

import iconUrl from 'leaflet/dist/images/marker-icon.png'
import iconShadow from 'leaflet/dist/images/marker-shadow.png'
delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({ iconUrl, iconRetinaUrl: iconUrl, shadowUrl: iconShadow })

// Données mock améliorées
const MOCK_DATA = {
  homeContent: {
    brand: 'LiviGo Conducteur',
    statusLabel: 'Statut actuel',
    onlineLabel: 'En ligne',
    offlineLabel: 'Hors ligne',
    onlineDescription: 'Vous recevez des demandes',
    offlineDescription: 'Activez pour recevoir des courses',
    todayStats: [
      { value: '12', label: 'Courses', color: ACCENT },
      { value: '18 500', label: 'Gains FCFA', color: GREEN },
      { value: '4.8', label: 'Note', color: '#f59e0b' },
    ]
  },
  earnings: {
    weeklyTitle: 'Gains cette semaine',
    weeklyAmount: '45 750 FCFA',
    monthlyAmount: '185 000 FCFA',
    highlights: [
      { value: '32', label: 'Courses' },
      { value: '4.8', label: 'Note moy.' },
      { value: '28h', label: 'En ligne' },
    ],
    daily: [
      { day: 'Lun', amount: '8 200', rides: 5 },
      { day: 'Mar', amount: '6 500', rides: 4 },
      { day: 'Mer', amount: '9 100', rides: 6 },
      { day: 'Jeu', amount: '7 450', rides: 5 },
      { day: 'Ven', amount: '10 300', rides: 7 },
      { day: 'Sam', amount: '4 200', rides: 3 },
      { day: 'Dim', amount: '0', rides: 0 },
    ]
  },
  profile: {
    name: 'Oumar Sall',
    phone: '+221 77 123 45 67',
    initials: 'OS',
    badge: 'Chauffeur Pro',
    rating: 4.8,
    totalRides: 1247,
    memberSince: '2023',
    vehicle: [
      { label: 'Type', value: 'Moto Yamaha' },
      { label: 'Immatriculation', value: 'DK-2023-A' },
      { label: 'Couleur', value: 'Noir/Rouge' },
      { label: 'Année', value: '2022' },
    ],
    documents: [
      { label: 'Permis de conduire', status: 'valid', expiry: '2026' },
      { label: 'Assurance', status: 'valid', expiry: '2025' },
      { label: 'Carte grise', status: 'valid', expiry: '2026' },
    ]
  }
}

const HOTSPOTS = [
  { pos:[14.6951,-17.4437], radius:400, label:'Plateau',    color:RED   },
  { pos:[14.7167,-17.4677], radius:350, label:'Sacré-Cœur', color:ORANGE },
  { pos:[14.7478,-17.5277], radius:300, label:'Almadies',   color:GREEN  },
  { pos:[14.7025,-17.4560], radius:300, label:'Médina',     color:ORANGE },
  { pos:[14.7533,-17.4996], radius:250, label:'Yoff',       color:GREEN  },
]

// OSRM routing
async function getRoute(from, to) {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson`
    const res = await fetch(url)
    const data = await res.json()
    if (data.routes?.[0]) {
      const r = data.routes[0]
      return {
        coords: r.geometry.coordinates.map(c => [c[1], c[0]]),
        distance: (r.distance / 1000).toFixed(1),
        duration: Math.round(r.duration / 60),
      }
    }
  } catch {}
  return null
}

// Son d'alerte nouvelle course
function playAlertSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    const play = (freq, start, dur) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.connect(gain); gain.connect(ctx.destination)
      osc.frequency.value = freq
      osc.type = 'sine'
      gain.gain.setValueAtTime(0.4, ctx.currentTime + start)
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + start + dur)
      osc.start(ctx.currentTime + start)
      osc.stop(ctx.currentTime + start + dur)
    }
    play(880, 0, 0.15); play(1100, 0.18, 0.15); play(1320, 0.36, 0.2)
    if (navigator.vibrate) navigator.vibrate([200, 100, 200, 100, 400])
  } catch {}
}

/* ── CHAT ── */
function DriverChat({ rideId, passengerName, onClose }) {
  const [msgs, setMsgs] = useState([{ id:1, role:'passenger', text:"J'arrive dans 2 min", ts:new Date() }])
  const [input, setInput] = useState('')
  const bottomRef = useRef(null)
  const quick = getQuickMessages('driver')
  useEffect(() => bottomRef.current?.scrollIntoView({ behavior:'smooth' }), [msgs])
  const send = async (text) => {
    if (!text.trim()) return
    setMsgs(p => [...p, { id:Date.now(), role:'driver', text:text.trim(), ts:new Date() }])
    setInput('')
    await sendMessage({ rideId, senderId:'driver', senderRole:'driver', text:text.trim() })
  }
  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.7)', zIndex:3000, display:'flex', flexDirection:'column' }}>
      <div style={{ flex:1 }} onClick={onClose} />
      <div style={{ background:'#fff', borderRadius:'20px 20px 0 0', maxHeight:'65vh', display:'flex', flexDirection:'column' }}>
        <div style={{ padding:'14px 18px', borderBottom:'1px solid #f1f5f9', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
          <div><div style={{ fontWeight:700, fontSize:14 }}>💬 {passengerName}</div><div style={{ fontSize:11, color:'#64748b' }}>Numéro masqué</div></div>
          <button onClick={onClose} style={{ border:'none', background:'#f1f5f9', borderRadius:'50%', width:30, height:30, cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center' }}><FiX size={14}/></button>
        </div>
        <div style={{ flex:1, overflowY:'auto', padding:'10px 14px', display:'flex', flexDirection:'column', gap:6, minHeight:80, maxHeight:200 }}>
          {msgs.map(m => (
            <div key={m.id} style={{ alignSelf:m.role==='driver'?'flex-end':'flex-start', maxWidth:'80%' }}>
              <div style={{ background:m.role==='driver'?ACCENT:'#f1f5f9', color:m.role==='driver'?'#fff':DARK, borderRadius:m.role==='driver'?'16px 16px 4px 16px':'16px 16px 16px 4px', padding:'8px 12px', fontSize:12 }}>{m.text}</div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>
        <div style={{ padding:'5px 12px', display:'flex', gap:5, overflowX:'auto', borderTop:'1px solid #f1f5f9' }}>
          {quick.map((q,i) => <button key={i} onClick={() => send(q)} style={{ flexShrink:0, padding:'5px 10px', background:'#f1f5f9', border:'none', borderRadius:20, fontSize:11, cursor:'pointer', whiteSpace:'nowrap' }}>{q}</button>)}
        </div>
        <div style={{ padding:'8px 14px 18px', display:'flex', gap:7 }}>
          <input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key==='Enter'&&send(input)} placeholder="Message…" style={{ flex:1, border:'1.5px solid #e2e8f0', borderRadius:20, padding:'8px 14px', fontSize:12, outline:'none' }} />
          <button onClick={() => send(input)} style={{ width:40, height:40, background:ACCENT, border:'none', borderRadius:'50%', color:'#fff', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center' }}><FiNavigation size={16}/></button>
        </div>
      </div>
    </div>
  )
}

function HomeTab({ 
  onNavigate, 
  online, 
  setOnline, 
  incomingRequest, 
  setIncomingRequest, 
  activeRideId, 
  setActiveRideId, 
  activeRide, 
  setActiveRide 
}) {
  const data = MOCK_DATA.homeContent

  const handleAccept = async () => {
    if (!incomingRequest) return
    try {
      await updateRide(incomingRequest.id, { status: 'En cours', driver_id: 'DRV-001' })
      setActiveRideId(incomingRequest.id)
      setActiveRide(incomingRequest)
      setIncomingRequest(null)
      alert("✅ Course acceptée !")
    } catch (err) {
      alert("Erreur lors de l'acceptation: " + err.message)
    }
  }

  const handleReject = async () => {
    if (!incomingRequest) return
    try {
      await updateRide(incomingRequest.id, { status: 'Annulée' })
      setIncomingRequest(null)
      alert("❌ Course refusée.")
    } catch (err) {
      alert("Erreur lors du refus: " + err.message)
    }
  }

  const handleComplete = async () => {
    if (!activeRideId) return
    try {
      await updateRide(activeRideId, { status: 'Terminée' })
      setActiveRideId(null)
      setActiveRide(null)
      alert("✅ Course terminée !")
    } catch (err) {
      alert("Erreur lors de la finalisation: " + err.message)
    }
  }

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.7)', zIndex:3000, display:'flex', flexDirection:'column' }}>
      <div style={{ flex:1 }} onClick={onClose} />
      <div style={{ background:'#fff', borderRadius:'24px 24px 0 0', padding:24 }}>
        <div style={{ width:40, height:4, background:'#e2e8f0', borderRadius:4, margin:'0 auto 16px' }} />

        {step === 'form' && (<>
          <h3 style={{ fontSize:18, fontWeight:800, color:DARK, margin:'0 0 4px' }}>💸 Retrait</h3>
          <p style={{ fontSize:12, color:'#64748b', marginBottom:16 }}>Solde disponible: <b style={{ color:GREEN }}>{walletBalance.toLocaleString('fr-FR')} FCFA</b></p>

          {/* Montants rapides */}
          <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:6, marginBottom:14 }}>
            {quickAmounts.map(a => (
              <button key={a} onClick={() => setAmount(String(a))}
                style={{ padding:'8px 4px', borderRadius:10, border:`1.5px solid ${amount===String(a)?GREEN:'#e2e8f0'}`, background:amount===String(a)?'#f0fdf4':'#fff', fontSize:11, fontWeight:700, color:amount===String(a)?GREEN:DARK, cursor:'pointer' }}>
                {(a/1000).toFixed(0)}k
              </button>
            ))}
          </div>

          <input type="number" value={amount} onChange={e => setAmount(e.target.value)} placeholder="Montant en FCFA"
            style={{ width:'100%', padding:'12px 14px', borderRadius:12, border:'1.5px solid #e2e8f0', fontSize:14, marginBottom:12, outline:'none', boxSizing:'border-box' }} />

          {/* Opérateur */}
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, marginBottom:12 }}>
            {[{id:'orange',label:'Orange Money',emoji:'🟠'},{id:'wave',label:'Wave',emoji:'🔵'}].map(op => (
              <button key={op.id} onClick={() => setOperator(op.id)}
                style={{ padding:'12px 8px', borderRadius:12, border:`2px solid ${operator===op.id?op.id==='orange'?'#ea580c':'#2563eb':'#e2e8f0'}`, background:operator===op.id?op.id==='orange'?'#fff7ed':'#eff6ff':'#fff', cursor:'pointer', textAlign:'center' }}>
                <div style={{ fontSize:22 }}>{op.emoji}</div>
                <div style={{ fontSize:11, fontWeight:700, color:operator===op.id?op.id==='orange'?'#ea580c':'#2563eb':DARK, marginTop:3 }}>{op.label}</div>
              </button>
            ))}
          </div>

          <input type="tel" value={phone} onChange={e => setPhone(e.target.value.replace(/\D/g,''))} placeholder="Numéro de téléphone"
            style={{ width:'100%', padding:'12px 14px', borderRadius:12, border:'1.5px solid #e2e8f0', fontSize:14, marginBottom:4, outline:'none', boxSizing:'border-box' }} />
          {detectedOp && <div style={{ fontSize:11, color:GREEN, marginBottom:10 }}>✓ {detectedOp} détecté</div>}

          {error && <div style={{ background:'#fee2e2', color:RED, padding:'8px 12px', borderRadius:10, fontSize:12, marginBottom:12 }}>{error}</div>}

          <button onClick={handleSubmit} disabled={loading}
            style={{ width:'100%', padding:'14px', borderRadius:14, background:GREEN, border:'none', color:'#fff', fontWeight:700, fontSize:15, cursor:'pointer', opacity:loading?.7:1 }}>
            {loading ? '⏳ Traitement...' : `Retirer ${amount ? parseInt(amount).toLocaleString('fr-FR') : 0} FCFA`}
          </button>
          <button onClick={onClose} style={{ width:'100%', padding:'11px', borderRadius:14, background:'transparent', border:'none', color:'#94a3b8', fontSize:13, cursor:'pointer', marginTop:8 }}>Annuler</button>
        </>)}

        {step === 'success' && (
          <div style={{ textAlign:'center', padding:'8px 0' }}>
            <div style={{ width:64, height:64, background:'#f0fdf4', borderRadius:'50%', display:'flex', alignItems:'center', justifyContent:'center', margin:'0 auto 14px' }}>
              <FiCheck size={28} color={GREEN} />
            </div>
            <h3 style={{ fontSize:18, fontWeight:800, color:GREEN, margin:'0 0 8px' }}>Demande envoyée !</h3>
            <p style={{ fontSize:13, color:'#64748b', marginBottom:20 }}>
              Votre retrait de <b>{parseInt(amount).toLocaleString('fr-FR')} FCFA</b> vers {operator === 'orange' ? '🟠 Orange Money' : '🔵 Wave'} est en cours.<br/>
              Vous recevrez un SMS de confirmation.
            </p>
            <button onClick={onClose} style={{ width:'100%', padding:'13px', borderRadius:14, background:GREEN, border:'none', color:'#fff', fontWeight:700, fontSize:14, cursor:'pointer' }}>Fermer</button>
          </div>
        )}
      </div>
    </div>
  )
}

/* ── ÉCRAN POST-COURSE CONDUCTEUR ── */
function DriverPostRide({ ride, onClose }) {
  const [stars, setStars]   = useState(0)
  const [incident, setIncident] = useState(null)
  const [done, setDone]     = useState(false)
  const incidents = ['Comportement', 'No-show', 'Mauvaise adresse', 'Impoli']

  const handleSubmit = () => setDone(true)

  if (done) return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.75)', display:'flex', alignItems:'flex-end', zIndex:3000 }}>
      <div style={{ background:'#fff', borderRadius:'24px 24px 0 0', padding:28, width:'100%', textAlign:'center' }}>
        <div style={{ fontSize:44 }}>🎉</div>
        <h3 style={{ fontSize:17, fontWeight:800, color:GREEN, margin:'8px 0 6px' }}>Course terminée !</h3>
        <div style={{ background:BG, borderRadius:14, padding:12, marginBottom:16 }}>
          <div style={{ fontSize:22, fontWeight:900, color:GREEN }}>{ride?.price?.toLocaleString('fr-FR') || '2 800'} FCFA</div>
          <div style={{ fontSize:11, color:'#94a3b8' }}>Ajouté à votre portefeuille</div>
        </div>
        <button onClick={onClose} style={{ width:'100%', padding:'13px', borderRadius:14, background:ACCENT, border:'none', color:'#fff', fontWeight:700, fontSize:14, cursor:'pointer' }}>Continuer</button>
      </div>
    </div>
  )

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.75)', display:'flex', alignItems:'flex-end', zIndex:3000 }}>
      <div style={{ background:'#fff', borderRadius:'24px 24px 0 0', padding:22, width:'100%' }}>
        <div style={{ width:40, height:4, background:'#e2e8f0', borderRadius:4, margin:'0 auto 14px' }} />
        <h3 style={{ fontSize:16, fontWeight:800, color:DARK, margin:'0 0 4px', textAlign:'center' }}>Notez votre passager</h3>
        <p style={{ fontSize:12, color:'#64748b', textAlign:'center', marginBottom:14 }}>Comment s'est passé le trajet avec {ride?.passengerName || 'votre passager'} ?</p>

        {/* Étoiles */}
        <div style={{ display:'flex', justifyContent:'center', gap:10, marginBottom:14 }}>
          {[1,2,3,4,5].map(s => (
            <button key={s} onClick={() => setStars(s)}
              style={{ fontSize:34, background:'transparent', border:'none', cursor:'pointer', filter:stars>=s?'none':'grayscale(1)', transform:stars>=s?'scale(1.15)':'scale(1)', transition:'all .15s' }}>
              ⭐
            </button>
          ))}
        </div>

        {/* Signalement */}
        <div style={{ marginBottom:14 }}>
          <div style={{ fontSize:12, fontWeight:600, color:'#64748b', marginBottom:7 }}>Signaler un problème (optionnel)</div>
          <div style={{ display:'flex', gap:6, flexWrap:'wrap' }}>
            {incidents.map(inc => (
              <button key={inc} onClick={() => setIncident(incident===inc?null:inc)}
                style={{ padding:'5px 12px', borderRadius:20, border:`1.5px solid ${incident===inc?RED:'#e2e8f0'}`, background:incident===inc?'#fee2e2':'#fff', fontSize:11, fontWeight:600, color:incident===inc?RED:'#374151', cursor:'pointer' }}>
                {inc}
              </button>
            ))}
          </div>
        </div>

        {/* Gain */}
        <div style={{ background:'#f0fdf4', borderRadius:14, padding:'10px 14px', marginBottom:14, display:'flex', justifyContent:'space-between', alignItems:'center' }}>
          <span style={{ fontSize:13, fontWeight:600, color:DARK }}>💰 Gain de la course</span>
          <span style={{ fontSize:16, fontWeight:800, color:GREEN }}>{ride?.price?.toLocaleString('fr-FR') || '2 800'} FCFA</span>
        </div>

        <button onClick={handleSubmit} disabled={stars === 0}
          style={{ width:'100%', padding:'13px', borderRadius:14, background:stars>0?GREEN:'#94a3b8', border:'none', color:'#fff', fontWeight:700, fontSize:14, cursor:stars>0?'pointer':'not-allowed' }}>
          {stars === 0 ? 'Donnez une note pour continuer' : 'Valider →'}
        </button>
      </div>
    </div>
  )
}

/* ── ONGLET ACCUEIL ── */
function HomeDriverTab({ driverPos, online, onToggleOnline, walletBalance }) {
  const [incomingRide, setIncomingRide] = useState(null)
  const [activeRide, setActiveRide]     = useState(null)
  const [showChat, setShowChat]         = useState(false)
  const [showPostRide, setShowPostRide] = useState(false)
  const [rideStep, setRideStep]         = useState(0)
  const [accepting, setAccepting]       = useState(false)
  const [rideTimer, setRideTimer]       = useState(20)
  const [route, setRoute]               = useState(null)
  const [scheduledPause, setScheduledPause] = useState(null)
  const [showPauseModal, setShowPauseModal] = useState(false)
  const [pauseMinutes, setPauseMinutes] = useState(15)
  const timerRef = useRef(null)
  const countdownRef = useRef(null)

  const todayGoal = 15000
  const todayEarnings = 10500
  const goalPct = Math.min((todayEarnings / todayGoal) * 100, 100)

  // Simulation course + timer
  useEffect(() => {
    if (!online) { setIncomingRide(null); return }
    timerRef.current = setTimeout(() => {
      const ride = {
        id: 'ride-' + Date.now(),
        pickup: 'Marché Sandaga, Plateau',
        destination: 'Almadies, Villa 42',
        price: 2800, distance: '8.2 km', duration: '22 min',
        passengerName: 'Aïcha D.', passengerRating: 4.9,
        service: 'taxi',
        pickupPos:  [14.6947, -17.4392],
        destPos:    [14.7478, -17.5277],
        pickupDist: '0.8 km',
      }
      setIncomingRide(ride)
      setRideTimer(20)
      playAlertSound()
    }, 4000)
    return () => clearTimeout(timerRef.current)
  }, [online])

  // Compte à rebours 20s
  useEffect(() => {
    if (!incomingRide) { clearInterval(countdownRef.current); return }
    countdownRef.current = setInterval(() => {
      setRideTimer(t => {
        if (t <= 1) { clearInterval(countdownRef.current); setIncomingRide(null); return 20 }
        return t - 1
      })
    }, 1000)
    return () => clearInterval(countdownRef.current)
  }, [incomingRide])

  // Calculer itinéraire réel OSRM
  useEffect(() => {
    if (!activeRide) { setRoute(null); return }
    const target = rideStep === 0 ? activeRide.pickupPos : activeRide.destPos
    getRoute(driverPos, target).then(r => setRoute(r))
  }, [activeRide, rideStep, driverPos])

  // Pause programmée
  useEffect(() => {
    if (!scheduledPause) return
    const diff = scheduledPause - Date.now()
    if (diff <= 0) { setScheduledPause(null); return }
    const t = setTimeout(() => { setScheduledPause(null) }, diff)
    return () => clearTimeout(t)
  }, [scheduledPause])

  const handleAccept = async () => {
    if (!incomingRide) return
    setAccepting(true)
    clearInterval(countdownRef.current)
    await acceptRide(incomingRide.id, 'driver-demo')
    setActiveRide(incomingRide)
    setIncomingRide(null)
    setRideStep(0)
    setAccepting(false)
  }

  const handleDecline = () => { clearInterval(countdownRef.current); setIncomingRide(null) }

  const advanceStep = () => {
    if (rideStep < 2) { setRideStep(r => r + 1) }
    else {
      setShowPostRide(true)
    }
  }

  const stepLabels  = ['🚗 En route vers le client', '🧑 Client à bord — en route', '🏁 Destination atteinte']
  const stepActions = ['✓ Arrivé au départ', '✓ Client déposé', '✓ Terminer la course']
  const stepColors  = [ACCENT, ORANGE, GREEN]

  const pauseRemaining = scheduledPause ? Math.ceil((scheduledPause - Date.now()) / 60000) : 0

  return (
    <div style={{ height:'100%', display:'flex', flexDirection:'column', position:'relative' }}>

      {/* Carte */}
      <div style={{ flex:1, position:'relative' }}>
        <MapContainer center={driverPos} zoom={14} style={{ height:'100%', width:'100%' }} zoomControl={false} attributionControl={false}>
          <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} />
          <RecenterMap pos={driverPos} />
          <Marker position={driverPos} icon={driverIcon}><Popup>📍 Vous</Popup></Marker>
          {activeRide && <>
            {rideStep === 0 && <Marker position={activeRide.pickupPos} icon={pickupIcon}><Popup>🟢 {activeRide.pickup}</Popup></Marker>}
            <Marker position={activeRide.destPos} icon={destIcon}><Popup>🔴 {activeRide.destination}</Popup></Marker>
            {route?.coords && <Polyline positions={route.coords} color={stepColors[rideStep]} weight={5} opacity={0.85} />}
          </>}
          {!activeRide && online && HOTSPOTS.map((h, i) => (
            <Circle key={i} center={h.pos} radius={h.radius}
              pathOptions={{ color:h.color, fillColor:h.color, fillOpacity:0.12, weight:1.5 }}>
              <Popup><b>{h.label}</b> — Forte demande</Popup>
            </Circle>
          ))}
        </MapContainer>

        {/* Header */}
        <div style={{ position:'absolute', top:0, left:0, right:0, zIndex:900, padding:'12px 16px', background:'linear-gradient(to bottom,rgba(0,0,0,.55),transparent)', pointerEvents:'none' }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
            <div style={{ color:'#fff' }}>
              <div style={{ fontSize:10, opacity:.8 }}>LiviGo Conducteur</div>
              <div style={{ fontSize:14, fontWeight:700 }}>Amadou Diallo</div>
            </div>
            <div style={{ display:'flex', gap:6, pointerEvents:'all' }}>
              {scheduledPause && (
                <div style={{ background:'rgba(245,158,11,.9)', borderRadius:20, padding:'5px 10px', fontSize:11, fontWeight:700, color:'#fff' }}>
                  ☕ Pause dans {pauseRemaining}min
                </div>
              )}
              <div
                onClick={onToggleOnline}
                style={{ background: online ? `rgba(34,197,94,.95)` : 'rgba(255,255,255,.95)', borderRadius:20, padding:'6px 12px', display:'flex', alignItems:'center', gap:6, fontSize:12, fontWeight:700, color: online ? '#fff' : '#94a3b8', cursor:'pointer' }}>
                {online ? <FiToggleRight size={18}/> : <FiToggleLeft size={18}/>}
                {online ? 'En ligne' : 'Hors ligne'}
              </div>
            </div>
          </div>
        </div>

        {/* Boutons flottants */}
        <div style={{ position:'absolute', right:14, bottom:90, zIndex:900, display:'flex', flexDirection:'column', gap:8 }}>
          <button onClick={() => setShowPauseModal(true)}
            style={{ width:40, height:40, background:'#fff', border:'none', borderRadius:'50%', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', boxShadow:'0 2px 8px rgba(0,0,0,.2)' }}>
            <FiMoon size={17} color={ORANGE} />
          </button>
        </div>

      {/* Stats du jour */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
        {data.todayStats.map((stat, i) => (
          <StatCard key={i} value={stat.value} label={stat.label} color={stat.color} />
        ))}
      </div>

      {/* Nouvelle demande */}
      {incomingRequest && online && !activeRideId && (
        <div style={{
          background: '#fff', borderRadius: 18,
          boxShadow: '0 4px 20px rgba(0,0,0,0.08)', marginBottom: 20,
          border: `2px solid ${ACCENT}30`,
        }}>
          <div style={{
            background: `linear-gradient(135deg, ${ACCENT}, #dc2626)`,
            padding: '14px 18px', color: '#fff',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <MdOutlineLocalTaxi size={18} />
              <span style={{ fontSize: 14, fontWeight: 700 }}>Nouvelle course</span>
            </div>
            <span style={{
              background: 'rgba(255,255,255,0.2)', padding: '3px 10px',
              borderRadius: 10, fontSize: 12, fontWeight: 700,
            }}>{incomingRequest.amount}</span>
          </div>
          
          <div style={{ padding: '16px 18px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <FiUser size={14} color={ACCENT} />
              <span style={{ fontSize: 13, fontWeight: 600 }}>{incomingRequest.client}</span>
              <span style={{ fontSize: 12, color: '#f59e0b' }}>★ 4.9</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <div style={{ width: 8, height: 8, borderRadius: '50%', background: GREEN }} />
              <span style={{ fontSize: 12, color: '#64748b' }}>{incomingRequest.from}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <div style={{ width: 8, height: 8, borderRadius: '50%', background: ACCENT }} />
              <span style={{ fontSize: 12, color: '#64748b' }}>{incomingRequest.to}</span>
            </div>
            <div style={{ display: 'flex', gap: 10, fontSize: 11, color: '#94a3b8', marginBottom: 12 }}>
              <span>8.5 km</span>
              <span>•</span>
              <span>25 min</span>
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button 
                onClick={handleAccept}
                style={{
                  flex: 1, padding: '12px', borderRadius: 12,
                  background: GREEN, color: '#fff', border: 'none',
                  fontSize: 14, fontWeight: 700, cursor: 'pointer',
                }}>Accepter</button>
              <button 
                onClick={handleReject}
                style={{
                  flex: 1, padding: '12px', borderRadius: 12,
                  background: '#fee2e2', color: ACCENT, border: 'none',
                  fontSize: 14, fontWeight: 700, cursor: 'pointer',
                }}>Refuser</button>
            </div>
          </div>
        </div>
      )}

      {/* Course en cours */}
      {activeRide && (
        <div style={{
          background: '#fff', borderRadius: 18, padding: '20px',
          marginBottom: 20, boxShadow: '0 4px 15px rgba(0,0,0,0.08)',
          border: `1px solid ${GREEN}40`,
        }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: GREEN, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: GREEN, animation: 'pulse 1.5s infinite' }} />
            COURSE EN COURS
          </div>
          <div style={{ fontSize: 14, fontWeight: 700, color: DARK, marginBottom: 8 }}>
            Client: {activeRide.client}
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginBottom: 16 }}>
            <strong>Départ:</strong> {activeRide.from} <br />
            <strong>Destination:</strong> {activeRide.to} <br />
            <strong>Montant:</strong> {activeRide.amount}
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button 
              onClick={() => alert("LiviPro : Photo du colis enregistrée !")}
              style={{
                background: '#f8fafc', border: `1px dashed ${ACCENT}`, borderRadius: 12,
                flex: 1, padding: '12px 8px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                fontSize: 12, color: '#475569', fontWeight: 600, cursor: 'pointer'
              }}
            >
              <FiCamera size={16} /> Photo Colis
            </button>
            <button 
              onClick={handleComplete}
              style={{
                background: GREEN, color: '#fff', border: 'none', borderRadius: 12,
                flex: 1, padding: '12px 8px', fontSize: 12, fontWeight: 700, cursor: 'pointer',
                boxShadow: `0 4px 12px ${GREEN}40`
              }}
            >
              Terminer
            </button>
          </div>
        </div>
      )}

      {/* Bouton Historique */}
      <button 
        onClick={() => onNavigate('history')}
        style={{
          width: '100%', padding: '14px', borderRadius: 12,
          background: '#fff', border: '1px solid #e2e8f0',
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
          fontSize: 14, fontWeight: 600, color: '#475569', cursor: 'pointer',
          marginBottom: 16,
        }}
      >
        <FiList size={18} />
        Voir l'historique complet
      </button>
    </div>
  )
}

function EarningsTab() {
  const data = MOCK_DATA.earnings
  const [showWithdrawModal, setShowWithdrawModal] = useState(false)

  return (
    <div style={{ padding: '0 16px 24px' }}>
      <div style={{
        background: `linear-gradient(135deg, ${DARK} 0%, #2d1f5e 100%)`,
        borderRadius: 20, padding: '24px 20px', color: '#fff',
        marginBottom: 20, textAlign: 'center',
      }}>
        <div style={{ fontSize: 12, opacity: 0.6 }}>{data.weeklyTitle}</div>
        <div style={{ fontSize: 32, fontWeight: 800, marginTop: 4 }}>{data.weeklyAmount}</div>
        <div style={{ fontSize: 11, opacity: 0.5, marginTop: 4 }}>Ce mois: {data.monthlyAmount}</div>
      </div>

      <div style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
        {data.highlights.map((item, i) => (
          <div key={i} style={{ flex: 1, background: '#fff', borderRadius: 12, padding: '14px 8px', textAlign: 'center' }}>
            <div style={{ fontSize: 18, fontWeight: 700, color: DARK }}>{item.value}</div>
            <div style={{ fontSize: 10, color: '#94a3b8' }}>{item.label}</div>
          </div>
        ))}
      </div>

      <button 
        onClick={() => setShowWithdrawModal(true)}
        style={{
          width: '100%', padding: '16px', borderRadius: 14, marginBottom: 20,
          background: `linear-gradient(135deg, ${ACCENT}, #dc2626)`,
          color: '#fff', border: 'none', fontSize: 15, fontWeight: 700,
          cursor: 'pointer', boxShadow: `0 4px 16px ${ACCENT}40`,
        }}
      >
        Retirer mes gains
      </button>

      {showWithdrawModal && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center',
          zIndex: 1000, padding: 20,
        }}>
          <div style={{ background: '#fff', borderRadius: 20, padding: 24, width: '100%', maxWidth: 320 }}>
            <h3 style={{ margin: '0 0 16px', fontSize: 18 }}>Retrait d'espèces</h3>
            <p style={{ color: '#64748b', fontSize: 14, marginBottom: 16 }}>
              Montant disponible: <strong>{data.weeklyAmount}</strong>
            </p>
            <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
              {['1000', '5000', '10000', 'Tout'].map(amount => (
                <button key={amount} style={{
                  flex: 1, padding: '10px 8px', borderRadius: 8,
                  border: '1px solid #e2e8f0', background: '#f8fafc',
                  fontSize: 12, fontWeight: 600, cursor: 'pointer',
                }}>{amount}</button>
              ))}
            </div>
            <button 
              onClick={() => {
                alert('Demande de retrait envoyée! Vous recevrez un SMS de confirmation.')
                setShowWithdrawModal(false)
              }}
              style={{
                width: '100%', padding: '14px', borderRadius: 12,
                background: ACCENT, color: '#fff', border: 'none',
                fontSize: 15, fontWeight: 700, cursor: 'pointer',
              }}
            >
              Confirmer le retrait
            </button>
            <button 
              onClick={() => setShowWithdrawModal(false)}
              style={{
                width: '100%', padding: '14px', borderRadius: 12,
                background: 'transparent', color: '#64748b', border: 'none',
                fontSize: 14, marginTop: 8, cursor: 'pointer',
              }}
            >
              Annuler
            </button>
          </div>
        </div>
      )}

      <div style={{ fontSize: 14, fontWeight: 700, color: '#1e293b', marginBottom: 12 }}>
        Détail par jour
      </div>
      {data.daily.map(day => (
        <div key={day.day} style={{
          background: '#fff', borderRadius: 12, padding: '14px 16px',
          marginBottom: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 600 }}>{day.day}</div>
            <div style={{ fontSize: 11, color: '#94a3b8' }}>{day.rides} courses</div>
          </div>
          <div style={{ fontSize: 14, fontWeight: 700, color: day.amount === '0' ? '#cbd5e1' : GREEN }}>
            {day.amount} FCFA
          </div>
        </div>
      ))}
    </div>
  )
}

function HistoryTab() {
  const [rides, setRides] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function fetchHistory() {
      try {
        setLoading(true)
        const data = await getAllRides()
        // Filtrer les courses assignées au chauffeur DRV-001 (Oumar Sall)
        const driverRides = data.filter(r => r.driver_id === 'DRV-001' || r.driver === 'Oumar Sall')
        setRides(driverRides)
      } catch (err) {
        console.error("Error fetching driver history:", err)
      } finally {
        setLoading(false)
      }
    }
    fetchHistory()
  }, [])

  return (
    <div style={{ padding: '0 16px 24px' }}>
      <div style={{ fontSize: 16, fontWeight: 700, color: '#1e293b', marginBottom: 16 }}>
        Historique des courses
      </div>
      
      {loading ? (
        <div style={{ textAlign: 'center', padding: 30, color: '#94a3b8', fontSize: 13 }}>Chargement de l'historique...</div>
      ) : rides.length === 0 ? (
        <div style={{ textAlign: 'center', padding: 30, color: '#94a3b8', fontSize: 13 }}>Aucune course dans l'historique.</div>
      ) : rides.map((ride, i) => (
        <div key={ride.id || i} style={{
          background: '#fff', borderRadius: 14, padding: '16px',
          marginBottom: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.05)',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: ACCENT }}>{ride.id}</span>
            <span style={{ fontSize: 11, color: '#94a3b8' }}>{ride.date}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
            <FiMapPin size={12} color={GREEN} />
            <span style={{ fontSize: 12, color: '#334155' }}>{ride.from}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
            <FiNavigation size={12} color={ACCENT} />
            <span style={{ fontSize: 12, color: '#334155' }}>{ride.to}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #f1f5f9', paddingTop: 8 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <span style={{ fontSize: 11, color: '#94a3b8' }}>{ride.time || "En cours"}</span>
              <span style={{
                fontSize: 10, padding: '2px 8px', borderRadius: 10,
                background: ride.status === 'Terminée' ? '#dcfce7' : '#fee2e2',
                color: ride.status === 'Terminée' ? '#15803d' : '#dc2626',
              }}>{ride.status}</span>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 14, fontWeight: 700 }}>{ride.amount}</div>
              <div style={{ fontSize: 10, color: '#94a3b8' }}>Espèces</div>
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

function ProfileTab() {
  const data = MOCK_DATA.profile

  return (
    <div style={{ padding: '0 16px 24px' }}>
      <div style={{
        background: `linear-gradient(135deg, ${DARK}, #2d1f5e)`,
        borderRadius: 20, padding: '24px 20px', color: '#fff',
        textAlign: 'center', marginBottom: 20,
      }}>
        <div style={{
          width: 70, height: 70, borderRadius: '50%',
          background: `linear-gradient(135deg, ${ACCENT}, #dc2626)`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          margin: '0 auto 12px', fontSize: 24, fontWeight: 800,
        }}>{data.initials}</div>
        <div style={{ fontSize: 18, fontWeight: 700 }}>{data.name}</div>
        <div style={{ fontSize: 12, opacity: 0.6, marginTop: 4 }}>{data.phone}</div>
        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: 4,
          background: 'rgba(34,197,94,0.2)', padding: '4px 12px',
          borderRadius: 12, marginTop: 8, fontSize: 12, fontWeight: 600,
        }}>
          <FiCheckCircle size={12} color={GREEN} />
          {data.badge}
        </div>
      </div>

      <div style={{ background: '#fff', borderRadius: 16, padding: '15px', marginBottom: 16 }}>
        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12 }}>Ma Position en direct</div>
        <MapView 
          height="120px" 
          zoom={14} 
          markers={[{ position: [14.6928, -17.4467], label: "Votre véhicule" }]} 
        />
      </div>

      <div style={{ background: '#fff', borderRadius: 16, padding: '18px', marginBottom: 16 }}>
        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
          <FiTruck size={16} color={ACCENT} />
          Mon véhicule
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          {data.vehicle.map(item => (
            <div key={item.label}>
              <div style={{ fontSize: 10, color: '#94a3b8' }}>{item.label}</div>
              <div style={{ fontSize: 13, fontWeight: 600 }}>{item.value}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Objectif journalier */}
      {online && !activeRide && (
        <div style={{ background:'#fff', padding:'10px 16px 6px', borderTop:'1px solid #f1f5f9' }}>
          <div style={{ display:'flex', justifyContent:'space-between', fontSize:11, marginBottom:4 }}>
            <span style={{ fontWeight:600, color:DARK }}>🎯 Objectif journalier</span>
            <span style={{ color: goalPct >= 100 ? GREEN : '#64748b', fontWeight:700 }}>{todayEarnings.toLocaleString('fr-FR')} / {todayGoal.toLocaleString('fr-FR')} FCFA</span>
          </div>
          <div style={{ height:5, background:'#f1f5f9', borderRadius:3, overflow:'hidden' }}>
            <div style={{ height:'100%', width:`${goalPct}%`, background: goalPct >= 100 ? GREEN : ACCENT, borderRadius:3, transition:'width .5s' }} />
          </div>
          {goalPct >= 100 && <div style={{ fontSize:11, color:GREEN, fontWeight:700, marginTop:4 }}>🏆 Objectif atteint ! Bravo !</div>}
        </div>
      )}

      {/* Route info */}
      {activeRide && route && (
        <div style={{ background:'#fff', padding:'8px 16px', borderTop:'1px solid #f1f5f9', display:'flex', gap:16, alignItems:'center' }}>
          <div style={{ textAlign:'center' }}>
            <div style={{ fontSize:15, fontWeight:800, color:ACCENT }}>{route.distance} km</div>
            <div style={{ fontSize:9, color:'#94a3b8' }}>Distance</div>
          </div>
          <div style={{ textAlign:'center' }}>
            <div style={{ fontSize:15, fontWeight:800, color:ORANGE }}>{route.duration} min</div>
            <div style={{ fontSize:9, color:'#94a3b8' }}>ETA</div>
          </div>
          <div style={{ flex:1 }}>
            <div style={{ fontSize:11, fontWeight:600, color:stepColors[rideStep] }}>{stepLabels[rideStep]}</div>
            <div style={{ fontSize:12, fontWeight:700, color:DARK, marginTop:1 }}>
              {rideStep === 0 ? activeRide.pickup : activeRide.destination}
            </div>
          </div>
        </div>
      )}

      {/* Course active — boutons */}
      {activeRide && (
        <div style={{ background:'#fff', padding:'10px 16px 14px', boxShadow:'0 -4px 20px rgba(0,0,0,.08)' }}>
          <div style={{ display:'flex', gap:8 }}>
            <button onClick={() => setShowChat(true)} style={{ width:44, height:44, background:BG, border:'none', borderRadius:12, cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center' }}><FiMessageSquare size={18} color={ACCENT}/></button>
            <button onClick={() => window.open('tel:+221770000000')} style={{ width:44, height:44, background:BG, border:'none', borderRadius:12, cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center' }}><FiPhone size={18} color={GREEN}/></button>
            <button onClick={advanceStep} style={{ flex:1, padding:'12px', background:rideStep===2?GREEN:ACCENT, border:'none', borderRadius:12, color:'#fff', fontWeight:700, fontSize:13, cursor:'pointer' }}>
              {stepActions[rideStep]}
            </button>
          </div>
        </div>
      )}

      {/* En attente */}
      {!activeRide && (
        <div style={{ background:'#fff', padding:'10px 16px 14px', borderTop:'1px solid #f1f5f9' }}>
          <div style={{ textAlign:'center' }}>
            {online
              ? <p style={{ fontSize:12, color:'#64748b', margin:0 }}>🔍 Recherche de courses… <span style={{ color:RED }}>●</span> Rouge = zone forte demande</p>
              : <p style={{ fontSize:12, color:'#94a3b8', margin:0 }}>Activez le mode en ligne pour recevoir des courses</p>
            }
          </div>
        </div>
      )}

      {/* Modal nouvelle course */}
      {incomingRide && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.7)', display:'flex', alignItems:'flex-end', zIndex:2000 }}>
          <div style={{ background:'#fff', borderRadius:'24px 24px 0 0', padding:22, width:'100%' }}>

            {/* Timer */}
            <div style={{ marginBottom:14 }}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:6 }}>
                <div style={{ fontWeight:800, fontSize:17, color:DARK }}>🔔 Nouvelle course !</div>
                <div style={{ width:40, height:40, borderRadius:'50%', border:`3px solid ${rideTimer > 10 ? GREEN : RED}`, display:'flex', alignItems:'center', justifyContent:'center', fontSize:16, fontWeight:800, color:rideTimer > 10 ? GREEN : RED }}>
                  {rideTimer}
                </div>
              </div>
              <div style={{ height:4, background:'#f1f5f9', borderRadius:2, overflow:'hidden' }}>
                <div style={{ height:'100%', width:`${(rideTimer/20)*100}%`, background:rideTimer > 10 ? GREEN : RED, borderRadius:2, transition:'width 1s linear' }} />
              </div>
            </div>

            {/* Détails course */}
            <div style={{ background:BG, borderRadius:14, padding:12, marginBottom:12 }}>
              <div style={{ display:'flex', justifyContent:'space-between', marginBottom:8 }}>
                <div>
                  <div style={{ fontSize:20, fontWeight:900, color:GREEN }}>{incomingRide.price.toLocaleString('fr-FR')} FCFA</div>
                  <div style={{ fontSize:11, color:'#94a3b8' }}>{incomingRide.distance} · {incomingRide.duration}</div>
                </div>
                <div style={{ textAlign:'right' }}>
                  <div style={{ fontSize:11, fontWeight:700, color:ORANGE }}>📍 {incomingRide.pickupDist} de vous</div>
                  <div style={{ fontSize:11, color:'#94a3b8' }}>Pickup distance</div>
                </div>
              </div>
              <div style={{ display:'flex', gap:7, alignItems:'center', marginBottom:4 }}>
                <div style={{ width:8, height:8, borderRadius:'50%', background:GREEN }} />
                <span style={{ fontSize:12 }}>{incomingRide.pickup}</span>
              </div>
              <div style={{ marginLeft:3, borderLeft:'1px dashed #e2e8f0', height:8 }} />
              <div style={{ display:'flex', gap:7, alignItems:'center' }}>
                <div style={{ width:8, height:8, borderRadius:'50%', background:RED }} />
                <span style={{ fontSize:12 }}>{incomingRide.destination}</span>
              </div>
            </div>

            {/* Passager */}
            <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:14 }}>
              <div style={{ width:40, height:40, borderRadius:'50%', background:'#dbeafe', display:'flex', alignItems:'center', justifyContent:'center', fontWeight:700, color:ACCENT }}>AD</div>
              <div>
                <div style={{ fontWeight:600, fontSize:13 }}>{incomingRide.passengerName}</div>
                <div style={{ fontSize:11, color:'#64748b' }}>⭐ {incomingRide.passengerRating} · Client vérifié</div>
              </div>
            </div>

            <div style={{ display:'flex', gap:10 }}>
              <button onClick={handleDecline} style={{ flex:1, padding:'13px', borderRadius:14, background:'#f1f5f9', border:'none', color:'#64748b', fontWeight:700, cursor:'pointer' }}>
                <FiX size={15}/> Refuser
              </button>
              <button onClick={handleAccept} disabled={accepting} style={{ flex:2, padding:'13px', borderRadius:14, background:GREEN, border:'none', color:'#fff', fontWeight:700, cursor:'pointer', opacity:accepting?.7:1 }}>
                {accepting ? '…' : <><FiCheck size={15}/> Accepter</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal pause programmée */}
      {showPauseModal && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.7)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:3000, padding:20 }}>
          <div style={{ background:'#fff', borderRadius:24, padding:24, width:'100%', maxWidth:320 }}>
            <h3 style={{ fontSize:17, fontWeight:800, color:DARK, margin:'0 0 6px' }}>☕ Pause programmée</h3>
            <p style={{ fontSize:12, color:'#64748b', marginBottom:16 }}>Les clients verront que vous revenez bientôt</p>
            <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:6, marginBottom:16 }}>
              {[10,15,20,30].map(m => (
                <button key={m} onClick={() => setPauseMinutes(m)}
                  style={{ padding:'8px 4px', borderRadius:10, border:`1.5px solid ${pauseMinutes===m?ORANGE:'#e2e8f0'}`, background:pauseMinutes===m?'#fff7ed':'#fff', fontSize:12, fontWeight:700, color:pauseMinutes===m?ORANGE:DARK, cursor:'pointer' }}>
                  {m}min
                </button>
              ))}
            </div>
            <button onClick={() => { setScheduledPause(Date.now() + pauseMinutes*60000); setShowPauseModal(false) }}
              style={{ width:'100%', padding:'13px', borderRadius:14, background:ORANGE, border:'none', color:'#fff', fontWeight:700, fontSize:14, cursor:'pointer', marginBottom:8 }}>
              Programmer {pauseMinutes} min de pause
            </button>
            <button onClick={() => setShowPauseModal(false)} style={{ width:'100%', padding:'10px', borderRadius:14, background:'transparent', border:'none', color:'#94a3b8', cursor:'pointer' }}>Annuler</button>
          </div>
        </div>
      )}

      {showChat && <DriverChat rideId={activeRide?.id||'demo'} passengerName={activeRide?.passengerName||'Client'} onClose={() => setShowChat(false)} />}
      {showPostRide && <DriverPostRide ride={activeRide} onClose={() => { setShowPostRide(false); setActiveRide(null); setRideStep(0) }} />}
    </div>
  )
}

/* ── GAINS + WALLET ── */
function EarningsTab() {
  const [period, setPeriod]       = useState('today')
  const [showWithdraw, setShowWithdraw] = useState(false)
  const [walletBal, setWalletBal] = useState(10500)

  useEffect(() => {
    getWalletBalance('driver-demo').then(b => { if (b?.balance) setWalletBal(b.balance) }).catch(() => {})
  }, [])

  const data = {
    today:  { total:10500, rides:7,   hours:'5h 30m', bonus:500,  rate:93,
      history:[ {time:'08:15',from:'Médina',to:'Plateau',price:1200,dist:'3.1km'}, {time:'09:40',from:'Almadies',to:'Yoff',price:1800,dist:'5.2km'}, {time:'11:20',from:'HLM',to:'Sacré-Cœur',price:1500,dist:'4.0km'}, {time:'14:05',from:'Ouakam',to:'Ngor',price:2000,dist:'6.1km'}, {time:'16:30',from:'Parcelles',to:'Médina',price:1800,dist:'5.5km'}, {time:'18:10',from:'UCAD',to:'Almadies',price:2200,dist:'7.2km'} ] },
    week:   { total:72000, rides:48,  hours:'36h', bonus:3500, rate:91, history:[] },
    month:  { total:280000, rides:187, hours:'145h', bonus:12000, rate:94, history:[] },
  }
  const d = data[period]

  // Graphique 7 jours (barres simples)
  const weekData = [8200,12500,9800,15200,11000,7400,10500]
  const maxVal = Math.max(...weekData)
  const jours = ['Lun','Mar','Mer','Jeu','Ven','Sam','Dim']

  // Défis actifs
  const challenges = [
    { icon:'🏆', label:'10 courses/jour', progress:7, target:10, reward:2000, color:'#f59e0b' },
    { icon:'⭐', label:'Note 4.8+ sur 10 courses', progress:8, target:10, reward:1500, color:'#8b5cf6' },
    { icon:'🌙', label:'5 courses heure de pointe', progress:3, target:5, reward:3000, color:'#06b6d4' },
  ]

  return (
    <div style={{ overflowY:'auto', height:'100%', padding:'16px 16px 80px', boxSizing:'border-box' }}>
      <h2 style={{ fontSize:20, fontWeight:800, margin:'0 0 14px', color:DARK }}>💰 Gains & Wallet</h2>

      {/* Wallet card */}
      <div style={{ background:`linear-gradient(135deg,${DARK},#1e3a5f)`, borderRadius:20, padding:'18px 20px', color:'#fff', marginBottom:12 }}>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
          <div>
            <div style={{ fontSize:11, opacity:.6 }}>Portefeuille LiviGo</div>
            <div style={{ fontSize:32, fontWeight:900, marginTop:2 }}>{walletBal.toLocaleString('fr-FR')} <span style={{ fontSize:14 }}>FCFA</span></div>
          </div>
          <div style={{ background:'rgba(255,255,255,.15)', borderRadius:12, padding:'6px 12px', fontSize:11, fontWeight:700 }}>🏍️ LiviPro</div>
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, marginTop:14 }}>
          <button onClick={() => setShowWithdraw(true)}
            style={{ padding:'10px', borderRadius:12, background:'rgba(34,197,94,.9)', border:'none', color:'#fff', fontWeight:700, fontSize:12, cursor:'pointer' }}>
            🟠 Orange Money
          </button>
          <button onClick={() => setShowWithdraw(true)}
            style={{ padding:'10px', borderRadius:12, background:'rgba(37,99,235,.9)', border:'none', color:'#fff', fontWeight:700, fontSize:12, cursor:'pointer' }}>
            🔵 Wave
          </button>
        </div>
      </div>

      {/* Période */}
      <div style={{ display:'flex', gap:7, marginBottom:14 }}>
        {[{id:'today',l:"Auj."},{id:'week',l:'Semaine'},{id:'month',l:'Mois'}].map(x => (
          <button key={x.id} onClick={() => setPeriod(x.id)} style={{ flex:1, padding:'8px', borderRadius:10, background:period===x.id?ACCENT:'#f1f5f9', color:period===x.id?'#fff':'#64748b', border:'none', fontSize:12, fontWeight:600, cursor:'pointer' }}>{x.l}</button>
        ))}
      </div>

      {/* Stats */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:7, marginBottom:14 }}>
        {[{v:d.total.toLocaleString('fr-FR'),l:'FCFA',c:GREEN},{v:d.rides,l:'Courses',c:ACCENT},{v:d.hours,l:'En ligne',c:'#64748b'},{v:d.rate+'%',l:'Acceptation',c:ORANGE}].map((s,i) => (
          <div key={i} style={{ background:'#fff', borderRadius:12, padding:'10px 6px', textAlign:'center', boxShadow:'0 1px 4px rgba(0,0,0,.05)' }}>
            <div style={{ fontSize:13, fontWeight:800, color:s.c }}>{s.v}</div>
            <div style={{ fontSize:9, color:'#94a3b8', marginTop:2 }}>{s.l}</div>
          </div>
        ))}
      </div>

      <button style={{
        width: '100%', padding: '14px', borderRadius: 12,
        background: '#fee2e2', color: ACCENT, border: 'none',
        fontSize: 14, fontWeight: 600, cursor: 'pointer',
      }}>
        Déconnexion
      </button>
    </div>
  )
}

export default function DriverAppEnhanced() {
  const [tab, setTab] = useState('home')
  const [online, setOnline] = useState(true)
  const [incomingRequest, setIncomingRequest] = useState(null)
  const [activeRideId, setActiveRideId] = useState(null)
  const [activeRide, setActiveRide] = useState(null)

  // Polling des courses 'En attente'
  useEffect(() => {
    if (!online || activeRideId) return

    const interval = setInterval(async () => {
      try {
        const rides = await getAllRides()
        const pending = rides.find(r => r.status === 'En attente')
        if (pending) {
          setIncomingRequest(pending)
        } else {
          setIncomingRequest(null)
        }
      } catch (err) {
        console.warn("Error polling pending rides:", err)
      }
    }, 2000)

    return () => clearInterval(interval)
  }, [online, activeRideId])

  // Charger la course active au démarrage/rafraîchissement
  useEffect(() => {
    async function checkActiveRide() {
      try {
        const rides = await getAllRides()
        const active = rides.find(r => r.status === 'En cours' && r.driver_id === 'DRV-001')
        if (active) {
          setActiveRideId(active.id)
          setActiveRide(active)
        }
      } catch (err) {
        console.warn("Error checking active ride:", err)
      }
    }
    checkActiveRide()
  }, [])

  return (
    <div style={{
      maxWidth: 430, margin: '0 auto', minHeight: '100vh',
      background: BG, display: 'flex', flexDirection: 'column',
    }}>
      <div style={{
        background: DARK, padding: '12px 20px',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        color: '#fff', fontSize: 14, fontWeight: 600,
        zIndex: 500
      }}>
        <span>LiviGo Conducteur</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div style={{ width: 8, height: 8, borderRadius: '50%', background: online ? GREEN : '#ef4444' }} />
          <span style={{ fontSize: 12 }}>{online ? "En ligne" : "Hors ligne"}</span>
        </div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', paddingTop: 16 }}>
        {tab === 'home' && (
          <HomeTab 
            onNavigate={setTab} 
            online={online} 
            setOnline={setOnline}
            incomingRequest={incomingRequest}
            setIncomingRequest={setIncomingRequest}
            activeRideId={activeRideId}
            setActiveRideId={setActiveRideId}
            activeRide={activeRide}
            setActiveRide={setActiveRide}
          />
        )}
        {tab === 'earnings' && <EarningsTab />}
        {tab === 'history' && <HistoryTab />}
        {tab === 'profile' && <ProfileTab />}
      </div>

      <div style={{
        background: '#fff', borderTop: '1px solid #e2e8f0',
        display: 'flex', padding: '4px 0 8px',
        zIndex: 500
      }}>
        <BottomTab icon={<FiHome size={20} />} label="Accueil" active={tab === 'home'} onClick={() => setTab('home')} />
        <BottomTab icon={<FiDollarSign size={20} />} label="Gains" active={tab === 'earnings'} onClick={() => setTab('earnings')} />
        <BottomTab icon={<FiList size={20} />} label="Historique" active={tab === 'history'} onClick={() => setTab('history')} />
        <BottomTab icon={<FiUser size={20} />} label="Profil" active={tab === 'profile'} onClick={() => setTab('profile')} />
      </div>
    </div>
  )
}

/* ── APP PRINCIPALE ── */
export default function DriverAppEnhanced() {
  const [tab, setTab]             = useState('home')
  const [online, setOnline]       = useState(false)
  const [driverPos, setDriverPos] = useState(DAKAR)
  const [netOnline, setNetOnline] = useState(isOnline())
  const [drivingStats, setDrivingStats]     = useState(null)
  const [fatigueAlert, setFatigueAlert]     = useState(null)
  const [showFatigueModal, setShowFatigueModal] = useState(false)
  const [walletBalance, setWalletBalance]   = useState(10500)

  // GPS haute précision
  useEffect(() => {
    if (!navigator.geolocation) return
    const wid = navigator.geolocation.watchPosition(
      p => {
        const pos = [p.coords.latitude, p.coords.longitude]
        setDriverPos(pos)
        if (online) updateDriverLocation('driver-demo', pos[0], pos[1], 'online')
      },
      () => {},
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 3000 }
    )
    return () => navigator.geolocation.clearWatch(wid)
  }, [online])

  useEffect(() => onNetworkChange(setNetOnline), [])

  // Surveillance fatigue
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
      if (next) startDrivingSession()
      else { endSession(); setDrivingStats(null); setFatigueAlert(null) }
      return next
    })
  }, [driverPos])

  const navItems = [
    { id:'home',     icon:<FiHome size={21}/>,        label:'Accueil' },
    { id:'earnings', icon:<FiDollarSign size={21}/>,   label:'Gains' },
    { id:'profile',  icon:<FiUser size={21}/>,         label:'Profil' },
  ]

  return (
    <div style={{ maxWidth:480, margin:'0 auto', height:'100dvh', background:BG, display:'flex', flexDirection:'column', overflow:'hidden' }}>
      {!netOnline && <div style={{ background:'#fee2e2', padding:'5px 16px', fontSize:11, fontWeight:600, color:RED, textAlign:'center', flexShrink:0, display:'flex', alignItems:'center', justifyContent:'center', gap:6 }}><FiWifiOff size={12}/>Hors ligne</div>}

      <div style={{ flex:1, overflow:'hidden', position:'relative' }}>
        {tab === 'home'     && <HomeDriverTab driverPos={driverPos} online={online} onToggleOnline={toggleOnline} walletBalance={walletBalance} />}
        {tab === 'earnings' && <EarningsTab />}
        {tab === 'profile'  && <DriverProfileTab />}
      </div>

      {/* Barre fatigue */}
      {online && drivingStats && (
        <div onClick={() => setShowFatigueModal(true)} style={{ background:getFatigueLevel().color+'18', borderTop:`2px solid ${getFatigueLevel().color}`, padding:'5px 16px', display:'flex', alignItems:'center', gap:8, cursor:'pointer', flexShrink:0 }}>
          <div style={{ flex:1 }}>
            <div style={{ height:4, background:'rgba(0,0,0,.08)', borderRadius:2, overflow:'hidden' }}>
              <div style={{ height:'100%', width:`${Math.min(getFatigueLevel().pct,100)}%`, background:getFatigueLevel().color, borderRadius:2, transition:'width .3s' }} />
            </div>
          </div>
          <span style={{ fontSize:10, fontWeight:700, color:getFatigueLevel().color, whiteSpace:'nowrap' }}>
            {getFatigueLevel().level === 'critical' ? '🛑' : getFatigueLevel().level === 'danger' ? '⚠️' : '⏱'} {drivingStats.display}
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

      {/* Modal fatigue */}
      {showFatigueModal && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.75)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:3000, padding:20 }}>
          <div style={{ background:'#fff', borderRadius:24, padding:26, width:'100%', maxWidth:320, textAlign:'center' }}>
            <div style={{ fontSize:46, marginBottom:10 }}>{fatigueAlert?.icon || '⚠️'}</div>
            <h3 style={{ fontSize:17, fontWeight:800, color:fatigueAlert?.color||ORANGE, margin:'0 0 8px' }}>Alerte Fatigue</h3>
            <p style={{ fontSize:13, color:'#64748b', lineHeight:1.6, marginBottom:14 }}>
              {fatigueAlert?.message || `En ligne depuis ${drivingStats?.display||'...'}`}
            </p>
            {drivingStats && (
              <div style={{ background:BG, borderRadius:12, padding:12, marginBottom:14 }}>
                <div style={{ fontSize:22, fontWeight:800, color:fatigueAlert?.color||ORANGE }}>{drivingStats.display}</div>
                {getRestRecommendation(drivingStats.hours||0) && (
                  <div style={{ fontSize:12, fontWeight:600, color:RED, marginTop:6 }}>
                    🛌 {getRestRecommendation(drivingStats.hours||0)?.message}
                  </div>
                )}
              </div>
            )}
            <div style={{ display:'flex', gap:8 }}>
              <button onClick={() => { pauseSession(); toggleOnline(); setShowFatigueModal(false) }}
                style={{ flex:1, padding:'12px', borderRadius:12, background:RED, border:'none', color:'#fff', fontWeight:700, fontSize:13, cursor:'pointer' }}>
                🛑 Pause
              </button>
              <button onClick={() => setShowFatigueModal(false)}
                style={{ flex:1, padding:'12px', borderRadius:12, background:'#f1f5f9', border:'none', fontWeight:600, fontSize:13, cursor:'pointer', color:'#64748b' }}>
                Continuer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
