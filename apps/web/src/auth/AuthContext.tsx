import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import type { ReactNode } from 'react'
import axios from 'axios'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api'
const REFRESH_KEY = 'elroi_refresh_token'
const REFRESH_INTERVAL = 14 * 60 * 1000

export type AuthUser = {
  id: string
  email?: string | null
  phone?: string | null
  firstName: string
  lastName?: string | null
  language: 'EN' | 'AM' | 'TI'
  status: string
  roles: string[]
  organizerMemberships?: {
    role: string
    status: string
    organizer: {
      id: string
      name: string
      status: string
    }
  }[]
  createdAt?: string
}

type TokenResponse = {
  accessToken: string
  refreshToken: string
  user?: AuthUser
}

type AuthContextValue = {
  user: AuthUser | null
  accessToken: string | null
  isAuthenticated: boolean
  isLoading: boolean
  login: (identifier: string, password: string) => Promise<void>
  forgotPassword: (email: string) => Promise<string>
  resetPassword: (token: string, newPassword: string) => Promise<string>
  register: (data: {
    email?: string
    phone?: string
    firstName: string
    lastName?: string
    password: string
    language: 'EN' | 'AM' | 'TI'
  }) => Promise<void>
  logout: () => Promise<void>
  updateProfile: (data: {
    firstName: string
    lastName: string | null
    phone: string | null
    language: 'EN' | 'AM' | 'TI'
  }) => Promise<void>
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

// Share one restoration request between StrictMode's development effect runs.
let restorePromise:
  | Promise<{ accessToken: string; refreshToken: string; user: AuthUser } | null>
  | null = null

function restoreSession() {
  if (!restorePromise) {
    restorePromise = (async () => {
      const storedRefreshToken = sessionStorage.getItem(REFRESH_KEY)

      if (!storedRefreshToken) return null

      let accessToken: string
      let refreshToken: string

      try {
        const refreshResponse = await axios.post<TokenResponse>(
          `${API_URL}/auth/refresh`,
          { refreshToken: storedRefreshToken },
        )

        accessToken = refreshResponse.data.accessToken
        refreshToken = refreshResponse.data.refreshToken

        // Refresh tokens rotate: always save the newest token.
        sessionStorage.setItem(REFRESH_KEY, refreshToken)
      } catch {
        sessionStorage.removeItem(REFRESH_KEY)
        return null
      }

      try {
        // Unique query parameter prevents a stale cached profile response.
        const profileResponse = await axios.get<{ user: AuthUser }>(
          `${API_URL}/auth/me`,
          {
            params: { _authRefresh: Date.now() },
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
          },
        )

        return {
          accessToken,
          refreshToken,
          user: profileResponse.data.user,
        }
      } catch (error) {
        console.error('Session profile restoration failed:', error)
        // Keep the rotated refresh token so restoration can be retried.
        return null
      }
    })().finally(() => {
      restorePromise = null
    })
  }

  return restorePromise
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [accessToken, setAccessToken] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let active = true

    void restoreSession()
      .then((session) => {
        if (!active) return

        if (session) {
          setAccessToken(session.accessToken)
          setUser(session.user)
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const refreshAccessToken = useCallback(async () => {
    const currentRefreshToken = sessionStorage.getItem(REFRESH_KEY)

    if (!currentRefreshToken) {
      setAccessToken(null)
      setUser(null)
      return
    }

    try {
      const response = await axios.post<TokenResponse>(
        `${API_URL}/auth/refresh`,
        { refreshToken: currentRefreshToken },
      )

      setAccessToken(response.data.accessToken)
      sessionStorage.setItem(REFRESH_KEY, response.data.refreshToken)
    } catch {
      sessionStorage.removeItem(REFRESH_KEY)
      setAccessToken(null)
      setUser(null)
    }
  }, [])

  // Refresh before the 15-minute access token expires.
  useEffect(() => {
    if (!accessToken) return

    const timer = window.setTimeout(() => {
      void refreshAccessToken()
    }, REFRESH_INTERVAL)

    return () => window.clearTimeout(timer)
  }, [accessToken, refreshAccessToken])

  const login = useCallback(async (identifier: string, password: string) => {
    const normalizedIdentifier = identifier.trim()
    const isEmail = normalizedIdentifier.includes('@')

    const response = await axios.post<TokenResponse>(
      `${API_URL}/auth/login`,
      {
        ...(isEmail
          ? { email: normalizedIdentifier.toLowerCase() }
          : { phone: normalizedIdentifier }),
        password,
      },
    )

    sessionStorage.setItem(REFRESH_KEY, response.data.refreshToken)
    setAccessToken(response.data.accessToken)
    setUser(response.data.user ?? null)

    // If the login response ever omits the user, retrieve the profile.
    if (!response.data.user) {
      const profile = await axios.get<{ user: AuthUser }>(
        `${API_URL}/auth/me`,
        {
          headers: {
            Authorization: `Bearer ${response.data.accessToken}`,
          },
        },
      )
      setUser(profile.data.user)
    }
  }, [])

  const forgotPassword = useCallback(async (email: string) => {
    const response = await axios.post<{ message: string }>(
      `${API_URL}/auth/forgot-password`,
      { email: email.trim().toLowerCase() },
    )
    return response.data.message
  }, [])

  const resetPassword = useCallback(async (token: string, newPassword: string) => {
    const response = await axios.post<{ message: string }>(
      `${API_URL}/auth/reset-password`,
      { token, newPassword },
    )
    return response.data.message
  }, [])

  const register = useCallback(async (data: {
    email?: string
    phone?: string
    firstName: string
    lastName?: string
    password: string
    language: 'EN' | 'AM' | 'TI'
  }) => {
    await axios.post(`${API_URL}/auth/register`, data)
  }, [])

  const updateProfile = useCallback(
    async (data: {
      firstName: string
      lastName: string | null
      phone: string | null
      language: 'EN' | 'AM' | 'TI'
    }) => {
      if (!accessToken) {
        throw new Error('You must be logged in to update your profile.')
      }

      const response = await axios.patch<{ user: AuthUser }>(
        `${API_URL}/auth/me`,
        data,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
      )

      setUser(response.data.user)
    },
    [accessToken],
  )

  const refreshUser = useCallback(async () => {
    if (!accessToken) {
      throw new Error('You must be logged in to refresh your profile.')
    }

    const response = await axios.get<{ user: AuthUser }>(
      `${API_URL}/auth/me`,
      {
        params: { _authRefresh: Date.now() },
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      },
    )

    setUser(response.data.user)
  }, [accessToken])

  const logout = useCallback(async () => {
    const currentRefreshToken = sessionStorage.getItem(REFRESH_KEY)

    try {
      if (currentRefreshToken) {
        await axios.post(`${API_URL}/auth/logout`, {
          refreshToken: currentRefreshToken,
        })
      }
    } catch {
      // Clear the local session even if the API is temporarily unavailable.
    } finally {
      sessionStorage.removeItem(REFRESH_KEY)
      setAccessToken(null)
      setUser(null)
    }
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      accessToken,
      isAuthenticated: Boolean(user && accessToken),
      isLoading,
      login,
      forgotPassword,
      resetPassword,
      register,
      logout,
      updateProfile,
      refreshUser,
    }),
    [
      user,
      accessToken,
      isLoading,
      login,
      forgotPassword,
      resetPassword,
      register,
      logout,
      updateProfile,
      refreshUser,
    ],
  )

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider')
  }

  return context
}
