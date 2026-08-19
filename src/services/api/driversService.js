import apiClient from './apiClient'
import { DRIVER_STATUS_STYLES } from '../../data/mockApiData'

export function mapDriver(d) {
  if (!d) return d
  return {
    ...d,
    rides: d.rides_count ?? 0,
    amount: typeof d.total_earnings === 'number' ? `${d.total_earnings.toLocaleString('fr-FR')} FCFA` : d.total_earnings || '0 FCFA',
    registered: d.created_at ? new Date(d.created_at).toLocaleDateString('fr-FR') : '—',
    submittedDate: d.submitted_date ? new Date(d.submitted_date).toLocaleDateString('fr-FR') : '—',
    rejectedDate: d.rejected_date ? new Date(d.rejected_date).toLocaleDateString('fr-FR') : '—',
    reason: d.rejection_reason || '—',
    until: d.rejected_until ? new Date(d.rejected_until).toLocaleDateString('fr-FR') : '—',
    signupDate: d.submitted_date ? new Date(d.submitted_date).toLocaleDateString('fr-FR') : (d.created_at ? new Date(d.created_at).toLocaleDateString('fr-FR') : '—')
  }
}

export async function getDrivers() {
  const { data } = await apiClient.get('/drivers')
  return data.map(mapDriver)
}

export async function getDriver(id) {
  const { data } = await apiClient.get(`/drivers/${id}`)
  return mapDriver(data)
}

export async function getBasicSignupDrivers() {
  const { data } = await apiClient.get('/drivers?signup_step=basic')
  return data.map(mapDriver)
}

export async function getPendingDrivers() {
  const { data } = await apiClient.get('/drivers?status=En+attente')
  return data.map(mapDriver)
}

export async function getRejectedDrivers() {
  const { data } = await apiClient.get('/drivers?status=Rejeté')
  return data.map(mapDriver)
}

export async function getTempRejectedDrivers() {
  const { data } = await apiClient.get('/drivers?status=Rejeté_Temp')
  return data.map(mapDriver)
}

export async function getOnlineDrivers() {
  const { data } = await apiClient.get('/drivers?is_online=true')
  return data.map(mapDriver)
}

export async function getVehicleDrivers() {
  const drivers = await getDrivers()
  return drivers.map(d => ({ ...d, vehicleType: d.vehicle_type || d.vehicle }))
}

export async function getDriverFilters() {
  const drivers = await getDrivers()
  return {
    statuses: ['Tous', ...new Set(drivers.map(d => d.status))],
    zones:    ['Tous', ...new Set(drivers.map(d => d.zone))],
    vehicles: ['Tous', ...new Set(drivers.map(d => d.vehicle))],
  }
}

export async function createDriver(driverData) {
  const { data } = await apiClient.post('/drivers', driverData)
  return data
}

export async function updateDriver(id, driverData) {
  const { data } = await apiClient.put(`/drivers/${id}`, driverData)
  return data
}

export async function approveDriver(id) {
  const { data } = await apiClient.patch(`/drivers/${id}/approve`)
  return data
}

export async function rejectDriver(id, reason, temporary = false, until = null) {
  const { data } = await apiClient.patch(`/drivers/${id}/reject`, { reason, temporary, until })
  return data
}

export async function deleteDriver(id) {
  const { data } = await apiClient.delete(`/drivers/${id}`)
  return data
}

export async function updateDriverLocation(id, lat, lng, is_online) {
  const { data } = await apiClient.patch(`/drivers/${id}/location`, { lat, lng, is_online })
  return data
}

export function getDriverStatusStyles() {
  return DRIVER_STATUS_STYLES
}
