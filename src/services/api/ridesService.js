import apiClient from './apiClient'
import { DELIVERY_RIDE_TITLES, RIDE_STATUS_CONFIG, RIDE_TYPE_FILTER, TAXI_RIDE_TITLES } from '../../data/mockApiData'

export function mapRide(r) {
  if (!r) return r
  return {
    ...r,
    client: r.client_name || 'Client',
    driver: r.driver_name || '—',
    from: r.pickup_address || '—',
    to: r.destination_address || '—',
    amount: typeof r.price === 'number' ? `${r.price.toLocaleString('fr-FR')} FCFA` : r.price || '0 FCFA',
    date: r.created_at ? new Date(r.created_at).toLocaleString('fr-FR', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : '—'
  }
}

export async function getDeliveryRides(status) {
  const params = new URLSearchParams({ category: 'delivery' })
  if (status) params.set('status', status)
  const { data } = await apiClient.get(`/rides?${params}`)
  return data.map(mapRide)
}

export async function getTaxiRides(status) {
  const params = new URLSearchParams({ category: 'taxi' })
  if (status) params.set('status', status)
  const { data } = await apiClient.get(`/rides?${params}`)
  return data.map(mapRide)
}

export async function getAllRides(category, status) {
  const params = new URLSearchParams()
  if (category) params.set('category', category)
  if (status)   params.set('status', status)
  const { data } = await apiClient.get(`/rides?${params}`)
  return data.map(mapRide)
}

export async function getRide(id) {
  const { data } = await apiClient.get(`/rides/${id}`)
  return mapRide(data)
}

export async function createRide(rideData) {
  const { data } = await apiClient.post('/rides', rideData)
  return data
}

export async function updateRide(id, rideData) {
  const { data } = await apiClient.put(`/rides/${id}`, rideData)
  return data
}

export async function assignDriver(rideId, driverId, dispatchedBy) {
  const { data } = await apiClient.patch(`/rides/${rideId}/assign`, { driver_id: driverId, dispatched_by: dispatchedBy })
  return data
}

export function getRideStatusConfig() { return RIDE_STATUS_CONFIG }
export function getRideTypeFilter()   { return RIDE_TYPE_FILTER   }
export function getRideTitles(kind = 'delivery') {
  return kind === 'taxi' ? TAXI_RIDE_TITLES : DELIVERY_RIDE_TITLES
}
