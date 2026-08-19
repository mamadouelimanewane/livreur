/**
 * Client HTTP centralisé - pointe vers le serveur Express local (/api/*)
 * Vite proxifie /api → http://localhost:3001
 */
import axios from 'axios'

const apiClient = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
  timeout: 10000,
})

// Intercepteur réponse - normalise les erreurs
apiClient.interceptors.response.use(
  (res) => res,
  (err) => {
    const msg = err.response?.data?.error || err.message || 'Erreur serveur'
    return Promise.reject(new Error(msg))
  }
)

export default apiClient
