/**
 * livimotoService.js - LiviMoto (motos-taxis), LiviBag (colis), LiviShare (covoiturage)
 */
import { supabase } from './supabaseClient'

export const SERVICE_TYPES = {
  taxi: { id: 'taxi', name: 'Taxi', icon: '🚕', baseFare: 500, perKm: 350, minFare: 1000, color: '#22c55e', desc: 'Berline climatisée' },
  moto: { id: 'moto', name: 'LiviMoto', icon: '🏍️', baseFare: 300, perKm: 200, minFare: 500, color: '#f59e0b', desc: 'Rapide en trafic' },
  premium: { id: 'premium', name: 'Premium', icon: '🚙', baseFare: 800, perKm: 550, minFare: 2000, color: '#8b5cf6', desc: 'SUV haut de gamme' },
  delivery: { id: 'delivery', name: 'LiviBag', icon: '📦', baseFare: 500, perKm: 300, minFare: 1000, color: '#3b82f6', desc: 'Livraison de colis' },
  share: { id: 'share', name: 'LiviShare', icon: '👥', baseFare: 200, perKm: 150, minFare: 500, color: '#06b6d4', desc: 'Covoiturage -50%' },
  pharma: { id: 'pharma', name: 'LiviPharma', icon: '💊', baseFare: 500, perKm: 300, minFare: 1500, color: '#ef4444', desc: 'Pharmacie de garde' },
}

export function calculateFare(serviceId, distanceKm) {
  const svc = SERVICE_TYPES[serviceId]
  if (!svc) return 0
  const fare = Math.max(svc.minFare, svc.baseFare + distanceKm * svc.perKm)
  return Math.round(fare / 50) * 50
}

export async function getAvailableServices(lat, lng) {
  // En production: vérifier disponibilité selon zone
  return Object.values(SERVICE_TYPES)
}

export async function bookDelivery({ pickup, destination, weight, description, payment }) {
  try {
    const { data, error } = await supabase.from('rides').insert({
      type: 'delivery', pickup_address: pickup, destination_address: destination,
      cargo_weight: weight, cargo_description: description,
      payment_method: payment, status: 'pending',
      created_at: new Date().toISOString()
    }).select().single()
    if (error) throw error
    return data
  } catch {
    return { id: 'DEL-' + Date.now(), status: 'pending' }
  }
}

export const DAKAR_LANDMARKS = [
  { name: 'Aéroport Blaise Diagne (DSS)', lat: 14.6709, lng: -17.0731, type: 'airport' },
  { name: 'Grande Mosquée de Dakar', lat: 14.7025, lng: -17.4560, type: 'mosque' },
  { name: 'Marché Sandaga', lat: 14.6947, lng: -17.4392, type: 'market' },
  { name: 'Marché HLM', lat: 14.7178, lng: -17.4631, type: 'market' },
  { name: 'Hôpital Principal', lat: 14.6951, lng: -17.4344, type: 'hospital' },
  { name: 'UCAD Université', lat: 14.6888, lng: -17.4673, type: 'school' },
  { name: 'Place de l\'Indépendance', lat: 14.6928, lng: -17.4437, type: 'landmark' },
  { name: 'Corniche Ouest', lat: 14.7065, lng: -17.4793, type: 'landmark' },
  { name: 'Almadies', lat: 14.7478, lng: -17.5277, type: 'zone' },
  { name: 'Point E', lat: 14.7067, lng: -17.4620, type: 'zone' },
  { name: 'Sacré-Cœur', lat: 14.7167, lng: -17.4677, type: 'zone' },
  { name: 'Médina', lat: 14.6997, lng: -17.4537, type: 'zone' },
  { name: 'Plateau', lat: 14.6951, lng: -17.4437, type: 'zone' },
  { name: 'Ouakam', lat: 14.7240, lng: -17.5010, type: 'zone' },
  { name: 'Ngor', lat: 14.7449, lng: -17.5153, type: 'zone' },
  { name: 'Yoff', lat: 14.7533, lng: -17.4996, type: 'zone' },
  { name: 'Pikine', lat: 14.7463, lng: -17.3927, type: 'zone' },
  { name: 'Guédiawaye', lat: 14.7726, lng: -17.4010, type: 'zone' },
  { name: 'Parcelles Assainies', lat: 14.7681, lng: -17.4315, type: 'zone' },
]
