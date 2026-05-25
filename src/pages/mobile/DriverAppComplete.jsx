import { useState, useEffect, useRef, useCallback } from 'react'
import { MapContainer, TileLayer, Marker, Polyline, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { FiHome, FiDollarSign, FiUser, FiNavigation, FiToggleLeft, FiToggleRight,
  FiStar, FiPhone, FiFileText, FiAlertCircle, FiTruck, FiCheck, FiX,
  FiClock, FiTarget, FiAward, FiTrendingUp, FiMessageSquare, FiCamera,
  FiBell, FiMoon, FiChevronRight, FiRefreshCw } from 'react-icons/fi'
import { MdOutlineLocalTaxi, MdElectricMoped } from 'react-icons/md'

const ACCENT  = '#4680ff'
const GREEN   = '#22c55e'
const ORANGE  = '#f59e0b'
const RED     = '#ef4444'
const DARK    = '#1a1d2e'
const BG      = '#f5f7fb'
const PURPLE  = '#8b5cf6'

/* ── Icônes carte ── */
const mkIcon = (color, emoji = '🚗') => L.divIcon({
  className: '',
  html: `<div style="width:36px;height:36px;background:${color};border:3px solid #fff;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:16px;box-shadow:0 3px 10px rgba(0,0,0,.3)">${emoji}</div>`,
  iconSize: [36, 36], iconAnchor: [18, 18]
})
const driverIcon = L.divIcon({
  className: '',
  html: `<div style="width:44px;height:44px;background:linear-gradient(135deg,#4680ff,#6366f1);border:3px solid #fff;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:20px;box-shadow:0 4px 14px rgba(70,128,255,.5)">🚗</div>`,
  iconSize: [44, 44], iconAnchor: [22, 22]
})

function RecenterMap({ pos }) {
  const map = useMap()
  useEffect(() => { if (pos) map.setView(pos, map.getZoom()) }, [pos])
  return null
}

/* ── Reverse geocode ── */
async function reverseGeocode(lat, lng) {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&accept-language=fr`, { headers: { 'User-Agent': 'LiviGo/1.0' } })
    const d = await r.json()
    const a = d.address || {}
    return a.road || a.neighbourhood || a.suburb || a.city_district || 'Ma position'
  } catch { return 'Ma position' }
}

/* ── OSRM routing ── */
async function getRoute(from, to) {
  try {
    const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson`)
    const d = await r.json()
    if (d.code !== 'Ok') return null
    return d.routes[0].geometry.coordinates.map(([lng, lat]) => [lat, lng])
  } catch { return null }
}

/* ── Son alerte ── */
function playAlert() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    ;[0, 0.15, 0.3].forEach(t => {
      const o = ctx.createOscillator(), g = ctx.createGain()
      o.connect(g); g.connect(ctx.destination)
      o.frequency.value = 880; g.gain.setValueAtTime(0.4, ctx.currentTime + t)
      g.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + t + 0.12)
      o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.12)
    })
    navigator.vibrate?.([100, 50, 100, 50, 200])
  } catch {}
}

/* ════════════════════════════════════════════════════════════
   ONGLET ACCUEIL — Carte GPS + demandes en temps réel
════════════════════════════════════════════════════════════ */
function HomeTab() {
  const [online, setOnline]     = useState(false)
  const [driverPos, setDriverPos] = useState([14.7167, -17.4677])
  const [driverAddr, setDriverAddr] = useState('Ma position')
  const [request, setRequest]   = useState(null)
  const [rideStep, setRideStep] = useState(null) // null | 'accepted' | 'pickup' | 'onboard' | 'done'
  const [route, setRoute]       = useState(null)
  const [onlineTime, setOnlineTime] = useState(0) // secondes
  const [todayRides, setTodayRides] = useState(0)
  const [todayEarnings, setTodayEarnings] = useState(0)
  const [dailyGoal] = useState(15000)
  const [pauseTimer, setPauseTimer] = useState(null) // secondes restantes
  const [heatZones] = useState([
    { pos: [14.7167, -17.4677], label: 'Hann Maristes', intensity: 'high' },
    { pos: [14.6951, -17.4437], label: 'Plateau',       intensity: 'medium' },
    { pos: [14.7456, -17.4634], label: 'Parcelles',     intensity: 'high' },
    { pos: [14.7089, -17.4612], label: 'Liberté 5',     intensity: 'medium' },
  ])
  const timerRef = useRef(null)
  const pauseRef = useRef(null)

  /* GPS conducteur */
  useEffect(() => {
    if (!navigator.geolocation) return
    const id = navigator.geolocation.watchPosition(
      p => {
        const pos = [p.coords.latitude, p.coords.longitude]
        setDriverPos(pos)
        reverseGeocode(pos[0], pos[1]).then(setDriverAddr)
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
    )
    return () => navigator.geolocation.clearWatch(id)
  }, [])

  /* Timer temps en ligne */
  useEffect(() => {
    if (online) {
      timerRef.current = setInterval(() => setOnlineTime(t => t + 1), 1000)
    } else {
      clearInterval(timerRef.current)
      setOnlineTime(0)
    }
    return () => clearInterval(timerRef.current)
  }, [online])

  /* Alarme fatigue */
  useEffect(() => {
    const hrs = onlineTime / 3600
    if (hrs >= 8 && online) {
      navigator.vibrate?.([500, 200, 500])
      alert('⚠️ Vous conduisez depuis 8h. Prenez une pause obligatoire.')
      handlePause(30)
    }
  }, [Math.floor(onlineTime / 600)]) // Vérif toutes les 10 min

  /* Simulation demande de course toutes les 30s si en ligne */
  useEffect(() => {
    if (!online || rideStep) return
    const fakeRequests = [
      { id: 'R001', passenger: 'Amadou Diallo', note: 4.8, phone: '+221 77 123 4567',
        pickup: 'Hann Maristes', pickupPos: [14.719, -17.461],
        dest: 'Plateau Kermel', destPos: [14.668, -17.443],
        dist: '6.2 km', dur: '18 min', price: 2800, service: 'Taxi' },
      { id: 'R002', passenger: 'Fatou Sow', note: 4.6, phone: '+221 76 234 5678',
        pickup: 'Sacré-Cœur', pickupPos: [14.718, -17.466],
        dest: 'Aéroport DSS', destPos: [14.739, -17.490],
        dist: '3.1 km', dur: '9 min', price: 1500, service: 'LiviMoto' },
      { id: 'R003', passenger: 'Ousmane Ndiaye', note: 4.9, phone: '+221 70 345 6789',
        pickup: 'Liberté 6', pickupPos: [14.712, -17.465],
        dest: 'Grand Yoff', destPos: [14.735, -17.462],
        dist: '4.8 km', dur: '14 min', price: 2200, service: 'Taxi' },
    ]
    const t = setTimeout(() => {
      if (online && !request && !rideStep) {
        const req = fakeRequests[Math.floor(Math.random() * fakeRequests.length)]
        setRequest(req)
        playAlert()
        getRoute(driverPos, req.pickupPos).then(setRoute)
      }
    }, 12000 + Math.random() * 15000)
    return () => clearTimeout(t)
  }, [online, rideStep, request])

  const handleAccept = async () => {
    if (!request) return
    setRideStep('accepted')
    setRoute(null)
    getRoute(driverPos, request.pickupPos).then(setRoute)
  }

  const handleRefuse = () => { setRequest(null); setRoute(null) }

  const handleNextStep = () => {
    if (rideStep === 'accepted') {
      setRideStep('onboard')
      getRoute(request.pickupPos, request.destPos).then(setRoute)
    } else if (rideStep === 'onboard') {
      setRideStep('done')
      setTodayRides(r => r + 1)
      setTodayEarnings(e => e + request.price)
      setTimeout(() => { setRideStep(null); setRequest(null); setRoute(null) }, 3000)
    }
  }

  const handlePause = (mins) => {
    setOnline(false)
    let secs = mins * 60
    setPauseTimer(secs)
    pauseRef.current = setInterval(() => {
      secs -= 1
      setPauseTimer(secs)
      if (secs <= 0) { clearInterval(pauseRef.current); setPauseTimer(null) }
    }, 1000)
  }

  const fmtTime = (s) => `${String(Math.floor(s/3600)).padStart(2,'0')}:${String(Math.floor((s%3600)/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`
  const goalPct = Math.min(100, Math.round(todayEarnings / dailyGoal * 100))
  const fatiguePct = Math.min(100, Math.round(onlineTime / (8 * 3600) * 100))
  const fatigueColor = fatiguePct > 80 ? RED : fatiguePct > 60 ? ORANGE : GREEN

  return (
    <div style={{ height:'100%', display:'flex', flexDirection:'column', overflow:'hidden' }}>
      {/* Header statut */}
      <div style={{ background: online ? `linear-gradient(135deg,#15803d,${GREEN})` : `linear-gradient(135deg,#1e3a5f,${ACCENT})`,
        padding:'14px 16px 10px', color:'#fff' }}>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:8 }}>
          <div>
            <div style={{ fontSize:11, opacity:.75 }}>📍 {driverAddr}</div>
            <div style={{ fontSize:18, fontWeight:900, marginTop:2 }}>
              {pauseTimer ? `☕ Pause — ${Math.ceil(pauseTimer/60)} min` : online ? '🟢 En ligne' : '⚫ Hors ligne'}
            </div>
          </div>
          <div style={{ display:'flex', gap:8, alignItems:'center' }}>
            {online && (
              <button onClick={() => handlePause(15)}
                style={{ background:'rgba(255,255,255,.2)', border:'none', borderRadius:20, padding:'6px 12px', color:'#fff', fontSize:11, fontWeight:700, cursor:'pointer', display:'flex', alignItems:'center', gap:4 }}>
                <FiMoon size={12} /> Pause
              </button>
            )}
            <button onClick={() => !pauseTimer && setOnline(o => !o)}
              disabled={!!pauseTimer}
              style={{ background: online ? 'rgba(255,255,255,.2)' : 'rgba(255,255,255,.15)', border:'none', borderRadius:24, padding:'8px 16px', color:'#fff', fontWeight:800, fontSize:13, cursor: pauseTimer ? 'not-allowed' : 'pointer', opacity: pauseTimer ? .6 : 1 }}>
              {online ? <FiToggleRight size={22} /> : <FiToggleLeft size={22} />}
            </button>
          </div>
        </div>
        {/* Stats rapides */}
        <div style={{ display:'flex', gap:8 }}>
          {[
            { v: todayRides, l:'Courses' },
            { v: todayEarnings.toLocaleString('fr-FR')+' F', l:'Gains' },
            { v: fmtTime(onlineTime), l:'En ligne' },
          ].map((s,i) => (
            <div key={i} style={{ flex:1, background:'rgba(255,255,255,.15)', borderRadius:10, padding:'6px 8px', textAlign:'center' }}>
              <div style={{ fontSize:13, fontWeight:800 }}>{s.v}</div>
              <div style={{ fontSize:9, opacity:.75 }}>{s.l}</div>
            </div>
          ))}
        </div>
        {/* Barre objectif */}
        <div style={{ marginTop:8 }}>
          <div style={{ display:'flex', justifyContent:'space-between', fontSize:10, opacity:.8, marginBottom:3 }}>
            <span>🎯 Objectif journalier</span>
            <span>{goalPct}% — {(dailyGoal - todayEarnings).toLocaleString()} F restants</span>
          </div>
          <div style={{ height:5, background:'rgba(255,255,255,.2)', borderRadius:4 }}>
            <div style={{ height:'100%', width:`${goalPct}%`, background:'#fff', borderRadius:4, transition:'width .5s' }} />
          </div>
        </div>
        {/* Barre fatigue */}
        {online && (
          <div style={{ marginTop:6 }}>
            <div style={{ display:'flex', justifyContent:'space-between', fontSize:10, opacity:.8, marginBottom:3 }}>
              <span>😴 Fatigue</span>
              <span style={{ color: fatiguePct > 70 ? '#fbbf24' : 'inherit' }}>
                {fatiguePct > 80 ? '⚠️ Reposez-vous !' : fatiguePct > 60 ? 'Bientôt la pause' : 'En forme'}
              </span>
            </div>
            <div style={{ height:4, background:'rgba(255,255,255,.2)', borderRadius:4 }}>
              <div style={{ height:'100%', width:`${fatiguePct}%`, background: fatiguePct > 70 ? '#fbbf24' : 'rgba(255,255,255,.8)', borderRadius:4, transition:'width 1s' }} />
            </div>
          </div>
        )}
      </div>

      {/* Carte */}
      <div style={{ flex:1, position:'relative', minHeight:180 }}>
        <MapContainer center={driverPos} zoom={14} style={{ height:'100%', width:'100%' }} zoomControl={false} attributionControl={false}>
          <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          <RecenterMap pos={driverPos} />
          <Marker position={driverPos} icon={driverIcon} />
          {route && <Polyline positions={route} color={ACCENT} weight={5} opacity={.85} />}
          {request && !rideStep && <Marker position={request.pickupPos} icon={mkIcon(GREEN, '📍')} />}
          {request && rideStep === 'accepted' && <Marker position={request.pickupPos} icon={mkIcon(GREEN, '👤')} />}
          {request && (rideStep === 'onboard' || rideStep === 'done') && <Marker position={request.destPos} icon={mkIcon(RED, '🏁')} />}
          {/* Zones de forte demande */}
          {!request && heatZones.map((z,i) => (
            <Marker key={i} position={z.pos} icon={L.divIcon({
              className:'', iconSize:[50,24], iconAnchor:[25,12],
              html:`<div style="background:${z.intensity==='high'?'rgba(239,68,68,.85)':'rgba(245,158,11,.75)'};color:#fff;padding:3px 8px;border-radius:10px;font-size:9px;font-weight:800;white-space:nowrap">${z.intensity==='high'?'🔴':'🟡'} ${z.label}</div>`
            })} />
          ))}
        </MapContainer>

        {/* Bouton recentrer */}
        <button onClick={() => {}} style={{ position:'absolute', right:12, top:12, zIndex:900, width:38, height:38, background:'#fff', border:'none', borderRadius:'50%', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', boxShadow:'0 2px 8px rgba(0,0,0,.2)' }}>
          <FiNavigation size={16} color={ACCENT} />
        </button>
      </div>

      {/* Panneau bas */}
      <div style={{ background:'#fff', borderRadius:'20px 20px 0 0', boxShadow:'0 -4px 20px rgba(0,0,0,.1)', padding:'12px 16px', maxHeight:'55vh', overflowY:'auto' }}>

        {/* Demande entrante */}
        {request && !rideStep && (
          <div style={{ background:`linear-gradient(135deg,${ACCENT}15,${PURPLE}10)`, border:`2px solid ${ACCENT}`, borderRadius:16, padding:'14px', marginBottom:10, animation:'pulse-border 1.5s ease-in-out infinite' }}>
            <style>{`@keyframes pulse-border{0%,100%{border-color:${ACCENT}}50%{border-color:${PURPLE}}}`}</style>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:10 }}>
              <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                <div style={{ width:40, height:40, borderRadius:'50%', background:`linear-gradient(135deg,${ACCENT},${PURPLE})`, display:'flex', alignItems:'center', justifyContent:'center', fontSize:18 }}>👤</div>
                <div>
                  <div style={{ fontSize:14, fontWeight:800, color:DARK }}>{request.passenger}</div>
                  <div style={{ display:'flex', alignItems:'center', gap:4 }}>
                    <FiStar size={11} color={ORANGE} />
                    <span style={{ fontSize:11, color:'#64748b' }}>{request.note} · {request.service}</span>
                  </div>
                </div>
              </div>
              <div style={{ textAlign:'right' }}>
                <div style={{ fontSize:20, fontWeight:900, color:GREEN }}>{request.price.toLocaleString('fr-FR')} F</div>
                <div style={{ fontSize:11, color:'#94a3b8' }}>{request.dist} · {request.dur}</div>
              </div>
            </div>
            <div style={{ background:'#f8fafc', borderRadius:10, padding:'10px 12px', marginBottom:10 }}>
              <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:6 }}>
                <div style={{ width:9, height:9, borderRadius:'50%', background:GREEN, flexShrink:0 }} />
                <span style={{ fontSize:12, color:'#374151', fontWeight:600 }}>{request.pickup}</span>
              </div>
              <div style={{ display:'flex', alignItems:'center', gap:8 }}>
                <div style={{ width:9, height:9, borderRadius:'50%', background:RED, flexShrink:0 }} />
                <span style={{ fontSize:12, color:'#374151', fontWeight:600 }}>{request.dest}</span>
              </div>
            </div>
            <div style={{ display:'flex', gap:8 }}>
              <button onClick={handleAccept}
                style={{ flex:2, padding:'12px', borderRadius:12, background:GREEN, color:'#fff', border:'none', fontSize:14, fontWeight:800, cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', gap:6 }}>
                <FiCheck size={16} /> Accepter
              </button>
              <a href={`tel:${request.phone}`}
                style={{ flex:1, padding:'12px', borderRadius:12, background:'#eff6ff', color:ACCENT, textDecoration:'none', fontSize:12, fontWeight:700, cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', gap:4 }}>
                <FiPhone size={14} /> Appel
              </a>
              <button onClick={handleRefuse}
                style={{ flex:1, padding:'12px', borderRadius:12, background:'#fee2e2', color:RED, border:'none', fontSize:12, fontWeight:700, cursor:'pointer' }}>
                <FiX size={14} />
              </button>
            </div>
          </div>
        )}

        {/* Course en cours */}
        {request && rideStep && rideStep !== 'done' && (
          <div style={{ background:`${GREEN}12`, border:`2px solid ${GREEN}`, borderRadius:16, padding:'14px', marginBottom:10 }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:10 }}>
              <div>
                <div style={{ fontSize:13, fontWeight:800, color:DARK }}>
                  {rideStep === 'accepted' ? '🚗 En route vers le client' : '🏃 Client à bord — vers la destination'}
                </div>
                <div style={{ fontSize:12, color:'#64748b', marginTop:2 }}>
                  {rideStep === 'accepted' ? `📍 ${request.pickup}` : `🏁 ${request.dest}`}
                </div>
              </div>
              <div style={{ textAlign:'right' }}>
                <div style={{ fontSize:18, fontWeight:900, color:GREEN }}>{request.price.toLocaleString()} F</div>
              </div>
            </div>
            <div style={{ display:'flex', gap:8 }}>
              <a href={`tel:${request.phone}`}
                style={{ flex:1, padding:'11px', borderRadius:11, background:'#eff6ff', color:ACCENT, textDecoration:'none', fontSize:12, fontWeight:700, display:'flex', alignItems:'center', justifyContent:'center', gap:5 }}>
                <FiPhone size={13} /> Appeler
              </a>
              <button onClick={handleNextStep}
                style={{ flex:2, padding:'11px', borderRadius:11, background: rideStep === 'accepted' ? ORANGE : GREEN, color:'#fff', border:'none', fontSize:13, fontWeight:800, cursor:'pointer' }}>
                {rideStep === 'accepted' ? '✅ Client récupéré' : '🏁 Terminer la course'}
              </button>
            </div>
          </div>
        )}

        {/* Course terminée */}
        {rideStep === 'done' && (
          <div style={{ background:`linear-gradient(135deg,${GREEN},#16a34a)`, borderRadius:16, padding:'20px', color:'#fff', textAlign:'center', marginBottom:10 }}>
            <div style={{ fontSize:32, marginBottom:6 }}>🎉</div>
            <div style={{ fontSize:18, fontWeight:900 }}>Course terminée !</div>
            <div style={{ fontSize:22, fontWeight:900, marginTop:4 }}>+{request.price.toLocaleString()} FCFA</div>
            <div style={{ fontSize:12, opacity:.8, marginTop:4 }}>Ajouté à votre portefeuille</div>
          </div>
        )}

        {/* Pas de demande */}
        {!request && !rideStep && (
          <div style={{ textAlign:'center', padding:'10px 0 6px' }}>
            {online ? (
              <>
                <div style={{ fontSize:13, fontWeight:700, color:GREEN, marginBottom:4 }}>✅ En attente de courses…</div>
                <div style={{ fontSize:11, color:'#94a3b8' }}>Les demandes arrivent automatiquement</div>
              </>
            ) : (
              <>
                <div style={{ fontSize:13, fontWeight:700, color:'#64748b', marginBottom:4 }}>
                  {pauseTimer ? `☕ Pause — reprend dans ${Math.ceil(pauseTimer/60)} min` : 'Activez le toggle pour recevoir des courses'}
                </div>
                {!pauseTimer && (
                  <div style={{ display:'flex', gap:6, justifyContent:'center', marginTop:8 }}>
                    {[10,15,20,30].map(m => (
                      <button key={m} onClick={() => handlePause(m)}
                        style={{ padding:'6px 12px', borderRadius:16, background:'#f1f5f9', border:'none', fontSize:11, fontWeight:600, color:'#475569', cursor:'pointer' }}>
                        Pause {m}min
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

/* ════════════════════════════════════════════════════════════
   ONGLET GAINS + WALLET
════════════════════════════════════════════════════════════ */
function WalletTab() {
  const [balance, setBalance]     = useState(47500)
  const [showRetrait, setShowRetrait] = useState(false)
  const [retraitAmt, setRetraitAmt] = useState('')
  const [phone, setPhone]         = useState('')
  const [operator, setOperator]   = useState('orange')
  const [retraitStep, setRetraitStep] = useState(0) // 0=form 1=confirm 2=done
  const [loading, setLoading]     = useState(false)
  const [activeChallenge, setActiveChallenge] = useState([
    { id:1, title:'10 courses/jour', reward:2000, progress:3, total:10, done:false },
    { id:2, title:'Note ≥ 4.8', reward:1500, progress:4.7, total:4.8, done:false, isRating:true },
    { id:3, title:'5 courses heure de pointe', reward:3000, progress:5, total:5, done:true },
  ])

  const weekData = [
    { day:'Lun', amt:8500, rides:6 },
    { day:'Mar', amt:12000, rides:9 },
    { day:'Mer', amt:6000, rides:4 },
    { day:'Jeu', amt:15500, rides:11 },
    { day:'Ven', amt:18000, rides:13 },
    { day:'Sam', amt:21000, rides:15 },
    { day:'Dim', amt:9500, rides:7 },
  ]
  const maxAmt = Math.max(...weekData.map(d => d.amt))
  const weekTotal = weekData.reduce((s, d) => s + d.amt, 0)

  const detectOperator = (num) => {
    const n = num.replace(/\s/g, '')
    if (n.startsWith('77') || n.startsWith('78')) return 'orange'
    if (n.startsWith('70') || n.startsWith('76')) return 'wave'
    if (n.startsWith('75') || n.startsWith('77')) return 'free'
    return 'orange'
  }

  const handleRetrait = async () => {
    const amt = parseInt(retraitAmt)
    if (!amt || amt < 500) return alert('Montant minimum : 500 FCFA')
    if (amt > balance) return alert('Solde insuffisant')
    if (!phone || phone.length < 8) return alert('Numéro invalide')
    if (retraitStep === 0) { setRetraitStep(1); return }
    setLoading(true)
    await new Promise(r => setTimeout(r, 2000))
    setBalance(b => b - amt)
    setRetraitStep(2)
    setLoading(false)
  }

  return (
    <div style={{ overflowY:'auto', height:'100%', padding:'16px 16px 80px', boxSizing:'border-box' }}>

      {/* Carte portefeuille */}
      <div style={{ background:`linear-gradient(135deg,${DARK},#2d1f5e)`, borderRadius:20, padding:'24px 20px', color:'#fff', marginBottom:16, position:'relative', overflow:'hidden' }}>
        <div style={{ position:'absolute', top:-30, right:-30, width:120, height:120, borderRadius:'50%', background:'rgba(255,255,255,.05)' }} />
        <div style={{ fontSize:12, opacity:.6, marginBottom:4 }}>💼 Portefeuille LiviGo</div>
        <div style={{ fontSize:34, fontWeight:900, marginBottom:2 }}>{balance.toLocaleString('fr-FR')} <span style={{ fontSize:16, opacity:.7 }}>FCFA</span></div>
        <div style={{ fontSize:11, opacity:.5 }}>Disponible au retrait</div>
        <div style={{ display:'flex', gap:10, marginTop:16 }}>
          <button onClick={() => { setShowRetrait(true); setRetraitStep(0); setRetraitAmt(''); setPhone('') }}
            style={{ flex:1, padding:'11px', borderRadius:12, background:'rgba(255,255,255,.15)', border:'1px solid rgba(255,255,255,.2)', color:'#fff', fontWeight:700, fontSize:12, cursor:'pointer' }}>
            💸 Retirer
          </button>
          <button style={{ flex:1, padding:'11px', borderRadius:12, background:'rgba(255,255,255,.1)', border:'1px solid rgba(255,255,255,.15)', color:'rgba(255,255,255,.7)', fontWeight:700, fontSize:12, cursor:'pointer' }}>
            📊 Historique
          </button>
        </div>
      </div>

      {/* Graphique semaine */}
      <div style={{ background:'#fff', borderRadius:16, padding:'16px', marginBottom:14, boxShadow:'0 2px 8px rgba(0,0,0,.06)' }}>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:14 }}>
          <div style={{ fontSize:14, fontWeight:800, color:DARK }}>📈 Cette semaine</div>
          <div style={{ fontSize:13, fontWeight:700, color:GREEN }}>{weekTotal.toLocaleString()} FCFA</div>
        </div>
        <div style={{ display:'flex', alignItems:'flex-end', gap:4, height:80 }}>
          {weekData.map((d, i) => {
            const h = Math.round((d.amt / maxAmt) * 70)
            const isToday = i === 5
            return (
              <div key={d.day} style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', gap:3 }}>
                <div style={{ fontSize:9, color:isToday ? ACCENT : '#94a3b8', fontWeight: isToday ? 800 : 500 }}>
                  {(d.amt/1000).toFixed(0)}k
                </div>
                <div style={{ width:'100%', height:h, background: isToday ? ACCENT : '#e2e8f0', borderRadius:4, transition:'height .4s' }} />
                <div style={{ fontSize:9, color: isToday ? ACCENT : '#94a3b8', fontWeight: isToday ? 800 : 400 }}>{d.day}</div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Défis actifs */}
      <div style={{ background:'#fff', borderRadius:16, padding:'16px', marginBottom:14, boxShadow:'0 2px 8px rgba(0,0,0,.06)' }}>
        <div style={{ fontSize:14, fontWeight:800, color:DARK, marginBottom:12 }}>🏆 Défis du jour</div>
        {activeChallenge.map(c => (
          <div key={c.id} style={{ display:'flex', alignItems:'center', gap:10, padding:'10px 0', borderBottom:c.id<3?'1px solid #f1f5f9':'none' }}>
            <div style={{ width:40, height:40, borderRadius:12, background: c.done ? '#dcfce7' : '#f1f5f9', display:'flex', alignItems:'center', justifyContent:'center', fontSize:18 }}>
              {c.done ? '✅' : '🎯'}
            </div>
            <div style={{ flex:1 }}>
              <div style={{ fontSize:13, fontWeight:700, color: c.done ? GREEN : DARK }}>{c.title}</div>
              <div style={{ marginTop:4, height:5, background:'#f1f5f9', borderRadius:3 }}>
                <div style={{ height:'100%', width:`${Math.min(100,(c.progress/c.total)*100)}%`, background: c.done ? GREEN : ACCENT, borderRadius:3, transition:'width .4s' }} />
              </div>
              <div style={{ fontSize:10, color:'#94a3b8', marginTop:2 }}>
                {c.isRating ? `${c.progress}/${c.total} ⭐` : `${c.progress}/${c.total}`}
              </div>
            </div>
            <div style={{ fontSize:12, fontWeight:800, color: c.done ? GREEN : ORANGE }}>+{c.reward.toLocaleString()} F</div>
          </div>
        ))}
      </div>

      {/* Détail journalier */}
      <div style={{ background:'#fff', borderRadius:16, padding:'16px', boxShadow:'0 2px 8px rgba(0,0,0,.06)' }}>
        <div style={{ fontSize:14, fontWeight:800, color:DARK, marginBottom:12 }}>📅 Détail par jour</div>
        {weekData.map((d, i) => (
          <div key={d.day} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'10px 0', borderBottom: i < weekData.length-1 ? '1px solid #f1f5f9' : 'none' }}>
            <div>
              <div style={{ fontSize:13, fontWeight:600, color:DARK }}>{d.day}</div>
              <div style={{ fontSize:11, color:'#94a3b8', marginTop:1 }}>{d.rides} courses</div>
            </div>
            <div style={{ fontSize:14, fontWeight:700, color: d.amt > 0 ? GREEN : '#cbd5e1' }}>
              {d.amt > 0 ? d.amt.toLocaleString() + ' F' : '—'}
            </div>
          </div>
        ))}
      </div>

      {/* Modal retrait */}
      {showRetrait && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.6)', zIndex:2000, display:'flex', alignItems:'flex-end' }}>
          <div style={{ background:'#fff', borderRadius:'24px 24px 0 0', padding:'24px 20px', width:'100%', boxSizing:'border-box' }}>
            {retraitStep === 2 ? (
              <div style={{ textAlign:'center', padding:'20px 0' }}>
                <div style={{ fontSize:48, marginBottom:12 }}>✅</div>
                <div style={{ fontSize:18, fontWeight:800, color:GREEN, marginBottom:6 }}>Retrait en cours !</div>
                <div style={{ fontSize:13, color:'#64748b', marginBottom:20 }}>
                  {parseInt(retraitAmt).toLocaleString()} FCFA envoyé vers le {phone}<br/>
                  Vous recevrez un SMS de confirmation sous 2 minutes.
                </div>
                <button onClick={() => setShowRetrait(false)}
                  style={{ padding:'14px 32px', borderRadius:20, background:GREEN, color:'#fff', border:'none', fontWeight:800, fontSize:14, cursor:'pointer' }}>
                  Fermer
                </button>
              </div>
            ) : (
              <>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16 }}>
                  <div style={{ fontSize:16, fontWeight:800, color:DARK }}>
                    {retraitStep === 1 ? '✅ Confirmer le retrait' : '💸 Retirer des fonds'}
                  </div>
                  <button onClick={() => setShowRetrait(false)} style={{ background:'none', border:'none', cursor:'pointer', padding:4 }}>✕</button>
                </div>

                {retraitStep === 0 && (
                  <>
                    {/* Montants rapides */}
                    <div style={{ display:'flex', gap:8, marginBottom:14, flexWrap:'wrap' }}>
                      {[2000,5000,10000,20000,50000].map(a => (
                        <button key={a} onClick={() => setRetraitAmt(String(a))}
                          style={{ padding:'8px 14px', borderRadius:20, border:`1.5px solid ${retraitAmt==a?ACCENT:'#e2e8f0'}`, background: retraitAmt==a?`${ACCENT}15`:'#fff', fontSize:12, fontWeight:700, color: retraitAmt==a?ACCENT:DARK, cursor:'pointer' }}>
                          {(a/1000).toFixed(0)}k
                        </button>
                      ))}
                    </div>

                    <input type="number" value={retraitAmt} onChange={e => setRetraitAmt(e.target.value)}
                      placeholder="Montant (FCFA)"
                      style={{ width:'100%', padding:'13px 16px', borderRadius:12, border:'1.5px solid #e2e8f0', fontSize:15, fontWeight:700, boxSizing:'border-box', marginBottom:10, outline:'none' }} />

                    {/* Opérateur */}
                    <div style={{ display:'flex', gap:8, marginBottom:10 }}>
                      {[
                        { id:'orange', label:'🟠 Orange Money', color:'#f97316' },
                        { id:'wave',   label:'🔵 Wave',         color:'#3b82f6' },
                        { id:'free',   label:'🔴 Free Money',   color:'#ef4444' },
                      ].map(op => (
                        <button key={op.id} onClick={() => setOperator(op.id)}
                          style={{ flex:1, padding:'9px 4px', borderRadius:12, border:`2px solid ${operator===op.id?op.color:'#e2e8f0'}`, background: operator===op.id?`${op.color}15`:'#fff', fontSize:10, fontWeight:700, color: operator===op.id?op.color:DARK, cursor:'pointer' }}>
                          {op.label}
                        </button>
                      ))}
                    </div>

                    <input type="tel" value={phone}
                      onChange={e => { setPhone(e.target.value); setOperator(detectOperator(e.target.value)) }}
                      placeholder="Numéro de téléphone"
                      style={{ width:'100%', padding:'13px 16px', borderRadius:12, border:'1.5px solid #e2e8f0', fontSize:14, boxSizing:'border-box', marginBottom:14, outline:'none' }} />
                  </>
                )}

                {retraitStep === 1 && (
                  <div style={{ background:'#f8fafc', borderRadius:12, padding:'14px 16px', marginBottom:16 }}>
                    <div style={{ display:'flex', justifyContent:'space-between', marginBottom:8 }}>
                      <span style={{ fontSize:13, color:'#64748b' }}>Montant</span>
                      <span style={{ fontSize:13, fontWeight:700 }}>{parseInt(retraitAmt).toLocaleString()} FCFA</span>
                    </div>
                    <div style={{ display:'flex', justifyContent:'space-between', marginBottom:8 }}>
                      <span style={{ fontSize:13, color:'#64748b' }}>Opérateur</span>
                      <span style={{ fontSize:13, fontWeight:700 }}>{operator === 'orange' ? '🟠 Orange Money' : operator === 'wave' ? '🔵 Wave' : '🔴 Free Money'}</span>
                    </div>
                    <div style={{ display:'flex', justifyContent:'space-between' }}>
                      <span style={{ fontSize:13, color:'#64748b' }}>Numéro</span>
                      <span style={{ fontSize:13, fontWeight:700 }}>{phone}</span>
                    </div>
                    <div style={{ height:1, background:'#e2e8f0', margin:'10px 0' }} />
                    <div style={{ display:'flex', justifyContent:'space-between' }}>
                      <span style={{ fontSize:13, color:'#64748b' }}>Nouveau solde</span>
                      <span style={{ fontSize:13, fontWeight:700, color:GREEN }}>{(balance - parseInt(retraitAmt)).toLocaleString()} FCFA</span>
                    </div>
                  </div>
                )}

                <button onClick={handleRetrait} disabled={loading}
                  style={{ width:'100%', padding:'15px', borderRadius:14, background: loading ? '#94a3b8' : `linear-gradient(90deg,${ACCENT},${PURPLE})`, color:'#fff', border:'none', fontSize:15, fontWeight:800, cursor: loading ? 'wait' : 'pointer' }}>
                  {loading ? '⏳ Traitement…' : retraitStep === 0 ? `Retirer ${retraitAmt ? parseInt(retraitAmt).toLocaleString() + ' FCFA' : '…'}` : '✅ Confirmer'}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

/* ════════════════════════════════════════════════════════════
   ONGLET PROFIL
════════════════════════════════════════════════════════════ */
function ProfileTab() {
  const [rating] = useState(4.8)
  const [totalRides] = useState(347)
  const [memberSince] = useState('Janvier 2025')
  const [docs] = useState([
    { name:"Permis de conduire", status:"valid",   exp:"12/2027" },
    { name:"Assurance véhicule", status:"valid",   exp:"06/2026" },
    { name:"Visite technique",   status:"expiring", exp:"07/2025" },
    { name:"Carte grise",        status:"valid",   exp:"01/2028" },
  ])
  const [reviews] = useState([
    { name:"Amadou D.", stars:5, text:"Très ponctuel, voiture propre", date:"Hier" },
    { name:"Fatou S.",  stars:5, text:"Excellent service, merci !", date:"Il y a 2j" },
    { name:"Ibou N.",   stars:4, text:"Bien mais un peu de retard", date:"Il y a 3j" },
  ])
  const [showSection, setShowSection] = useState(null)

  const statusColor = (s) => s === 'valid' ? GREEN : s === 'expiring' ? ORANGE : RED
  const statusLabel = (s) => s === 'valid' ? '✓ Valide' : s === 'expiring' ? '⚠️ Expire bientôt' : '❌ Expiré'

  return (
    <div style={{ overflowY:'auto', height:'100%', padding:'16px 16px 80px', boxSizing:'border-box' }}>
      {/* Header profil */}
      <div style={{ background:`linear-gradient(135deg,${DARK},#2d1f5e)`, borderRadius:20, padding:'24px 20px', color:'#fff', marginBottom:16, textAlign:'center' }}>
        <div style={{ width:72, height:72, borderRadius:'50%', background:`linear-gradient(135deg,${ACCENT},${PURPLE})`, display:'flex', alignItems:'center', justifyContent:'center', margin:'0 auto 12px', fontSize:28, fontWeight:800, boxShadow:'0 4px 16px rgba(70,128,255,.4)' }}>
          OD
        </div>
        <div style={{ fontSize:20, fontWeight:800 }}>Ousmane Diallo</div>
        <div style={{ fontSize:12, opacity:.6, marginTop:2 }}>+221 77 456 7890</div>
        <div style={{ display:'flex', justifyContent:'center', gap:20, marginTop:14 }}>
          <div style={{ textAlign:'center' }}>
            <div style={{ fontSize:20, fontWeight:900, color:ORANGE }}>⭐ {rating}</div>
            <div style={{ fontSize:10, opacity:.6 }}>Note moy.</div>
          </div>
          <div style={{ width:1, background:'rgba(255,255,255,.15)' }} />
          <div style={{ textAlign:'center' }}>
            <div style={{ fontSize:20, fontWeight:900 }}>{totalRides}</div>
            <div style={{ fontSize:10, opacity:.6 }}>Courses</div>
          </div>
          <div style={{ width:1, background:'rgba(255,255,255,.15)' }} />
          <div style={{ textAlign:'center' }}>
            <div style={{ fontSize:14, fontWeight:700 }}>{memberSince}</div>
            <div style={{ fontSize:10, opacity:.6 }}>Membre depuis</div>
          </div>
        </div>
        {/* Badge LiviPro */}
        <div style={{ display:'inline-flex', alignItems:'center', gap:6, background:'rgba(251,191,36,.2)', border:'1px solid rgba(251,191,36,.4)', padding:'5px 14px', borderRadius:16, marginTop:12, fontSize:12, fontWeight:700, color:'#fbbf24' }}>
          🏆 LiviPro · Conducteur Vérifié
        </div>
      </div>

      {/* Mon véhicule */}
      <div style={{ background:'#fff', borderRadius:16, padding:'16px', marginBottom:12, boxShadow:'0 2px 8px rgba(0,0,0,.06)' }}>
        <div style={{ fontSize:14, fontWeight:800, color:DARK, marginBottom:12, display:'flex', alignItems:'center', gap:8 }}>
          <FiTruck size={16} color={ACCENT} /> Mon véhicule
        </div>
        <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 }}>
          {[
            { l:'Marque', v:'Toyota Corolla' },
            { l:'Immatriculation', v:'DK-5678-B' },
            { l:'Couleur', v:'Blanc' },
            { l:'Année', v:'2021' },
          ].map(i => (
            <div key={i.l} style={{ background:'#f8fafc', borderRadius:10, padding:'10px 12px' }}>
              <div style={{ fontSize:10, color:'#94a3b8', marginBottom:2 }}>{i.l}</div>
              <div style={{ fontSize:13, fontWeight:700, color:DARK }}>{i.v}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Documents */}
      <div style={{ background:'#fff', borderRadius:16, padding:'16px', marginBottom:12, boxShadow:'0 2px 8px rgba(0,0,0,.06)' }}>
        <button onClick={() => setShowSection(showSection === 'docs' ? null : 'docs')}
          style={{ width:'100%', display:'flex', justifyContent:'space-between', alignItems:'center', background:'none', border:'none', cursor:'pointer', padding:0, marginBottom: showSection === 'docs' ? 12 : 0 }}>
          <div style={{ fontSize:14, fontWeight:800, color:DARK, display:'flex', alignItems:'center', gap:8 }}>
            <FiFileText size={16} color={ACCENT} /> Documents
          </div>
          <FiChevronRight size={16} color='#94a3b8' style={{ transform: showSection === 'docs' ? 'rotate(90deg)' : 'none', transition:'transform .2s' }} />
        </button>
        {showSection === 'docs' && docs.map(d => (
          <div key={d.name} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'10px 0', borderBottom:'1px solid #f1f5f9' }}>
            <div>
              <div style={{ fontSize:13, fontWeight:600, color:DARK }}>{d.name}</div>
              <div style={{ fontSize:11, color:'#94a3b8', marginTop:1 }}>Exp: {d.exp}</div>
            </div>
            <div style={{ fontSize:11, fontWeight:700, color:statusColor(d.status) }}>{statusLabel(d.status)}</div>
          </div>
        ))}
      </div>

      {/* Avis reçus */}
      <div style={{ background:'#fff', borderRadius:16, padding:'16px', marginBottom:12, boxShadow:'0 2px 8px rgba(0,0,0,.06)' }}>
        <button onClick={() => setShowSection(showSection === 'reviews' ? null : 'reviews')}
          style={{ width:'100%', display:'flex', justifyContent:'space-between', alignItems:'center', background:'none', border:'none', cursor:'pointer', padding:0, marginBottom: showSection === 'reviews' ? 12 : 0 }}>
          <div style={{ fontSize:14, fontWeight:800, color:DARK, display:'flex', alignItems:'center', gap:8 }}>
            <FiStar size={16} color={ORANGE} /> Avis reçus
          </div>
          <FiChevronRight size={16} color='#94a3b8' />
        </button>
        {showSection === 'reviews' && reviews.map((r, i) => (
          <div key={i} style={{ padding:'10px 0', borderBottom: i < reviews.length-1 ? '1px solid #f1f5f9' : 'none' }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:4 }}>
              <span style={{ fontSize:13, fontWeight:700, color:DARK }}>{r.name}</span>
              <div style={{ display:'flex', gap:2 }}>
                {[...Array(5)].map((_,j) => <FiStar key={j} size={11} color={j < r.stars ? ORANGE : '#e2e8f0'} fill={j < r.stars ? ORANGE : 'none'} />)}
              </div>
            </div>
            <div style={{ fontSize:12, color:'#475569' }}>{r.text}</div>
            <div style={{ fontSize:10, color:'#94a3b8', marginTop:2 }}>{r.date}</div>
          </div>
        ))}
      </div>

      {/* Menu */}
      <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
        {[
          { icon: <FiBell size={16} />,      label:'Notifications',      color:ACCENT  },
          { icon: <FiPhone size={16} />,     label:'Support LiviGo',     color:GREEN   },
          { icon: <FiAlertCircle size={16}/>, label:'SOS Urgence',        color:RED     },
        ].map((item, i) => (
          <button key={i} style={{ display:'flex', alignItems:'center', gap:14, background:'#fff', borderRadius:12, padding:'14px 16px', border:'none', cursor:'pointer', width:'100%', boxShadow:'0 1px 4px rgba(0,0,0,.04)', textAlign:'left' }}>
            <span style={{ color:item.color, display:'flex', width:32, height:32, borderRadius:10, background:`${item.color}15`, alignItems:'center', justifyContent:'center' }}>{item.icon}</span>
            <span style={{ fontSize:14, fontWeight:500, color:'#334155' }}>{item.label}</span>
            <FiChevronRight size={14} color='#cbd5e1' style={{ marginLeft:'auto' }} />
          </button>
        ))}
      </div>
    </div>
  )
}

/* ════════════════════════════════════════════════════════════
   APP PRINCIPALE CONDUCTEUR
════════════════════════════════════════════════════════════ */
export default function DriverAppComplete() {
  const [tab, setTab] = useState('home')

  const tabs = [
    { id:'home',    label:'Accueil',  icon:<FiHome size={20}/> },
    { id:'wallet',  label:'Wallet',   icon:<FiDollarSign size={20}/> },
    { id:'profile', label:'Profil',   icon:<FiUser size={20}/> },
  ]

  return (
    <div style={{ height:'100dvh', display:'flex', flexDirection:'column', background:BG, fontFamily:"'Inter',-apple-system,sans-serif", overflow:'hidden' }}>
      {/* Contenu principal */}
      <div style={{ flex:1, overflow:'hidden', position:'relative' }}>
        {tab === 'home'    && <HomeTab />}
        {tab === 'wallet'  && <WalletTab />}
        {tab === 'profile' && <ProfileTab />}
      </div>

      {/* Barre de navigation */}
      <div style={{ display:'flex', background:'#fff', borderTop:'1px solid #f1f5f9', paddingBottom: 'env(safe-area-inset-bottom, 0px)', boxShadow:'0 -2px 12px rgba(0,0,0,.06)' }}>
        {tabs.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)} style={{
            flex:1, display:'flex', flexDirection:'column', alignItems:'center', gap:3,
            padding:'10px 0 8px', border:'none', background:'transparent',
            color: tab === t.id ? ACCENT : '#94a3b8', cursor:'pointer', transition:'color .2s',
          }}>
            {t.icon}
            <span style={{ fontSize:10, fontWeight: tab === t.id ? 700 : 500 }}>{t.label}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
