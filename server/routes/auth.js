import { Router } from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import sql from '../db-postgres.js'

const router = Router()
const JWT_SECRET = process.env.JWT_SECRET || 'livigo-super-secret-key-12345'

// S'assurer que les colonnes de mot de passe existent
try {
  await sql`ALTER TABLE drivers ADD COLUMN IF NOT EXISTS password TEXT`
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS password TEXT`
} catch (e) {
  console.warn("Champs de mot de passe déjà présents ou erreur d'alter:", e.message)
}

// 1. INSCRIPTION CLIENT (POST /api/auth/register-user)
router.post('/register-user', async (req, res) => {
  try {
    const { name, phone, email, password, zone } = req.body
    if (!email || !password || !name) return res.status(400).json({ error: 'Champs obligatoires manquants' })

    const [existing] = await sql`SELECT id FROM users WHERE email = ${email}`
    if (existing) return res.status(400).json({ error: 'Cet email est déjà utilisé' })

    const hashedPassword = await bcrypt.hash(password, 10)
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

    const [existing] = await sql`SELECT id FROM drivers WHERE email = ${email}`
    if (existing) return res.status(400).json({ error: 'Cet email est déjà utilisé' })

    const hashedPassword = await bcrypt.hash(password, 10)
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
    if (!user) return res.status(401).json({ error: 'Identifiants invalides' })

    // Si le mot de passe est en clair (seed de démo) ou haché
    const isValid = user.password.startsWith('$2') 
      ? await bcrypt.compare(password, user.password)
      : password === user.password

    if (!isValid) return res.status(401).json({ error: 'Identifiants invalides' })

    const token = jwt.sign({ id: user.id, role: 'user', email: user.email }, JWT_SECRET, { expiresIn: '7d' })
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
    if (!driver) return res.status(401).json({ error: 'Identifiants invalides' })

    const isValid = driver.password && driver.password.startsWith('$2') 
      ? await bcrypt.compare(password, driver.password)
      : password === driver.password

    if (!isValid) return res.status(401).json({ error: 'Identifiants invalides' })

    const token = jwt.sign({ id: driver.id, role: 'driver', email: driver.email }, JWT_SECRET, { expiresIn: '7d' })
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
    if (!admin) return res.status(401).json({ error: 'Identifiants invalides' })

    const isValid = admin.password.startsWith('$2') 
      ? await bcrypt.compare(password, admin.password)
      : password === admin.password

    if (!isValid) return res.status(401).json({ error: 'Identifiants invalides' })

    const token = jwt.sign({ id: admin.id, role: admin.role, email: admin.email }, JWT_SECRET, { expiresIn: '2d' })
    const { password: _, ...adminInfo } = admin
    res.json({ user: adminInfo, token })
  } catch (err) { res.status(500).json({ error: err.message }) }
})

router.post('/logout', (_req, res) => res.json({ success: true }))

export default router
