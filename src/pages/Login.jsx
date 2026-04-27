// Login.jsx — Arc login page.

import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { forgotPassword } from '../services/api'
import { PLATFORM } from '../config/platform'

function Login() {
  const navigate  = useNavigate()
  const { login } = useAuth()

  const [email,    setEmail]    = useState('')
  const [password, setPassword] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error,     setError]     = useState('')
  const [sessionMessage, setSessionMessage] = useState('')

  // ── Read logout reason on mount ───────────────
  // AuthContext writes Arc_logout_reason to localStorage before clearing
  // the session — so this component can tell the user WHY they ended up here.
  // We clear it immediately after reading so it does not show again on next visit.
  useEffect(() => {
    const reason = localStorage.getItem('Arc_logout_reason')
    if (reason) {
      localStorage.removeItem('Arc_logout_reason')
      if (reason === 'session_expired') {
        setSessionMessage('Your session has expired. Please sign in again.')
      } else if (reason === 'idle_timeout') {
        setSessionMessage('You were signed out due to inactivity. Please sign in again.')
      }
      // 'manual' logout — no message needed, user chose to log out
    }
  }, [])

  const [showForgot,  setShowForgot]  = useState(false)
  const [forgotEmail, setForgotEmail] = useState('')
  const [isResetting, setIsResetting] = useState(false)
  const [resetResult, setResetResult] = useState(null)
  const [resetError,  setResetError]  = useState('')

  const handleLogin = async () => {
    setError('')
    if (!email || !password) {
      setError('Please enter your email and password')
      return
    }
    setIsLoading(true)
    try {
      const { redirectTo } = await login(email, password)
      navigate(redirectTo || '/tool-launcher')
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleKeyDown = (e) => { if (e.key === 'Enter') handleLogin() }

  const handleForgotPassword = async () => {
    setResetError('')
    setResetResult(null)
    if (!forgotEmail) { setResetError('Please enter your email address'); return }
    setIsResetting(true)
    try {
      const response = await forgotPassword({ email: forgotEmail })
      setResetResult(response.data)
    } catch (err) {
      setResetError(err.response?.data?.message || 'Failed. Please try again.')
    } finally {
      setIsResetting(false)
    }
  }

  // ── Forgot Password Screen ────────────────────
  if (showForgot) {
    return (
      <div style={styles.container}>
        <div style={styles.card}>
          <h1 style={styles.title}>Reset Password</h1>
          <p style={styles.subtitle}>Enter your email and we'll send a temporary password to it</p>

          {!resetResult ? (
            <>
              <div style={styles.field}>
                <label style={styles.label}>Email Address</label>
                <input type="email" style={styles.input} value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleForgotPassword()}
                  disabled={isResetting} />
              </div>
              {resetError && <div style={styles.errorBox}>{resetError}</div>}
              <button style={{ ...styles.button, opacity: isResetting ? 0.7 : 1 }}
                onClick={handleForgotPassword} disabled={isResetting}>
                {isResetting ? 'Sending...' : 'Send Temporary Password'}
              </button>
              <button style={styles.backLink}
                onClick={() => { setShowForgot(false); setResetError(''); setForgotEmail('') }}>
                ← Back to Login
              </button>
            </>
          ) : (
            // resetResult is set — show the same message whether email was found or not.
            // This prevents email enumeration (attacker cannot tell if an email is registered).
            <div>
              <div style={styles.successBox}>
                <p style={styles.successTitle}>📧 Check Your Inbox</p>
                <p style={{ fontSize: '14px', color: '#2e7d32', lineHeight: '1.6', margin: '8px 0' }}>
                  If <strong>{forgotEmail}</strong> is registered in Arc, a temporary
                  password has been sent to it. Please check your inbox (and spam folder).
                </p>
                <p style={{ fontSize: '12px', color: '#666', marginTop: '12px' }}>
                  Use the temporary password to log in, then change it from your account settings.
                </p>
              </div>
              <button style={styles.button} onClick={() => {
                setShowForgot(false); setResetResult(null)
                setForgotEmail(''); setEmail(forgotEmail)
              }}>
                Back to Login
              </button>
            </div>
          )}
        </div>
      </div>
    )
  }

  // ── Login Screen ──────────────────────────────
  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <div style={styles.logoArea}>
          {/* Platform name from config — change in platform.js to rename */}
          <h1 style={styles.title}>{PLATFORM.name}</h1>
          <p style={styles.subtitle}>Sign in to your account</p>
        </div>

        {sessionMessage && <div style={styles.sessionBox}>ℹ️ {sessionMessage}</div>}

        {error && <div style={styles.errorBox}>❌ {error}</div>}

        <div style={styles.field}>
          <label style={styles.label}>Email Address</label>
          <input type="email" style={styles.input} value={email}
            onChange={(e) => setEmail(e.target.value)}
            onKeyDown={handleKeyDown} disabled={isLoading} />
        </div>

        <div style={styles.field}>
          <label style={styles.label}>Password</label>
          <input type="password" style={styles.input} value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={handleKeyDown} disabled={isLoading} />
        </div>

        <button style={{ ...styles.button, opacity: isLoading ? 0.7 : 1 }}
          onClick={handleLogin} disabled={isLoading}>
          {isLoading ? 'Signing in...' : 'Sign In'}
        </button>

        <button style={styles.forgotLink}
          onClick={() => { setShowForgot(true); setForgotEmail(email); setError('') }}>
          Forgot your password?
        </button>
      </div>
    </div>
  )
}

const styles = {
  container: {
    display: 'flex', justifyContent: 'center', alignItems: 'center',
    height: '100vh', backgroundColor: '#f0f4f8',
  },
  card: {
    backgroundColor: '#ffffff', padding: '40px', borderRadius: '12px',
    boxShadow: '0 4px 24px rgba(0,0,0,0.1)', width: '100%', maxWidth: '400px',
  },
  logoArea:  { textAlign: 'center', marginBottom: '28px' },
  title:     { margin: '0 0 4px 0', fontSize: '28px', color: '#1a3c5e', fontWeight: '700' },
  subtitle:  { margin: 0, color: '#888', fontSize: '14px' },
  errorBox: {
    padding: '12px', backgroundColor: '#fff5f5', border: '1px solid #fc8181',
    borderRadius: '6px', color: '#c53030', fontSize: '13px', marginBottom: '16px',
  },
  sessionBox: {
    padding: '12px', backgroundColor: '#e8f4fd', border: '1px solid #bee3f8',
    borderRadius: '6px', color: '#2c5282', fontSize: '13px', marginBottom: '16px',
  },
  successBox: {
    padding: '16px', backgroundColor: '#e8f5e9', border: '1px solid #68d391',
    borderRadius: '8px', marginBottom: '16px',
  },
  successTitle:     { fontWeight: '700', color: '#2e7d32', marginBottom: '8px', fontSize: '14px' },
  forUser:          { fontSize: '13px', color: '#444', marginBottom: '12px' },
  tempPasswordBox:  { backgroundColor: '#1a3c5e', borderRadius: '8px', padding: '12px 16px', textAlign: 'center', marginBottom: '12px' },
  tempPasswordLabel:{ fontSize: '11px', color: '#BDD7EE', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '4px' },
  tempPassword:     { fontSize: '24px', fontWeight: '700', color: '#ffffff', letterSpacing: '4px' },
  noteText:         { fontSize: '12px', color: '#856404', lineHeight: '1.6' },
  infoBox: {
    padding: '14px', backgroundColor: '#e8f4fd', border: '1px solid #bee3f8',
    borderRadius: '8px', fontSize: '13px', color: '#2c5282', marginBottom: '16px',
  },
  field:     { marginBottom: '16px' },
  label:     { display: 'block', marginBottom: '6px', fontSize: '13px', fontWeight: '600', color: '#444' },
  input: {
    width: '100%', padding: '10px 12px', borderRadius: '6px',
    border: '1px solid #ddd', fontSize: '14px', boxSizing: 'border-box',
  },
  button: {
    width: '100%', padding: '12px', backgroundColor: '#1a3c5e',
    color: '#fff', border: 'none', borderRadius: '6px',
    fontSize: '15px', fontWeight: '600', cursor: 'pointer', marginBottom: '12px',
  },
  forgotLink: {
    width: '100%', background: 'none', border: 'none', color: '#2e75b6',
    fontSize: '13px', cursor: 'pointer', textAlign: 'center', padding: '4px',
  },
  backLink: {
    width: '100%', background: 'none', border: 'none', color: '#666',
    fontSize: '13px', cursor: 'pointer', textAlign: 'center', padding: '4px', marginTop: '8px',
  },
}

export default Login
