import { useState, useCallback, useEffect } from 'react'
import AuthContext from './auth-context'
import { getStoredUserSync, getCurrentUser, login as loginWithApi, logout as logoutWithApi } from '../services/api/authService'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(getStoredUserSync)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let mounted = true
    getCurrentUser().then(currentUser => {
      if (mounted) {
        setUser(currentUser)
        setIsLoading(false)
      }
    })
    return () => { mounted = false }
  }, [])

  const login = useCallback(async (credentials) => {
    const userData = await loginWithApi(credentials)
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
