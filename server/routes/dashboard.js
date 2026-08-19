import { Router } from 'express'
import sql from '../db-postgres.js'

const router = Router()

router.get('/stats', async (_req, res) => {
  try {
    const [
      driverStats, userStats, rideStats,
      revenueStats, cashoutStats, revenueByDay
    ] = await Promise.all([
      sql`SELECT
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE status = 'Approuvé')   AS approved,
        COUNT(*) FILTER (WHERE status = 'En attente') AS pending,
        COUNT(*) FILTER (WHERE is_online = true)      AS online
        FROM drivers`,

      sql`SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE status = 'Actif') AS active FROM users`,

      sql`SELECT
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE status = 'En cours')     AS active,
        COUNT(*) FILTER (WHERE status = 'Terminée')     AS completed,
        COUNT(*) FILTER (WHERE status IN ('Annulée', 'Auto-annulée')) AS cancelled,
        COUNT(*) FILTER (WHERE category = 'taxi')       AS taxi,
        COUNT(*) FILTER (WHERE category = 'delivery')   AS delivery
        FROM rides`,

      sql`SELECT COALESCE(SUM(price), 0) AS total FROM rides WHERE payment_status = 'paid'`,

      sql`SELECT COALESCE(SUM(amount), 0) AS pending FROM cashout_requests WHERE status = 'En attente'`,

      sql`
        SELECT
          TO_CHAR(created_at::date, 'YYYY-MM-DD') AS date,
          COALESCE(SUM(price), 0) AS revenue
        FROM rides
        WHERE payment_status = 'paid'
          AND created_at >= NOW() - INTERVAL '7 days'
        GROUP BY created_at::date
        ORDER BY date
      `,
    ])

    res.json({
      drivers: { total: +driverStats[0].total, approved: +driverStats[0].approved, pending: +driverStats[0].pending, online: +driverStats[0].online },
      users:   { total: +userStats[0].total, active: +userStats[0].active },
      rides:   { total: +rideStats[0].total, active: +rideStats[0].active, completed: +rideStats[0].completed, cancelled: +rideStats[0].cancelled, taxi: +rideStats[0].taxi, delivery: +rideStats[0].delivery },
      finance: { total_revenue: +revenueStats[0].total, pending_cashout: +cashoutStats[0].pending },
      revenue_by_day: revenueByDay,
    })
  } catch (err) { res.status(500).json({ error: err.message }) }
})

export default router
