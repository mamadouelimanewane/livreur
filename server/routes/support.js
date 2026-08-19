import { Router } from 'express'
import sql from '../db-postgres.js'

const router = Router()

router.get('/sos', async (_req, res) => {
  try {
    const alerts = await sql`
      SELECT s.*, u.name AS user_name, u.phone AS user_phone, d.name AS driver_name
      FROM sos_alerts s
      LEFT JOIN users   u ON u.id = s.user_id
      LEFT JOIN drivers d ON d.id = s.driver_id
      ORDER BY s.created_at DESC
    `
    res.json(alerts)
  } catch (err) { res.status(500).json({ error: err.message }) }
})

router.patch('/sos/:id/resolve', async (req, res) => {
  try {
    const [alert] = await sql`UPDATE sos_alerts SET resolved = true WHERE id = ${req.params.id} RETURNING *`
    if (!alert) return res.status(404).json({ error: 'Alerte non trouvée' })
    res.json(alert)
  } catch (err) { res.status(500).json({ error: err.message }) }
})

router.get('/audit', async (_req, res) => {
  try {
    res.json(await sql`SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 200`)
  } catch (err) { res.status(500).json({ error: err.message }) }
})

router.get('/ratings', async (req, res) => {
  try {
    const { driver_id } = req.query
    const ratings = driver_id
      ? await sql`SELECT * FROM ratings WHERE driver_id = ${driver_id} ORDER BY created_at DESC`
      : await sql`SELECT * FROM ratings ORDER BY created_at DESC`
    res.json(ratings)
  } catch (err) { res.status(500).json({ error: err.message }) }
})

router.post('/ratings', async (req, res) => {
  try {
    const { ride_id, driver_id, user_id, score, comment } = req.body
    const id = `RT-${Date.now()}`
    const [rating] = await sql`
      INSERT INTO ratings (id, ride_id, driver_id, user_id, score, comment)
      VALUES (${id}, ${ride_id}, ${driver_id || null}, ${user_id || null}, ${score}, ${comment || null})
      RETURNING *
    `
    // Mettre à jour la course avec la note et la suggestion client dans 'notes'
    await sql`
      UPDATE rides SET
        rating = ${score},
        notes = COALESCE(${comment}, notes)
      WHERE id = ${ride_id}
    `
    res.status(201).json(rating)
  } catch (err) { res.status(500).json({ error: err.message }) }
})

export default router
