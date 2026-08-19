/**
 * sosService.js - Bouton SOS, partage de trajet, alerte d'urgence
 */
import { supabase } from './supabaseClient'

export async function triggerSOS({ userId, rideId, lat, lng, message = 'SOS - Urgence' }) {
  try {
    const { error } = await supabase.from('sos_alerts').insert({
      user_id: userId, ride_id: rideId, lat, lng,
      message, status: 'active', triggered_at: new Date().toISOString()
    })
    if (error) throw error
  } catch {}
  // Fallback: SMS via Twilio (simulation)
  console.warn('[SOS] Alerte déclenchée:', { userId, lat, lng, message })
  return { success: true, alertId: 'SOS-' + Date.now() }
}

export async function shareTripLink({ rideId, passengerName }) {
  const baseUrl = window.location.origin
  const trackUrl = `${baseUrl}/track/${rideId}`
  try {
    await supabase.from('trip_shares').insert({ ride_id: rideId, created_at: new Date().toISOString() })
  } catch {}
  return trackUrl
}

export async function getActiveSOS() {
  try {
    const { data, error } = await supabase.from('sos_alerts')
      .select('*').eq('status', 'active').order('triggered_at', { ascending: false })
    if (error) throw error
    return data || []
  } catch {
    return []
  }
}

export async function resolveSOS(alertId) {
  try {
    await supabase.from('sos_alerts').update({ status: 'resolved', resolved_at: new Date().toISOString() }).eq('id', alertId)
  } catch {}
}
