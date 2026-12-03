import { Router } from 'express'
import bcrypt from 'bcryptjs'
import sql from '../db-postgres.js'
import { signToken, verifyToken } from '../middleware/auth.js'

const router = Router()

// S'assurer que les colonnes de mot de passe existent
try {
  await sql`ALTER TABLE drivers ADD COLUMN IF NOT EXISTS password TEXT`
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS password TEXT`
} catch (e) {
  console.warn("Champs de mot de passe déjà présents ou erreur d'alter:", e.message)
}

const ROUNDS = 10
const MIN_PASSWORD = 6

/**
 * Vérifie un mot de passe et migre à la volée les mots de passe hérités
 * stockés en clair (jeu de démonstration) vers un hachage bcrypt.
 * Retourne true si l'authentification est valide.
 */
async function checkPassword(kind, row, password) {
  if (!row || typeof row.password !== 'string' || row.password.length === 0) return false

  if (row.password.startsWith('$2')) {
    return bcrypt.compare(password, row.password)
  }

  // Mot de passe historique en clair : on compare une seule fois, puis on hache.
  if (row.password !== password) return false

  const hash = await bcrypt.hash(password, ROUNDS)
  if (kind === 'driver')      await sql`UPDATE drivers SET password = ${hash} WHERE id = ${row.id}`
  else if (kind === 'user')   await sql`UPDATE users   SET password = ${hash} WHERE id = ${row.id}`
  else                        await sql`UPDATE admins  SET password = ${hash} WHERE id = ${row.id}`
  return true
}

// 1. INSCRIPTION CLIENT (POST /api/auth/register-user)
router.post('/register-user', async (req, res) => {
  try {
    const { name, phone, email, password, zone } = req.body
    if (!email || !password || !name) return res.status(400).json({ error: 'Champs obligatoires manquants' })
    if (String(password).length < MIN_PASSWORD) return res.status(400).json({ error: `Mot de passe trop court (${MIN_PASSWORD} caractères minimum)` })

    const [existing] = await sql`SELECT id FROM users WHERE email = ${email}`
    if (existing) return res.status(400).json({ error: 'Cet email est déjà utilisé' })

    const hashedPassword = await bcrypt.hash(password, ROUNDS)
    const id = `USR-${Date.now().toString(36).toUpperCase()}`

    const [user] = await sql`
      INSERT INTO users (id, name, phone, email, password, country, zone, status)
      VALUES (${id}, ${name}, ${phone || null}, ${email}, ${hashedPassword}, 'Sénégal', ${zone || null}, 'Actif')
      RETURNING id, name, email, phone, zone, status, created_at
    `
    res.status(201).json(user)
  } catch (err) { res.status(500).json({ error: err.message }) }
})

// 2. INSCRIPTION CHAUFFEUR (POST /api/auth/register-driver)
router.post('/register-driver', async (req, res) => {
  try {
    const { name, phone, email, password, zone, vehicle, vehicle_type, brand, plate, year } = req.body
    if (!email || !password || !name) return res.status(400).json({ error: 'Champs obligatoires manquants' })
    if (String(password).length < MIN_PASSWORD) return res.status(400).json({ error: `Mot de passe trop court (${MIN_PASSWORD} caractères minimum)` })

    const [existing] = await sql`SELECT id FROM drivers WHERE email = ${email}`
    if (existing) return res.status(400).json({ error: 'Cet email est déjà utilisé' })

    const hashedPassword = await bcrypt.hash(password, ROUNDS)
    const id = `DRV-${Date.now().toString(36).toUpperCase()}`

    const [driver] = await sql`
      INSERT INTO drivers (id, name, phone, email, password, zone, vehicle, vehicle_type, brand, plate, year, status, signup_step)
      VALUES (${id}, ${name}, ${phone || null}, ${email}, ${hashedPassword}, ${zone || null}, ${vehicle || null}, 
        ${vehicle_type || 'Moto'}, ${brand || null}, ${plate || null}, ${year || null}, 'En attente', 'complete')
      RETURNING id, name, email, phone, status, signup_step, created_at
    `
    res.status(201).json(driver)
  } catch (err) { res.status(500).json({ error: err.message }) }
})

// 3. CONNEXION CLIENT (POST /api/auth/login-user)
router.post('/login-user', async (req, res) => {
  try {
    const { email, password } = req.body
    if (!email || !password) return res.status(400).json({ error: 'Email et mot de passe requis' })

    const [user] = await sql`SELECT * FROM users WHERE email = ${email}`
    if (!user || !(await checkPassword('user', user, password))) {
      return res.status(401).json({ error: 'Identifiants invalides' })
    }

    const token = signToken({ id: user.id, role: 'user', email: user.email }, '7d')
    const { password: _, ...userInfo } = user
    res.json({ user: userInfo, token })
  } catch (err) { res.status(500).json({ error: err.message }) }
})

// 4. CONNEXION CHAUFFEUR (POST /api/auth/login-driver)
router.post('/login-driver', async (req, res) => {
  try {
    const { email, password } = req.body
    if (!email || !password) return res.status(400).json({ error: 'Email et mot de passe requis' })

    const [driver] = await sql`SELECT * FROM drivers WHERE email = ${email}`
    if (!driver || !(await checkPassword('driver', driver, password))) {
      return res.status(401).json({ error: 'Identifiants invalides' })
    }

    const token = signToken({ id: driver.id, role: 'driver', email: driver.email }, '7d')
    const { password: _, ...driverInfo } = driver
    res.json({ user: driverInfo, token })
  } catch (err) { res.status(500).json({ error: err.message }) }
})

// 5. CONNEXION ADMIN (POST /api/auth/login)
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body
    if (!email || !password) return res.status(400).json({ error: 'Email et mot de passe requis' })

    const [admin] = await sql`SELECT * FROM admins WHERE email = ${email}`
    if (!admin || !(await checkPassword('admin', admin, password))) {
      return res.status(401).json({ error: 'Identifiants invalides' })
    }

    const token = signToken({ id: admin.id, role: admin.role, email: admin.email }, '2d')
    const { password: _, ...adminInfo } = admin
    res.json({ user: adminInfo, token })
  } catch (err) { res.status(500).json({ error: err.message }) }
})

// 6. SESSION COURANTE (GET /api/auth/me) — protégé
router.get('/me', verifyToken, async (req, res) => {
  try {
    const { id, role } = req.user
    let row
    if (role === 'driver') {
      ;[row] = await sql`SELECT * FROM drivers WHERE id = ${id}`
    } else if (role === 'user') {
      ;[row] = await sql`SELECT * FROM users WHERE id = ${id}`
    } else {
      ;[row] = await sql`SELECT * FROM admins WHERE id = ${id}`
    }
    if (!row) return res.status(401).json({ error: 'Compte introuvable ou supprimé' })

    const { password: _, ...userInfo } = row
    res.json({ user: userInfo })
  } catch (err) { res.status(500).json({ error: err.message }) }
})

router.post('/logout', (_req, res) => res.json({ success: true }))

export default router
