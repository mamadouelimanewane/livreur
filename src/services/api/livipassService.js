/**
 * livipassService.js
 * LiviPass — Abonnement mensuel client (5 000 FCFA/mois)
 * Tarif plafonné, courses illimitées, cashback, avantages exclusifs
 */
import { supabase } from './supabaseClient'
import { saveToCache, getFromCache } from './offlineCacheService'

export const LIVIPASS_PLANS = {
  monthly: {
    id: 'monthly',
    name: 'LiviPass Mensuel',
    price: 5000,
    currency: 'FCFA',
    duration: 30,
    color: '#7c3aed',
    badge: '🏆',
    benefits: [
      { icon: '💰', label: 'Tarif plafonné', desc: 'Max 800 FCFA par course (au lieu de 1 200+)' },
      { icon: '🚀', label: 'Priorité matching', desc: 'Conducteur assigné en priorité' },
      { icon: '🎁', label: 'Cashback 5%', desc: '5% remboursé en LiviStars sur chaque course' },
      { icon: '🚫', label: 'Annulation gratuite', desc: 'Annulations illimitées sans frais' },
      { icon: '📞', label: 'Support premium', desc: 'Ligne dédiée, réponse en moins de 2 min' },
      { icon: '🛵', label: 'LiviMoto offert', desc: '3 courses LiviMoto gratuites/mois' },
    ],
    savings_estimate: '15 000 FCFA économisés/mois en moyenne',
  },
  quarterly: {
    id: 'quarterly',
    name: 'LiviPass Trimestriel',
    price: 12000,
    currency: 'FCFA',
    duration: 90,
    color: '#059669',
    badge: '💎',
    discount: '-20%',
    benefits: [
      { icon: '💰', label: 'Tarif plafonné', desc: 'Max 700 FCFA par course' },
      { icon: '🚀', label: 'Priorité maximale', desc: 'Toujours le premier servi' },
      { icon: '🎁', label: 'Cashback 8%', desc: '8% remboursé en LiviStars' },
      { icon: '🚫', label: 'Annulation gratuite', desc: 'Annulations illimitées sans frais' },
      { icon: '📞', label: 'Support VIP', desc: 'Agent dédié, disponible 24/7' },
      { icon: '🛵', label: 'LiviMoto offert', desc: '10 courses LiviMoto gratuites/mois' },
      { icon: '✈️', label: 'Aéroport DSS', desc: 'Tarif fixe 3 500 FCFA garanti' },
    ],
    savings_estimate: '40 000 FCFA économisés/trimestre',
  },
}

export async function getUserPass(userId) {
  const cached = getFromCache(`livipass_${userId}`)
  if (cached) return cached

  try {
    const { data, error } = await supabase
      .from('passes')
      .select('*')
      .eq('user_id', userId)
      .eq('is_active', true)
      .single()
    if (error) throw error
    if (data) {
      const pass = { ...data, plan_details: LIVIPASS_PLANS[data.plan] }
      saveToCache(`livipass_${userId}`, pass)
      return pass
    }
  } catch {}

  return null
}

export async function subscribeLiviPass(userId, planId) {
  const plan = LIVIPASS_PLANS[planId]
  if (!plan) return { error: 'Plan inconnu' }

  const expiresAt = new Date()
  expiresAt.setDate(expiresAt.getDate() + plan.duration)

  try {
    // Désactiver l'ancien pass si existant
    await supabase.from('passes').update({ is_active: false }).eq('user_id', userId)

    const { data, error } = await supabase.from('passes').insert({
      user_id: userId,
      plan: planId,
      balance: 0,
      is_active: true,
      expires_at: expiresAt.toISOString(),
    }).select().single()

    if (error) throw error
    return { success: true, pass: data }
  } catch (err) {
    // Mode démo — simuler l'abonnement
    return {
      success: true,
      demo: true,
      pass: {
        id: 'demo-pass-' + Date.now(),
        user_id: userId,
        plan: planId,
        is_active: true,
        expires_at: expiresAt.toISOString(),
        plan_details: plan,
      },
    }
  }
}

export function applyPassPricing(basePrice, hasPass, passType = 'monthly') {
  if (!hasPass) return basePrice
  const caps = { monthly: 800, quarterly: 700 }
  const cap = caps[passType] || 800
  return Math.min(basePrice, cap)
}

export function daysRemaining(expiresAt) {
  const diff = new Date(expiresAt) - new Date()
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)))
}

export function isPassExpired(expiresAt) {
  return new Date(expiresAt) < new Date()
}
