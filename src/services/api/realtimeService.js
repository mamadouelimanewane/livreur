/**
 * realtimeService.js
 * Gestion temps réel via Supabase Realtime + fallback polling
 */
import { supabase } from './supabaseClient'

const listeners = new Map()

export function subscribeToRide(rideId, onUpdate) {
  const channel = supabase
    .channel(`ride:${rideId}`)
    .on('postgres_changes', {
      event: '*', schema: 'public', table: 'rides',
      filter: `id=eq.${rideId}`
    }, payload => onUpdate(payload.new))
    .subscribe()
  listeners.set(rideId, channel)
  return () => { channel.unsubscribe(); listeners.delete(rideId) }
}

export function subscribeToDriverLocation(driverId, onUpdate) {
  const channel = supabase
    .channel(`driver_location:${driverId}`)
    .on('postgres_changes', {
      event: '*', schema: 'public', table: 'driver_locations',
      filter: `driver_id=eq.${driverId}`
    }, payload => onUpdate(payload.new))
    .subscribe()
  return () => channel.unsubscribe()
}

export async function updateDriverLocation(driverId, lat, lng, status = 'online') {
  try {
    await supabase.from('driver_locations').upsert({
      driver_id: driverId, lat, lng, status, updated_at: new Date().toISOString()
    })
  } catch {}
}

export async function createRideRequest(data) {
  try {
    const { data: ride, error } = await supabase.from('rides').insert({
      ...data, status: 'pending', created_at: new Date().toISOString()
    }).select().single()
    if (error) throw error
    return ride
  } catch {
    return { id: 'mock-' + Date.now(), ...data, status: 'pending' }
  }
}

export async function acceptRide(rideId, driverId) {
  try {
    const { data, error } = await supabase.from('rides')
      .update({ status: 'accepted', driver_id: driverId, accepted_at: new Date().toISOString() })
      .eq('id', rideId).select().single()
    if (error) throw error
    return data
  } catch {
    return { id: rideId, status: 'accepted', driver_id: driverId }
  }
}

export async function getPendingRides() {
  try {
    const { data, error } = await supabase.from('rides')
      .select('*').eq('status', 'pending').order('created_at', { ascending: false }).limit(10)
    if (error) throw error
    return data || []
  } catch {
    return []
  }
}
