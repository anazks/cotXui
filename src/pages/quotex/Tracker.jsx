// Tracker.jsx — Master Quotation Tracker with versioning support.
// Shows latest version of each Quotation by default.
// Revise button loads existing Quotation into New Quotation form for editing.
// Version selector switches between V1, V2, V3 etc.

import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  getTrackerQuotations,
  updateQuotationStatus,
  downloadPdf,
  getQuotationById,
  getSubtreeUsers,
} from '../../services/api'
import { useAuth } from '../../context/AuthContext'

const STATUS_COLORS = {
  'Draft':       { bg: '#f0f0f0', text: '#666666' },
  'Sent':        { bg: '#e8f4fd', text: '#2e75b6' },
  'In Progress': { bg: '#fff8e1', text: '#f57c00' },
  'Awarded':     { bg: '#e8f5e9', text: '#2e7d32' },
  'Not Awarded': { bg: '#ffebee', text: '#c62828' },
}

const ALL_STATUSES = ['Draft', 'Sent', 'In Progress', 'Awarded', 'Not Awarded']

function Tracker() {
  const navigate                        = useNavigate()
  const { user, logout }                = useAuth()

  const [quotations, setQuotations]                 = useState([])
  const [isLoading, setIsLoading]       = useState(true)
  const [error, setError]               = useState('')
  const [filterStatus, setFilterStatus] = useState('All')
  const [editingId, setEditingId]       = useState(null)
  const [editData, setEditData]         = useState({
    status: '', reasonForLoss: '', notes: '', followUpDate: '',
  })
  const [saveError, setSaveError]       = useState('')
  const [isSaving, setIsSaving]         = useState(false)

  // Tracks which version is selected per Quotation family
  // key = root Quotation _id, value = selected version object
  const [selectedVersions, setSelectedVersions] = useState({})

  // Member filter — for team leads to see specific member's quotes
  const [subtreeUsers,     setSubtreeUsers]     = useState([])
  const [viewMemberId,     setViewMemberId]     = useState('')  // '' = full team view

  useEffect(() => {
    loadQuotations()
    // Load team members for filter dropdown
    getSubtreeUsers('')
      .then(r => setSubtreeUsers(r.data?.users || []))
      .catch(() => {})
  }, [])

  const loadQuotations = async (memberId = viewMemberId) => {
    setIsLoading(true)
    setError('')
    try {
      const response = await getTrackerQuotations(memberId ? { viewUserId: memberId } : {})
      setQuotations(response.data.quotations)
    } catch (err) {
      setError('Could not load quotations: ' + err.message)
    } finally {
      setIsLoading(false)
    }
  }

  // ── Get the currently displayed version for an Quotation ──
  // Returns the selected version if user has switched,
  // otherwise returns the latest (default)
  const getDisplayedQuotation = (q) => {
    // Check if user has selected a specific version for this Quotation family
    // Try both _id and string version of _id as key
    const key = q._id?.toString()
    const selected = selectedVersions[key]

    if (selected) {
      // Make sure the selected version is still in allVersions
      // (in case the list was refreshed)
      const stillExists = q.allVersions?.find(
        v => v._id?.toString() === selected._id?.toString()
      )
      return stillExists || q
    }

    // No selection — return the latest (which is rfq itself
    // since tracker already returns latest as the main row)
    return q
  }

  // ── Handle version switch ─────────────────────
  const handleVersionSwitch = (quoteId, versionId, allVersions) => {
    // Use string comparison for MongoDB ObjectIds
    const selected = allVersions.find(
      v => v._id?.toString() === versionId?.toString()
    )
    if (selected) {
      setSelectedVersions(prev => ({
        ...prev,
        [quoteId.toString()]: selected,
      }))
    }
  }

  // ── Filter ────────────────────────────────────
  const filteredQuotations = filterStatus === 'All'
    ? quotations
    : quotations.filter(q => getDisplayedQuotation(q).status === filterStatus)

  // ── Start editing ─────────────────────────────
  const startEditing = (q) => {
    const displayed = getDisplayedQuotation(q)
    setEditingId(q._id)
    setSaveError('')
    setEditData({
      status:        displayed.status,
      reasonForLoss: displayed.reasonForLoss || '',
      notes:         displayed.notes         || '',
      followUpDate:  displayed.followUpDate
        ? new Date(displayed.followUpDate).toISOString().split('T')[0]
        : '',
    })
  }

  const cancelEditing = () => {
    setEditingId(null)
    setSaveError('')
  }

  // ── Save status update ────────────────────────
  const saveUpdate = async (quoteId) => {
    setSaveError('')
    setIsSaving(true)
    try {
      // Update the currently displayed version
      const displayed = getDisplayedQuotation(quotations.find(r => r._id === quoteId))
      await updateQuotationStatus(displayed._id, {
        status:        editData.status,
        reasonForLoss: editData.reasonForLoss,
        notes:         editData.notes,
        followUpDate:  editData.followUpDate || null,
      })
      await loadQuotations()
      setEditingId(null)
    } catch (err) {
      setSaveError(
        err.response?.data?.message || 'Failed to save. Please try again.'
      )
    } finally {
      setIsSaving(false)
    }
  }

  // ── Revise Quotation ────────────────────────────────
  // Fetches the full Quotation data (including all parts and terms)
  // and navigates to the New Quotation page with it pre-loaded.
  const handleRevise = async (q) => {
    try {
      const displayed = getDisplayedQuotation(q)
      const response  = await getQuotationById(displayed._id)
      const fullQuotation   = response.data

      // Pass allVersions from the tracker row so NewRFQ
      // can calculate the correct next version number
      navigate('/quotex/new', {
        state: {
          quotation: {
            ...fullQuotation,
            allVersions: q.allVersions || [],
          }
        }
      })
    } catch (err) {
      alert('Could not load Quotation for revision: ' + err.message)
    }
  }

  // ── Download PDF ──────────────────────────────
  const handleDownloadPdf = async (q) => {
    try {
      const displayed = getDisplayedQuotation(q)
      const response  = await downloadPdf(displayed._id)
      const url       = window.URL.createObjectURL(
        new Blob([response.data], { type: 'application/pdf' })
      )
      const link = document.createElement('a')
      link.href  = url
      link.setAttribute('download', `${displayed.quoteNumber}.pdf`)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      alert('Could not generate PDF: ' + err.message)
    }
  }

  // ── Format helpers ────────────────────────────
  const formatDate = (date) => {
    if (!date) return '—'
    return new Date(date).toLocaleDateString('en-GB', {
      day: '2-digit', month: 'short', year: 'numeric',
    })
  }

  const formatAmount = (q) => {
    const symbol = q.currencySymbol || '$'
    return `${symbol} ${parseFloat(q.grandTotal || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
    })}`
  }

  const countByStatus = (status) =>
    quotations.filter(r => getDisplayedQuotation(r).status === status).length

  return (
    <div style={styles.container}>

      {/* Navbar */}
      <div style={styles.navbar}>
        <h2 style={styles.navTitle}>QuoteX</h2>
        <div style={styles.navLinks}>
          <span style={styles.userInfo}>
            👤 {user?.firstName} {user?.lastName}
          </span>
<button style={styles.navLink}
            onClick={() => navigate('/tool-launcher')}>
            🏠 Home
          </button>
          <button style={styles.logoutButton}
            onClick={() => { logout(); navigate('/') }}>
            Logout
          </button>
        </div>
      </div>

      <div style={styles.content}>

        {/* Header */}
        <div style={styles.pageHeader}>
          <h1 style={styles.heading}>Quotation Tracker</h1>
          <button style={styles.newRfqButton} onClick={() => navigate('/quotex/new')}>
            + New Quotation
          </button>
        </div>

        {/* Filter tabs */}
        <div style={styles.filterTabs}>
          <button
            style={{ ...styles.filterTab, ...(filterStatus === 'All' ? styles.filterTabActive : {}) }}
            onClick={() => setFilterStatus('All')}
          >
            All <span style={styles.tabCount}>{quotations.length}</span>
          </button>
          {ALL_STATUSES.map(status => (
            <button
              key={status}
              style={{ ...styles.filterTab, ...(filterStatus === status ? styles.filterTabActive : {}) }}
              onClick={() => setFilterStatus(status)}
            >
              {status} <span style={styles.tabCount}>{countByStatus(status)}</span>
            </button>
          ))}
        </div>

        {/* Member filter — shown for team leads with subtree users */}
        {subtreeUsers.length > 1 && (
          <div style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 13, color: '#666', fontWeight: 600 }}>👥 View:</span>
            <select
              style={{
                padding: '7px 14px', borderRadius: 20, border: '1px solid #ddd',
                fontSize: 13, cursor: 'pointer', backgroundColor: viewMemberId ? '#e8f0f8' : '#fff',
                color: viewMemberId ? '#1a3c5e' : '#666',
              }}
              value={viewMemberId}
              onChange={e => {
                setViewMemberId(e.target.value)
                loadQuotations(e.target.value)
              }}>
              <option value=''>My Team (all)</option>
              <option value={user?._id}>My quotes only</option>
              {subtreeUsers
                .filter(u => u._id !== user?._id)
                .map(u => (
                  <option key={u._id} value={u._id}>
                    {u.firstName} {u.lastName}
                  </option>
                ))}
            </select>
            {viewMemberId && (
              <button
                onClick={() => { setViewMemberId(''); loadQuotations('') }}
                style={{ padding: '5px 12px', borderRadius: 20, border: '1px solid #ddd',
                          fontSize: 12, cursor: 'pointer', color: '#666', background: '#fff' }}>
                ✕ Clear
              </button>
            )}
          </div>
        )}

        {/* Loading */}
        {isLoading && <div style={styles.centreMessage}>Loading quotations...</div>}

        {/* Error */}
        {error && <div style={styles.errorBox}>{error}</div>}

        {/* Empty */}
        {!isLoading && filteredQuotations.length === 0 && (
          <div style={styles.centreMessage}>
            <p style={styles.emptyTitle}>No quotations found</p>
            <p style={styles.emptySubtext}>
              {filterStatus === 'All'
                ? 'Create your first Quotation to get started'
                : `No quotations with status "${filterStatus}"`}
            </p>
          </div>
        )}

        {/* Table */}
        {!isLoading && filteredQuotations.length > 0 && (
          <div style={styles.tableWrapper}>
            <table style={styles.table}>
              <thead>
                <tr style={styles.tableHeaderRow}>
                  <th style={styles.th}>Quote Number</th>
                  <th style={styles.th}>Customer</th>
                  <th style={styles.th}>Amount</th>
                  <th style={styles.th}>Status</th>
                  <th style={styles.th}>Follow-up</th>
                  <th style={styles.th}>Version</th>
                  <th style={styles.th}>Created</th>
                  <th style={styles.th}>Created By</th>
                  <th style={styles.th}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredQuotations.map((q) => {
                  const displayed = getDisplayedQuotation(q)
                  return (
                    <React.Fragment key={q._id}>
                      {/* ── Main row ── */}
                      <tr
                        style={{
                          ...styles.tableRow,
                          backgroundColor: displayed.isOverdue ? '#fff5f5' : '#ffffff',
                        }}
                        onMouseEnter={(e) => {
                          if (!displayed.isOverdue)
                            e.currentTarget.style.backgroundColor = '#f8fafc'
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor =
                            displayed.isOverdue ? '#fff5f5' : '#ffffff'
                        }}
                      >
                        {/* Quote Number */}
                        <td style={styles.td}>
                          <span style={styles.quoteNumber}>{displayed.quoteNumber}</span>
                          {displayed.isOverdue && (
                            <span style={styles.overdueBadge}>⚠ Overdue</span>
                          )}
                        </td>

                        {/* Customer */}
                        <td style={styles.td}>
                          <span style={styles.companyName}>
                            {displayed.customer?.companyName}
                          </span>
                          {displayed.customer?.contactName && (
                            <span style={styles.contactName}>
                              {displayed.customer.contactName}
                            </span>
                          )}
                        </td>

                        {/* Amount */}
                        <td style={{ ...styles.td, ...styles.amountCell }}>
                          {formatAmount(displayed)}
                        </td>

                        {/* Status */}
                        <td style={styles.td}>
                          <span style={{
                            ...styles.statusBadge,
                            backgroundColor: STATUS_COLORS[displayed.status]?.bg || '#f0f0f0',
                            color:           STATUS_COLORS[displayed.status]?.text || '#666',
                          }}>
                            {displayed.status}
                          </span>
                        </td>

                        {/* Follow-up */}
                        <td style={{
                          ...styles.td,
                          color:      displayed.isOverdue ? '#c62828' : '#444',
                          fontWeight: displayed.isOverdue ? '600' : 'normal',
                        }}>
                          {formatDate(displayed.followUpDate)}
                        </td>

                        {/* Version selector */}
                        <td style={styles.td}>
                          {q.hasMultipleVersions ? (
                            <select
                              style={styles.versionSelect}
                              value={displayed._id}
                              onChange={(e) => handleVersionSwitch(
                                q._id, e.target.value, q.allVersions
                              )}
                            >
                              {q.allVersions.map(v => (
                                <option key={v._id} value={v._id}>
                                  V{v.version} {v._id === q._id ? '(latest)' : ''}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span style={styles.versionBadge}>
                              V{displayed.version}
                            </span>
                          )}
                        </td>

                        {/* Created */}
                        <td style={styles.td}>{formatDate(displayed.createdAt)}</td>

                        {/* Created By — shown for team leads viewing team data */}
                        <td style={{ ...styles.td, fontSize: '12px', color: '#666' }}>
                          {displayed.createdByName || '—'}
                        </td>

                        {/* Actions */}
                        <td style={styles.td}>
                          <div style={styles.actionButtons}>
                            <button
                              style={styles.editButton}
                              onClick={() => startEditing(q)}
                            >
                              Edit
                            </button>
                            <button
                              style={styles.reviseButton}
                              onClick={() => handleRevise(q)}
                              title="Create a new version of this Quotation"
                            >
                              Revise
                            </button>
                            <button
                              style={styles.pdfButton}
                              onClick={() => handleDownloadPdf(q)}
                            >
                              PDF
                            </button>
                          </div>
                        </td>
                      </tr>

                      {/* ── Edit panel row ── */}
                      {editingId === q._id && (
                        <tr key={`${q._id}-edit`}>
                          <td colSpan={9} style={styles.editRowCell}>
                            <div style={styles.editPanel}>
                              <h4 style={styles.editPanelTitle}>
                                Update — {displayed.quoteNumber}
                              </h4>

                              <div style={styles.editRow}>
                                {/* Status */}
                                <div style={styles.editField}>
                                  <label style={styles.editLabel}>Status</label>
                                  <select
                                    style={styles.editSelect}
                                    value={editData.status}
                                    onChange={(e) => setEditData({
                                      ...editData,
                                      status: e.target.value,
                                      reasonForLoss: e.target.value !== 'Not Awarded'
                                        ? '' : editData.reasonForLoss,
                                    })}
                                  >
                                    {ALL_STATUSES.map(s => (
                                      <option key={s} value={s}>{s}</option>
                                    ))}
                                  </select>
                                </div>

                                {/* Follow-up date */}
                                <div style={styles.editField}>
                                  <label style={styles.editLabel}>Follow-up Date</label>
                                  <input
                                    type="date"
                                    style={styles.editInput}
                                    value={editData.followUpDate}
                                    onChange={(e) => setEditData({
                                      ...editData, followUpDate: e.target.value,
                                    })}
                                  />
                                </div>

                                {/* Notes */}
                                <div style={{ ...styles.editField, flex: 2 }}>
                                  <label style={styles.editLabel}>Notes</label>
                                  <input
                                    type="text"
                                    style={styles.editInput}
                                    value={editData.notes}
                                    placeholder="Add notes..."
                                    onChange={(e) => setEditData({
                                      ...editData, notes: e.target.value,
                                    })}
                                  />
                                </div>
                              </div>

                              {/* Reason for loss */}
                              {editData.status === 'Not Awarded' && (
                                <div style={styles.reasonField}>
                                  <label style={styles.editLabel}>
                                    Reason for Loss
                                    <span style={styles.required}> * Required</span>
                                  </label>
                                  <input
                                    type="text"
                                    style={{
                                      ...styles.editInput,
                                      borderColor: saveError && !editData.reasonForLoss
                                        ? '#e53e3e' : '#ddd',
                                    }}
                                    value={editData.reasonForLoss}
                                    placeholder="e.g. Price too high..."
                                    onChange={(e) => setEditData({
                                      ...editData, reasonForLoss: e.target.value,
                                    })}
                                  />
                                </div>
                              )}

                              {/* Awarded note */}
                              {editData.status === 'Awarded' && (
                                <div style={styles.awardedNote}>
                                  🏆 Marking as Awarded will record the win timestamp.
                                </div>
                              )}

                              {/* Save error */}
                              {saveError && (
                                <div style={styles.saveError}>❌ {saveError}</div>
                              )}

                              {/* Buttons */}
                              <div style={styles.editActions}>
                                <button
                                  style={{ ...styles.saveButton, opacity: isSaving ? 0.7 : 1 }}
                                  onClick={() => saveUpdate(q._id)}
                                  disabled={isSaving}
                                >
                                  {isSaving ? 'Saving...' : 'Save Changes'}
                                </button>
                                <button style={styles.cancelButton} onClick={cancelEditing}>
                                  Cancel
                                </button>
                              </div>

                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Styles ────────────────────────────────────
const styles = {
  container:      { minHeight: '100vh', backgroundColor: '#f0f4f8' },
  navbar: {
    backgroundColor: '#1a3c5e', padding: '16px 32px',
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
  },
  navTitle:       { color: '#fff', margin: 0, fontSize: '20px' },
  navLinks:       { display: 'flex', gap: '8px', alignItems: 'center' },
  navLink: {
    background: 'none', border: 'none',
    color: 'rgba(255,255,255,0.7)', fontSize: '14px',
    cursor: 'pointer', padding: '6px 12px', borderRadius: '4px',
  },
  userInfo: {
    color: 'rgba(255,255,255,0.8)', fontSize: '13px',
    display: 'flex', alignItems: 'center', gap: '8px',
  },
logoutButton: {
    background: 'none', border: '1px solid rgba(255,255,255,0.4)',
    color: 'rgba(255,255,255,0.8)', fontSize: '13px',
    cursor: 'pointer', padding: '6px 12px', borderRadius: '4px',
  },
  content:        { padding: '32px', maxWidth: '1300px', margin: '0 auto' },
  pageHeader: {
    display: 'flex', justifyContent: 'space-between',
    alignItems: 'center', marginBottom: '24px',
  },
  heading:        { fontSize: '26px', color: '#1a3c5e', margin: 0 },
  newRfqButton: {
    padding: '10px 20px', backgroundColor: '#1a3c5e',
    color: '#fff', border: 'none', borderRadius: '6px',
    fontSize: '14px', fontWeight: '600', cursor: 'pointer',
  },
  filterTabs:     { display: 'flex', gap: '8px', marginBottom: '20px', flexWrap: 'wrap' },
  filterTab: {
    padding: '7px 14px', backgroundColor: '#fff',
    border: '1px solid #ddd', borderRadius: '20px',
    fontSize: '13px', cursor: 'pointer', color: '#666',
    display: 'flex', alignItems: 'center', gap: '6px',
  },
  filterTabActive: { backgroundColor: '#1a3c5e', color: '#fff', borderColor: '#1a3c5e' },
  tabCount: {
    backgroundColor: 'rgba(0,0,0,0.1)',
    padding: '1px 7px', borderRadius: '10px', fontSize: '11px',
  },
  tableWrapper: {
    backgroundColor: '#fff', borderRadius: '10px',
    boxShadow: '0 1px 4px rgba(0,0,0,0.06)', overflowX: 'auto',
  },
  table:          { width: '100%', borderCollapse: 'collapse' },
  tableHeaderRow: { backgroundColor: '#1a3c5e' },
  th: {
    padding: '12px 16px', textAlign: 'left',
    fontSize: '12px', fontWeight: '600',
    color: '#ffffff', whiteSpace: 'nowrap',
  },
  tableRow:       { borderBottom: '1px solid #f0f0f0', transition: 'background 0.1s' },
  td: {
    padding: '12px 16px', fontSize: '13px',
    color: '#333', verticalAlign: 'middle',
  },
  quoteNumber:      { fontWeight: '700', color: '#1a3c5e', display: 'block' },
  overdueBadge: {
    fontSize: '10px', color: '#c62828',
    fontWeight: '600', display: 'block', marginTop: '2px',
  },
  companyName:    { fontWeight: '600', display: 'block', color: '#222' },
  contactName:    { fontSize: '11px', color: '#888', display: 'block' },
  amountCell:     { fontWeight: '600', color: '#1a3c5e', whiteSpace: 'nowrap' },
  statusBadge: {
    padding: '3px 10px', borderRadius: '12px',
    fontSize: '12px', fontWeight: '600', whiteSpace: 'nowrap',
  },
  versionBadge: {
    padding: '2px 8px', backgroundColor: '#f0f4f8',
    borderRadius: '10px', fontSize: '12px', color: '#666',
  },
  versionSelect: {
    padding: '4px 8px', borderRadius: '6px',
    border: '1px solid #ddd', fontSize: '12px',
    backgroundColor: '#f0f4f8', cursor: 'pointer',
  },
  actionButtons:  { display: 'flex', gap: '4px', flexWrap: 'wrap' },
  editButton: {
    padding: '5px 10px', backgroundColor: '#2e75b6',
    color: '#fff', border: 'none', borderRadius: '4px',
    fontSize: '11px', cursor: 'pointer',
  },
  reviseButton: {
    padding: '5px 10px', backgroundColor: '#f57c00',
    color: '#fff', border: 'none', borderRadius: '4px',
    fontSize: '11px', cursor: 'pointer',
  },
  pdfButton: {
    padding: '5px 10px', backgroundColor: 'transparent',
    color: '#2e75b6', border: '1px solid #2e75b6',
    borderRadius: '4px', fontSize: '11px', cursor: 'pointer',
  },
  editRowCell: {
    padding: '0', backgroundColor: '#f8fafc',
    borderBottom: '2px solid #1a3c5e',
  },
  editPanel:      { padding: '20px 24px' },
  editPanelTitle: { fontSize: '14px', fontWeight: '700', color: '#1a3c5e', marginBottom: '16px' },
  editRow:        { display: 'flex', gap: '16px', marginBottom: '12px', flexWrap: 'wrap' },
  editField:      { flex: 1, minWidth: '160px' },
  editLabel:      { display: 'block', fontSize: '12px', fontWeight: '600', color: '#444', marginBottom: '5px' },
  required:       { color: '#e53e3e', fontWeight: '400' },
  editSelect: {
    width: '100%', padding: '8px 10px',
    borderRadius: '6px', border: '1px solid #ddd',
    fontSize: '13px', backgroundColor: '#fff',
  },
  editInput: {
    width: '100%', padding: '8px 10px',
    borderRadius: '6px', border: '1px solid #ddd',
    fontSize: '13px', boxSizing: 'border-box',
  },
  reasonField:    { marginBottom: '12px' },
  awardedNote: {
    padding: '10px 14px', backgroundColor: '#e8f5e9',
    borderRadius: '6px', fontSize: '13px', color: '#2e7d32', marginBottom: '12px',
  },
  saveError: {
    padding: '10px 14px', backgroundColor: '#fff5f5',
    borderRadius: '6px', fontSize: '13px', color: '#c62828', marginBottom: '12px',
  },
  editActions:    { display: 'flex', gap: '10px' },
  saveButton: {
    padding: '9px 20px', backgroundColor: '#1a3c5e',
    color: '#fff', border: 'none', borderRadius: '6px',
    fontSize: '13px', fontWeight: '600', cursor: 'pointer',
  },
  cancelButton: {
    padding: '9px 20px', backgroundColor: 'transparent',
    color: '#666', border: '1px solid #ddd',
    borderRadius: '6px', fontSize: '13px', cursor: 'pointer',
  },
  centreMessage:  { textAlign: 'center', padding: '60px 20px', backgroundColor: '#fff', borderRadius: '10px' },
  emptyTitle:     { fontSize: '18px', color: '#444', marginBottom: '8px' },
  emptySubtext:   { color: '#888', marginBottom: '20px' },
  errorBox: {
    padding: '14px', backgroundColor: '#fff5f5',
    border: '1px solid #fc8181', borderRadius: '6px',
    color: '#c53030', marginBottom: '16px',
  },
}

export default Tracker