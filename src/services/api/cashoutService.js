import apiClient from './apiClient'

export function mapCashout(c) {
  if (!c) return c
  return {
    ...c,
    driver: c.driver_name || '—',
    phone: c.driver_phone || '—',
    amount: typeof c.amount === 'number' ? `${c.amount.toLocaleString('fr-FR')} FCFA` : c.amount || '0 FCFA',
    balance: typeof c.wallet_balance === 'number' ? `${c.wallet_balance.toLocaleString('fr-FR')} FCFA` : c.wallet_balance || '—',
    requestDate: c.created_at ? new Date(c.created_at).toLocaleDateString('fr-FR') : '—',
    account: c.method === 'Wave' || c.method === 'Orange Money' ? c.driver_phone || '—' : '—'
  }
}

export async function getCashoutRequests(status) {
  const url = status && status !== 'Tous statuts' ? `/cashout?status=${encodeURIComponent(status)}` : '/cashout'
  const { data } = await apiClient.get(url)
  return data.map(mapCashout)
}

export async function updateCashoutStatus(id, status, notes) {
  const { data } = await apiClient.put(`/cashout/${id}`, { status, notes })
  return data
}

export async function createCashoutRequest(driverId, amount, method) {
  const { data } = await apiClient.post('/cashout', { driver_id: driverId, amount, method })
  return data
}
