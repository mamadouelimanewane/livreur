/**
 * Client HTTP centralisé - pointe vers le serveur Express (/api/*)
 * Vite proxifie /api → http://localhost:3001 en développement.
 * En production, définir VITE_API_BASE_URL (ex. https://api.livigo.sn/api).
 */
import axios from 'axios'

export const TOKEN_KEY = 'sur_admin_token'
export const USER_KEY = 'sur_admin_user'

export function getToken() {
  try { return localStorage.getItem(TOKEN_KEY) } catch { return null }
}

export function setToken(token) {
  try { localStorage.setItem(TOKEN_KEY, token) } catch { /* stockage indisponible */ }
}

export function clearSession() {
  try {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
  } catch { /* stockage indisponible */ }
}

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  headers: { 'Content-Type': 'application/json' },
  timeout: 15000,
})

// Jeton porter sur chaque appel authentifié
apiClient.interceptors.request.use((config) => {
  const token = getToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// Normalisation des erreurs + purge de session expirée
apiClient.interceptors.response.use(
  (res) => res,
  (err) => {
    const status = err.response?.status
    if (status === 401 && !String(err.config?.url || '').includes('/auth/login')) {
      clearSession()
    }
    const msg = err.response?.data?.error || err.message || 'Erreur serveur'
    const error = new Error(msg)
    error.status = status
    return Promise.reject(error)
  }
)

export default apiClient
