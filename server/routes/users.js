import { Router } from 'express'
import sql from '../db-postgres.js'

const router = Router()

// Assurer l'existence des colonnes de fidélité type "airline"
try {
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS loyalty_tier TEXT DEFAULT 'Bronze'`
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS award_miles INT DEFAULT 0`
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS status_miles INT DEFAULT 0`
  await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS total_distance_km FLOAT DEFAULT 0`
} catch (e) {
  console.warn("Champs de table users déjà présents ou erreur d'alter:", e.message)
}

router.get('/', async (req, res) => {
  try {
    const { status, zone } = req.query
    let query = 'SELECT * FROM users WHERE 1=1'
    const params = []
    if (status) { params.push(status); query += ` AND status = $${params.length}` }
    if (zone)   { params.push(zone);   query += ` AND zone = $${params.length}` }
    query += ' ORDER BY created_at DESC'
    res.json(await sql.query(query, params))
  } catch (err) { res.status(500).json({ error: err.message }) }
})

router.get('/:id', async (req, res) => {
  try {
    const [user] = await sql`SELECT * FROM users WHERE id = ${req.params.id}`
    if (!user) return res.status(404).json({ error: 'Utilisateur non trouvé' })
    res.json(user)
  } catch (err) { res.status(500).json({ error: err.message }) }
})

router.post('/', async (req, res) => {
  try {
    const { name, phone, email, country, zone } = req.body
    const id = `USR-${Date.now().toString(36).toUpperCase()}`
    const [user] = await sql`
      INSERT INTO users (id, name, phone, email, country, zone)
      VALUES (${id}, ${name}, ${phone}, ${email}, ${country || 'Sénégal'}, ${zone})
      RETURNING *
    `
    res.status(201).json(user)
  } catch (err) { res.status(500).json({ error: err.message }) }
})

router.put('/:id', async (req, res) => {
  try {
    const { name, phone, email, zone, status, wallet_balance } = req.body
    const [user] = await sql`
      UPDATE users SET
        name = COALESCE(${name}, name),
        phone = COALESCE(${phone}, phone),
        email = COALESCE(${email}, email),
        zone = COALESCE(${zone}, zone),
        status = COALESCE(${status}, status),
        wallet_balance = COALESCE(${wallet_balance}, wallet_balance)
      WHERE id = ${req.params.id} RETURNING *
    `
    if (!user) return res.status(404).json({ error: 'Utilisateur non trouvé' })
    res.json(user)
  } catch (err) { res.status(500).json({ error: err.message }) }
})

router.delete('/:id', async (req, res) => {
  try {
    await sql`DELETE FROM users WHERE id = ${req.params.id}`
    res.json({ success: true })
  } catch (err) { res.status(500).json({ error: err.message }) }
})

export default router
