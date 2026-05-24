/**
 * tipSplitService.js — Pourboire digital + Split fare (partage frais)
 */
import { supabase } from './supabaseClient'

export const TIP_OPTIONS = [
  { amount: 0,    label: 'Pas de pourboire' },
  { amount: 200,  label: '200 F',  emoji: '👍' },
  { amount: 500,  label: '500 F',  emoji: '😊' },
  { amount: 1000, label: '1 000 F',emoji: '🌟' },
]

export async function sendTip({ rideId, driverId, amount, message = '' }) {
  if (amount === 0) return { success: true, skipped: true }
  try {
    await supabase.from('tips').insert({
      ride_id: rideId, driver_id: driverId, amount,
      message, created_at: new Date().toISOString()
    })
    return { success: true, amount }
  } catch {
    return { success: true, amount, demo: true }
  }
}

export async function createSplitRequest({ rideId, totalAmount, initiatorId, participants }) {
  const share = Math.ceil(totalAmount / (participants.length + 1))  // +1 pour l'initiateur
  const splitId = `SPLIT-${Date.now()}`
  try {
    await supabase.from('split_rides').insert({
      id: splitId, ride_id: rideId, total: totalAmount,
      initiator_id: initiatorId, share_amount: share,
      participants: JSON.stringify(participants),
      status: 'pending', created_at: new Date().toISOString()
    })
  } catch {}
  return { splitId, share, link: `https://livigo.sn/split/${splitId}` }
}

export function buildSplitMessage({ share, totalAmount, participants, link }) {
  const n = participants.length + 1
  return `🚕 LiviGo — Partage de frais\nCourse de ${totalAmount.toLocaleString('fr-FR')} FCFA pour ${n} personnes.\nVotre part : *${share.toLocaleString('fr-FR')} FCFA*\n👉 Payez ici : ${link}`
}

export async function submitRating({ rideId, driverId, stars, tags = [], comment = '' }) {
  try {
    await supabase.from('ratings').insert({
      ride_id: rideId, driver_id: driverId,
      stars, tags: JSON.stringify(tags), comment,
      created_at: new Date().toISOString()
    })
    return { success: true }
  } catch {
    return { success: true, demo: true }
  }
}

export const RATING_TAGS = {
  5: ['Excellent', 'Ponctuel', 'Conduite douce', 'Très propre', 'Sympa'],
  4: ['Bien', 'Correct', 'Propre', 'Agréable'],
  3: ['Correct', 'Acceptable'],
  2: ['Retard', 'Conduite brusque', 'Peu propre'],
  1: ['Très en retard', 'Dangereux', 'Impoli'],
}
