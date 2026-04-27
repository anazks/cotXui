// App.jsx — SourceHUB main router.
// Route structure:
//   /                    LandingPage (marketing + login modal)
//   /login                Login (direct access fallback)
//   /tool-launcher       SourceHUB home (all tools)
//   /quotex/dashboard    QuoteX analytics
//   /quotex/tracker      QuoteX quotation tracker
//   /quotex/new          QuoteX new quotation
//   /admin/*             Super admin panel

import { Routes, Route, Navigate } from 'react-router-dom'
import { useState, useEffect } from 'react'
import { useAuth } from './context/AuthContext'
import { TOOLS }   from './config/platform'

import Login           from './pages/Login'
import LandingPage     from './pages/LandingPage'
import ToolLauncher    from './pages/ToolLauncher'

// QuoteX tool pages
import Dashboard       from './pages/quotex/Dashboard'
import TeamManager     from './pages/quotex/TeamManager'
import Tracker         from './pages/quotex/Tracker'
import NewQuotation    from './pages/quotex/NewQuotation'

// Admin pages
import AdminLayout        from './pages/admin/AdminLayout'
import AdminDashboard     from './pages/admin/AdminDashboard'
import AdminTenants       from './pages/admin/AdminTenants'
import AdminTenantDetail  from './pages/admin/AdminTenantDetail'
import AdminUserDetail    from './pages/admin/AdminUserDetail'
import AdminTools         from './pages/admin/AdminTools'
import IdleWarningModal  from './components/IdleWarningModal'

const QUOTEX_ROUTES = TOOLS.quotex.routes

// ── Protected Route ───────────────────────────
// Checks in order:
//   1. Still loading session restore → show spinner
//   2. Token expiry — checked in useEffect AFTER render, not during
//      (calling logout() during render causes a React state-update-during-render warning)
//   3. Not logged in → redirect to login
function ProtectedRoute({ children }) {
  const { isLoggedIn, isLoading, logout } = useAuth()
  const [isExpired, setIsExpired] = useState(false)

  // Run expiry check after render completes — never during render.
  // Sets a flag which triggers a second render that returns the redirect cleanly.
  useEffect(() => {
    const token = localStorage.getItem('sourcehub_token')
    if (!token) return
    try {
      const payload = JSON.parse(atob(token.split('.')[1]))
      if (payload.exp * 1000 < Date.now()) {
        setIsExpired(true)
      }
    } catch {
      // Malformed token — treat as expired
      setIsExpired(true)
    }
  }, [])

  // Logout is a side effect — runs after render, triggered by the isExpired flag.
  // Separated from the check above so each effect has a single responsibility.
  useEffect(() => {
    if (isExpired) {
      logout('session_expired')
    }
  }, [isExpired, logout])

  if (isLoading)   return <div style={{ padding: 40 }}>Loading...</div>
  if (isExpired)   return <Navigate to="/" />
  if (!isLoggedIn) return <Navigate to="/" />
  return children
}

// ── Super Admin Route ─────────────────────────
function SuperAdminRoute({ children }) {
  const { isLoggedIn, isLoading, user } = useAuth()
  if (isLoading) return <div style={{ padding: 40 }}>Loading...</div>
  if (!isLoggedIn) return <Navigate to="/" />
  if (user?.role !== 'super_admin') return <Navigate to="/tool-launcher" />
  return children
}

function App() {
  const { showIdleWarning, stayLoggedIn, logout } = useAuth()

  return (
    <>
      <Routes>
        {/* Public */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<Login />} />

        {/* SourceHUB launcher — home for all tenant users */}
        <Route path="/tool-launcher" element={
          <ProtectedRoute><ToolLauncher /></ProtectedRoute>
        } />

        {/* QuoteX tool routes */}
        <Route path={QUOTEX_ROUTES.dashboard} element={
          <ProtectedRoute><Dashboard /></ProtectedRoute>
        } />
        <Route path={QUOTEX_ROUTES.tracker} element={
          <ProtectedRoute><Tracker /></ProtectedRoute>
        } />
        <Route path={QUOTEX_ROUTES.newQuotation} element={
          <ProtectedRoute><NewQuotation /></ProtectedRoute>
        } />
        <Route path={QUOTEX_ROUTES.team} element={
          <ProtectedRoute><TeamManager /></ProtectedRoute>
        } />

        {/* Super admin routes */}
        <Route path="/admin" element={
          <SuperAdminRoute><AdminLayout /></SuperAdminRoute>
        }>
          <Route index element={<AdminDashboard />} />
          <Route path="tenants"     element={<AdminTenants />} />
          <Route path="tenants/:id" element={<AdminTenantDetail />} />
          <Route path="users/:id"   element={<AdminUserDetail />} />
          <Route path="tools"       element={<AdminTools />} />
        </Route>

        {/* Catch all */}
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>

      {/* Idle warning modal — rendered outside Routes so it overlays any page.
          showIdleWarning is set by AuthContext after 2h55m of no activity.
          onStay resets the 3h idle timer. onLogout triggers immediate logout. */}
      {showIdleWarning && (
        <IdleWarningModal
          onStay={stayLoggedIn}
          onLogout={() => logout('manual')}
        />
      )}
    </>
  )
}

export default App
