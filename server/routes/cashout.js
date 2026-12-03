import { Router } from 'express'
import sql from '../db-postgres.js'

const router = Router()

const MIN_CASHOUT = 500          // FCFA
const MAX_CASHOUT = 5_000_000    // FCFA
const METHODS = ['Wave', 'Orange Money', 'Free Money']
const STATUSES = ['En attente', 'Approuvé', 'Payé', 'Rejeté']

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
  const { driver_id, amount, method } = req.body

  // --- Validation stricte : un montant négatif ou non entier ne doit jamais passer ---
  if (!driver_id || typeof driver_id !== 'string') {
    return res.status(400).json({ error: 'driver_id requis' })
  }
  const montant = Number(amount)
  if (!Number.isInteger(montant)) {
    return res.status(400).json({ error: 'Le montant doit être un entier (FCFA)' })
  }
  if (montant < MIN_CASHOUT || montant > MAX_CASHOUT) {
    return res.status(400).json({ error: `Le montant doit être compris entre ${MIN_CASHOUT} et ${MAX_CASHOUT} FCFA` })
  }
  if (method && !METHODS.includes(method)) {
    return res.status(400).json({ error: `Moyen de paiement invalide (${METHODS.join(', ')})` })
  }

  try {
    // --- Débit atomique : condition sur le solde dans la requête, pas de lecture-puis-écriture ---
    const debited = await sql`
      UPDATE wallets
      SET balance = balance - ${montant}, updated_at = NOW()
      WHERE driver_id = ${driver_id} AND balance >= ${montant}
      RETURNING balance
    `
    if (debited.length === 0) {
      const [wallet] = await sql`SELECT balance FROM wallets WHERE driver_id = ${driver_id}`
      if (!wallet) return res.status(404).json({ error: 'Portefeuille introuvable pour ce conducteur' })
      return res.status(400).json({ error: 'Solde insuffisant pour demander ce retrait' })
    }

    const id = `CO-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 6).toUpperCase()}`
    const [request] = await sql`
      INSERT INTO cashout_requests (id, driver_id, amount, method, status)
      VALUES (${id}, ${driver_id}, ${montant}, ${method || 'Wave'}, 'En attente')
      RETURNING *
    `
    res.status(201).json(request)
  } catch (err) {
    // Compensation : si la demande n'a pas pu être créée, l'argent débité est restitué.
    try {
      await sql`
        UPDATE wallets SET balance = balance + ${montant}, updated_at = NOW()
        WHERE driver_id = ${driver_id}
      `
    } catch (refundErr) {
      console.error('❌ Remboursement impossible après échec de cashout:', refundErr.message)
    }
    res.status(500).json({ error: err.message })
  }
})

router.put('/:id', async (req, res) => {
  try {
    const { status, notes } = req.body
    if (status !== undefined && !STATUSES.includes(status)) {
      return res.status(400).json({ error: `Statut invalide (${STATUSES.join(', ')})` })
    }

    const [request] = await sql`SELECT * FROM cashout_requests WHERE id = ${req.params.id}`
    if (!request) return res.status(404).json({ error: 'Demande non trouvée' })

    // --- Rejet : transition atomique, remboursement une seule fois ---
    if (status === 'Rejeté' && request.status !== 'Rejeté' && request.status !== 'Payé') {
      const [rejected] = await sql`
        UPDATE cashout_requests
        SET status = 'Rejeté', notes = COALESCE(${notes}, notes)
        WHERE id = ${req.params.id} AND status NOT IN ('Rejeté', 'Payé')
        RETURNING *
      `
      if (!rejected) {
        const [current] = await sql`SELECT * FROM cashout_requests WHERE id = ${req.params.id}`
        return res.json(current)
      }

      await sql`
        UPDATE wallets
        SET balance = balance + ${request.amount}, updated_at = NOW()
        WHERE driver_id = ${request.driver_id}
      `
      return res.json(rejected)
    }

    const [updated] = await sql`
      UPDATE cashout_requests SET
        status = COALESCE(${status ?? null}, status),
        notes  = COALESCE(${notes ?? null}, notes)
      WHERE id = ${req.params.id} RETURNING *
    `
    res.json(updated)
  } catch (err) { res.status(500).json({ error: err.message }) }
})

export default router
