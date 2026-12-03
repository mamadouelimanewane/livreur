/**
 * LiviGo Admin - Serveur Express local
 * Port : 3001
 */
import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { Server } from 'socket.io'

import authRoutes      from './routes/auth.js'
import driversRoutes   from './routes/drivers.js'
import ridesRoutes     from './routes/rides.js'
import usersRoutes     from './routes/users.js'
import dashboardRoutes from './routes/dashboard.js'
import cashoutRoutes   from './routes/cashout.js'
import supportRoutes   from './routes/support.js'
import bonusesRoutes   from './routes/bonuses.js'
import aiRoutes        from './routes/ai.js'
import { verifyToken } from './middleware/auth.js'

const app  = express()
const PORT = process.env.PORT || 3001

const ALLOWED_ORIGINS = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map(o => o.trim())
  .filter(Boolean)

app.use(cors({
  origin: ALLOWED_ORIGINS.length > 0 ? ALLOWED_ORIGINS : true,
  credentials: false,
}))
app.use(express.json({ limit: '1mb' }))
app.use(express.urlencoded({ extended: true }))

/**
 * Aucune réponse ne doit contenir de hachage de mot de passe.
 * Ce garde-fou est central : les routes utilisent `SELECT *`.
 */
function scrubSecrets(value) {
  if (Array.isArray(value)) return value.map(scrubSecrets)
  if (value && typeof value === 'object') {
    const out = {}
    for (const [k, v] of Object.entries(value)) {
      if (k === 'password') continue
      out[k] = scrubSecrets(v)
    }
    return out
  }
  return value
}
app.use((_req, res, next) => {
  const json = res.json.bind(res)
  res.json = body => json(scrubSecrets(body))
  next()
})

// Public : santé + connexion/inscription. Tout le reste exige un jeton.
app.get('/api/health', (_req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }))
app.use('/api/auth', authRoutes)

app.use('/api', verifyToken)

app.use('/api/drivers',   driversRoutes)
app.use('/api/rides',     ridesRoutes)
app.use('/api/users',     usersRoutes)
app.use('/api/dashboard', dashboardRoutes)
app.use('/api/cashout',   cashoutRoutes)
app.use('/api/support',   supportRoutes)
app.use('/api/bonuses',   bonusesRoutes)
app.use('/api/ai',        aiRoutes)

app.use('/api', (_req, res) => res.status(404).json({ error: 'Route inconnue' }))

// Toute erreur de l'API répond en JSON (corps invalide, erreur non gérée…)
app.use((err, _req, res, _next) => {
  const status = err.status || err.statusCode || 500
  if (status >= 500) console.error('❌ Erreur API:', err.message)
  res.status(status).json({ error: status === 400 ? 'Requête invalide (JSON mal formé ?)' : err.message })
})

// Garde le processus en vie et affiche les erreurs non capturées
process.on('uncaughtException',   err => console.error('❌ uncaughtException:', err.message))
process.on('unhandledRejection',  err => console.error('❌ unhandledRejection:', err?.message || err))

const server = app.listen(PORT, () => {
  console.log(`✅ LiviGo API Server démarré sur http://localhost:${PORT}`)
  console.log(`   → Drivers   : http://localhost:${PORT}/api/drivers`)
  console.log(`   → Rides     : http://localhost:${PORT}/api/rides`)
  console.log(`   → Users     : http://localhost:${PORT}/api/users`)
  console.log(`   → Dashboard : http://localhost:${PORT}/api/dashboard/stats`)
  console.log(`   → Cashout   : http://localhost:${PORT}/api/cashout`)
})

const io = new Server(server, {
  cors: { origin: '*' }
})

io.on('connection', socket => {
  console.log(`🔌 Client connecté aux WebSockets: ${socket.id}`)

  socket.on('join_room', roomId => {
    socket.join(roomId)
    console.log(`👤 Socket ${socket.id} a rejoint la chambre: ${roomId}`)
  })

  socket.on('driver_location', data => {
    const { driver_id, lat, lng, ride_id } = data
    if (ride_id) {
      io.to(ride_id).emit('location_update', { driver_id, lat, lng })
    }
  })

  socket.on('ride_status', data => {
    const { ride_id, status } = data
    io.to(ride_id).emit('status_update', { ride_id, status })
  })

  socket.on('sos_alert', data => {
    io.emit('admin_sos_notification', data)
  })

  socket.on('disconnect', () => {
    console.log(`🔌 Client déconnecté: ${socket.id}`)
  })
})

server.on('error', err => {
  if (err.code === 'EADDRINUSE') console.error(`❌ Port ${PORT} déjà utilisé. Changez PORT dans .env`)
  else console.error('❌ Erreur serveur:', err.message)
})
