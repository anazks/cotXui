// TeamManager.jsx — Org chart builder for tenant admins.
// Route: /quotex/team  (accessible from ToolLauncher header)
// Only users with isTenantAdmin: true can edit. Others see read-only view.
//
// Layout:
//   Left panel  — visual org chart tree (read-only display)
//   Right panel — edit form (slide-in when a node is clicked)
//
// Operations:
//   Create team  — pick lead, optional members, optional parent team, optional name
//   Edit team    — change lead, add/remove members, rename, reparent
//   Delete team  — sub-teams re-parent up, members become unassigned

import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import {
  getTeams, getTenantUsers, createTeam, updateTeam, deleteTeam,
} from '../../services/api'
import { TOOLS } from '../../config/platform'

const ROUTES = TOOLS.quotex.routes

// ── Colours ──────────────────────────────────
const C = {
  navy:   '#1a3c5e',
  blue:   '#2e75b6',
  green:  '#2e7d32',
  red:    '#c62828',
  orange: '#f57c00',
  light:  '#f0f4f8',
  border: '#e2e8f0',
  white:  '#ffffff',
  muted:  '#6b7280',
  amber:  '#f59e0b',
}

// ── Helpers ───────────────────────────────────
const userName = (u) => u ? `${u.firstName} ${u.lastName}` : '—'

// Build a nested tree from flat teams array
const buildTree = (teams) => {
  const map  = {}
  const roots = []
  teams.forEach(t => { map[t._id] = { ...t, children: [] } })
  teams.forEach(t => {
    if (t.parentTeamId && map[t.parentTeamId]) {
      map[t.parentTeamId].children.push(map[t._id])
    } else {
      roots.push(map[t._id])
    }
  })
  return roots
}

// ── TeamNode — recursive org chart node ───────
function TeamNode({ team, depth = 0, onSelect, selectedId }) {
  const [expanded, setExpanded] = useState(true)
  const isSelected = selectedId === team._id
  const hasChildren = team.children?.length > 0

  const teamName = team.name || `${userName(team.leadId)}'s Team`

  return (
    <div style={{ marginLeft: depth === 0 ? 0 : 28, position: 'relative' }}>
      {/* Connector line */}
      {depth > 0 && (
        <div style={{
          position: 'absolute', left: -20, top: 20,
          width: 16, height: 1, background: C.border,
        }} />
      )}
      {depth > 0 && (
        <div style={{
          position: 'absolute', left: -20, top: 0,
          width: 1, height: '100%', background: C.border,
        }} />
      )}

      {/* Team card */}
      <div
        onClick={() => onSelect(team)}
        style={{
          background:  isSelected ? C.navy : C.white,
          border:      `1.5px solid ${isSelected ? C.navy : C.border}`,
          borderRadius: 10,
          padding:     '12px 16px',
          cursor:      'pointer',
          marginBottom: 8,
          transition:  'all 0.15s',
          boxShadow:   isSelected ? '0 4px 16px rgba(26,60,94,0.2)' : '0 1px 4px rgba(0,0,0,0.06)',
        }}>
        {/* Team name + expand toggle */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          {hasChildren && (
            <button
              onClick={e => { e.stopPropagation(); setExpanded(x => !x) }}
              style={{ background: 'none', border: 'none', cursor: 'pointer',
                       color: isSelected ? 'rgba(255,255,255,0.7)' : C.muted,
                       fontSize: 12, padding: 0, lineHeight: 1 }}>
              {expanded ? '▼' : '▶'}
            </button>
          )}
          <span style={{
            fontSize: 12, fontWeight: 700, letterSpacing: '0.4px',
            textTransform: 'uppercase',
            color: isSelected ? 'rgba(255,255,255,0.6)' : C.blue,
          }}>
            {teamName}
          </span>
        </div>

        {/* Lead */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
          <span style={{ fontSize: 14, background: isSelected ? 'rgba(255,255,255,0.15)' : '#e8f0f8',
                         borderRadius: 4, padding: '2px 6px', color: isSelected ? '#fff' : C.navy,
                         fontWeight: 600 }}>
            👤 {userName(team.leadId)}
          </span>
          <span style={{ fontSize: 11, color: isSelected ? 'rgba(255,255,255,0.5)' : C.muted }}>
            Lead
          </span>
        </div>

        {/* Members */}
        {team.memberIds?.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
            {team.memberIds.map(m => (
              <span key={m._id} style={{
                fontSize: 11, padding: '2px 7px', borderRadius: 12,
                background: isSelected ? 'rgba(255,255,255,0.12)' : '#f4f6f9',
                color: isSelected ? 'rgba(255,255,255,0.8)' : C.muted,
                border: `1px solid ${isSelected ? 'rgba(255,255,255,0.2)' : C.border}`,
              }}>
                {userName(m)}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Children */}
      {expanded && hasChildren && (
        <div>
          {team.children.map(child => (
            <TeamNode key={child._id} team={child} depth={depth + 1}
              onSelect={onSelect} selectedId={selectedId} />
          ))}
        </div>
      )}
    </div>
  )
}

// ── Edit Panel ─────────────────────────────────
function EditPanel({ team, allUsers, allTeams, onSave, onDelete, onCreate, onClose, isAdmin }) {
  const isNew = !team._id

  const [leadId,       setLeadId]       = useState(team.leadId?._id || team.leadId || '')
  const [memberIds,    setMemberIds]    = useState((team.memberIds || []).map(m => m._id || m))
  const [name,         setName]         = useState(team.name || '')
  const [parentTeamId, setParentTeamId] = useState(team.parentTeamId || '')
  const [saving,       setSaving]       = useState(false)
  const [error,        setError]        = useState('')

  const toggleMember = (uid) => {
    setMemberIds(prev =>
      prev.includes(uid) ? prev.filter(x => x !== uid) : [...prev, uid]
    )
  }

  const handleSave = async () => {
    if (!leadId) { setError('Please select a lead'); return }
    setSaving(true); setError('')
    try {
      const payload = {
        leadId,
        memberIds,
        name,
        parentTeamId: parentTeamId || null,
      }
      if (isNew) await onCreate(payload)
      else       await onSave(team._id, payload)
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save')
    } finally { setSaving(false) }
  }

  const handleDelete = async () => {
    setSaving(true); setError('')
    try { await onDelete(team._id) }
    catch (err) { setError(err.response?.data?.message || 'Failed to delete') }
    finally { setSaving(false) }
  }

  // Users available as lead — not already a lead of another team (unless this one)
  const leadTeamIds = allTeams
    .filter(t => t._id !== team._id)
    .map(t => (t.leadId?._id || t.leadId)?.toString())

  const availableLeads = allUsers.filter(u =>
    !leadTeamIds.includes(u._id.toString()) && u.isActive
  )

  // Members — exclude the selected lead
  // Build set of userIds already in OTHER teams as members (not this team)
  const thisTeamId = team._id?.toString()
  const alreadyMembered = new Set()
  allTeams.forEach(t => {
    if (t._id?.toString() === thisTeamId) return  // skip current team
    ;(t.memberIds || []).forEach(m => {
      alreadyMembered.add((m._id || m)?.toString())
    })
  })

  const availableMembers = allUsers.filter(u =>
    u._id.toString() !== leadId && u.isActive
  )

  return (
    <div style={{
      position: 'fixed', top: 0, right: 0, bottom: 0, width: 'min(480px, 100vw)',
      background: C.white, boxShadow: '-8px 0 32px rgba(0,0,0,0.12)',
      zIndex: 200, overflowY: 'auto', display: 'flex', flexDirection: 'column',
    }}>
      {/* Header */}
      <div style={{ background: C.navy, padding: '20px 24px', color: '#fff' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontSize: 16, fontWeight: 700 }}>
            {isNew ? '+ Create New Team' : `Edit Team`}
          </div>
          <button onClick={onClose}
            style={{ background: 'rgba(255,255,255,0.15)', border: 'none', color: '#fff',
                     width: 28, height: 28, borderRadius: '50%', cursor: 'pointer', fontSize: 14 }}>
            ✕
          </button>
        </div>
        {!isNew && (
          <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.6)', marginTop: 4 }}>
            {team.name || `${userName(team.leadId)}'s Team`}
          </div>
        )}
      </div>

      {/* Form */}
      <div style={{ padding: 24, flex: 1 }}>
        {!isAdmin && (
          <div style={{ padding: '12px 16px', background: '#fff8e1', border: '1px solid #fcd34d',
                         borderRadius: 8, marginBottom: 16, fontSize: 13, color: '#92400e' }}>
            ℹ️ You have read-only access. Contact your tenant admin to make changes.
          </div>
        )}

        {/* Team name */}
        <div style={{ marginBottom: 18 }}>
          <label style={labelStyle}>Team Name (optional)</label>
          <input
            style={inputStyle}
            placeholder={`e.g. North Region, Sales Team A`}
            value={name}
            onChange={e => setName(e.target.value)}
            disabled={!isAdmin}
          />
          <div style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>
            If left blank, displays as "{leadId ? `[Lead Name]'s Team` : 'Team'}"
          </div>
        </div>

        {/* Lead selection */}
        <div style={{ marginBottom: 18 }}>
          <label style={labelStyle}>Team Lead *</label>
          <select
            style={inputStyle}
            value={leadId}
            onChange={e => setLeadId(e.target.value)}
            disabled={!isAdmin}>
            <option value="">— Select lead —</option>
            {availableLeads.map(u => (
              <option key={u._id} value={u._id}>
                {userName(u)} ({u.email})
              </option>
            ))}
          </select>
          <div style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>
            A user can only lead one team. Users already leading another team are not shown.
          </div>
        </div>

        {/* Parent team */}
        <div style={{ marginBottom: 18 }}>
          <label style={labelStyle}>Reports To (parent team)</label>
          <select
            style={inputStyle}
            value={parentTeamId}
            onChange={e => setParentTeamId(e.target.value)}
            disabled={!isAdmin}>
            <option value="">— No parent (root level) —</option>
            {allTeams
              .filter(t => t._id !== team._id)
              .map(t => (
                <option key={t._id} value={t._id}>
                  {t.name || `${userName(t.leadId)}'s Team`}
                </option>
              ))}
          </select>
          <div style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>
            Root level = this lead reports to nobody (top of org chart).
          </div>
        </div>

        {/* Members */}
        <div style={{ marginBottom: 18 }}>
          <label style={labelStyle}>Team Members</label>
          <div style={{
            border: `1px solid ${C.border}`, borderRadius: 8,
            maxHeight: 220, overflowY: 'auto', background: '#fafafa',
          }}>
            {availableMembers.length === 0 && (
              <div style={{ padding: 16, color: C.muted, fontSize: 13 }}>
                No other active users in this tenant.
              </div>
            )}
            {availableMembers.map(u => {
              const sel = memberIds.includes(u._id)
              return (
                <div
                  key={u._id}
                  onClick={() => isAdmin && !alreadyMembered.has(u._id.toString()) && toggleMember(u._id)}
                  style={{
                    padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 10,
                    cursor: isAdmin && !alreadyMembered.has(u._id.toString()) ? 'pointer' : 'not-allowed',
                    background: sel ? '#e8f0f8' : alreadyMembered.has(u._id.toString()) ? '#fafafa' : 'transparent',
                    borderBottom: `1px solid ${C.border}`,
                    opacity: alreadyMembered.has(u._id.toString()) ? 0.5 : 1,
                  }}>
                  <span style={{
                    width: 16, height: 16, borderRadius: 4, flexShrink: 0,
                    border: `1.5px solid ${sel ? C.blue : '#ccc'}`,
                    background: sel ? C.blue : 'transparent',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 10, color: '#fff',
                  }}>
                    {sel ? '✓' : ''}
                  </span>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 500, color: C.navy }}>
                      {userName(u)}
                    </div>
                    <div style={{ fontSize: 11, color: C.muted }}>{u.email}</div>
                  {alreadyMembered.has(u._id.toString()) && (
                    <div style={{ fontSize: 10, color: C.red, marginTop: 2 }}>
                      Already in another team
                    </div>
                  )}
                  </div>
                  {u.role === 'team_lead' && (
                    <span style={{ marginLeft: 'auto', fontSize: 10, padding: '2px 7px',
                                   background: '#fff3cd', color: '#856404',
                                   borderRadius: 10, border: '1px solid #ffc107' }}>
                      Also a Lead
                    </span>
                  )}
                </div>
              )
            })}
          </div>
          <div style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>
            {memberIds.length} member{memberIds.length !== 1 ? 's' : ''} selected.
            A sub-team lead can also be listed as a member here.
          </div>
        </div>

        {error && (
          <div style={{ padding: '10px 14px', background: '#fff5f5', border: '1px solid #fca5a5',
                         borderRadius: 7, color: C.red, fontSize: 13, marginBottom: 12 }}>
            ❌ {error}
          </div>
        )}
      </div>

      {/* Footer actions */}
      {isAdmin && (
        <div style={{ padding: '16px 24px', borderTop: `1px solid ${C.border}`,
                       display: 'flex', gap: 10 }}>
          <button
            onClick={handleSave}
            disabled={saving}
            style={{
              flex: 1, padding: '11px 0', background: C.navy, color: '#fff',
              border: 'none', borderRadius: 7, fontSize: 14, fontWeight: 600,
              cursor: saving ? 'not-allowed' : 'pointer', opacity: saving ? 0.7 : 1,
            }}>
            {saving ? 'Saving...' : isNew ? 'Create Team' : 'Save Changes'}
          </button>
          {!isNew && (
            <button
              onClick={handleDelete}
              disabled={saving}
              style={{
                padding: '11px 18px', background: 'transparent', color: C.red,
                border: `1px solid ${C.red}`, borderRadius: 7, fontSize: 13,
                cursor: saving ? 'not-allowed' : 'pointer',
              }}>
              Delete
            </button>
          )}
        </div>
      )}
    </div>
  )
}

const labelStyle = {
  display: 'block', fontSize: 12, fontWeight: 700,
  color: '#444', marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.4px',
}
const inputStyle = {
  width: '100%', padding: '9px 12px', borderRadius: 7,
  border: '1.5px solid #e2e8f0', fontSize: 13, color: '#1a2332',
  boxSizing: 'border-box', outline: 'none',
}

// ══════════════════════════════════════════════════════════════
// MAIN COMPONENT
// ══════════════════════════════════════════════════════════════
export default function TeamManager() {
  const navigate       = useNavigate()
  const { user, logout } = useAuth()
  const isAdmin        = user?.isTenantAdmin || user?.role === 'super_admin'

  const [teams,      setTeams]      = useState([])
  const [allUsers,   setAllUsers]   = useState([])
  const [isLoading,  setIsLoading]  = useState(true)
  const [error,      setError]      = useState('')
  const [selected,   setSelected]   = useState(null)   // team node selected in tree
  const [showPanel,  setShowPanel]  = useState(false)
  const [isNew,      setIsNew]      = useState(false)

  const load = useCallback(async () => {
    setIsLoading(true); setError('')
    try {
      const [teamsRes, usersRes] = await Promise.all([getTeams(), getTenantUsers()])
      setTeams(teamsRes.data.teams || [])
      setAllUsers(usersRes.data.users || [])
    } catch (err) {
      setError('Failed to load team data: ' + (err.response?.data?.message || err.message))
    } finally { setIsLoading(false) }
  }, [])

  useEffect(() => { load() }, [load])

  const tree = buildTree(teams)

  const handleSelect = (team) => {
    setSelected(team); setIsNew(false); setShowPanel(true)
  }

  const handleCreate = () => {
    setSelected({}); setIsNew(true); setShowPanel(true)
  }

  const handleSave = async (id, payload) => {
    await updateTeam(id, payload)
    setShowPanel(false); setSelected(null)
    await load()
  }

  const handleCreate2 = async (payload) => {
    await createTeam(payload)
    setShowPanel(false); setSelected(null)
    await load()
  }

  const handleDelete = async (id) => {
    await deleteTeam(id)
    setShowPanel(false); setSelected(null)
    await load()
  }

  // Count unassigned users (not lead or member of any team)
  const assignedUserIds = new Set()
  teams.forEach(t => {
    assignedUserIds.add((t.leadId?._id || t.leadId)?.toString())
    ;(t.memberIds || []).forEach(m => assignedUserIds.add((m._id || m)?.toString()))
  })
  const unassigned = allUsers.filter(u =>
    !assignedUserIds.has(u._id.toString()) && u.role !== 'super_admin'
  )

  return (
    <div style={{ minHeight: '100vh', background: C.light, fontFamily: 'Arial, sans-serif' }}>

      {/* Navbar */}
      <div style={{ background: C.navy, padding: '14px 32px', display: 'flex',
                     justifyContent: 'space-between', alignItems: 'center',
                     position: 'sticky', top: 0, zIndex: 100 }}>
        <div style={{ color: '#fff', fontSize: 18, fontWeight: 700 }}>
          👥 Team Manager
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <span style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13 }}>
            {user?.firstName} {user?.lastName}
          </span>
          <button onClick={() => navigate(ROUTES.dashboard)}
            style={navBtnStyle}>📊 Dashboard</button>
          <button onClick={() => navigate('/tool-launcher')}
            style={navBtnStyle}>🏠 Home</button>
          <button onClick={() => { logout(); navigate('/') }}
            style={{ ...navBtnStyle, border: '1px solid rgba(255,255,255,0.4)' }}>
            Logout
          </button>
        </div>
      </div>

      <div style={{ padding: '28px 32px', maxWidth: 1200, margin: '0 auto' }}>

        {/* Page header */}
        <div style={{ display: 'flex', justifyContent: 'space-between',
                       alignItems: 'flex-start', marginBottom: 24 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 24, color: C.navy, fontWeight: 700 }}>
              Organisation Structure
            </h1>
            <p style={{ margin: '6px 0 0', color: C.muted, fontSize: 14 }}>
              {teams.length} team{teams.length !== 1 ? 's' : ''} ·{' '}
              {allUsers.length} user{allUsers.length !== 1 ? 's' : ''} ·{' '}
              {unassigned.length} unassigned
            </p>
          </div>
          {isAdmin && (
            <button
              onClick={handleCreate}
              style={{
                padding: '11px 22px', background: C.navy, color: '#fff',
                border: 'none', borderRadius: 8, fontSize: 14, fontWeight: 600,
                cursor: 'pointer', boxShadow: '0 2px 8px rgba(26,60,94,0.2)',
              }}>
              + Create Team
            </button>
          )}
        </div>

        {error && (
          <div style={{ padding: 14, background: '#fff5f5', border: '1px solid #fca5a5',
                         borderRadius: 8, color: C.red, marginBottom: 20, fontSize: 13 }}>
            {error}
          </div>
        )}

        {isLoading ? (
          <div style={{ textAlign: 'center', padding: 80, background: C.white,
                         borderRadius: 12, color: C.muted }}>
            Loading org chart...
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: showPanel ? '1fr' : '1fr',
                         gap: 24 }}>

            {/* Org chart */}
            <div style={{ background: C.white, borderRadius: 12, padding: 28,
                           boxShadow: '0 1px 6px rgba(0,0,0,0.07)' }}>

              {tree.length === 0 ? (
                <div style={{ textAlign: 'center', padding: 60 }}>
                  <div style={{ fontSize: 40, marginBottom: 16 }}>🏗</div>
                  <div style={{ fontSize: 16, color: C.navy, fontWeight: 600, marginBottom: 8 }}>
                    No teams yet
                  </div>
                  <div style={{ fontSize: 13, color: C.muted, marginBottom: 24 }}>
                    {isAdmin
                      ? 'Click "+ Create Team" to build your organisation structure.'
                      : 'Your tenant admin has not set up teams yet.'}
                  </div>
                </div>
              ) : (
                tree.map(rootTeam => (
                  <TeamNode
                    key={rootTeam._id}
                    team={rootTeam}
                    depth={0}
                    onSelect={handleSelect}
                    selectedId={selected?._id}
                  />
                ))
              )}
            </div>

            {/* Unassigned users panel */}
            {unassigned.length > 0 && (
              <div style={{ background: C.white, borderRadius: 12, padding: 24,
                             boxShadow: '0 1px 6px rgba(0,0,0,0.07)' }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: C.muted,
                               textTransform: 'uppercase', letterSpacing: '0.5px',
                               marginBottom: 14 }}>
                  Unassigned Users ({unassigned.length})
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {unassigned.map(u => (
                    <div key={u._id} style={{
                      padding: '6px 12px', background: '#f4f6f9',
                      border: `1px solid ${C.border}`, borderRadius: 20,
                      fontSize: 12, color: C.muted,
                    }}>
                      👤 {userName(u)}
                    </div>
                  ))}
                </div>
                {isAdmin && (
                  <div style={{ fontSize: 12, color: C.muted, marginTop: 12 }}>
                    Create a team or edit an existing team to assign these users.
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Edit panel overlay */}
      {showPanel && selected !== null && (
        <>
          <div
            onClick={() => setShowPanel(false)}
            style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.3)',
                      zIndex: 199 }}
          />
          <EditPanel
            team={isNew ? {} : selected}
            allUsers={allUsers}
            allTeams={teams}
            isAdmin={isAdmin}
            onSave={handleSave}
            onDelete={handleDelete}
            onCreate={handleCreate2}
            onClose={() => { setShowPanel(false); setSelected(null) }}
          />
        </>
      )}
    </div>
  )
}

const navBtnStyle = {
  background: 'none', border: 'none', color: 'rgba(255,255,255,0.8)',
  fontSize: 13, cursor: 'pointer', padding: '6px 12px', borderRadius: 4,
}
