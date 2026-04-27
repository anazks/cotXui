// AuthContext.jsx — SourceHUB global authentication state.
// Storage keys and tool code fallbacks read from platform.js config.
//
// SESSION MANAGEMENT BUILT IN:
//   1. Token expiry check on mount — avoids pointless /api/auth/me call with dead token
//   2. Idle timeout — auto-logout after 3 hours of no activity
//   3. Idle warning — modal appears at 2h55m giving user 5 minutes to respond
//   4. Refresh token — stored in localStorage, sent to /api/auth/refresh when access token expires
//      (the actual silent refresh happens in api.js interceptor — AuthContext just stores the token)

import { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react'
import { loginUser, getMe } from '../services/api'
import { PLATFORM, TOOLS } from '../config/platform'

const QUOTEX_CODE = TOOLS.quotex.code

// ── Idle timeout configuration ────────────────
const IDLE_LIMIT_MS   = 3 * 60 * 60 * 1000   // 3 hours in milliseconds
const WARN_BEFORE_MS  = 5 * 60 * 1000         // show warning 5 minutes before logout
const WARN_AT_MS      = IDLE_LIMIT_MS - WARN_BEFORE_MS // 2h55m

// ── Token expiry helper ───────────────────────
// Decodes the JWT payload (middle section, base64 encoded) and checks
// the exp field against current time. No secret needed — exp is not sensitive.
// Returns true if token is expired or malformed.
const isTokenExpired = (token) => {
  try {
    const payload = JSON.parse(atob(token.split('.')[1]))
    // payload.exp is in seconds, Date.now() is in milliseconds
    return payload.exp * 1000 < Date.now()
  } catch {
    return true // malformed token — treat as expired
  }
}

const AuthContext = createContext(null)

export function AuthProvider({ children }) {

  const [user,             setUser]             = useState(null)
  const [isLoading,        setIsLoading]        = useState(true)
  const [licenceWarning,   setLicenceWarning]   = useState(null)
  const [allPlatformTools, setAllPlatformTools] = useState([])
  const [showIdleWarning,  setShowIdleWarning]  = useState(false) // drives warning modal in App.jsx

  // Refs for timers — using refs so they survive re-renders without triggering them
  const idleTimerRef    = useRef(null)
  const warningTimerRef = useRef(null)

  // ── Logout ────────────────────────────────────
  // Defined early with useCallback so idle timer can reference it
  const logout = useCallback(async (reason = 'manual') => {
    // Clear idle timers first
    clearTimeout(idleTimerRef.current)
    clearTimeout(warningTimerRef.current)
    setShowIdleWarning(false)

    // Tell server to delete the refresh token record from DB
    // Do this before clearing localStorage so we can send the token
    try {
      const refreshToken = localStorage.getItem(PLATFORM.storageRefreshToken)
      if (refreshToken) {
        // Fire and forget — don't await, don't fail logout if this fails
        fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/auth/logout`, {
          method:  'POST',
          headers: { 'Content-Type': 'application/json' },
          body:    JSON.stringify({ refreshToken }),
        }).catch(() => {}) // silence network errors on logout
      }
    } catch { /* silence */ }

    localStorage.removeItem(PLATFORM.storageToken)
    localStorage.removeItem(PLATFORM.storageRefreshToken)
    localStorage.removeItem(PLATFORM.storageRedirect)

    setUser(null)
    setLicenceWarning(null)
    setAllPlatformTools([])

    // Pass reason so Login page can show appropriate message
    // e.g. "session_expired", "idle_timeout", "manual"
    if (reason !== 'manual') {
      localStorage.setItem('sourcehub_logout_reason', reason)
    }
  }, [])

  // ── Idle timer logic ──────────────────────────
  // resetIdleTimer is called on every user interaction.
  // After WARN_AT_MS of no activity → show warning modal.
  // After IDLE_LIMIT_MS of no activity → logout.

  const resetIdleTimer = useCallback(() => {
    clearTimeout(idleTimerRef.current)
    clearTimeout(warningTimerRef.current)
    setShowIdleWarning(false)

    // Warning fires at 2h55m
    warningTimerRef.current = setTimeout(() => {
      setShowIdleWarning(true)
    }, WARN_AT_MS)

    // Logout fires at 3h
    idleTimerRef.current = setTimeout(() => {
      logout('idle_timeout')
    }, IDLE_LIMIT_MS)
  }, [logout])

  const startIdleWatcher = useCallback(() => {
    const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart']
    events.forEach(e => window.addEventListener(e, resetIdleTimer, { passive: true }))
    resetIdleTimer() // start the first countdown
  }, [resetIdleTimer])

  const stopIdleWatcher = useCallback(() => {
    const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart']
    events.forEach(e => window.removeEventListener(e, resetIdleTimer))
    clearTimeout(idleTimerRef.current)
    clearTimeout(warningTimerRef.current)
    setShowIdleWarning(false)
  }, [resetIdleTimer])

  // ── Restore session on app load ───────────────
  // Checks token expiry BEFORE hitting the server.
  // If token is already expired → clear it, skip the network call.
  // If token is valid → call /api/auth/me to get fresh user data.
  useEffect(() => {
    const restoreSession = async () => {
      const token = localStorage.getItem(PLATFORM.storageToken)

      if (!token) {
        setIsLoading(false)
        return
      }

      // Check expiry client-side first — no network call needed
      if (isTokenExpired(token)) {
        localStorage.removeItem(PLATFORM.storageToken)
        localStorage.removeItem(PLATFORM.storageRefreshToken)
        setIsLoading(false)
        return
      }

      // Token looks valid — verify with server and get fresh user data
      try {
        const response = await getMe()
        setUser(response.data.user)
        if (response.data.allPlatformTools) {
          setAllPlatformTools(response.data.allPlatformTools)
        }
        startIdleWatcher() // start idle timer for restored session
      } catch {
        // Server rejected it (could be revoked, user deactivated, etc.)
        localStorage.removeItem(PLATFORM.storageToken)
        localStorage.removeItem(PLATFORM.storageRefreshToken)
        setUser(null)
      } finally {
        setIsLoading(false)
      }
    }

    restoreSession()

    // Cleanup idle watchers when component unmounts
    return () => stopIdleWatcher()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Login ─────────────────────────────────────
  const login = async (email, password) => {
    const response = await loginUser({ email, password })
    const {
      accessToken,
      refreshToken,
      token,           // backwards compat — server sends both
      user,
      licenceWarning,
      redirectTo,
      allPlatformTools: tools,
    } = response.data

    // Store both tokens — access token for API calls, refresh token for silent renewal
    const accessTok  = accessToken || token
    const refreshTok = refreshToken

    localStorage.setItem(PLATFORM.storageToken,    accessTok)
    localStorage.setItem(PLATFORM.storageRedirect, redirectTo || '/tool-launcher')
    if (refreshTok) {
      localStorage.setItem(PLATFORM.storageRefreshToken, refreshTok)
    }

    setUser(user)
    if (tools)          setAllPlatformTools(tools)
    if (licenceWarning) setLicenceWarning(licenceWarning)

    startIdleWatcher() // start idle timer on login

    return { user, redirectTo: redirectTo || '/tool-launcher' }
  }

  // ── Stay active (called by idle warning modal's "Stay logged in" button) ──
  const stayLoggedIn = useCallback(() => {
    setShowIdleWarning(false)
    resetIdleTimer()
  }, [resetIdleTimer])

  // ── Role check ────────────────────────────────
  const hasRole = (...roles) => {
    if (!user) return false
    return roles.includes(user.role)
  }

  // ── Tool access check ─────────────────────────
  const canAccessTool = (toolCode) => {
    if (!user) return false
    if (user.toolAccess && user.toolAccess.length > 0) {
      const now = new Date()
      return user.toolAccess.some(t =>
        t.toolCode === toolCode &&
        t.isActive !== false &&
        (!t.licenceExpiresAt || new Date(t.licenceExpiresAt) > now)
      )
    }
    if (user.activeTools && user.activeTools.length > 0) {
      return user.activeTools.includes(toolCode)
    }
    return toolCode === QUOTEX_CODE
  }

  // ── Per-tool feature check ────────────────────
  const canAccess = (feature, toolCode = QUOTEX_CODE) => {
    if (!user) return false

    const featureMap = {
      basic: [
        'create_quotation', 'view_own_tracker', 'download_pdf',
        'customer_master', 'part_lookup',
      ],
      pro: [
        'create_quotation', 'view_own_tracker', 'download_pdf',
        'customer_master', 'part_lookup', 'analytics',
        'versioning', 'team_tracker', 'excel_import', 'bulk_upload',
      ],
      enterprise: [
        'create_quotation', 'view_own_tracker', 'download_pdf',
        'customer_master', 'part_lookup', 'analytics',
        'versioning', 'team_tracker', 'excel_import', 'bulk_upload',
        'user_management', 'all_tenant_data', 'approval_workflow',
        'custom_pdf_template', 'custom_excel_template',
      ],
    }

    const getFeatures = (licence) => featureMap[licence] || featureMap['basic']

    const toolEntry = user.toolAccess?.find(
      t => t.toolCode === toolCode && t.isActive
    )

    if (toolEntry) {
      if (toolEntry.licenceExpiresAt && new Date() > new Date(toolEntry.licenceExpiresAt)) {
        return getFeatures('basic').includes(feature)
      }
      return getFeatures(toolEntry.licence).includes(feature)
    }

    if (toolCode === QUOTEX_CODE) {
      return getFeatures(user.licence || 'basic').includes(feature)
    }

    return false
  }

  const value = {
    user,
    isLoading,
    licenceWarning,
    allPlatformTools,
    showIdleWarning,   // consumed by App.jsx to render the warning modal
    login,
    logout,
    stayLoggedIn,      // called by the "Stay logged in" button in the modal
    canAccess,
    canAccessTool,
    hasRole,
    isLoggedIn: !!user,
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside an AuthProvider')
  return context
}
