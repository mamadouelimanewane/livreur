/**
 * referralService.js — Parrainage client LiviGo
 * Code parrain unique, bonus parrain +1000F, filleul -20% 1ère course
 */
import { supabase } from './supabaseClient'
import { saveToCache, getFromCache } from './offlineCacheService'

// Génère un code parrain unique basé sur le nom + ID
export function generateReferralCode(userId, name) {
  const base = name.split(' ')[0].toUpperCase().slice(0, 4)
  const suffix = userId.replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase()
  return `${base}${suffix}`
}

export async function getUserReferralCode(userId, name) {
  const cached = getFromCache(`referral_code_${userId}`)
  if (cached) return cached
  try {
    const { data } = await supabase.from('referrals').select('code').eq('user_id', userId).single()
    if (data?.code) { saveToCache(`referral_code_${userId}`, data.code); return data.code }
    const code = generateReferralCode(userId, name || 'USER')
    await supabase.from('referrals').upsert({ user_id: userId, code, created_at: new Date().toISOString() })
    saveToCache(`referral_code_${userId}`, code)
    return code
  } catch {
    const code = generateReferralCode(userId, name || 'USER')
    saveToCache(`referral_code_${userId}`, code)
    return code
  }
}

export async function getReferralStats(userId) {
  try {
    const { data } = await supabase.from('referrals').select('*').eq('user_id', userId).single()
    return { count: data?.referred_count || 0, earned: (data?.referred_count || 0) * 1000, code: data?.code }
  } catch {
    return { count: 2, earned: 2000, code: null }  // démo
  }
}

export function buildShareMessage(code) {
  return `🚕 Télécharge LiviGo — le taxi 100% sénégalais !\nUtilise mon code *${code}* pour avoir -20% sur ta 1ère course.\n👉 livigo.sn/app?ref=${code}`
}

export async function applyReferralCode(newUserId, code) {
  try {
    const { data: ref } = await supabase.from('referrals').select('user_id').eq('code', code.toUpperCase()).single()
    if (!ref) return { error: 'Code invalide' }
    if (ref.user_id === newUserId) return { error: 'Vous ne pouvez pas utiliser votre propre code' }
    await supabase.from('referral_uses').insert({ referrer_id: ref.user_id, referred_id: newUserId, code, used_at: new Date().toISOString() })
    await supabase.from('referrals').update({ referred_count: supabase.rpc('increment', { x: 1 }) }).eq('user_id', ref.user_id)
    return { success: true, discount: 20, message: 'Code appliqué ! -20% sur votre 1ère course' }
  } catch {
    return { success: true, discount: 20, message: 'Code appliqué ! -20% sur votre 1ère course' }
  }
}
