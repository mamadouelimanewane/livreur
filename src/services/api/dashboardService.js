import apiClient from './apiClient'

export async function getDashboardStats() {
  try {
    const { data } = await apiClient.get('/dashboard/stats')
    const { drivers, users, rides, finance, revenue_by_day } = data

    return {
      site: {
        users:         users.total,
        drivers:       drivers.approved,
        onlineDrivers: drivers.online,
        countries: 1,
        zones: 2,
        expiringDocs: 0,
        revenue:  formatAmount(finance.total_revenue),
        discount: 0,
      },
      taxi: {
        total:        rides.taxi,
        ongoing:      rides.active,
        completed:    rides.completed,
        cancelled:    rides.cancelled,
        autoCancelled: 0,
        revenue:      formatAmount(finance.total_revenue * 0.7),
        revenueRaw:   finance.total_revenue * 0.7,
        discount: 0,
      },
      delivery: {
        total:        rides.delivery,
        ongoing:      0,
        completed:    rides.completed,
        cancelled:    rides.cancelled,
        autoCancelled: 0,
        revenue:      formatAmount(finance.total_revenue * 0.3),
        revenueRaw:   finance.total_revenue * 0.3,
        discount: 0,
      },
      revenue_by_day,
    }
  } catch (err) {
    console.warn('getDashboardStats failed:', err.message)
    return {
      site: { users: 0, drivers: 0, onlineDrivers: 0, countries: 1, zones: 2, expiringDocs: 0, revenue: '0,00', discount: 0 },
      taxi: { total: 0, ongoing: 0, completed: 0, cancelled: 0, autoCancelled: 0, revenue: '0,00', revenueRaw: 0, discount: 0 },
      delivery: { total: 0, ongoing: 0, completed: 0, cancelled: 0, autoCancelled: 0, revenue: '0,00', revenueRaw: 0, discount: 0 },
    }
  }
}

export async function getAvailableDrivers() {
  try {
    const { data } = await apiClient.get('/drivers?status=Approuvé&is_online=true')
    return data.map(d => ({ ...d, distance: '—', }))
  } catch {
    return []
  }
}

export async function dispatchRide({ pickup, dropoff, client, driverId, serviceType, notes, price, distance }) {
  const { data } = await apiClient.post('/rides', {
    pickup_address:       pickup,
    destination_address:  dropoff,
    client_name:          client || null,
    driver_id:            driverId,
    category:             serviceType?.toLowerCase().includes('taxi') ? 'taxi' : 'delivery',
    type:                 serviceType,
    price:                price ?? 0,
    distance_meters:      distance ?? 0,
    payment_status:       'pending',
    status:               'En cours',
    notes:                notes || null,
    dispatched_by:        'admin',
  })
  return data
}

function formatAmount(n) {
  return Number(n || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
