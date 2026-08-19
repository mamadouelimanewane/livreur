import { Router } from 'express'
import sql from '../db-postgres.js'

const router = Router()

// Création dynamique des tables de bonus sur PostgreSQL si inexistantes
try {
  await sql`
    CREATE TABLE IF NOT EXISTS bonus_goals (
      id         TEXT PRIMARY KEY,
      type       TEXT NOT NULL,
      name       TEXT NOT NULL,
      description TEXT,
      target     FLOAT NOT NULL,
      period     TEXT NOT NULL,
      reward     FLOAT NOT NULL,
      is_active  BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `

  await sql`
    CREATE TABLE IF NOT EXISTS driver_bonuses (
      id           TEXT PRIMARY KEY,
      driver_id    TEXT REFERENCES drivers(id) ON DELETE CASCADE,
      type         TEXT NOT NULL,
      goal_id      TEXT REFERENCES bonus_goals(id) ON DELETE SET NULL,
      goal_name    TEXT,
      progress     FLOAT DEFAULT 0,
      target       FLOAT NOT NULL,
      reward       FLOAT NOT NULL,
      status       TEXT DEFAULT 'pending',
      period_start TIMESTAMPTZ,
      period_end   TIMESTAMPTZ,
      created_at   TIMESTAMPTZ DEFAULT NOW(),
      earned_at    TIMESTAMPTZ,
      paid_at      TIMESTAMPTZ
    )
  `

  // Insérer des objectifs de base si la table est vide
  const [hasGoals] = await sql`SELECT COUNT(*) FROM bonus_goals`
  if (parseInt(hasGoals.count) === 0) {
    await sql`
      INSERT INTO bonus_goals (id, type, name, description, target, period, reward, is_active) VALUES
        ('GOAL-001', 'rides_count', '10 courses/jour', 'Compléter 10 courses en une journée', 10, 'daily', 500, true),
        ('GOAL-002', 'rides_count', '50 courses/semaine', 'Compléter 50 courses en une semaine', 50, 'weekly', 3000, true),
        ('GOAL-003', 'rating', 'Excellence 4.9+', 'Maintenir une note de 4.9+ sur 50 courses', 4.9, 'rolling', 5000, true)
    `
  }
} catch (e) {
  console.warn("Erreur lors de l'initialisation des tables de bonus:", e.message)
}

// 1. Récupérer tous les objectifs actifs
router.get('/goals', async (req, res) => {
  try {
    const goals = await sql`SELECT * FROM bonus_goals WHERE is_active = true ORDER BY reward DESC`
    res.json(goals)
  } catch (err) { res.status(500).json({ error: err.message }) }
})

// 2. Récupérer les bonus attribués à un chauffeur
router.get('/driver/:driverId', async (req, res) => {
  try {
    const bonuses = await sql`
      SELECT * FROM driver_bonuses 
      WHERE driver_id = ${req.params.driverId} 
      ORDER BY created_at DESC
    `
    res.json(bonuses)
  } catch (err) { res.status(500).json({ error: err.message }) }
})

// 3. Réclamer un bonus gagné (crédite le portefeuille)
router.post('/claims/:id', async (req, res) => {
  try {
    const [bonus] = await sql`SELECT * FROM driver_bonuses WHERE id = ${req.params.id}`
    if (!bonus) return res.status(404).json({ error: 'Bonus non trouvé' })
    if (bonus.status !== 'earned') return res.status(400).json({ error: 'Ce bonus ne peut pas être réclamé (statut invalide).' })

    // Mettre à jour le statut du bonus
    const [updated] = await sql`
      UPDATE driver_bonuses SET status = 'claimed', paid_at = NOW()
      WHERE id = ${req.params.id} RETURNING *
    `

    // Créditer le portefeuille du chauffeur
    await sql`
      INSERT INTO wallets (driver_id, balance)
      VALUES (${bonus.driver_id}, ${bonus.reward})
      ON CONFLICT (driver_id)
      DO UPDATE SET balance = wallets.balance + ${bonus.reward}, updated_at = NOW()
    `

    res.json({ success: true, bonus: updated })
  } catch (err) { res.status(500).json({ error: err.message }) }
})

// 4. Moteur de Recommandation d'IA pour les Bonus Chauffeur
router.post('/ai-recommend', async (req, res) => {
  try {
    const { driver_id } = req.body
    if (!driver_id) return res.status(400).json({ error: 'driver_id requis' })

    const [driver] = await sql`SELECT * FROM drivers WHERE id = ${driver_id}`
    if (!driver) return res.status(404).json({ error: 'Chauffeur non trouvé' })

    // Paramètres d'analyse IA basés sur les métriques du chauffeur
    const rating = parseFloat(driver.rating || 5.0)
    const acceptanceRate = parseFloat(driver.acceptance_rate || 100)
    const ridesCount = parseInt(driver.rides_count || 0)

    let recommendedGoal = null
    let reason = ''

    // Algorithme de ciblage IA :
    if (rating < 4.8) {
      // Priorité à l'amélioration de la qualité de service
      recommendedGoal = {
        id: `AI-GOAL-${Date.now().toString(36).toUpperCase()}`,
        type: 'rating',
        name: 'IA : Service Excellence',
        description: 'Atteindre et maintenir une note moyenne de 4.9 sur vos 15 prochains trajets',
        target: 4.9,
        period: 'rolling',
        reward: 3500
      }
      reason = `Basé sur votre note actuelle de ${rating}/5. Ce défi encourage l'excellence du service client.`
    } else if (acceptanceRate < 85) {
      // Priorité à l'assiduité / acceptation des trajets
      recommendedGoal = {
        id: `AI-GOAL-${Date.now().toString(36).toUpperCase()}`,
        type: 'completion_rate',
        name: 'IA : Assiduité Accrue',
        description: 'Maintenir un taux d\'acceptation supérieur à 92% cette semaine',
        target: 92,
        period: 'weekly',
        reward: 4000
      }
      reason = `Basé sur votre taux d'acceptation de ${acceptanceRate}%. Ce défi incite à accepter plus de trajets.`
    } else {
      // Chauffeur performant : booster de volume
      const targetVolume = ridesCount < 20 ? 15 : Math.round(ridesCount * 1.3)
      recommendedGoal = {
        id: `AI-GOAL-${Date.now().toString(36).toUpperCase()}`,
        type: 'rides_count',
        name: 'IA : Booster de courses',
        description: `Compléter un objectif de ${targetVolume} trajets sur la période`,
        target: targetVolume,
        period: 'monthly',
        reward: ridesCount < 20 ? 2500 : 7500
      }
      reason = `Basé sur votre excellent historique (${ridesCount} courses réalisées). Défi de performance volume.`
    }

    res.json({
      driver_id,
      recommendedGoal,
      aiAnalysis: {
        metricsAnalyzed: { rating, acceptanceRate, ridesCount },
        reason: reason,
        confidenceScore: 0.94,
        suggestedAt: new Date().toISOString()
      }
    })
  } catch (err) { res.status(500).json({ error: err.message }) }
})

export default router
