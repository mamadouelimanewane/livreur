import { Router } from 'express'
import sql from '../db-postgres.js'

const router = Router()

// Assurer l'existence des colonnes de temps d'attente, de code promo, de fidélité et de livraison
try {
  await sql`ALTER TABLE rides ADD COLUMN IF NOT EXISTS arrived_at TIMESTAMPTZ`
  await sql`ALTER TABLE rides ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ`
  await sql`ALTER TABLE rides ADD COLUMN IF NOT EXISTS waiting_time_seconds INT DEFAULT 0`
  await sql`ALTER TABLE rides ADD COLUMN IF NOT EXISTS waiting_fee FLOAT DEFAULT 0`
  await sql`ALTER TABLE rides ADD COLUMN IF NOT EXISTS promo_code TEXT`
  await sql`ALTER TABLE rides ADD COLUMN IF NOT EXISTS discount_amount FLOAT DEFAULT 0`
  await sql`ALTER TABLE rides ADD COLUMN IF NOT EXISTS loyalty_discount FLOAT DEFAULT 0`
  await sql`ALTER TABLE rides ADD COLUMN IF NOT EXISTS loyalty_tier TEXT DEFAULT 'Bronze'`
  await sql`ALTER TABLE rides ADD COLUMN IF NOT EXISTS delivery_pin TEXT`
  await sql`ALTER TABLE rides ADD COLUMN IF NOT EXISTS delivery_signature TEXT`
} catch (e) {
  console.warn("Champs de table rides déjà présents ou erreur d'alter:", e.message)
}

router.get('/', async (req, res) => {
  try {
    const { category, status } = req.query
    let query = `
      SELECT r.*,
        d.name AS driver_name, d.phone AS driver_phone,
        u.name AS user_name,   u.phone AS user_phone
      FROM rides r
      LEFT JOIN drivers d ON d.id = r.driver_id
      LEFT JOIN users   u ON u.id = r.user_id
      WHERE 1=1
    `
    const params = []

    if (category) { params.push(category); query += ` AND r.category = $${params.length}` }

    if (status) {
      const statusMap = {
        active:         'En cours',
        completed:      'Terminée',
        cancelled:      'Annulée',
        failed:         'Échouée',
        'auto-cancelled': 'Auto-annulée',
      }
      const dbStatus = statusMap[status] || status
      params.push(dbStatus)
      query += ` AND r.status = $${params.length}`
    }

    query += ' ORDER BY r.created_at DESC'
    const data = await sql.query(query, params)
    res.json(data)
  } catch (err) { res.status(500).json({ error: err.message }) }
})

router.get('/:id', async (req, res) => {
  try {
    const [ride] = await sql`SELECT * FROM rides WHERE id = ${req.params.id}`
    if (!ride) return res.status(404).json({ error: 'Course non trouvée' })
    res.json(ride)
  } catch (err) { res.status(500).json({ error: err.message }) }
})

router.post('/', async (req, res) => {
  try {
    const { client_name, user_id, driver_id, pickup_address, destination_address,
            category, type, price, distance_meters, payment_status, notes, dispatched_by, product, status, promo_code } = req.body
    
    // Calcul du code promo
    let basePrice = price || 0
    let discount_amount = 0
    let appliedCode = null

    if (promo_code) {
      const codeUpper = promo_code.toUpperCase().trim()
      if (codeUpper === 'BIENVENUE') {
        discount_amount = Math.round(basePrice * 0.20) // 20%
        appliedCode = 'BIENVENUE'
      } else if (codeUpper === 'WEEKEND') {
        discount_amount = Math.round(basePrice * 0.15) // 15%
        appliedCode = 'WEEKEND'
      } else if (codeUpper === 'LIVIGO500') {
        discount_amount = Math.min(basePrice, 500) // 500 FCFA max
        appliedCode = 'LIVIGO500'
      }
    }

    // Calcul de la remise fidélité (Tier)
    let loyalty_discount = 0
    let loyalty_tier = 'Bronze'
    if (user_id) {
      const [user] = await sql`SELECT services_count FROM users WHERE id = ${user_id}`
      if (user) {
        const count = user.services_count || 0
        if (count > 30) {
          loyalty_tier = 'Gold'
          loyalty_discount = Math.round(basePrice * 0.10) // 10% Gold discount
        } else if (count >= 10) {
          loyalty_tier = 'Silver'
          loyalty_discount = Math.round(basePrice * 0.05) // 5% Silver discount
        }
      }
    }

    const finalPrice = Math.max(0, basePrice - discount_amount - loyalty_discount)
    const prefix = category === 'delivery' ? 'RD' : 'TX'
    const id = `${prefix}-${Date.now().toString().slice(-6)}`
    
    // Générer un code PIN de livraison à 4 chiffres aléatoires si c'est une livraison
    const deliveryPin = category === 'delivery' ? Math.floor(1000 + Math.random() * 9000).toString() : null
    
    const [ride] = await sql`
      INSERT INTO rides (id, client_name, user_id, driver_id, pickup_address, destination_address,
        category, type, price, distance_meters, payment_status, notes, dispatched_by, product, status, 
        promo_code, discount_amount, loyalty_discount, loyalty_tier, delivery_pin)
      VALUES (${id}, ${client_name}, ${user_id || null}, ${driver_id || null}, ${pickup_address},
        ${destination_address}, ${category || 'taxi'}, ${type}, ${finalPrice},
        ${distance_meters || 0}, ${payment_status || 'pending'}, ${notes || null},
        ${dispatched_by || null}, ${product || null}, ${status || 'En cours'}, 
        ${appliedCode}, ${discount_amount}, ${loyalty_discount}, ${loyalty_tier}, ${deliveryPin})
      RETURNING *
    `
    res.status(201).json(ride)
  } catch (err) { res.status(500).json({ error: err.message }) }
})

router.put('/:id', async (req, res) => {
  try {
    const { status, driver_id, payment_status, rating, notes, arrived_at: arrivedAtBody, started_at: startedAtBody, delivery_pin, delivery_signature } = req.body

    const [oldRide] = await sql`SELECT * FROM rides WHERE id = ${req.params.id}`
    if (!oldRide) return res.status(404).json({ error: 'Course non trouvée' })

    // Si c'est une livraison en cours de finalisation, exiger le code PIN de livraison
    if (status === 'Terminée' && oldRide.status !== 'Terminée' && oldRide.category === 'delivery') {
      if (oldRide.delivery_pin && oldRide.delivery_pin !== delivery_pin) {
        return res.status(400).json({ error: 'Code PIN de livraison incorrect. Impossible de finaliser la livraison.' })
      }
    }

    // --- Verrou d'idempotence : une seule requête peut clôturer la course ---
    // Sans lui, deux appels simultanés créditaient deux fois le portefeuille du conducteur.
    const completing = status === 'Terminée' && oldRide.status !== 'Terminée'
    if (completing) {
      const claimed = await sql`
        UPDATE rides SET status = 'Terminée'
        WHERE id = ${req.params.id} AND status <> 'Terminée'
        RETURNING id
      `
      if (claimed.length === 0) {
        return res.status(409).json({ error: 'Course déjà terminée : opération ignorée (pas de double crédit).' })
      }
    }

    let arrived_at = arrivedAtBody || oldRide.arrived_at
    let started_at = startedAtBody || oldRide.started_at
    let waiting_time_seconds = oldRide.waiting_time_seconds || 0
    let waiting_fee = oldRide.waiting_fee || 0
    let price = oldRide.price || 0

    // Si statut devient 'Arrivé' (chauffeur arrivé au départ)
    if (status === 'Arrivé' && oldRide.status !== 'Arrivé') {
      arrived_at = new Date().toISOString()
    }

    // Si statut devient 'En cours' (début de la course)
    if (status === 'En cours' && oldRide.status !== 'En cours') {
      started_at = new Date().toISOString()
      
      const arrTime = arrived_at ? new Date(arrived_at) : (oldRide.arrived_at ? new Date(oldRide.arrived_at) : null)
      if (arrTime) {
        const diffMs = new Date(started_at) - arrTime
        waiting_time_seconds = Math.max(0, Math.floor(diffMs / 1000))
        
        // Paramètres de facturation (2 mins gratuites, 100 FCFA/min d'attente)
        const graceMins = 2
        const feePerMin = 100
        
        const waitMins = Math.max(0, (waiting_time_seconds / 60) - graceMins)
        waiting_fee = Math.round(waitMins * feePerMin)
        
        // Ajouter les frais d'attente au prix de la course
        price = price + waiting_fee
      }
    }

    const [ride] = await sql`
      UPDATE rides SET
        status = COALESCE(${status}, status),
        driver_id = COALESCE(${driver_id}, driver_id),
        payment_status = COALESCE(${payment_status}, payment_status),
        rating = COALESCE(${rating}, rating),
        notes = COALESCE(${notes}, notes),
        arrived_at = ${arrived_at},
        started_at = ${started_at},
        waiting_time_seconds = ${waiting_time_seconds},
        waiting_fee = ${waiting_fee},
        price = ${price},
        delivery_signature = COALESCE(${delivery_signature}, delivery_signature)
      WHERE id = ${req.params.id} RETURNING *
    `

    if (completing) {
      const finalDriverId = ride.driver_id || oldRide.driver_id
      if (finalDriverId) {
        const finalPrice = ride.price || oldRide.price || 0
        await sql`
          UPDATE drivers SET
            rides_count = rides_count + 1,
            total_earnings = total_earnings + ${finalPrice}
          WHERE id = ${finalDriverId}
        `
        await sql`
          INSERT INTO wallets (driver_id, balance)
          VALUES (${finalDriverId}, ${finalPrice})
          ON CONFLICT (driver_id)
          DO UPDATE SET balance = wallets.balance + ${finalPrice}, updated_at = NOW()
        `
      }

      // Fidélisation client : Créditer la cagnotte (5% de cashback), incrémenter le services_count
      // et calculer l'accumulation de LiviMiles (Modèle Aérien : distance + multiplicateurs)
      if (oldRide.user_id) {
        const finalPrice = ride.price || oldRide.price || 0
        const cashback = Math.round(finalPrice * 0.05) // 5% cashback
        
        // 1. Calcul de la distance parcourue (km)
        const km = (ride.distance_meters || oldRide.distance_meters || 5000) / 1000
        
        // 2. Multiplicateur de catégorie (Taxi Premium = 1.5, Livraison = 1.2, Moto = 1.0)
        let catMult = 1.0
        const rideType = (ride.type || oldRide.type || '').toLowerCase()
        if (rideType.includes('premium')) catMult = 1.5
        else if (rideType.includes('livraison') || rideType.includes('express')) catMult = 1.2

        // 3. Calcul des Status Miles gagnés (Base)
        const statusMilesEarned = Math.round(km * catMult)

        // Fetch user's current loyalty tier for award miles multiplier
        const [user] = await sql`SELECT loyalty_tier, status_miles FROM users WHERE id = ${oldRide.user_id}`
        const currentTier = user?.loyalty_tier || 'Bronze'
        const currentStatusMiles = parseInt(user?.status_miles || 0)

        // 4. Multiplicateur de tier (Bronze = 1.0, Silver = 1.25, Gold = 1.5, Platinum = 2.0)
        let tierMult = 1.0
        if (currentTier === 'Platinum') tierMult = 2.0
        else if (currentTier === 'Gold') tierMult = 1.5
        else if (currentTier === 'Silver') tierMult = 1.25

        // 5. Calcul des Award Miles gagnés (accumulés)
        const awardMilesEarned = Math.round(statusMilesEarned * tierMult)

        // 6. Nouveau cumul de Status Miles pour re-déterminer le tier
        const newStatusMiles = currentStatusMiles + statusMilesEarned
        let newTier = 'Bronze'
        if (newStatusMiles >= 750) newTier = 'Platinum'
        else if (newStatusMiles >= 300) newTier = 'Gold'
        else if (newStatusMiles >= 100) newTier = 'Silver'

        await sql`
          UPDATE users SET
            services_count = services_count + 1,
            wallet_balance = wallet_balance + ${cashback},
            total_distance_km = total_distance_km + ${km},
            status_miles = status_miles + ${statusMilesEarned},
            award_miles = award_miles + ${awardMilesEarned},
            loyalty_tier = ${newTier}
          WHERE id = ${oldRide.user_id}
        `
      }
    }

    res.json(ride)
  } catch (err) { res.status(500).json({ error: err.message }) }
})

router.patch('/:id/assign', async (req, res) => {
  try {
    const { driver_id, dispatched_by } = req.body
    const [ride] = await sql`
      UPDATE rides SET driver_id = ${driver_id}, dispatched_by = ${dispatched_by || 'admin'}, status = 'En cours'
      WHERE id = ${req.params.id} RETURNING *
    `
    if (!ride) return res.status(404).json({ error: 'Course non trouvée' })
    await sql`INSERT INTO audit_logs (id, admin_id, action, entity, entity_id, details)
      VALUES (${`AL-${Date.now()}`}, ${dispatched_by || 'admin'}, 'MANUAL_DISPATCH', 'rides', ${req.params.id}, ${`Dispatch manuel vers ${driver_id}`})`
    res.json(ride)
  } catch (err) { res.status(500).json({ error: err.message }) }
})

export default router
