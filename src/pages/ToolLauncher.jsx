// ToolLauncher.jsx — Home page for all tenant users after login.
// Shows ALL platform tools as a card grid.
// Tools the user has access to are clickable → navigate to tool route.
// Tools with status 'coming_soon' show a "Coming Soon" badge — not clickable.
// Tools the user doesn't have access to are greyed with a lock icon.
// Change Password modal lives here. Logout lives here.
// Sunserk Technology Solutions branding at top.

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { changePassword } from '../services/api'
import { TOOLS } from '../config/platform'

// Sunserk branding — shown at top of launcher
const PLATFORM_NAME = 'Arc'
const PLATFORM_LOGO = null // Add base64 logo string here if needed

function ToolLauncher() {
  const navigate = useNavigate()
  const { user, logout, canAccessTool, allPlatformTools } = useAuth()

  // ── Change password modal ─────────────────────
  const [showCP,    setShowCP]    = useState(false)
  const [cpForm,    setCpForm]    = useState({ currentPassword: '', newPassword: '', confirmPassword: '' })
  const [cpError,   setCpError]   = useState('')
  const [cpSuccess, setCpSuccess] = useState('')
  const [cpSaving,  setCpSaving]  = useState(false)

  const handleChangePassword = async () => {
    setCpError('')
    setCpSuccess('')
    if (!cpForm.currentPassword || !cpForm.newPassword || !cpForm.confirmPassword) {
      return setCpError('All fields are required')
    }
    if (cpForm.newPassword !== cpForm.confirmPassword) {
      return setCpError('New passwords do not match')
    }
    if (cpForm.newPassword.length < 6) {
      return setCpError('Password must be at least 6 characters')
    }
    if (cpForm.currentPassword === cpForm.newPassword) {
      return setCpError('New password must be different from current password')
    }
    setCpSaving(true)
    try {
      await changePassword({ currentPassword: cpForm.currentPassword, newPassword: cpForm.newPassword })
      setCpSuccess('✅ Password changed successfully')
      setCpForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
      setTimeout(() => { setShowCP(false); setCpSuccess('') }, 2000)
    } catch (err) {
      setCpError(err.response?.data?.message || 'Failed to change password')
    } finally {
      setCpSaving(false)
    }
  }

  const closeCP = () => {
    setShowCP(false)
    setCpForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
    setCpError('')
    setCpSuccess('')
  }

  // ── Determine card state for a tool ──────────
  // Returns: 'active' | 'locked' | 'coming_soon'
  const getCardState = (tool) => {
    // User has a licence for this tool → always clickable regardless of status badge
    if (canAccessTool(tool.code)) return 'active'
    // No licence but tool is coming_soon → show coming soon badge
    if (tool.status === 'coming_soon') return 'coming_soon'
    // No licence and tool is active → show locked
    return 'locked'
  }

  const handleCardClick = (tool) => {
    const state = getCardState(tool)
    if (state !== 'active') return
    if (tool.route) {
      // Normalise route — ensure leading slash, lowercase
      const route = tool.route.startsWith('/') ? tool.route : '/' + tool.route
      navigate(route.toLowerCase())
    }
  }

  // ── Render tool icon ──────────────────────────
  const renderIcon = (tool) => {
    if (tool.icon?.fileBase64) {
      return (
        <img
          src={`data:${tool.icon.mimeType || 'image/png'};base64,${tool.icon.fileBase64}`}
          alt={tool.name}
          style={{ width: 48, height: 48, objectFit: 'contain' }}
        />
      )
    }
    return <span style={{ fontSize: 48 }}>{tool.iconEmoji || '🔧'}</span>
  }

  return (
    <div style={s.page}>

      {/* ── Platform header ── */}
      <div style={s.platformHeader}>
        <div style={s.platformLeft}>
          {PLATFORM_LOGO && (
            <img src={PLATFORM_LOGO} alt="Logo" style={{ height: 40, marginRight: 12 }} />
          )}
          <div>
            <div style={s.platformName}>{PLATFORM_NAME}</div>
            <div style={s.platformSub}>Enterprise Resource Platform</div>
          </div>
        </div>
        <div style={s.headerRight}>
          <span style={s.userName}>
            👤 {user?.firstName} {user?.lastName}
          </span>
          {user?.isTenantAdmin && (
            <button style={s.headerBtn} onClick={() => navigate(TOOLS.quotex.routes.team)}>
              👥 Manage Team
            </button>
          )}
          <button style={s.headerBtn} onClick={() => setShowCP(true)}>
            🔑 Change Password
          </button>
          <button style={s.logoutBtn} onClick={() => { logout(); navigate('/') }}>
            Logout
          </button>
        </div>
      </div>

      {/* ── Welcome strip ── */}
      <div style={s.welcomeStrip}>
        <h1 style={s.welcomeText}>
          Welcome, {user?.firstName}!
        </h1>
        <p style={s.welcomeSub}>Select a tool to get started</p>
      </div>

      {/* ── Tool grid ── */}
      <div style={s.gridArea}>
        {allPlatformTools.length === 0 && (
          <div style={s.empty}>No tools available yet. Contact your administrator.</div>
        )}

        <div style={s.grid}>
          {allPlatformTools.map(tool => {
            const state = getCardState(tool)
            const isClickable = state === 'active'

            return (
              <div
                key={tool.code}
                style={{
                  ...s.card,
                  ...(isClickable ? s.cardActive : s.cardLocked),
                  cursor: isClickable ? 'pointer' : 'default',
                }}
                onClick={() => handleCardClick(tool)}
                title={
                  state === 'coming_soon' ? 'Coming Soon'
                  : state === 'locked'    ? 'You do not have access to this tool'
                  : tool.name
                }
              >
                {/* Status badge */}
                {state === 'coming_soon' && (
                  <div style={s.badgeComingSoon}>Coming Soon</div>
                )}
                {state === 'locked' && (
                  <div style={s.badgeLocked}>🔒 Locked</div>
                )}

                {/* Icon */}
                <div style={{
                  ...s.iconWrap,
                  opacity: isClickable ? 1 : 0.35,
                  filter:  isClickable ? 'none' : 'grayscale(100%)',
                }}>
                  {renderIcon(tool)}
                </div>

                {/* Tool name */}
                <div style={{
                  ...s.toolName,
                  color: isClickable ? '#1a3c5e' : '#999',
                }}>
                  {tool.name}
                </div>

                {/* Description */}
                {tool.description && (
                  <div style={{
                    ...s.toolDesc,
                    color: isClickable ? '#666' : '#bbb',
                  }}>
                    {tool.description}
                  </div>
                )}

                {/* Open arrow for active tools */}
                {isClickable && (
                  <div style={s.openArrow}>Open →</div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* ── Change Password Modal ── */}
      {showCP && (
        <div style={s.overlay} onClick={closeCP}>
          <div style={s.modal} onClick={e => e.stopPropagation()}>
            <h3 style={s.modalTitle}>🔑 Change Password</h3>
            <p style={s.modalSub}>Enter your current password and choose a new one</p>

            {['currentPassword', 'newPassword', 'confirmPassword'].map((field, i) => (
              <div key={field} style={{ marginBottom: 14 }}>
                <label style={s.label}>
                  {field === 'currentPassword' ? 'Current Password'
                   : field === 'newPassword'   ? 'New Password'
                   : 'Confirm New Password'}
                </label>
                <input
                  type="password"
                  style={s.input}
                  value={cpForm[field]}
                  onChange={e => setCpForm({ ...cpForm, [field]: e.target.value })}
                  onKeyDown={e => e.key === 'Enter' && i === 2 && handleChangePassword()}
                  disabled={cpSaving}
                />
              </div>
            ))}

            {cpError   && <div style={s.cpError}>{cpError}</div>}
            {cpSuccess && <div style={s.cpOk}>{cpSuccess}</div>}

            <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
              <button
                style={{ ...s.saveBtn, opacity: cpSaving ? 0.7 : 1 }}
                onClick={handleChangePassword}
                disabled={cpSaving}
              >
                {cpSaving ? 'Saving...' : 'Change Password'}
              </button>
              <button style={s.cancelBtn} onClick={closeCP} disabled={cpSaving}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Styles ────────────────────────────────────
const s = {
  page: {
    minHeight: '100vh',
    backgroundColor: '#f0f4f8',
    fontFamily: 'Arial, sans-serif',
  },
  platformHeader: {
    backgroundColor: '#1a3c5e',
    padding: '14px 32px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  platformLeft: {
    display: 'flex', alignItems: 'center',
  },
  platformName: {
    color: '#fff', fontSize: 18, fontWeight: 700, lineHeight: 1.2,
  },
  platformSub: {
    color: 'rgba(255,255,255,0.6)', fontSize: 12,
  },
  headerRight: {
    display: 'flex', alignItems: 'center', gap: 10,
  },
  userName: {
    color: 'rgba(255,255,255,0.8)', fontSize: 13,
    marginRight: 6,
  },
  headerBtn: {
    background: 'none',
    border: '1px solid rgba(255,255,255,0.4)',
    color: 'rgba(255,255,255,0.85)',
    fontSize: 13, cursor: 'pointer',
    padding: '6px 14px', borderRadius: 5,
  },
  logoutBtn: {
    background: 'none',
    border: '1px solid rgba(255,255,255,0.4)',
    color: 'rgba(255,255,255,0.85)',
    fontSize: 13, cursor: 'pointer',
    padding: '6px 14px', borderRadius: 5,
  },
  welcomeStrip: {
    backgroundColor: '#fff',
    borderBottom: '1px solid #e2e8f0',
    padding: '24px 32px 20px',
  },
  welcomeText: {
    margin: 0, fontSize: 26, color: '#1a3c5e', fontWeight: 700,
  },
  welcomeSub: {
    margin: '4px 0 0', fontSize: 14, color: '#888',
  },
  gridArea: {
    padding: '32px',
    maxWidth: 1200,
    margin: '0 auto',
  },
  empty: {
    textAlign: 'center', padding: 60,
    backgroundColor: '#fff', borderRadius: 10,
    color: '#aaa', fontSize: 14,
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
    gap: 20,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: '28px 24px 22px',
    boxShadow: '0 1px 6px rgba(0,0,0,0.07)',
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    textAlign: 'center',
    transition: 'box-shadow 0.15s, transform 0.15s',
    minHeight: 200,
  },
  cardActive: {
    border: '1px solid #dce8f5',
    boxShadow: '0 2px 8px rgba(26,60,94,0.10)',
  },
  cardLocked: {
    border: '1px solid #eee',
    backgroundColor: '#fafafa',
  },
  badgeComingSoon: {
    position: 'absolute', top: 12, right: 12,
    backgroundColor: '#f59e0b',
    color: '#fff', fontSize: 10, fontWeight: 700,
    padding: '3px 8px', borderRadius: 10,
    textTransform: 'uppercase', letterSpacing: '0.5px',
  },
  badgeLocked: {
    position: 'absolute', top: 12, right: 12,
    backgroundColor: '#f0f0f0',
    color: '#999', fontSize: 10, fontWeight: 600,
    padding: '3px 8px', borderRadius: 10,
  },
  iconWrap: {
    marginBottom: 14,
    width: 64, height: 64,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  toolName: {
    fontSize: 15, fontWeight: 700,
    marginBottom: 6,
  },
  toolDesc: {
    fontSize: 12,
    lineHeight: 1.5,
    marginBottom: 12,
  },
  openArrow: {
    marginTop: 'auto',
    fontSize: 12, fontWeight: 600,
    color: '#2e75b6',
    paddingTop: 8,
  },
  // Change password modal
  overlay: {
    position: 'fixed', inset: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
    display: 'flex', justifyContent: 'center', alignItems: 'center',
    zIndex: 9999,
  },
  modal: {
    backgroundColor: '#fff', borderRadius: 12,
    padding: 32, width: '100%', maxWidth: 400,
    boxShadow: '0 8px 32px rgba(0,0,0,0.2)',
  },
  modalTitle: { fontSize: 20, fontWeight: 700, color: '#1a3c5e', margin: '0 0 4px' },
  modalSub:   { fontSize: 13, color: '#888', margin: '0 0 20px' },
  label: {
    display: 'block', marginBottom: 5,
    fontSize: 13, fontWeight: 600, color: '#444',
  },
  input: {
    width: '100%', padding: '10px 12px',
    borderRadius: 6, border: '1px solid #ddd',
    fontSize: 13, boxSizing: 'border-box',
  },
  cpError: {
    padding: '10px 12px', backgroundColor: '#fff5f5',
    border: '1px solid #fc8181', borderRadius: 6,
    color: '#c53030', fontSize: 13, marginBottom: 10,
  },
  cpOk: {
    padding: '10px 12px', backgroundColor: '#e8f5e9',
    border: '1px solid #68d391', borderRadius: 6,
    color: '#2e7d32', fontSize: 13, marginBottom: 10,
  },
  saveBtn: {
    flex: 1, padding: 11,
    backgroundColor: '#1a3c5e', color: '#fff',
    border: 'none', borderRadius: 6,
    fontSize: 14, fontWeight: 600, cursor: 'pointer',
  },
  cancelBtn: {
    flex: 1, padding: 11,
    backgroundColor: 'transparent', color: '#666',
    border: '1px solid #ddd', borderRadius: 6,
    fontSize: 14, cursor: 'pointer',
  },
}

export default ToolLauncher
