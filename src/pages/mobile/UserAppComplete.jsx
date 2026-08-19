import { useEffect, useState } from 'react'
import { FiHome, FiMapPin, FiUser, FiClock, FiStar, FiPhone, FiMessageSquare, FiCreditCard, FiSmartphone, FiCheckCircle, FiNavigation, FiArrowRight, FiMenu, FiBell, FiSearch, FiHeart, FiShield } from 'react-icons/fi'
import { MdOutlineLocalTaxi, MdDeliveryDining, MdOutlinePayments } from 'react-icons/md'
import MapView from '../../components/MapView'
import { createRide, getRide, updateRide, getAllRides } from '../../services/api/ridesService'

const ACCENT = '#10b981' // Emerald Green Premium
const GOLD = '#f5b041'    // LiviGo Gold
const DARK = '#0f172a'
const BG = '#f8fafc'
const ORANGE = '#f59e0b'
const RED    = '#ef4444'
const BLUE   = '#3b82f6'
const DAKAR  = [14.7167, -17.4677]
const LIQ_KEY = import.meta.env.VITE_LOCATIONIQ_API_KEY || ''

// Mock styles for map markers (since Leaflet L is loaded globally)
const iconShadow = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png'
const userIcon = typeof window !== 'undefined' && window.L ? new window.L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-blue.png',
  shadowUrl: iconShadow, iconSize: [25, 41], iconAnchor: [12, 41]
}) : null

const driverIcon = typeof window !== 'undefined' && window.L ? new window.L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-green.png',
  shadowUrl: iconShadow, iconSize: [25, 41], iconAnchor: [12, 41]
}) : null

const MOCK_DATA = {
  user: {
    name: 'Aïcha Diallo',
    phone: '+221 77 888 99 00',
    rating: 4.9,
    rides: 47,
    favorites: [
      { name: 'Maison', address: 'Médina, Dakar' },
      { name: 'Travail', address: 'Plateau, Dakar' },
    ]
  },
  promotions: [
    { code: 'BIENVENUE', discount: '20%', desc: 'Sur votre première course' },
    { code: 'WEEKEND', discount: '15%', desc: 'Ce week-end uniquement' },
  ]
}

// Écran d'accueil avec carte
function HomeTab({ onBookRide }) {
  const [pickup, setPickup] = useState('Position actuelle')
  const [destination, setDestination] = useState('')
  const [selectedService, setSelectedService] = useState('taxi')
  const [userPos] = useState([14.7167, -17.4677])
  const [showBooking, setShowBooking] = useState(false)
  const [createdRideId, setCreatedRideId] = useState(null)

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

  const handleBook = async () => {
    if (!pickup || !destination) {
      alert('Veuillez entrer le point de départ et la destination')
      return
    }
    try {
      const type = selectedService === 'premium' ? 'Taxi Premium' : (selectedService === 'delivery' ? 'Livraison Express' : 'Moto Taxi')
      const price = selectedService === 'premium' ? 2500 : (selectedService === 'delivery' ? 1500 : 1200)
      const category = selectedService === 'delivery' ? 'delivery' : 'taxi'
      
      const newRide = await createRide({
        client_name: 'Aïcha Diallo',
        pickup_address: pickup,
        destination_address: destination,
        category: category,
        type: type,
        price: price,
        status: 'En attente',
        payment_status: 'pending'
      })
      
      setCreatedRideId(newRide.id)
      setShowBooking(true)
    } catch (err) {
      alert("Erreur lors de la création de la course: " + err.message)
    }
  }

  // Polling pour détecter quand le conducteur accepte la course
  useEffect(() => {
    if (!showBooking || !createdRideId) return

    const interval = setInterval(async () => {
      try {
        const ride = await getRide(createdRideId)
        if (ride && ride.status === 'En cours') {
          clearInterval(interval)
          alert(`✅ Chauffeur trouvé ! Votre chauffeur ${ride.driver || "Oumar Sall"} est en route.`)
          setShowBooking(false)
          onBookRide?.()
        }
      } catch (err) {
        console.warn("Polling error:", err)
      }
    }, 2000)

    return () => clearInterval(interval)
  }, [showBooking, createdRideId, onBookRide])

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      {/* Carte plein écran */}
      <div style={{ flex: 1, position: 'relative' }}>
        <MapView 
          center={userPos} 
          zoom={14} 
          height="100%" 
          markers={[{ position: userPos, label: "Ma position" }]} 
        />

      {/* Header overlay */}
        <div style={{
          position: 'absolute', top: 0, left: 0, right: 0,
          padding: '16px', background: 'linear-gradient(to bottom, rgba(0,0,0,0.5), transparent)',
          zIndex: 400
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{
                width: 40, height: 40, borderRadius: '50%',
                background: ACCENT, display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: '#fff', fontWeight: 700
              }}>AD</div>
              <div style={{ color: '#fff' }}>
                <div style={{ fontSize: 12, opacity: 0.8 }}>Bonjour</div>
                <div style={{ fontSize: 14, fontWeight: 700 }}>Aïcha</div>
              </div>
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
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.8)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          zIndex: 1000, padding: 20
        }}>
          <div style={{ background: '#fff', borderRadius: 20, padding: 32, textAlign: 'center', maxWidth: 300 }}>
            <div style={{
              width: 80, height: 80, borderRadius: '50%',
              border: `4px solid ${ACCENT}`, borderTopColor: 'transparent',
              margin: '0 auto 20px', animation: 'spin 1s linear infinite'
            }} />
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
            <h3 style={{ margin: '0 0 8px' }}>Recherche de chauffeur...</h3>
            <p style={{ color: '#64748b', fontSize: 14, marginBottom: 20 }}>Un chauffeur sera bientôt disponible</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                onClick={async () => {
                  if (createdRideId) {
                    try {
                      await updateRide(createdRideId, { status: 'En cours', driver_id: 'DRV-001' })
                    } catch (e) {
                      console.error("Simulation acceptance failed:", e)
                    }
                  }
                }}
                style={{
                  padding: '12px 24px', borderRadius: 10,
                  background: ACCENT, color: '#fff', border: 'none',
                  fontSize: 14, fontWeight: 600, cursor: 'pointer'
                }}
              >
                Simuler acceptation (BD)
              </button>
              <button
                onClick={async () => {
                  if (createdRideId) {
                    try {
                      await updateRide(createdRideId, { status: 'Annulée' })
                    } catch (e) {
                      console.error("Cancellation failed:", e)
                    }
                  }
                  setShowBooking(false)
                }}
                style={{
                  padding: '10px 24px', borderRadius: 10,
                  background: 'transparent', color: '#ff5370', border: '1px solid #ff5370',
                  fontSize: 13, fontWeight: 600, cursor: 'pointer'
                }}
              >
                Annuler la recherche
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// Écran activité/historique
function ActivityTab() {
  const [activeTab, setActiveTab] = useState('upcoming')
  const [rides, setRides] = useState([])
  const [loading, setLoading] = useState(true)

  const fetchRides = async () => {
    try {
      setLoading(true)
      const data = await getAllRides()
      setRides(data)
    } catch (err) {
      console.error("Error loading rides:", err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchRides()
  }, [])

  const filtered = rides.filter(ride => {
    if (activeTab === 'upcoming') return ride.status === 'En cours' || ride.status === 'En attente'
    if (activeTab === 'completed') return ride.status === 'Terminée'
    if (activeTab === 'cancelled') return ride.status === 'Annulée' || ride.status === 'Auto-annulée' || ride.status === 'Échouée'
    return true
  })

  return (
    <div style={{ padding: '16px' }}>
      <h2 style={{ fontSize: 20, margin: '0 0 16px' }}>Vos courses</h2>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
        {[
          { id: 'upcoming', label: 'À venir' },
          { id: 'completed', label: 'Terminées' },
          { id: 'cancelled', label: 'Annulées' }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              flex: 1, padding: '10px', borderRadius: 10,
              background: activeTab === tab.id ? ACCENT : '#f1f5f9',
              color: activeTab === tab.id ? '#fff' : '#64748b',
              border: 'none', fontSize: 12, fontWeight: 600, cursor: 'pointer'
            }}
          >{tab.label}</button>
        ))}
      </div>

      {/* Liste des courses */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: 30, color: '#94a3b8', fontSize: 13 }}>Chargement de vos courses...</div>
      ) : filtered.length === 0 ? (
        <div style={{ textAlign: 'center', padding: 30, color: '#94a3b8', fontSize: 13 }}>Aucune course disponible.</div>
      ) : filtered.map((ride, i) => (
        <div key={ride.id || i} style={{
          background: '#fff', borderRadius: 16, padding: 16, marginBottom: 12,
          boxShadow: '0 2px 8px rgba(0,0,0,0.05)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: ACCENT }}>{ride.id}</span>
            <span style={{ fontSize: 11, color: '#94a3b8' }}>{ride.date}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: ACCENT }} />
            <span style={{ fontSize: 13 }}>{ride.from}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#ef4444' }} />
            <span style={{ fontSize: 13 }}>{ride.to}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 12, borderTop: '1px solid #f1f5f9' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{
                width: 32, height: 32, borderRadius: '50%',
                background: BG, display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 12, fontWeight: 700
              }}>{(ride.driver || "—").split(' ').map(n => n[0]).join('')}</div>
              <span style={{ fontSize: 12 }}>{ride.driver}</span>
            </div>
            <span style={{ fontSize: 14, fontWeight: 700 }}>{ride.amount}</span>
          </div>
        </div>
      ))}
    </div>
  )
}

// Écran profil
function ProfileTab() {
  const menuItems = [
    { icon: <FiCreditCard size={20} />, label: 'Moyens de paiement', value: 'Orange Money, Wave' },
    { icon: <FiHeart size={20} />, label: 'Adresses favorites', value: '2 enregistrées' },
    { icon: <FiShield size={20} />, label: 'Sécurité', value: 'Vérifié' },
    { icon: <FiPhone size={20} />, label: 'Support', value: '24/7' },
  ]

  return (
    <div style={{ padding: '16px' }}>
      {/* Header profil */}
      <div style={{
        background: `linear-gradient(135deg, ${DARK}, #2d1f5e)`,
        borderRadius: 20, padding: '24px', color: '#fff', textAlign: 'center', marginBottom: 20
      }}>
        <div style={{
          width: 80, height: 80, borderRadius: '50%',
          background: ACCENT, display: 'flex', alignItems: 'center', justifyContent: 'center',
          margin: '0 auto 12px', fontSize: 28, fontWeight: 800
        }}>AD</div>
        <div style={{ fontSize: 20, fontWeight: 700 }}>{MOCK_DATA.user.name}</div>
        <div style={{ fontSize: 12, opacity: 0.6, marginTop: 4 }}>{MOCK_DATA.user.phone}</div>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 24, marginTop: 16 }}>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 20, fontWeight: 800 }}>{MOCK_DATA.user.rating}</div>
            <div style={{ fontSize: 10, opacity: 0.6 }}>Note</div>
          </div>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 20, fontWeight: 800 }}>{MOCK_DATA.user.rides}</div>
            <div style={{ fontSize: 10, opacity: 0.6 }}>Courses</div>
          </div>
        </div>
      </div>

      {/* Mini Carte Profil */}
      <div style={{ background: '#fff', borderRadius: 20, padding: '16px', marginBottom: 20 }}>
        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 12 }}>Position & Favoris</div>
        <MapView 
          height="120px" 
          zoom={13} 
          markers={[
            { position: [14.7167, -17.4677], label: "Moi" },
            { position: [14.69, -17.44], label: "Travail" }
          ]} 
        />
      </div>

      {/* Menu */}
      {menuItems.map((item, i) => (
        <button key={i} style={{
          width: '100%', display: 'flex', alignItems: 'center', gap: 16,
          padding: '16px', background: '#fff', borderRadius: 12,
          border: 'none', marginBottom: 8, cursor: 'pointer', textAlign: 'left'
        }}>
          <span style={{ color: ACCENT }}>{item.icon}</span>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 14, fontWeight: 600 }}>{item.label}</div>
            <div style={{ fontSize: 12, color: '#94a3b8' }}>{item.value}</div>
          </div>
          <FiArrowRight size={16} color="#94a3b8" />
        </button>
      ))}

      {/* Promotions */}
      <div style={{ marginTop: 20 }}>
        <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>Promotions</div>
        {MOCK_DATA.promotions.map((promo, i) => (
          <div key={i} style={{
            background: '#fef3c7', borderRadius: 12, padding: 12,
            marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center'
          }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: ORANGE }}>{promo.code}</div>
              <div style={{ fontSize: 11, color: '#92400e' }}>{promo.desc}</div>
            </div>
            <span style={{
              background: ORANGE, color: '#fff', padding: '4px 10px',
              borderRadius: 8, fontSize: 12, fontWeight: 700
            }}>-{promo.discount}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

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
        minHeight: '100vh', 
        background: `linear-gradient(135deg, ${DARK} 0%, #1e293b 100%)`,
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        padding: 32, color: '#fff', textAlign: 'center', position: 'relative', overflow: 'hidden'
      }}>
        {/* Cercles de décor de fond */}
        <div style={{ position: 'absolute', top: '-10%', right: '-10%', width: 250, height: 250, borderRadius: '50%', background: `${ACCENT}15`, filter: 'blur(60px)' }} />
        <div style={{ position: 'absolute', bottom: '-10%', left: '-10%', width: 250, height: 250, borderRadius: '50%', background: `${GOLD}15`, filter: 'blur(60px)' }} />

        <div style={{
          width: 120, height: 120, borderRadius: 32,
          background: `linear-gradient(135deg, ${ACCENT}, #059669)`,
          display: 'flex', alignItems: 'center', justifyContent: 'center', 
          marginBottom: 32, shadow: '0 20px 40px rgba(0,0,0,0.3)',
          border: '1px solid rgba(255,255,255,0.1)'
        }}>
          <MdOutlineLocalTaxi size={60} />
        </div>

        <h1 style={{ fontSize: 48, fontWeight: 900, margin: 0, letterSpacing: '-1px' }}>
          Livi<span style={{ color: GOLD }}>Go</span>
        </h1>
        <p style={{ fontSize: 18, opacity: 0.7, marginTop: 12, fontWeight: 500, maxWidth: 280 }}>
          Votre partenaire mobilité <br/> d'élite au Sénégal.
        </p>

        <button
          onClick={() => setShowSplash(false)}
          style={{
            marginTop: 60, padding: '18px 60px', borderRadius: 16,
            background: `linear-gradient(135deg, ${ACCENT}, #059669)`,
            color: '#fff', border: 'none',
            fontSize: 17, fontWeight: 700, cursor: 'pointer',
            boxShadow: `0 10px 25px ${ACCENT}40`,
            transition: 'transform 0.2s'
          }}
        >
          Démarrer l'aventure
        </button>
        
        <div style={{ position: 'absolute', bottom: 40, fontSize: 11, opacity: 0.4, letterSpacing: 1 }}>
          VERSION 1.0 • LIVIGO PREMIUM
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

      <div style={{
        background: '#fff', borderTop: '1px solid #e2e8f0',
        display: 'flex', padding: '4px 0 8px',
        zIndex: 500
      }}>
        <BottomTab icon={<FiHome size={22} />} label="Accueil" active={tab === 'home'} onClick={() => setTab('home')} />
        <BottomTab icon={<FiClock size={22} />} label="Activité" active={tab === 'activity'} onClick={() => setTab('activity')} />
        <BottomTab icon={<FiUser size={22} />} label="Profil" active={tab === 'profile'} onClick={() => setTab('profile')} />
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
