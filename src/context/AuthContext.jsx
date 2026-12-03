import { useState, useCallback, useEffect } from 'react'
import AuthContext from './auth-context'
import { getStoredUserSync, getCurrentUser, login as loginWithApi, logout as logoutWithApi } from '../services/api/authService'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(getStoredUserSync)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let mounted = true

    // La session est validée par le serveur : un jeton expiré ou un compte
    // supprimé déconnecte l'utilisateur, même si le stockage local est intact.
    getCurrentUser()
      .then(currentUser => { if (mounted) setUser(currentUser) })
      .catch(() => { if (mounted) setUser(null) })
      .finally(() => { if (mounted) setIsLoading(false) })

    return () => { mounted = false }
  }, [])

  const login = useCallback(async (credentials, target) => {
    const userData = await loginWithApi(credentials, target)
    setUser(userData)
    return userData
  }, [])

  const logout = useCallback(async () => {
    await logoutWithApi()
    setUser(null)
  }, [])

  const value = { user, login, logout, isLoading }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
