import { Router } from 'express'
import sql from '../db-postgres.js'

const router = Router()

router.get('/', async (req, res) => {
  try {
    const { status, zone, vehicle_type, is_online, signup_step } = req.query
    let query = 'SELECT * FROM drivers WHERE 1=1'
    const params = []

    if (status)       { params.push(status);       query += ` AND status = $${params.length}` }
    if (zone)         { params.push(zone);          query += ` AND zone = $${params.length}` }
    if (vehicle_type) { params.push(vehicle_type);  query += ` AND vehicle_type = $${params.length}` }
    if (signup_step)  { params.push(signup_step);   query += ` AND signup_step = $${params.length}` }
    if (is_online !== undefined) { params.push(is_online === 'true'); query += ` AND is_online = $${params.length}` }

    query += ' ORDER BY created_at DESC'
    const data = await sql.query(query, params)
    res.json(data)
  } catch (err) { res.status(500).json({ error: err.message }) }
})

router.get('/:id', async (req, res) => {
  try {
    const [driver] = await sql`SELECT * FROM drivers WHERE id = ${req.params.id}`
    if (!driver) return res.status(404).json({ error: 'Conducteur non trouvé' })
    res.json(driver)
  } catch (err) { res.status(500).json({ error: err.message }) }
})

router.post('/', async (req, res) => {
  try {
    const { name, phone, email, zone, vehicle, vehicle_type, brand, plate, year } = req.body
    const id = `DRV-${Date.now().toString(36).toUpperCase()}`
    const [driver] = await sql`
      INSERT INTO drivers (id, name, phone, email, zone, vehicle, vehicle_type, brand, plate, year)
      VALUES (${id}, ${name}, ${phone}, ${email}, ${zone}, ${vehicle}, ${vehicle_type}, ${brand}, ${plate}, ${year})
      RETURNING *
    `
    res.status(201).json(driver)
  } catch (err) { res.status(500).json({ error: err.message }) }
})

router.put('/:id', async (req, res) => {
  try {
    const { name, phone, email, zone, vehicle, vehicle_type, brand, plate, year, status, signup_step, docs } = req.body
    const [driver] = await sql`
      UPDATE drivers SET
        name = COALESCE(${name}, name),
        phone = COALESCE(${phone}, phone),
        email = COALESCE(${email}, email),
        zone = COALESCE(${zone}, zone),
        vehicle = COALESCE(${vehicle}, vehicle),
        vehicle_type = COALESCE(${vehicle_type}, vehicle_type),
        brand = COALESCE(${brand}, brand),
        plate = COALESCE(${plate}, plate),
        year = COALESCE(${year}, year),
        status = COALESCE(${status}, status),
        signup_step = COALESCE(${signup_step}, signup_step),
        docs = COALESCE(${docs}, docs)
      WHERE id = ${req.params.id}
      RETURNING *
    `
    if (!driver) return res.status(404).json({ error: 'Conducteur non trouvé' })
    res.json(driver)
  } catch (err) { res.status(500).json({ error: err.message }) }
})

router.patch('/:id/approve', async (req, res) => {
  try {
    const [driver] = await sql`
      UPDATE drivers SET status = 'Approuvé', rejected_date = NULL, rejection_reason = NULL
      WHERE id = ${req.params.id} RETURNING *
    `
    if (!driver) return res.status(404).json({ error: 'Conducteur non trouvé' })
    await sql`INSERT INTO audit_logs (id, admin_id, action, entity, entity_id, details)
      VALUES (${`AL-${Date.now()}`}, 'admin', 'APPROVE_DRIVER', 'drivers', ${req.params.id}, ${`Approbation ${driver.name}`})`
    res.json(driver)
  } catch (err) { res.status(500).json({ error: err.message }) }
})

router.patch('/:id/reject', async (req, res) => {
  try {
    const { reason, temporary, until } = req.body
    const status = temporary ? 'Rejeté_Temp' : 'Rejeté'
    const [driver] = await sql`
      UPDATE drivers SET status = ${status}, rejection_reason = ${reason || 'Non précisé'},
        rejected_date = NOW(), rejected_until = ${until || null}
      WHERE id = ${req.params.id} RETURNING *
    `
    if (!driver) return res.status(404).json({ error: 'Conducteur non trouvé' })
    res.json(driver)
  } catch (err) { res.status(500).json({ error: err.message }) }
})

router.patch('/:id/location', async (req, res) => {
  try {
    const { lat, lng, is_online } = req.body

    if (is_online === true) {
      const [driver] = await sql`SELECT status FROM drivers WHERE id = ${req.params.id}`
      if (!driver || driver.status !== 'Approuvé') {
        return res.status(403).json({ error: 'Votre compte doit être approuvé par un administrateur pour passer en ligne.' })
      }
    }

    await sql`
      UPDATE drivers SET
        last_lat = COALESCE(${lat}, last_lat),
        last_lng = COALESCE(${lng}, last_lng),
        is_online = COALESCE(${is_online}, is_online)
      WHERE id = ${req.params.id}
    `
    res.json({ success: true })
  } catch (err) { res.status(500).json({ error: err.message }) }
})

router.delete('/:id', async (req, res) => {
  try {
    await sql`DELETE FROM drivers WHERE id = ${req.params.id}`
    res.json({ success: true })
  } catch (err) { res.status(500).json({ error: err.message }) }
})

export default router
