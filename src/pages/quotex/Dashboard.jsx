// pages/quotex/Dashboard.jsx — QuoteX analytics dashboard.
//
// Visible to ALL users regardless of licence tier (v8 change).
//
// Widgets:
//   1. KPI row        — total quotes, total value, awarded, success rate, avg closure days
//   2. Status cards   — count + value per status
//   3. Trend chart    — month-over-month, filterable by status
//   4. Speed chart    — conversion speed histogram (days to close)
//   5. Pareto chart   — loss reasons bar chart with cumulative % line
//   6. Top 5 tables  — wins and losses by value
//
// Filters (all widgets respond simultaneously):
//   - Date range + quick presets
//   - Customer multiselect (All / select one or more)
//   - [Future] Team / Individual filter — API ready, UI hooks commented

import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BarChart, Bar, ComposedChart, Line,
  XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, Cell,
} from 'recharts'
import { getAnalytics, getAnalyticsCustomers, getSubtreeUsers } from '../../services/api'
import { useAuth }  from '../../context/AuthContext'
import { TOOLS }    from '../../config/platform'

const ROUTES = TOOLS.quotex.routes

// ── Colour palette ───────────────────────────────────────────────
const C = {
  navy:       '#1a3c5e',
  blue:       '#2e75b6',
  green:      '#2e7d32',
  orange:     '#f57c00',
  red:        '#c62828',
  purple:     '#6a1b9a',
  teal:       '#00838f',
  amber:      '#f59e0b',
  slate:      '#475569',
  lightBlue:  '#dbeafe',
  bgPage:     '#f0f4f8',
  bgCard:     '#ffffff',
  border:     '#e2e8f0',
  textMuted:  '#6b7280',
  textDark:   '#1e293b',
}

// Supported base currencies for the dashboard display selector
const BASE_CURRENCIES = [
  { code: 'USD', symbol: '$',   label: 'US Dollar'        },
  { code: 'EUR', symbol: '€',   label: 'Euro'             },
  { code: 'GBP', symbol: '£',   label: 'British Pound'    },
  { code: 'INR', symbol: '₹',   label: 'Indian Rupee'     },
  { code: 'AED', symbol: 'AED', label: 'UAE Dirham'       },
  { code: 'BHD', symbol: 'BHD', label: 'Bahrain Dinar'    },
  { code: 'JPY', symbol: '¥',   label: 'Japanese Yen'     },
  { code: 'SGD', symbol: 'S$',  label: 'Singapore Dollar' },
]

// Status → colour mapping
const STATUS_COLORS = {
  'Draft':       C.slate,
  'Sent':        C.blue,
  'In Progress': C.orange,
  'Awarded':     C.green,
  'Not Awarded': C.red,
}

// ── Formatters ───────────────────────────────────────────────────
const fmtNum = v => {
  if (v == null) return '—'
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`
  if (v >= 1_000)     return `${(v / 1_000).toFixed(1)}K`
  return Number(v).toLocaleString()
}

const fmtVal = (v, currency = '') => {
  const prefix = currency ? `${currency} ` : ''
  return prefix + fmtNum(v)
}

// Convert a value from fromCurrency to baseCurrency using fetched rates.
// rates object shape: { USD: 1, EUR: 0.93, INR: 83.5, ... } (all relative to USD)
// Returns null if conversion is not possible (unknown currency or no rates loaded).
const convertValue = (amount, fromCurrency, rates, baseCurrency) => {
  if (!amount && amount !== 0) return null
  if (!fromCurrency || fromCurrency === 'N/A' || !rates || !baseCurrency) return null
  const fromRate = rates[fromCurrency]
  const toRate   = rates[baseCurrency]
  if (!fromRate || !toRate) return null
  // Convert: amount (in fromCurrency) → USD → baseCurrency
  return (amount / fromRate) * toRate
}

// Convert a byCurrency map { USD: 1000, INR: 50000 } to a single base-currency total.
// Returns { converted: number|null, hasUnknown: bool }
const convertByCurrency = (byCurrency, rates, baseCurrency) => {
  if (!byCurrency || Object.keys(byCurrency).length === 0) {
    return { converted: 0, hasUnknown: false }
  }
  let total = 0
  let hasUnknown = false
  Object.entries(byCurrency).forEach(([cur, val]) => {
    if (!val) return
    const converted = convertValue(val, cur, rates, baseCurrency)
    if (converted === null) { hasUnknown = true }
    else total += converted
  })
  return { converted: total, hasUnknown }
}

// Format a converted value with currency symbol prefix.
// Shows ≈ prefix to indicate it is a converted approximation.
const fmtConverted = (amount, baseCurrency, hasUnknown = false) => {
  if (amount === null || amount === undefined) return '—'
  const cur = BASE_CURRENCIES.find(c => c.code === baseCurrency)
  const symbol = cur?.symbol || baseCurrency
  const prefix = hasUnknown ? '≈ ' : ''    // ≈ when some currencies couldn't convert
  return `${prefix}${symbol}${fmtNum(Math.round(amount))}`
}

// Legacy fallback — show original currencies if rates unavailable
const fmtByCurrency = (byCurrency, separator = ' · ') => {
  if (!byCurrency || Object.keys(byCurrency).length === 0) return '—'
  return Object.entries(byCurrency)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([cur, val]) => `${cur} ${fmtNum(val)}`)
    .join(separator) || '—'
}

const fmtDate = d => d
  ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
  : '—'

// ── Sub-components ───────────────────────────────────────────────

// KPI Card
function KpiCard({ label, value, sub, color, icon }) {
  return (
    <div style={{
      background: C.bgCard, borderRadius: 12, padding: '20px 22px',
      boxShadow: '0 1px 6px rgba(0,0,0,0.07)',
      borderTop: `4px solid ${color}`,
      display: 'flex', flexDirection: 'column', gap: 4,
    }}>
      <div style={{ fontSize: 11, color: C.textMuted, fontWeight: 700,
                    textTransform: 'uppercase', letterSpacing: '0.6px',
                    display: 'flex', alignItems: 'center', gap: 6 }}>
        {icon && <span>{icon}</span>}{label}
      </div>
      <div style={{ fontSize: 30, fontWeight: 800, color, lineHeight: 1.1 }}>{value}</div>
      {sub && <div style={{ fontSize: 12, color: C.textMuted }}>{sub}</div>}
    </div>
  )
}

// Status Breakdown Card
function StatusCard({ status, count, byCurrency, convertedValue, hasUnknown, baseCurrency }) {
  const color    = STATUS_COLORS[status] || C.slate
  const valueStr = convertedValue !== null
    ? fmtConverted(convertedValue, baseCurrency, hasUnknown)
    : fmtByCurrency(byCurrency)
  return (
    <div style={{
      background: C.bgCard, borderRadius: 10, padding: '16px 18px',
      borderLeft: `4px solid ${color}`,
      boxShadow: '0 1px 4px rgba(0,0,0,0.05)',
    }}>
      <div style={{ fontSize: 11, color, fontWeight: 700,
                    textTransform: 'uppercase', letterSpacing: '0.5px',
                    marginBottom: 8 }}>{status}</div>
      <div style={{ fontSize: 24, fontWeight: 700, color: C.textDark }}>{count}</div>
      <div style={{ fontSize: 11, color: C.textMuted, marginTop: 4, lineHeight: 1.5 }}>
        {valueStr}
      </div>
    </div>
  )
}

// Chart Card wrapper
function ChartCard({ title, subtitle, children, action }) {
  return (
    <div style={{
      background: C.bgCard, borderRadius: 12, padding: '20px 24px',
      boxShadow: '0 1px 6px rgba(0,0,0,0.07)', marginBottom: 24,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between',
                    alignItems: 'flex-start', marginBottom: 4 }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 700, color: C.navy }}>{title}</div>
          {subtitle && <div style={{ fontSize: 12, color: C.textMuted, marginTop: 2 }}>{subtitle}</div>}
        </div>
        {action}
      </div>
      <div style={{ marginTop: 16 }}>{children}</div>
    </div>
  )
}

// Custom tooltip for trend chart
function TrendTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return (
    <div style={{ background: '#fff', border: `1px solid ${C.border}`, borderRadius: 8,
                  padding: '10px 14px', fontSize: 12, boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}>
      <div style={{ fontWeight: 700, marginBottom: 6, color: C.navy }}>{label}</div>
      {payload.map(p => (
        <div key={p.dataKey} style={{ color: p.color, marginBottom: 2 }}>
          {p.name}: <strong>{p.value}</strong>
        </div>
      ))}
    </div>
  )
}

// Customer multiselect dropdown
function CustomerFilter({ customers, selectedIds, onChange }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    const handler = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const toggleCustomer = name => {
    if (name === 'all') { onChange([]); return }
    const next = selectedIds.includes(name)
      ? selectedIds.filter(x => x !== name)
      : [...selectedIds, name]
    onChange(next)
  }

  const label = selectedIds.length === 0
    ? 'All Customers'
    : selectedIds.length === 1
      ? selectedIds[0]
      : `${selectedIds.length} customers`

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          padding: '7px 14px', borderRadius: 6,
          border: `1px solid ${selectedIds.length ? C.blue : C.border}`,
          background: selectedIds.length ? C.lightBlue : '#fff',
          color: selectedIds.length ? C.navy : '#444',
          fontSize: 13, cursor: 'pointer', whiteSpace: 'nowrap',
          display: 'flex', alignItems: 'center', gap: 6,
        }}>
        👥 {label} ▾
      </button>
      {open && (
        <div style={{
          position: 'absolute', top: '100%', left: 0, marginTop: 4,
          background: '#fff', border: `1px solid ${C.border}`,
          borderRadius: 8, boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
          zIndex: 50, minWidth: 220, maxHeight: 280, overflowY: 'auto',
        }}>
          <div
            onClick={() => toggleCustomer('all')}
            style={{
              padding: '9px 14px', cursor: 'pointer', fontSize: 13,
              fontWeight: selectedIds.length === 0 ? 700 : 400,
              color: selectedIds.length === 0 ? C.blue : C.textDark,
              borderBottom: `1px solid ${C.border}`,
              background: selectedIds.length === 0 ? C.lightBlue : 'transparent',
            }}>
            ✓ All Customers
          </div>
          {customers.map(c => {
            const sel = selectedIds.includes(c.companyName)
            return (
              <div
                key={c.companyName}
                onClick={() => toggleCustomer(c.companyName)}
                style={{
                  padding: '9px 14px', cursor: 'pointer', fontSize: 13,
                  color: sel ? C.blue : C.textDark,
                  fontWeight: sel ? 600 : 400,
                  background: sel ? C.lightBlue : 'transparent',
                  display: 'flex', alignItems: 'center', gap: 8,
                }}>
                <span style={{ width: 14, height: 14, borderRadius: 3,
                               border: `1.5px solid ${sel ? C.blue : '#ccc'}`,
                               background: sel ? C.blue : 'transparent',
                               display: 'inline-flex', alignItems: 'center',
                               justifyContent: 'center', fontSize: 9, color: '#fff',
                               flexShrink: 0 }}>
                  {sel ? '✓' : ''}
                </span>
                {c.companyName}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ── FX Rates hook ───────────────────────────────────────────────
// Fetches live rates from Frankfurter (ECB data).
// rates shape: { USD: 1, EUR: 0.93, INR: 83.5, ... } — all vs USD base.
// USD is always 1 (base). Other currencies fetched relative to USD.
//
// Debugging: open browser DevTools → Console. Any fetch error is logged
// as [FX Rates] with the full error message for easy diagnosis.
function useFxRates() {
  const [rates,      setRates]      = useState(null)   // null = still loading
  const [ratesError, setRatesError] = useState(false)  // true = fetch failed
  const [retryCount, setRetryCount] = useState(0)      // increment to trigger retry

  useEffect(() => {
    let cancelled = false

    const fetchRates = async () => {
      // Use AbortController + setTimeout for broad browser compatibility.
      // AbortSignal.timeout() is Chrome 103+ only — this works everywhere.
      const controller = new AbortController()
      const timeoutId  = setTimeout(() => controller.abort(), 10000)  // 10s

      try {
        // Call our own backend proxy — avoids browser CORS restrictions.
        // The server fetches from Frankfurter and caches for 6 hours.
        const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000'
        const token    = localStorage.getItem('sourcehub_token')
        const res = await fetch(`${BASE_URL}/api/quotex/analytics/fx-rates`, {
          signal:  controller.signal,
          headers: {
            'Authorization': token ? `Bearer ${token}` : '',
            'Content-Type':  'application/json',
          },
        })
        clearTimeout(timeoutId)

        if (!res.ok) throw new Error(`Backend returned HTTP ${res.status}`)

        const data = await res.json()

        if (!data.rates || typeof data.rates !== 'object') {
          throw new Error('Unexpected response format from backend: ' + JSON.stringify(data))
        }

        if (!cancelled) {
          setRates(data.rates)   // Backend already includes USD: 1
          setRatesError(false)
          if (data.stale) {
            console.warn('[FX Rates] Using stale cached rates — live fetch failed on server')
          }
        }
      } catch (err) {
        clearTimeout(timeoutId)
        if (cancelled) return

        // Log the actual error so developers can see it in browser DevTools console
        if (err.name === 'AbortError') {
          console.warn('[FX Rates] Request to backend proxy timed out after 10 seconds')
        } else {
          console.warn('[FX Rates] Backend proxy call failed:', err.message)
        }
        console.warn('[FX Rates] To debug: check server console for [FX Rates] log lines')

        setRatesError(true)
      }
    }

    fetchRates()
    return () => { cancelled = true }
  }, [retryCount])   // retryCount in deps means retrying re-runs the effect

  const retry = () => {
    setRatesError(false)
    setRates(null)       // back to loading state
    setRetryCount(n => n + 1)
  }

  return { rates, ratesError, retry }
}

// ── Main Dashboard ───────────────────────────────────────────────
function Dashboard() {
  const navigate         = useNavigate()
  const { user, logout } = useAuth()

  // FX rates and base currency selector
  const { rates, ratesError, retry } = useFxRates()
  const [baseCurrency, setBaseCurrency] = useState('USD')

  const currentYear = new Date().getFullYear()

  // ── Filter state ───────────────────────────────────────
  const [dateRange, setDateRange] = useState({
    from: `${currentYear}-01-01`,
    to:   `${currentYear}-12-31`,
  })
  const [selectedCustomerIds, setSelectedCustomerIds] = useState([])
  const [customers,           setCustomers]           = useState([])
  const [subtreeUsers,        setSubtreeUsers]        = useState([])
  const [selectedMemberId,    setSelectedMemberId]    = useState('')   // '' = own/all team

  // Trend chart status filter — which statuses to show
  const ALL_STATUSES = ['Draft','Sent','In Progress','Awarded','Not Awarded']
  const [trendStatuses, setTrendStatuses] = useState(['Awarded','Not Awarded'])

  // ── Data state ─────────────────────────────────────────
  const [data,      setData]      = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error,     setError]     = useState('')

  // Load customer list once on mount
  useEffect(() => {
    getAnalyticsCustomers()
      .then(r => setCustomers(r.data.customers || []))
      .catch(() => {})
    // Load team members for the member filter (only relevant for team leads)
    getSubtreeUsers('')
      .then(r => setSubtreeUsers(r.data.users || []))
      .catch(() => {})
  }, [])

  // Load analytics whenever filters change
  const loadAnalytics = useCallback(async () => {
    setIsLoading(true)
    setError('')
    try {
      const params = {
        ...(dateRange.from && { from: dateRange.from }),
        ...(dateRange.to   && { to:   dateRange.to   }),
        ...(selectedCustomerIds.length && { customerIds: selectedCustomerIds.join('|||') }),
        ...(selectedMemberId && { viewUserId: selectedMemberId }),
      }
      const response = await getAnalytics(params)
      setData(response.data)
    } catch (err) {
      setError('Could not load analytics. ' + (err.response?.data?.message || err.message))
    } finally {
      setIsLoading(false)
    }
  }, [dateRange, selectedCustomerIds, selectedMemberId])

  useEffect(() => { loadAnalytics() }, [loadAnalytics])

  // ── Quick date presets ─────────────────────────────────
  const setThisYear  = () => setDateRange({ from: `${currentYear}-01-01`, to: `${currentYear}-12-31` })
  const setThisMonth = () => {
    const now = new Date()
    const y = now.getFullYear(), m = now.getMonth()
    const first = new Date(y, m, 1).toISOString().split('T')[0]
    const last  = new Date(y, m + 1, 0).toISOString().split('T')[0]
    setDateRange({ from: first, to: last })
  }

  const setAllTime = () => setDateRange({ from: '', to: '' })

  // Trend series to render based on trendStatuses toggle
  const toggleTrendStatus = s => setTrendStatuses(prev =>
    prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s]
  )

  const s = data?.summary || {}

  return (
    <div style={{ minHeight: '100vh', backgroundColor: C.bgPage, fontFamily: 'Arial, sans-serif' }}>

      {/* ── Navbar ──────────────────────────────────── */}
      <div style={{
        backgroundColor: C.navy, padding: '14px 32px',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        position: 'sticky', top: 0, zIndex: 40,
        boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
      }}>
        <h2 style={{ color: '#fff', margin: 0, fontSize: 20, fontWeight: 700 }}>
          {TOOLS.quotex.name}
        </h2>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{ color: 'rgba(255,255,255,0.8)', fontSize: 13 }}>
            👤 {user?.firstName} {user?.lastName}
          </span>
          <button style={navBtn} onClick={() => navigate('/tool-launcher')}>
            🏠 Home
          </button>
          <button style={{ ...navBtn, border: '1px solid rgba(255,255,255,0.4)' }}
            onClick={() => { logout(); navigate('/') }}>
            Logout
          </button>
        </div>
      </div>

      <div style={{ padding: '28px 32px', maxWidth: 1300, margin: '0 auto' }}>

        {/* ── Filter bar ─────────────────────────────── */}
        <div style={{
          background: C.bgCard, borderRadius: 12, padding: '16px 20px',
          boxShadow: '0 1px 6px rgba(0,0,0,0.07)', marginBottom: 24,
          display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center',
        }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: C.navy, marginRight: 4 }}>
            🔍 Filters
          </span>

          {/* Date range */}
          <input type="date" style={filterInput} value={dateRange.from}
            onChange={e => setDateRange(d => ({ ...d, from: e.target.value }))} />
          <span style={{ fontSize: 13, color: '#888' }}>to</span>
          <input type="date" style={filterInput} value={dateRange.to}
            onChange={e => setDateRange(d => ({ ...d, to: e.target.value }))} />

          {/* Quick presets */}
          {[
            ['This Year',  setThisYear],
            ['This Month', setThisMonth],
            ['All Time',   setAllTime],
          ].map(([label, fn]) => (
            <button key={label} style={quickBtn} onClick={fn}>{label}</button>
          ))}

          {/* Customer filter */}
          <CustomerFilter
            customers={customers}
            selectedIds={selectedCustomerIds}
            onChange={setSelectedCustomerIds}
          />

          {/* Member filter — visible for team leads */}
          {subtreeUsers.length > 1 && (
            <select
              value={selectedMemberId}
              onChange={e => setSelectedMemberId(e.target.value)}
              style={{
                padding: '7px 12px', borderRadius: 6, fontSize: 13,
                border: `1px solid ${selectedMemberId ? C.blue : C.border}`,
                background: selectedMemberId ? C.lightBlue : '#fff',
                color: C.navy, cursor: 'pointer',
              }}>
              <option value=''>👥 My Team (all)</option>
              <option value={user?._id}>My quotes only</option>
              {subtreeUsers
                .filter(u => u._id !== user?._id)
                .map(u => (
                  <option key={u._id} value={u._id}>
                    {u.firstName} {u.lastName}
                  </option>
                ))}
            </select>
          )}

          {/* Active filter indicators */}
          {selectedCustomerIds.length > 0 && (
            <button
              onClick={() => setSelectedCustomerIds([])}
              style={{ padding: '5px 10px', borderRadius: 20, border: 'none',
                       background: '#fee2e2', color: C.red, fontSize: 12,
                       cursor: 'pointer', fontWeight: 600 }}>
              ✕ Clear customers
            </button>
          )}

          {/* Base currency selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 'auto' }}>
            <span style={{ fontSize: 12, color: C.textMuted, fontWeight: 600 }}>
              💱 Display in
            </span>
            <select
              value={baseCurrency}
              onChange={e => setBaseCurrency(e.target.value)}
              style={{
                padding: '6px 10px', borderRadius: 6, fontSize: 13,
                border: `1px solid ${C.blue}`, color: C.navy,
                background: C.lightBlue, cursor: 'pointer', fontWeight: 600,
              }}>
              {BASE_CURRENCIES.map(cur => (
                <option key={cur.code} value={cur.code}>
                  {cur.symbol} {cur.code} — {cur.label}
                </option>
              ))}
            </select>
            {rates && !ratesError && (
              <span style={{ fontSize: 11, color: '#16a34a', fontWeight: 600 }}>
                ✓ Live rates
                <span
                  onClick={() => {
                    // Primary: ECB official rates page
                    // If ECB changes their URL, users can still find rates via Google
                    const primary  = 'https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html'
                    const fallback = 'https://www.google.com/search?q=ECB+euro+foreign+exchange+reference+rates+today'
                    // Open primary — browser shows its own error if URL is dead
                    // Admin can update PRIMARY_RATES_URL in Dashboard.jsx if ECB changes it
                    window.open(primary, '_blank', 'noopener,noreferrer')
                  }}
                  title="View today's official ECB exchange rates (source of the rates used)"
                  style={{ marginLeft: 4, color: '#16a34a', fontSize: 10,
                           textDecoration: 'underline', opacity: 0.75, cursor: 'pointer' }}>
                  View today's rates ↗
                </span>
              </span>
            )}
            {!rates && !ratesError && (
              <span style={{ fontSize: 11, color: C.textMuted }}>
                Loading rates...
              </span>
            )}
            {ratesError && (
              <span style={{ fontSize: 11, color: C.amber, display: 'flex',
                             alignItems: 'center', gap: 6 }}>
                ⚠ Rates unavailable
                <button
                  onClick={retry}
                  style={{ fontSize: 11, padding: '2px 8px', borderRadius: 4,
                           border: `1px solid ${C.amber}`, background: 'transparent',
                           color: C.amber, cursor: 'pointer', fontWeight: 600 }}>
                  Retry
                </button>
              </span>
            )}
          </div>
        </div>

        {/* ── Quick action buttons — prominent at top of content ── */}
        <div style={{ display: 'flex', gap: 16, marginBottom: 24 }}>
          <button
            onClick={() => navigate(ROUTES.newQuotation)}
            style={{
              padding: '13px 28px', backgroundColor: C.navy, color: '#fff',
              border: 'none', borderRadius: 8, fontSize: 16, fontWeight: 700,
              cursor: 'pointer', boxShadow: '0 2px 8px rgba(26,60,94,0.25)',
              display: 'flex', alignItems: 'center', gap: 8,
              transition: 'background 0.15s',
            }}>
            ✚ New Quotation
          </button>
          <button
            onClick={() => navigate(ROUTES.tracker)}
            style={{
              padding: '13px 28px', backgroundColor: C.blue, color: '#fff',
              border: 'none', borderRadius: 8, fontSize: 16, fontWeight: 700,
              cursor: 'pointer', boxShadow: '0 2px 8px rgba(46,117,182,0.25)',
              display: 'flex', alignItems: 'center', gap: 8,
              transition: 'background 0.15s',
            }}>
            📋 Open Tracker
          </button>
        </div>

        {error && (
          <div style={{ padding: 14, background: '#fff5f5', border: `1px solid #fc8181`,
                        borderRadius: 8, color: C.red, marginBottom: 20, fontSize: 13 }}>
            {error}
          </div>
        )}

        {isLoading ? (
          <div style={{ textAlign: 'center', padding: 80, background: C.bgCard,
                        borderRadius: 12, color: C.textMuted, fontSize: 15 }}>
            Loading analytics...
          </div>
        ) : data && (
          <>
            {/* FX rates unavailable banner */}
            {ratesError && (
              <div style={{
                padding: '12px 16px', marginBottom: 16, borderRadius: 8,
                background: '#fffbeb', border: '1px solid #fcd34d',
                color: '#92400e', fontSize: 13,
                display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap',
              }}>
                <span>
                  ⚠ <strong>Live exchange rates unavailable</strong> — values shown in original currencies.
                </span>
                <span style={{ fontSize: 12, color: '#a16207' }}>
                  Check server console for error details. Rates will retry on next refresh.
                </span>
                <button
                  onClick={retry}
                  style={{
                    marginLeft: 'auto', padding: '6px 14px', borderRadius: 6,
                    border: '1px solid #d97706', background: '#fff',
                    color: '#92400e', fontSize: 12, fontWeight: 600,
                    cursor: 'pointer',
                  }}>
                  ↺ Retry
                </button>
              </div>
            )}

            {/* ══ SECTION 1 — KPI Row ══════════════════════ */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
              gap: 16, marginBottom: 20,
            }}>
              {(() => {
                // Compute converted values once for all KPI cards
                const totalConv     = convertByCurrency(s.totalByCurrency,      rates, baseCurrency)
                const awardedConv   = convertByCurrency(s.awardedByCurrency,    rates, baseCurrency)
                const pipelineBC    = { ...s.inProgressByCurrency }
                // Merge sent into pipeline
                if (s.sentByCurrency) Object.entries(s.sentByCurrency).forEach(([cur, v]) => {
                  pipelineBC[cur] = (pipelineBC[cur] || 0) + v
                })
                const pipelineConv  = convertByCurrency(pipelineBC, rates, baseCurrency)

                const showConverted = rates && !ratesError

                return (
                  <>
                    <KpiCard icon="📋" label="Total Quotes"
                      value={s.totalQuotations || 0}
                      color={C.navy} sub="In selected period" />
                    <KpiCard icon="💰" label="Total Value"
                      value={showConverted
                        ? fmtConverted(totalConv.converted, baseCurrency, totalConv.hasUnknown)
                        : fmtByCurrency(s.totalByCurrency)}
                      color={C.purple}
                      sub={showConverted ? `Converted to ${baseCurrency}` : 'Original currencies'} />
                    <KpiCard icon="🏆" label="Awarded"
                      value={s.awarded || 0}
                      color={C.green}
                      sub={showConverted
                        ? fmtConverted(awardedConv.converted, baseCurrency, awardedConv.hasUnknown)
                        : fmtByCurrency(s.awardedByCurrency)} />
                    <KpiCard icon="🎯" label="Success Rate"
                      value={`${s.winRate || 0}%`}
                      color={C.teal} sub="Awarded / closed" />
                    <KpiCard icon="⏱" label="Avg Close Time"
                      value={s.avgDaysToClose ? `${s.avgDaysToClose}d` : '—'}
                      color={C.amber} sub="Days to resolution" />
                    <KpiCard icon="🔄" label="In Pipeline"
                      value={(s.inProgress || 0) + (s.sent || 0)}
                      color={C.orange}
                      sub={showConverted
                        ? fmtConverted(pipelineConv.converted, baseCurrency, pipelineConv.hasUnknown)
                        : fmtByCurrency(pipelineBC)} />
                  </>
                )
              })()}
            </div>

            {/* ══ SECTION 2 — Status Breakdown ═════════════ */}
            <div style={{ marginBottom: 24 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: C.navy,
                            textTransform: 'uppercase', letterSpacing: '0.5px',
                            marginBottom: 10 }}>
                Status Breakdown
              </div>
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                gap: 12,
              }}>
                {(data.statusBreakdown || []).map(sb => {
                  const conv = convertByCurrency(sb.byCurrency, rates, baseCurrency)
                  return (
                    <StatusCard
                      key={sb.status}
                      status={sb.status}
                      count={sb.count}
                      byCurrency={sb.byCurrency}
                      convertedValue={rates && !ratesError ? conv.converted : null}
                      hasUnknown={conv.hasUnknown}
                      baseCurrency={baseCurrency}
                    />
                  )
                })}
              </div>
            </div>

            {/* ══ SECTION 3 — Month-over-Month Trend ═══════ */}
            <ChartCard
              title="Month-over-Month Trend"
              subtitle="Quotation volume and value by month"
              action={
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {ALL_STATUSES.map(st => (
                    <button
                      key={st}
                      onClick={() => toggleTrendStatus(st)}
                      style={{
                        padding: '3px 10px', borderRadius: 20, fontSize: 11,
                        cursor: 'pointer', fontWeight: 600,
                        border: `1.5px solid ${STATUS_COLORS[st]}`,
                        background: trendStatuses.includes(st)
                          ? STATUS_COLORS[st] : 'transparent',
                        color: trendStatuses.includes(st) ? '#fff' : STATUS_COLORS[st],
                        transition: 'all 0.15s',
                      }}>
                      {st}
                    </button>
                  ))}
                </div>
              }
            >
              {data.monthlyChartData?.length > 0 ? (
                <ResponsiveContainer width="100%" height={300}>
                  <ComposedChart data={data.monthlyChartData}
                    margin={{ top: 4, right: 16, bottom: 0, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis yAxisId="left"  tick={{ fontSize: 11 }} />
                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10 }}
                      tickFormatter={v => fmtNum(v)} />
                    <Tooltip content={<TrendTooltip />} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    {trendStatuses.map(st => (
                      <Bar key={st} yAxisId="left" dataKey={st} name={st}
                        fill={STATUS_COLORS[st]} radius={[3,3,0,0]} stackId="a" />
                    ))}
                    <Line yAxisId="right" type="monotone" dataKey="totalValue"
                      name="Total Value" stroke={C.amber} strokeWidth={2}
                      dot={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              ) : (
                <div style={{ textAlign: 'center', padding: 40, color: C.textMuted }}>
                  No data for selected period
                </div>
              )}
            </ChartCard>

            {/* ══ SECTION 4 + 5 — Speed + Pareto (side by side) */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, marginBottom: 0 }}>

              {/* Conversion Speed Histogram */}
              <ChartCard
                title="Conversion Speed"
                subtitle="Days from quote creation to closure (Awarded or Not Awarded)">
                {data.speedHistogram?.some(b => b.count > 0) ? (
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart data={data.speedHistogram}
                      margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                      <XAxis dataKey="range" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                      <Tooltip
                        formatter={(val, name) => [val, name === 'count' ? 'Total closed' : 'Awarded']}
                      />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="count" name="Total closed" radius={[4,4,0,0]}>
                        {data.speedHistogram.map((_, i) => (
                          <Cell key={i} fill={i < 2 ? C.green : i < 4 ? C.orange : C.red} />
                        ))}
                      </Bar>
                      <Bar dataKey="awardedCount" name="Awarded" fill={C.green}
                        radius={[4,4,0,0]} fillOpacity={0.45} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div style={{ textAlign: 'center', padding: 40, color: C.textMuted }}>
                    No closed quotes in selected period
                  </div>
                )}
              </ChartCard>

              {/* Loss Reasons Pareto */}
              <ChartCard
                title="Loss Reasons"
                subtitle="Top reasons for Not Awarded — Pareto analysis">
                {data.paretoData?.length > 0 ? (
                  <ResponsiveContainer width="100%" height={260}>
                    <ComposedChart data={data.paretoData}
                      margin={{ top: 4, right: 32, bottom: 40, left: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                      <XAxis dataKey="reason" tick={{ fontSize: 10 }}
                        angle={-30} textAnchor="end" interval={0} />
                      <YAxis yAxisId="left"  tick={{ fontSize: 11 }} allowDecimals={false} />
                      <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10 }}
                        tickFormatter={v => `${v}%`} domain={[0, 100]} />
                      <Tooltip />
                      <Bar yAxisId="left" dataKey="count" name="Count"
                        fill={C.red} radius={[3,3,0,0]} />
                      <Line yAxisId="right" type="monotone" dataKey="cumulativePercent"
                        name="Cumulative %" stroke={C.orange} strokeWidth={2} dot={{ r: 3 }} />
                    </ComposedChart>
                  </ResponsiveContainer>
                ) : (
                  <div style={{ textAlign: 'center', padding: 40, color: C.textMuted }}>
                    No loss reason data for selected period
                  </div>
                )}
              </ChartCard>
            </div>

            {/* ══ SECTION 6 — Top 5 Wins + Losses ═══════════ */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, marginTop: 24 }}>

              {/* Top 5 Wins */}
              <div style={{
                background: C.bgCard, borderRadius: 12, padding: '20px 24px',
                boxShadow: '0 1px 6px rgba(0,0,0,0.07)',
              }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: C.green, marginBottom: 4 }}>
                  🏆 Top 5 Wins
                </div>
                <div style={{ fontSize: 12, color: C.textMuted, marginBottom: 14 }}>
                  Highest-value awarded quotations
                </div>
                {data.topWins?.length > 0 ? (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                    <thead>
                      <tr style={{ borderBottom: `2px solid ${C.border}` }}>
                        {['Quote #','Customer','Value','Closed'].map(h => (
                          <th key={h} style={{ padding: '6px 8px', textAlign: 'left',
                                              color: C.textMuted, fontWeight: 600,
                                              fontSize: 11, textTransform: 'uppercase' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {data.topWins.map((q, i) => (
                        <tr key={i} style={{
                          borderBottom: `1px solid ${C.border}`,
                          background: i % 2 === 0 ? '#f8fafc' : '#fff',
                        }}>
                          <td style={{ padding: '8px 8px', fontFamily: 'monospace',
                                       fontSize: 11, color: C.navy }}>{q.quoteNumber}</td>
                          <td style={{ padding: '8px 8px', color: C.textDark }}>{q.customer}</td>
                          <td style={{ padding: '8px 8px', fontWeight: 700, color: C.green }}>
                            {(() => {
                              if (rates && !ratesError && q.currency) {
                                const cv = convertValue(q.value, q.currency, rates, baseCurrency)
                                if (cv !== null) return fmtConverted(cv, baseCurrency)
                              }
                              return q.currency ? `${q.currency} ${fmtNum(q.value)}` : fmtNum(q.value)
                            })()}
                          </td>
                          <td style={{ padding: '8px 8px', color: C.textMuted }}>{fmtDate(q.closedAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div style={{ textAlign: 'center', padding: 32, color: C.textMuted }}>
                    No awarded quotes in period
                  </div>
                )}
              </div>

              {/* Top 5 Losses */}
              <div style={{
                background: C.bgCard, borderRadius: 12, padding: '20px 24px',
                boxShadow: '0 1px 6px rgba(0,0,0,0.07)',
              }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: C.red, marginBottom: 4 }}>
                  📉 Top 5 Losses
                </div>
                <div style={{ fontSize: 12, color: C.textMuted, marginBottom: 14 }}>
                  Highest-value lost quotations
                </div>
                {data.topLosses?.length > 0 ? (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                    <thead>
                      <tr style={{ borderBottom: `2px solid ${C.border}` }}>
                        {['Quote #','Customer','Value','Reason'].map(h => (
                          <th key={h} style={{ padding: '6px 8px', textAlign: 'left',
                                              color: C.textMuted, fontWeight: 600,
                                              fontSize: 11, textTransform: 'uppercase' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {data.topLosses.map((q, i) => (
                        <tr key={i} style={{
                          borderBottom: `1px solid ${C.border}`,
                          background: i % 2 === 0 ? '#fff5f5' : '#fff',
                        }}>
                          <td style={{ padding: '8px 8px', fontFamily: 'monospace',
                                       fontSize: 11, color: C.navy }}>{q.quoteNumber}</td>
                          <td style={{ padding: '8px 8px', color: C.textDark }}>{q.customer}</td>
                          <td style={{ padding: '8px 8px', fontWeight: 700, color: C.red }}>
                            {(() => {
                              if (rates && !ratesError && q.currency) {
                                const cv = convertValue(q.value, q.currency, rates, baseCurrency)
                                if (cv !== null) return fmtConverted(cv, baseCurrency)
                              }
                              return q.currency ? `${q.currency} ${fmtNum(q.value)}` : fmtNum(q.value)
                            })()}
                          </td>
                          <td style={{ padding: '8px 8px', color: C.textMuted,
                                       maxWidth: 120, overflow: 'hidden',
                                       textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {q.reason || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div style={{ textAlign: 'center', padding: 32, color: C.textMuted }}>
                    No lost quotes in period
                  </div>
                )}
              </div>
            </div>

          </>
        )}
      </div>
    </div>
  )
}

// ── Shared button styles ─────────────────────────────────────────
const navBtn = {
  background: 'none', border: 'none',
  color: 'rgba(255,255,255,0.75)', fontSize: 13,
  cursor: 'pointer', padding: '6px 12px', borderRadius: 4,
}

const filterInput = {
  padding: '7px 10px', borderRadius: 6,
  border: `1px solid ${C.border}`,
  fontSize: 13, color: C.textDark,
}

const quickBtn = {
  padding: '7px 12px', backgroundColor: '#fff',
  border: `1px solid ${C.border}`, borderRadius: 6,
  fontSize: 12, cursor: 'pointer', color: '#444',
}

export default Dashboard
