import apiClient from './apiClient'
import { USER_STATUS_STYLES } from '../../data/mockApiData'

export function mapUser(u) {
  if (!u) return u
  return {
    ...u,
    services: u.services_count ?? 0,
    wallet: typeof u.wallet_balance === 'number' ? `${u.wallet_balance.toLocaleString('fr-FR')} FCFA` : u.wallet_balance || '0 FCFA',
    registered: u.created_at ? new Date(u.created_at).toLocaleDateString('fr-FR') : '—'
  }
}

export async function getUsers() {
  const { data } = await apiClient.get('/users')
  return data.map(mapUser)
}

export async function getUser(id) {
  const { data } = await apiClient.get(`/users/${id}`)
  return mapUser(data)
}

export async function createUser(userData) {
  const { data } = await apiClient.post('/users', userData)
  return data
}

export async function updateUser(id, userData) {
  const { data } = await apiClient.put(`/users/${id}`, userData)
  return data
}

export async function deleteUser(id) {
  const { data } = await apiClient.delete(`/users/${id}`)
  return data
}

export async function getUserFilters() {
  const users = await getUsers()
  return {
    countries: ['Tous', ...new Set(users.map(u => u.country))],
    searchBy: ['Nom', 'Email', 'Téléphone'],
  }
}

export function getUserStatusStyles() { return USER_STATUS_STYLES }
