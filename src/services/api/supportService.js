import apiClient from './apiClient'
import { MOCK_SUPPORT_TICKETS, SUPPORT_TICKET_PRIORITY_STYLES, SUPPORT_TICKET_STATUS_STYLES } from '../../data/mockApiData'

export async function getCustomerServiceTickets() {
  // Les tickets restent en mock pour l'instant (pas de table dédiée côté API)
  return new Promise(resolve => setTimeout(() => resolve(MOCK_SUPPORT_TICKETS), 200))
}

export async function getCustomerServiceFilters() {
  const tickets = await getCustomerServiceTickets()
  return {
    statuses:   ['Tous statuts',      ...new Set(tickets.map(t => t.status))],
    categories: ['Toutes catégories', ...new Set(tickets.map(t => t.category))],
    priorities: ['Toutes priorités',  ...new Set(tickets.map(t => t.priority))],
  }
}

export function mapSos(s) {
  if (!s) return s
  return {
    ...s,
    requester: s.user_name || s.driver_name || 'Inconnu',
    role: s.driver_id ? 'Conducteur' : 'Utilisateur',
    phone: s.user_phone || '—',
    location: s.zone || `${s.lat || 0}, ${s.lng || 0}`,
    type: s.driver_id ? 'Agression' : 'Accident',
    driver: s.driver_name || '—',
    date: s.created_at ? new Date(s.created_at).toLocaleString('fr-FR', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : '—',
    status: s.resolved ? 'Résolu' : 'En cours'
  }
}

export async function getSosAlerts() {
  const { data } = await apiClient.get('/support/sos')
  return data.map(mapSos)
}

export async function resolveSosAlert(id) {
  const { data } = await apiClient.patch(`/support/sos/${id}/resolve`)
  return data
}

export async function getAuditLogs() {
  const { data } = await apiClient.get('/support/audit')
  return data
}

export async function getRatings(driverId) {
  const url = driverId ? `/support/ratings?driver_id=${driverId}` : '/support/ratings'
  const { data } = await apiClient.get(url)
  return data
}

export function getSupportTicketPriorityStyles() { return SUPPORT_TICKET_PRIORITY_STYLES }
export function getSupportTicketStatusStyles()   { return SUPPORT_TICKET_STATUS_STYLES }
