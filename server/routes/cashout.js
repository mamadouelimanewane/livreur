import { Router } from 'express'
import sql from '../db-postgres.js'

const router = Router()

router.get('/', async (req, res) => {
  try {
    const { status } = req.query
    let query = `
      SELECT c.*, d.name AS driver_name, d.phone AS driver_phone, d.zone AS driver_zone, w.balance AS wallet_balance
      FROM cashout_requests c
      LEFT JOIN drivers d ON d.id = c.driver_id
      LEFT JOIN wallets w ON w.driver_id = c.driver_id
      WHERE 1=1
    `
    const params = []
    if (status) { params.push(status); query += ` AND c.status = $${params.length}` }
    query += ' ORDER BY c.created_at DESC'
    res.json(await sql.query(query, params))
  } catch (err) { res.status(500).json({ error: err.message }) }
})

router.post('/', async (req, res) => {
  try {
    const { driver_id, amount, method } = req.body

    // Vérifier si le solde du portefeuille est suffisant
    const [wallet] = await sql`SELECT * FROM wallets WHERE driver_id = ${driver_id}`
    if (!wallet || wallet.balance < amount) {
      return res.status(400).json({ error: 'Solde insuffisant pour demander ce retrait' })
    }

    // Déduire immédiatement du portefeuille (séquestre / hold)
    await sql`
      UPDATE wallets 
      SET balance = balance - ${amount}, updated_at = NOW()
      WHERE driver_id = ${driver_id}
    `

    const id = `CO-${Date.now().toString().slice(-8)}`
    const [c] = await sql`
      INSERT INTO cashout_requests (id, driver_id, amount, method)
      VALUES (${id}, ${driver_id}, ${amount}, ${method || 'Wave'})
      RETURNING *
    `
    res.status(201).json(c)
  } catch (err) { res.status(500).json({ error: err.message }) }
})

router.put('/:id', async (req, res) => {
  try {
    const { status, notes } = req.body

    const [request] = await sql`SELECT * FROM cashout_requests WHERE id = ${req.params.id}`
    if (!request) return res.status(404).json({ error: 'Demande non trouvée' })

    // Si rejeté, recréditer le portefeuille
    if (status === 'Rejeté' && request.status !== 'Rejeté' && request.status !== 'Payé') {
      await sql`
        UPDATE wallets 
        SET balance = balance + ${request.amount}, updated_at = NOW()
        WHERE driver_id = ${request.driver_id}
      `
    }

    const [c] = await sql`
      UPDATE cashout_requests SET
        status = COALESCE(${status}, status),
        notes  = COALESCE(${notes},  notes)
      WHERE id = ${req.params.id} RETURNING *
    `
    res.json(c)
  } catch (err) { res.status(500).json({ error: err.message }) }
})

export default router
