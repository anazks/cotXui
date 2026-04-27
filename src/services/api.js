// api.js — Arc API client.
// All axios calls in one place. Token auto-attached. 401 → silent refresh → retry.
// If refresh also fails → logout.
//
// Route structure:
//   /api/auth/*                  platform auth
//   /api/admin/*                 platform admin
//   /api/customers/*             platform shared (all tools)
//   /api/parts/*                 platform shared (all tools)
//   /api/quotex/quotations/*     QuoteX tool
//   /api/quotex/pdf/*            QuoteX tool
//   /api/quotex/analytics/*      QuoteX tool

import axios from 'axios'
import { PLATFORM } from '../config/platform'

const BASE_URL = import.meta.env.VITE_API_URL || 'https://cotx.onrender.com/'

const api = axios.create({ baseURL: BASE_URL })

// ── Request Interceptor ───────────────────────
// Attaches the access token to every outgoing request.
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(PLATFORM.storageToken)
    if (token) config.headers.Authorization = `Bearer ${token}`
    return config
  },
  (error) => Promise.reject(error)
)

// ── Response Interceptor ──────────────────────
// On 401 (access token expired or invalid):
//   1. Check if we have a refresh token in localStorage
//   2. If yes → call POST /api/auth/refresh silently
//   3. If refresh succeeds → save new tokens, retry the original failed request
//   4. If refresh fails → clear everything and redirect to login
//
// isRetry flag prevents infinite loop:
// If the retried request also gets a 401, we do not try to refresh again.

let isRefreshing = false
// Queue of requests that came in while a refresh was already in progress.
// They all wait for the refresh to complete, then retry together.
let failedQueue = []

const processQueue = (error, token = null) => {
  failedQueue.forEach(({ resolve, reject }) => {
    if (error) reject(error)
    else resolve(token)
  })
  failedQueue = []
}

api.interceptors.response.use(
  (response) => response,

  async (error) => {
    const originalRequest = error.config

    // Only handle 401 errors. Let everything else pass through.
    if (error.response?.status !== 401) {
      return Promise.reject(error)
    }

    // Do not try to refresh if:
    // - This is already a retry (prevents infinite loop)
    // - This is the refresh endpoint itself failing (refresh token also dead)
    // - This is the login endpoint (bad credentials — NOT a session expiry)
    if (originalRequest.url?.includes('/api/auth/login')) {
      // Wrong password — just reject so the login modal's catch block
      // can show the error message. Do NOT clear tokens or navigate away.
      return Promise.reject(error)
    }

    if (
      originalRequest._isRetry ||
      originalRequest.url?.includes('/api/auth/refresh')
    ) {
      // Refresh token is dead — session truly expired. Clear and redirect.
      localStorage.removeItem(PLATFORM.storageToken)
      localStorage.removeItem(PLATFORM.storageRefreshToken)
      localStorage.setItem('Arc_logout_reason', 'session_expired')
      window.location.href = '/'
      return Promise.reject(error)
    }

    // If a refresh is already in progress, queue this request
    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        failedQueue.push({ resolve, reject })
      }).then(token => {
        originalRequest.headers.Authorization = `Bearer ${token}`
        return api(originalRequest)
      }).catch(err => Promise.reject(err))
    }

    // Start the refresh flow
    const refreshToken = localStorage.getItem(PLATFORM.storageRefreshToken)
    if (!refreshToken) {
      // No refresh token stored — cannot refresh, must re-login
      localStorage.removeItem(PLATFORM.storageToken)
      localStorage.setItem('Arc_logout_reason', 'session_expired')
      window.location.href = '/'
      return Promise.reject(error)
    }

    isRefreshing = true
    originalRequest._isRetry = true

    try {
      // Call the refresh endpoint — no Authorization header needed here
      const { data } = await axios.post(`${BASE_URL}/api/auth/refresh`, {
        refreshToken,
        // Send userId as a hint to narrow DB search (not required, improves performance)
        userId: (() => {
          try {
            const token = localStorage.getItem(PLATFORM.storageToken)
            if (!token) return null
            return JSON.parse(atob(token.split('.')[1])).userId
          } catch { return null }
        })(),
      })

      // Save the new tokens
      const newAccessToken = data.accessToken || data.token
      const newRefreshToken = data.refreshToken

      localStorage.setItem(PLATFORM.storageToken, newAccessToken)
      if (newRefreshToken) {
        localStorage.setItem(PLATFORM.storageRefreshToken, newRefreshToken)
      }

      // Update the default header for future requests
      api.defaults.headers.common['Authorization'] = `Bearer ${newAccessToken}`

      // Let all queued requests proceed with the new token
      processQueue(null, newAccessToken)

      // Retry the original request that triggered the 401
      originalRequest.headers.Authorization = `Bearer ${newAccessToken}`
      return api(originalRequest)

    } catch (refreshError) {
      // Refresh failed — token is dead, must re-login
      processQueue(refreshError, null)
      localStorage.removeItem(PLATFORM.storageToken)
      localStorage.removeItem(PLATFORM.storageRefreshToken)
      localStorage.setItem('Arc_logout_reason', 'session_expired')
      window.location.href = '/'
      return Promise.reject(refreshError)

    } finally {
      isRefreshing = false
    }
  }
)

// ── Auth ──────────────────────────────────────
export const loginUser = (data) => api.post('/api/auth/login', data)
export const registerUser = (data) => api.post('/api/auth/register', data)
export const getMe = () => api.get('/api/auth/me')
export const forgotPassword = (data) => api.post('/api/auth/forgot-password', data)
export const changePassword = (data) => api.post('/api/auth/change-password', data)
export const refreshAuthToken = (data) => api.post('/api/auth/refresh', data)
export const logoutFromServer = (data) => api.post('/api/auth/logout', data)

// ── Parts — platform shared ───────────────────
export const importParts = (formData) => api.post('/api/parts/import', formData)
export const lookupPart = (partNumber) => api.get(`/api/parts/${partNumber}`)
export const searchParts = (query) => api.get(`/api/parts/search?q=${query}`)
export const bulkUploadParts = (formData) => api.post('/api/parts/bulk-upload', formData)

export const getTenantPartsTemplate = (options = {}) => {
  if (options.headersOnly) {
    return api.get('/api/parts/tenant-template?headersOnly=true')
  }
  return api.get('/api/parts/tenant-template', { responseType: 'blob' })
}

// ── Customers — platform shared ───────────────
export const saveCustomer = (data) => api.post('/api/customers', data)
export const searchCustomers = (query) => api.get(`/api/customers/search?q=${query}`)
export const getAllCustomers = () => api.get('/api/customers')

// ── QuoteX — Quotations ───────────────────────
export const createQuotation = (data) => api.post('/api/quotex/quotations', data)
export const getAllQuotations = () => api.get('/api/quotex/quotations')
export const getQuotationById = (id) => api.get(`/api/quotex/quotations/${id}`)
export const getTrackerQuotations = (params) => api.get('/api/quotex/quotations/tracker', { params })
export const updateQuotationStatus = (id, data) => api.patch(`/api/quotex/quotations/${id}/status`, data)
export const createQuotationVersion = (id, data) => api.post(`/api/quotex/quotations/${id}/version`, data)

// ── QuoteX — PDF ──────────────────────────────
export const downloadPdf = (id) =>
  api.get(`/api/quotex/pdf/${id}`, { responseType: 'blob' })

// ── QuoteX — Analytics ────────────────────────
export const getAnalytics = (params) =>
  api.get('/api/quotex/analytics', { params })
export const getAnalyticsCustomers = () =>
  api.get('/api/quotex/analytics/customers')

// ── Admin — platform ──────────────────────────
export const getAvailableTools = () => api.get('/api/admin/tools')
export const getAdminStats = () => api.get('/api/admin/stats')
export const getAllTenants = () => api.get('/api/admin/tenants')
export const getTenant = (id) => api.get(`/api/admin/tenants/${id}`)
export const createTenant = (data) => api.post('/api/admin/tenants', data)
export const updateTenant = (id, data) => api.put(`/api/admin/tenants/${id}`, data)
export const toggleTenant = (id) => api.patch(`/api/admin/tenants/${id}/toggle`)
export const uploadExcelTemplate = (id, data) => api.post(`/api/admin/tenants/${id}/excel-template`, data)
export const uploadWordTemplate = (id, data) => api.post(`/api/admin/tenants/${id}/word-template`, data)
export const downloadExcelTemplate = (id) => api.get(`/api/admin/tenants/${id}/excel-template`, { responseType: 'blob' })
export const downloadWordTemplate = (id) => api.get(`/api/admin/tenants/${id}/word-template`, { responseType: 'blob' })
export const uploadTenantLogo = (id, data) => api.post(`/api/admin/tenants/${id}/logo`, data)
export const createAdminUser = (data) => api.post('/api/admin/users', data)
export const getAdminUser = (id) => api.get(`/api/admin/users/${id}`)
export const updateAdminUser = (id, data) => api.put(`/api/admin/users/${id}`, data)
export const resetUserPassword = (id, data) => api.patch(`/api/admin/users/${id}/password`, data)
export const toggleAdminUser = (id) => api.patch(`/api/admin/users/${id}/toggle`)

// ── Admin — Reminder settings ─────────────────
export const updateTenantReminderSettings = (id, data) => api.patch(`/api/admin/tenants/${id}/reminder-settings`, data)
export const triggerReminderJob = (tenantId) => api.post(`/api/admin/tenants/${tenantId}/test-reminder-job`)

// ── Admin — Tenant deletion ───────────────────
// Sends confirmation email to SUPER_ADMIN_EMAIL with a 24h expiring link.
// Tenant must be deactivated before calling this.
export const requestTenantDeletion = (id) => api.post(`/api/admin/tenants/${id}/request-deletion`)

// ── Platform Tools ────────────────────────────
export const getPlatformTools = () => api.get('/api/admin/tools')
export const getAllPlatformTools = () => api.get('/api/admin/tools')
export const createPlatformTool = (data) => api.post('/api/admin/tools', data)
export const updatePlatformTool = (id, data) => api.put(`/api/admin/tools/${id}`, data)
export const uploadToolIcon = (id, data) => api.post(`/api/admin/tools/${id}/icon`, data)
export const deletePlatformTool = (id) => api.delete(`/api/admin/tools/${id}`)

// ── Public — Landing page contact form ───────
export const sendContactEnquiry = (data) => api.post('/api/auth/contact', data)

// ── Team management ───────────────────────────
export const getTeams = () => api.get('/api/quotex/teams')
export const getTenantUsers = () => api.get('/api/quotex/teams/members')
export const getSubtreeUsers = (userId) => api.get(`/api/quotex/teams/subtree/${userId || ''}`)
export const createTeam = (data) => api.post('/api/quotex/teams', data)
export const updateTeam = (id, data) => api.put(`/api/quotex/teams/${id}`, data)
export const deleteTeam = (id) => api.delete(`/api/quotex/teams/${id}`)

// ── Super admin — user admin/replace ─────────
export const setTenantAdmin = (userId) => api.patch(`/api/admin/users/${userId}/set-admin`)
export const replaceUser = (userId, data) => api.post(`/api/admin/users/${userId}/replace`, data)

// ── Bulk Upload — Customers (super admin) ─────
export const downloadCustomerUploadTemplate = (tenantId) =>
  api.get(`/api/admin/tenants/${tenantId}/bulk-upload-customers/template`, { responseType: 'blob' })

export const bulkUploadCustomers = (tenantId, formData) =>
  api.post(`/api/admin/tenants/${tenantId}/bulk-upload-customers`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })

// ── Bulk Upload — Parts (super admin) ─────────
export const downloadPartsUploadTemplate = (tenantId) =>
  api.get(`/api/admin/tenants/${tenantId}/bulk-upload-parts/template`, { responseType: 'blob' })

export const bulkUploadPartsForTenant = (tenantId, formData) =>
  api.post(`/api/admin/tenants/${tenantId}/bulk-upload-parts`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
