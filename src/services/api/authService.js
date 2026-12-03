/**
 * Authentification réelle : le serveur délivre un jeton JWT signé.
 * Aucun identifiant n'est stocké dans le bundle client.
 */
import apiClient, { setToken, clearSession, getToken, USER_KEY } from './apiClient'

export { USER_KEY }

const LOGIN_ENDPOINTS = {
  admin:  '/auth/login',
  user:   '/auth/login-user',
  driver: '/auth/login-driver',
}

const APP_TARGET = import.meta.env.VITE_APP_TARGET || 'admin'

export function getStoredUserSync() {
  try {
    const raw = localStorage.getItem(USER_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function storeUser(user) {
  try { localStorage.setItem(USER_KEY, JSON.stringify(user)) } catch { /* stockage indisponible */ }
}

/**
 * Connecte l'utilisateur sur l'endpoint correspondant à la cible de l'application
 * (back-office, client ou conducteur) et mémorise le jeton.
 */
export async function login(credentials, target = APP_TARGET) {
  if (!credentials?.email || !credentials?.password) {
    throw new Error('Veuillez renseigner votre e-mail et votre mot de passe.')
  }

  const endpoint = LOGIN_ENDPOINTS[target] || LOGIN_ENDPOINTS.admin
  const { data } = await apiClient.post(endpoint, {
    email: credentials.email.trim(),
    password: credentials.password,
  })

  if (!data?.token || !data?.user) {
    throw new Error('Réponse d\'authentification invalide.')
  }

  setToken(data.token)
  storeUser(data.user)
  return data.user
}

/**
 * Vérifie la session auprès du serveur (le jeton peut avoir expiré ou le compte
 * avoir été supprimé). Sans jeton, il n'y a pas de session.
 */
export async function getCurrentUser() {
  if (!getToken()) {
    clearSession()
    return null
  }
  const { data } = await apiClient.get('/auth/me')
  if (!data?.user) return null
  storeUser(data.user)
  return data.user
}

export async function logout() {
  try { await apiClient.post('/auth/logout') } catch { /* déconnexion best-effort */ }
  clearSession()
}
