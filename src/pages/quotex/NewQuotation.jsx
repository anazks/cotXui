// NewRFQ.jsx — RFQ creation and revision form.
// Supports dynamic part columns based on tenant Excel template.
// Extra columns (MOQ, SPQ etc) appear inline in the parts table.
//
// FIX 1: useEffect on mount calls getTenantPartsTemplate with headersOnly=true
//         so custom columns are shown immediately — not only after bulk upload.
// FIX 2: Header cells and part row cells now share the same flex values
//         so they stay aligned regardless of extra columns.

import { useState, useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import PartSearch    from '../../components/partSearch'
import UnitSelect    from '../../components/unitSelect'
import CustomerSearch from '../../components/customerSearch'
import {
  createQuotation,
  createQuotationVersion,
  getTenantPartsTemplate,
  bulkUploadParts,
  downloadPdf,
} from '../../services/api'
import { useAuth } from '../../context/AuthContext'

// ── Constants ─────────────────────────────────
const CURRENCIES = [
  { code: 'USD', symbol: '$',   name: 'US Dollar'        },
  { code: 'EUR', symbol: '€',   name: 'Euro'             },
  { code: 'GBP', symbol: '£',   name: 'British Pound'    },
  { code: 'INR', symbol: '₹',   name: 'Indian Rupee'     },
  { code: 'AED', symbol: 'AED', name: 'UAE Dirham'       },
  { code: 'SGD', symbol: 'S$',  name: 'Singapore Dollar' },
  { code: 'JPY', symbol: '¥',   name: 'Japanese Yen'     },
  { code: 'CNY', symbol: '¥',   name: 'Chinese Yuan'     },
  { code: 'CAD', symbol: 'CA$', name: 'Canadian Dollar'  },
  { code: 'AUD', symbol: 'A$',  name: 'Australian Dollar'},
]

// Standard columns always present — do not add to customColumns
const STANDARD_FIELDS = [
  'partnumber', 'description', 'specifications',
  'unit', 'quantity', 'unitprice', 'totalprice',
  'partno', 'partcode', 'itemno', 'itemnumber', 'itemcode',
  'desc', 'itemdescription', 'qty', 'price', 'rate', 'unitrate',
  'uom', 'spec', 'specs',
]

const EMPTY_PART = {
  partNumber: '', description: '', specifications: '',
  unit: 'Pieces', quantity: '', unitPrice: '', totalPrice: 0,
  customFields: {},
}

const DEFAULT_TERMS = `1. Prices are valid for 30 days from the date of this quotation.
2. Delivery timelines will be confirmed upon receipt of purchase order.
3. Payment terms: 30 days net from invoice date.
4. All prices are exclusive of applicable taxes.
5. Orders are subject to availability of stock.`

// ── Column widths: fixed px so header and row cells are pixel-perfect aligned.
// Grid template is built dynamically in JSX based on extraColumns count.
const COL_PX = {
  partNumber:     160,
  description:    200,
  specifications: 150,
  unit:           100,
  quantity:        90,
  unitPrice:      110,
  totalPrice:     110,
  extra:          110,  // each extra/custom column
  remove:          40,
}

// Build the CSS grid-template-columns string.
// Called once in render so header and every row share the identical string.
const buildGridTemplate = (extraCount) => {
  const base = [
    COL_PX.partNumber, COL_PX.description, COL_PX.specifications,
    COL_PX.unit, COL_PX.quantity, COL_PX.unitPrice, COL_PX.totalPrice,
  ].map(w => w + 'px').join(' ')
  const extras = Array(extraCount).fill(COL_PX.extra + 'px').join(' ')
  const remove = COL_PX.remove + 'px'
  return [base, extras, remove].filter(Boolean).join(' ')
}

function NewQuotation() {
  const navigate = useNavigate()
  const location = useLocation()
  const { user } = useAuth()

  // Revision detection
  const existingQuotation = location.state?.quotation || null
  const isRevision  = !!existingQuotation
  const latestVersionNumber = existingQuotation
    ? Math.max(
        existingQuotation.version || 1,
        ...(existingQuotation.allVersions?.map(v => v.version || 1) || [1])
      )
    : 1

  // ── Customer state ────────────────────────────
  const [customer, setCustomer] = useState({
    customerId: '', companyName: '', contactName: '',
    email: '', phone: '', address: '', city: '', country: 'India',
  })

  // ── Parts state ───────────────────────────────
  const [parts, setParts] = useState([{ ...EMPTY_PART }])

  // ── Dynamic extra columns ─────────────────────
  const [extraColumns, setExtraColumns] = useState([])

  // ── Other form state ──────────────────────────
  const [terms,       setTerms]       = useState(DEFAULT_TERMS)
  const [attachments, setAttachments] = useState([])
  const [currency,    setCurrency]    = useState(CURRENCIES[0])

  // ── UI state ──────────────────────────────────
  const [isSubmitting,  setIsSubmitting]  = useState(false)
  const [submitError,   setSubmitError]   = useState('')
  const [submitSuccess, setSubmitSuccess] = useState(null)
  const [isBulkLoading, setIsBulkLoading] = useState(false)
  const [bulkMessage,   setBulkMessage]   = useState('')

  // ── FIX 1: Pre-load tenant template headers on mount ──────────────────────
  // Calls getTenantPartsTemplate with headersOnly=true.
  // On success, any non-standard columns are set as extraColumns immediately —
  // the user sees MOQ / SPQ / Manufacturer Part Number from the moment they
  // open the New RFQ page, without needing to upload a file first.
  // Skip when revising — existing RFQ's own customFields restore extraColumns instead.
  useEffect(() => {
    if (isRevision) return   // revision flow handles extraColumns in the next useEffect

    const loadTemplateHeaders = async () => {
      try {
        const response = await getTenantPartsTemplate({ headersOnly: true })
        const templateHeaders = response?.data?.templateHeaders || []
        const normalise = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
        const detectedExtra = templateHeaders.filter(
          header => !STANDARD_FIELDS.includes(normalise(header))
        )
        // Always update extraColumns — even if empty, so state is in sync
        setExtraColumns(detectedExtra)
        setParts([{
          ...EMPTY_PART,
          customFields: Object.fromEntries(detectedExtra.map(col => [col, ''])),
        }])
      } catch (err) {
        // Non-fatal — fall back to standard columns
        console.error('[NewQuotation] Could not pre-load template headers:', err.message)
      }
    }

    loadTemplateHeaders()
  }, [isRevision])

  // ── Load existing RFQ for revision ────────────
  useEffect(() => {
    if (!existingQuotation) return

    setCustomer({
      customerId:  existingQuotation.customer?.customerId  || '',
      companyName: existingQuotation.customer?.companyName || '',
      contactName: existingQuotation.customer?.contactName || '',
      email:       existingQuotation.customer?.email       || '',
      phone:       existingQuotation.customer?.phone       || '',
      address:     existingQuotation.customer?.address     || '',
      city:        existingQuotation.customer?.city        || '',
      country:     existingQuotation.customer?.country     || 'India',
    })

    if (existingQuotation.parts?.length > 0) {
      const loadedParts = existingQuotation.parts.map(p => ({
        partNumber:     p.partNumber     || '',
        description:    p.description    || '',
        specifications: p.specifications || '',
        unit:           p.unit           || 'Pieces',
        quantity:       p.quantity       || '',
        unitPrice:      p.unitPrice      || '',
        totalPrice:     p.totalPrice     || 0,
        customFields:   p.customFields   || {},
      }))
      setParts(loadedParts)

      // Restore extra columns from existing RFQ
      const existingCustomKeys = new Set()
      loadedParts.forEach(p => {
        Object.keys(p.customFields || {}).forEach(k => existingCustomKeys.add(k))
      })
      if (existingCustomKeys.size > 0) {
        setExtraColumns(Array.from(existingCustomKeys))
      }
    }

    if (existingQuotation.termsAndConditions) setTerms(existingQuotation.termsAndConditions)
    if (existingQuotation.currency) {
      const found = CURRENCIES.find(c => c.code === existingQuotation.currency)
      if (found) setCurrency(found)
    }
  }, [existingQuotation])

  // ── Customer handlers ─────────────────────────
  const handleCustomerSelect = (selected) => {
    if (!selected) {
      setCustomer({
        customerId: '', companyName: '', contactName: '',
        email: '', phone: '', address: '', city: '', country: 'India',
      })
      return
    }
    setCustomer({
      customerId:  selected._id         || '',
      companyName: selected.companyName || '',
      contactName: selected.contactName || '',
      email:       selected.email       || '',
      phone:       selected.phone       || '',
      address:     selected.address     || '',
      city:        selected.city        || '',
      country:     selected.country     || 'India',
    })
  }

  const handleCustomerFieldChange = (field, value) =>
    setCustomer(prev => ({ ...prev, [field]: value }))

  // ── Part handlers ─────────────────────────────
  const handlePartFound = (index, part) => {
    setParts(prev => {
      const updated = [...prev]
      updated[index] = part ? {
        ...updated[index],
        partNumber:     part.partNumber     || '',
        description:    part.description    || '',
        specifications: part.specifications || '',
        unit:           part.unit           || 'Pieces',
      } : {
        ...updated[index],
        partNumber: '', description: '', specifications: '', unit: 'Pieces',
      }
      return updated
    })
  }

  const handlePartChange = (index, field, value) => {
    setParts(prev => {
      const updated = [...prev]
      updated[index] = { ...updated[index], [field]: value }
      if (field === 'quantity' || field === 'unitPrice') {
        const qty   = parseFloat(updated[index].quantity)  || 0
        const price = parseFloat(updated[index].unitPrice) || 0
        updated[index].totalPrice = qty * price
      }
      return updated
    })
  }

  const handleCustomFieldChange = (index, colName, value) => {
    setParts(prev => {
      const updated = [...prev]
      updated[index] = {
        ...updated[index],
        customFields: {
          ...updated[index].customFields,
          [colName]: value,
        },
      }
      return updated
    })
  }

  const addPartLine = () => {
    const emptyCustomFields = {}
    extraColumns.forEach(col => { emptyCustomFields[col] = '' })
    setParts(prev => [...prev, { ...EMPTY_PART, customFields: emptyCustomFields }])
  }

  const removePartLine = (index) => {
    if (parts.length === 1) return
    setParts(prev => prev.filter((_, i) => i !== index))
  }

  // ── Grand total ───────────────────────────────
  const grandTotal = parts.reduce(
    (sum, p) => sum + (parseFloat(p.totalPrice) || 0), 0
  )

  // ── Download tenant template ──────────────────
  const handleDownloadTemplate = async () => {
    try {
      const response = await getTenantPartsTemplate()
      const url  = window.URL.createObjectURL(new Blob([response.data]))
      const link = document.createElement('a')
      link.href  = url
      const disposition = response.headers['content-disposition']
      const fileName = disposition
        ? disposition.split('filename=')[1]?.replace(/"/g, '') || 'parts-template.xlsx'
        : 'parts-template.xlsx'
      link.setAttribute('download', fileName)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      alert('Failed to download template: ' + (err.response?.data?.message || err.message))
    }
  }

  // ── Bulk upload ───────────────────────────────
  const handleBulkUpload = async (e) => {
    const file = e.target.files[0]
    if (!file) return

    setIsBulkLoading(true)
    setBulkMessage('')

    try {
      const formData = new FormData()
      formData.append('file', file)

      const response = await bulkUploadParts(formData)
      const {
        parts:     returnedParts,
        warnings,
        newParts,
        headers:   templateHeaders,
      } = response.data

      if (warnings?.length > 0) {
        const importantWarnings = warnings.filter(w => {
          const lower = w.toLowerCase()
          return !lower.includes('not recognised') &&
                 !lower.includes('were not recognized') &&
                 !lower.includes('will be added as notes')
        })
        if (importantWarnings.length > 0) {
          alert('File processed with warnings:\n\n' + importantWarnings.join('\n'))
        }
      }

      // ── Detect extra columns ──────────────────
      const normalise = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

      const detectedExtra = (templateHeaders || []).filter(header => {
        return !STANDARD_FIELDS.includes(normalise(header))
      })

      if (detectedExtra.length > 0) {
        setExtraColumns(detectedExtra)
      }

      // ── Map parts ─────────────────────────────
      const mappedParts = returnedParts.map(p => ({
        partNumber:     p.partNumber     || '',
        description:    p.description    || '',
        specifications: p.specifications || '',
        unit:           p.unit           || 'Pieces',
        quantity:       p.quantity       || '',
        unitPrice:      p.unitPrice      || '',
        totalPrice:     p.totalPrice     || 0,
        customFields:   p._customFields  || {},
      }))

      setParts(mappedParts)

      const newCount = newParts?.length || 0
      setBulkMessage(
        `✅ Loaded ${returnedParts.length} part(s)` +
        (newCount > 0 ? `. ${newCount} new part(s) added to master.` : '')
      )

    } catch (err) {
      setBulkMessage('❌ Upload failed: ' + (err.response?.data?.message || err.message))
    } finally {
      setIsBulkLoading(false)
      e.target.value = ''
    }
  }

  // ── Submit ────────────────────────────────────
  const handleSubmit = async () => {
    setSubmitError('')

    if (!customer.companyName) {
      setSubmitError('Please select or enter a customer')
      return
    }

    const hasValidPart = parts.some(
      p => (p.partNumber || p.description) &&
           parseFloat(p.quantity)  > 0 &&
           parseFloat(p.unitPrice) > 0
    )
    if (!hasValidPart) {
      setSubmitError('Please add at least one part with quantity and price')
      return
    }

    setIsSubmitting(true)

    try {
      const payload = {
        customer,
        parts,
        termsAndConditions: terms,
        currency:           currency.code,
        currencySymbol:     currency.symbol,
      }

      const response = isRevision
        ? await createQuotationVersion(existingQuotation._id, payload)
        : await createQuotation({ ...payload, attachments: [] })

      setSubmitSuccess(response.data.quotation)

    } catch (err) {
      setSubmitError(err.response?.data?.message || 'Failed to create quotation')
    } finally {
      setIsSubmitting(false)
    }
  }

  // ── Reset ─────────────────────────────────────
  // Re-fetches tenant template headers so custom columns (MOQ, SPQ etc)
  // are restored correctly — not wiped back to defaults.
  const resetForm = async () => {
    setSubmitSuccess(null)
    setCustomer({
      customerId: '', companyName: '', contactName: '',
      email: '', phone: '', address: '', city: '', country: 'India',
    })
    setTerms(DEFAULT_TERMS)
    setAttachments([])
    setCurrency(CURRENCIES[0])
    setSubmitError('')
    setBulkMessage('')

    // Re-fetch tenant template headers to restore custom columns
    try {
      const response = await getTenantPartsTemplate({ headersOnly: true })
      const templateHeaders = response?.data?.templateHeaders || []
      const normalise = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
      const detectedExtra = templateHeaders.filter(
        header => !STANDARD_FIELDS.includes(normalise(header))
      )
      if (detectedExtra.length > 0) {
        setExtraColumns(detectedExtra)
        setParts([{ ...EMPTY_PART, customFields: Object.fromEntries(detectedExtra.map(c => [c, ''])) }])
      } else {
        setExtraColumns([])
        setParts([{ ...EMPTY_PART }])
      }
    } catch {
      // Non-fatal — fall back to empty
      setExtraColumns([])
      setParts([{ ...EMPTY_PART }])
    }
  }

  // ── PDF download ──────────────────────────────
  const handleDownloadPdf = async () => {
    try {
      const response = await downloadPdf(submitSuccess._id)
      const url  = window.URL.createObjectURL(
        new Blob([response.data], { type: 'application/pdf' })
      )
      const link = document.createElement('a')
      link.href  = url
      link.setAttribute('download', `${submitSuccess.quoteNumber}.pdf`)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      alert('Could not generate PDF: ' + err.message)
    }
  }

  // ── Success screen ────────────────────────────
  if (submitSuccess) {
    return (
      <div style={styles.container}>
        <div style={styles.navbar}>
          <h2 style={styles.navTitle}>QuoteX</h2>
        </div>
        <div style={styles.successScreen}>
          <div style={styles.successCard}>
            <p style={styles.successIcon}>✅</p>
            <h2 style={styles.successTitle}>
              {isRevision ? 'New Version Created' : 'Quotation Created Successfully'}
            </h2>
            <p style={styles.successQuoteNum}>{submitSuccess.quoteNumber}</p>
            <p style={styles.successSub}>For {submitSuccess.customer?.companyName}</p>
            <p style={styles.successTotal}>
              Grand Total: {currency.symbol}{' '}
              {submitSuccess.grandTotal?.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </p>
            <div style={styles.successButtons}>
              <button style={styles.primaryButton} onClick={handleDownloadPdf}>
                ⬇ Download PDF
              </button>
              <button style={styles.secondaryButton} onClick={resetForm}>
                + Create Another Quotation
              </button>
              <button
                style={{ ...styles.secondaryButton, borderColor: '#ccc', color: '#888' }}
                onClick={() => navigate('/quotex/dashboard')}
              >
                Go to Dashboard
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // ── Main form ─────────────────────────────────
  return (
    <div style={styles.container}>
      <div style={styles.navbar}>
        <h2 style={styles.navTitle}>QuoteX</h2>
      </div>

      <div style={styles.content}>
        <button style={styles.backButton} onClick={() => navigate('/quotex/dashboard')}>
          ← Back to Dashboard
        </button>

        <h1 style={styles.heading}>
          {isRevision
            ? `Revise Quotation — ${existingQuotation.quoteNumber} (Creating V${latestVersionNumber + 1})`
            : 'Create New Quotation'
          }
        </h1>

        {/* ── Section 1 — Customer ── */}
        <div style={styles.section}>
          <h3 style={styles.sectionTitle}>1. Customer Details</h3>

          <div style={styles.field}>
            <label style={styles.label}>Search Existing Customer</label>
            <CustomerSearch
              onSelect={handleCustomerSelect}
              value={customer.companyName}
            />
            <p style={styles.hint}>Type to search or fill in below for a new customer</p>
          </div>

          <div style={styles.row}>
            <div style={styles.field}>
              <label style={styles.label}>Company Name *</label>
              <input style={styles.input} value={customer.companyName}
                onChange={(e) => handleCustomerFieldChange('companyName', e.target.value)} />
            </div>
            <div style={styles.field}>
              <label style={styles.label}>Contact Person</label>
              <input style={styles.input} value={customer.contactName}
                onChange={(e) => handleCustomerFieldChange('contactName', e.target.value)} />
            </div>
          </div>

          <div style={styles.row}>
            <div style={styles.field}>
              <label style={styles.label}>Email</label>
              <input style={styles.input} type="email" value={customer.email}
                onChange={(e) => handleCustomerFieldChange('email', e.target.value)} />
            </div>
            <div style={styles.field}>
              <label style={styles.label}>Phone</label>
              <input style={styles.input} value={customer.phone}
                onChange={(e) => handleCustomerFieldChange('phone', e.target.value)} />
            </div>
          </div>

          <div style={styles.row}>
            <div style={styles.field}>
              <label style={styles.label}>City</label>
              <input style={styles.input} value={customer.city}
                onChange={(e) => handleCustomerFieldChange('city', e.target.value)} />
            </div>
            <div style={styles.field}>
              <label style={styles.label}>Country</label>
              <input style={styles.input} value={customer.country}
                onChange={(e) => handleCustomerFieldChange('country', e.target.value)} />
            </div>
          </div>
        </div>

        {/* ── Section 2 — Parts ── */}
        <div style={{ ...styles.section, paddingBottom: '160px' }}>
          <div style={styles.sectionTitleRow}>
            <h3 style={styles.sectionTitle}>2. Parts & Pricing</h3>
            <div style={styles.sectionTitleRight}>

              {/* Currency */}
              <div style={styles.currencySelector}>
                <label style={styles.currencyLabel}>Currency</label>
                <select
                  style={styles.currencyDropdown}
                  value={currency.code}
                  onChange={(e) => {
                    const selected = CURRENCIES.find(c => c.code === e.target.value)
                    setCurrency(selected)
                  }}
                >
                  {CURRENCIES.map(c => (
                    <option key={c.code} value={c.code}>
                      {c.symbol} — {c.code} ({c.name})
                    </option>
                  ))}
                </select>
              </div>

              <button style={styles.templateBtn} onClick={handleDownloadTemplate}>
                ⬇ Download Template
              </button>

              <label style={{
                ...styles.uploadBtn,
                opacity: isBulkLoading ? 0.7 : 1,
                cursor:  isBulkLoading ? 'not-allowed' : 'pointer',
              }}>
                {isBulkLoading ? '⏳ Uploading...' : '⬆ Upload Parts'}
                <input
                  type="file"
                  accept=".xlsx,.xls"
                  style={{ display: 'none' }}
                  onChange={handleBulkUpload}
                  disabled={isBulkLoading}
                />
              </label>

            </div>
          </div>

          {/* Bulk message */}
          {bulkMessage && (
            <div style={{
              ...styles.bulkStatus,
              backgroundColor: bulkMessage.startsWith('✅') ? '#f0fff4' : '#fff5f5',
              borderColor:     bulkMessage.startsWith('✅') ? '#68d391' : '#fc8181',
              color:           bulkMessage.startsWith('✅') ? '#276749' : '#c53030',
            }}>
              {bulkMessage}
            </div>
          )}

          {/* ── Parts table — CSS grid guarantees header+row pixel alignment ── */}
          {/* Scroll wrapper: overflowX clips wide tables, overflowY stays auto  */}
          {/* so UnitSelect dropdown (position:fixed) renders above the section.  */}
          <div style={{ overflowX: 'auto', width: '100%' }}>
            {(() => {
              const gridTemplate = buildGridTemplate(extraColumns.length)
              return (
                <>
                  {/* Header row — same grid template as every data row */}
                  <div style={{ ...styles.tableHeader, gridTemplateColumns: gridTemplate }}>
                    <div style={styles.thCell}>Part Number</div>
                    <div style={styles.thCell}>Description</div>
                    <div style={styles.thCell}>Specifications</div>
                    <div style={styles.thCell}>Unit</div>
                    <div style={styles.thCell}>Qty</div>
                    <div style={styles.thCell}>Unit Price</div>
                    <div style={styles.thCell}>Total</div>
                    {extraColumns.map(col => (
                      <div key={col} style={styles.thCell}>{col}</div>
                    ))}
                    <div style={styles.thCell}></div>
                  </div>

                  {/* Data rows */}
                  {parts.map((part, index) => (
                    <div key={index} style={{ ...styles.partRow, gridTemplateColumns: gridTemplate }}>

                      <div style={styles.gridCell}>
                        <PartSearch
                          index={index}
                          onPartFound={handlePartFound}
                          initialValue={part.partNumber}
                        />
                      </div>

                      <div style={styles.gridCell}>
                        <input style={styles.cellInput} value={part.description}
                          onChange={(e) => handlePartChange(index, 'description', e.target.value)} />
                      </div>

                      <div style={styles.gridCell}>
                        <input style={styles.cellInput} value={part.specifications}
                          onChange={(e) => handlePartChange(index, 'specifications', e.target.value)} />
                      </div>

                      <div style={styles.gridCell}>
                        <UnitSelect value={part.unit} onChange={handlePartChange} index={index} />
                      </div>

                      <div style={styles.gridCell}>
                        <input style={styles.cellInput} type="number" min="0" value={part.quantity}
                          onChange={(e) => handlePartChange(index, 'quantity', e.target.value)} />
                      </div>

                      <div style={styles.gridCell}>
                        <input style={styles.cellInput} type="number" min="0" value={part.unitPrice}
                          onChange={(e) => handlePartChange(index, 'unitPrice', e.target.value)} />
                      </div>

                      <div style={styles.gridCell}>
                        <input
                          style={{ ...styles.cellInput, backgroundColor: '#f5f5f5' }}
                          value={
                            part.totalPrice
                              ? `${currency.symbol} ${parseFloat(part.totalPrice).toLocaleString()}`
                              : '0'
                          }
                          readOnly
                        />
                      </div>

                      {/* Extra custom columns */}
                      {extraColumns.map(col => (
                        <div key={col} style={styles.gridCell}>
                          <input
                            style={styles.cellInput}
                            value={part.customFields?.[col] || ''}
                            onChange={(e) => handleCustomFieldChange(index, col, e.target.value)}
                            title={col}
                          />
                        </div>
                      ))}

                      <div style={{ ...styles.gridCell, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <button
                          style={styles.removeButton}
                          onClick={() => removePartLine(index)}
                          disabled={parts.length === 1}
                        >
                          ✕
                        </button>
                      </div>

                    </div>
                  ))}
                </>
              )
            })()}
          </div>{/* end scroll container */}

          <button style={styles.addRowButton} onClick={addPartLine}>
            + Add Part Row
          </button>

          <div style={styles.grandTotalRow}>
            <span style={styles.grandTotalLabel}>Grand Total</span>
            <span style={styles.grandTotalValue}>
              {currency.symbol}{' '}
              {grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </span>
          </div>
        </div>

        {/* ── Section 3 — Terms ── */}
        <div style={styles.section}>
          <h3 style={styles.sectionTitle}>3. Terms & Conditions</h3>
          <p style={styles.hint}>Edit directly — changes apply to this quotation only</p>
          <textarea
            style={styles.textarea}
            value={terms}
            onChange={(e) => setTerms(e.target.value)}
            rows={8}
          />
        </div>

        {/* ── Section 4 — Attachments ── */}
        <div style={styles.section}>
          <h3 style={styles.sectionTitle}>4. Attachments</h3>
          <p style={styles.hint}>Attach reference documents</p>
          <input
            type="file"
            multiple
            onChange={(e) => setAttachments(Array.from(e.target.files))}
            style={styles.fileInput}
          />
          {attachments.length > 0 && (
            <div style={styles.fileList}>
              {attachments.map((file, i) => (
                <div key={i} style={styles.fileItem}>
                  📎 {file.name}
                  <span style={styles.fileSize}>
                    ({(file.size / 1024).toFixed(1)} KB)
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Error */}
        {submitError && (
          <div style={styles.errorBox}>❌ {submitError}</div>
        )}

        {/* Submit */}
        <div style={styles.submitRow}>
          <button
            style={{ ...styles.primaryButton, opacity: isSubmitting ? 0.7 : 1 }}
            onClick={handleSubmit}
            disabled={isSubmitting}
          >
            {isSubmitting
              ? 'Saving...'
              : isRevision
                ? `Save as V${latestVersionNumber + 1}`
                : 'Save as Draft'
            }
          </button>
        </div>

      </div>
    </div>
  )
}

// ── Styles ────────────────────────────────────
const styles = {
  container:    { minHeight: '100vh', backgroundColor: '#f0f4f8' },
  navbar:       { backgroundColor: '#1a3c5e', padding: '16px 32px' },
  navTitle:     { color: '#fff', margin: 0, fontSize: '20px' },
  content:      { padding: '32px', maxWidth: '1200px', margin: '0 auto' },
  backButton: {
    background: 'none', border: 'none', color: '#1a3c5e',
    fontSize: '14px', cursor: 'pointer',
    marginBottom: '16px', padding: 0, fontWeight: '600',
  },
  heading:      { fontSize: '24px', color: '#1a3c5e', marginBottom: '24px' },
  section: {
    backgroundColor: '#fff', borderRadius: '10px',
    padding: '24px', marginBottom: '20px',
    boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
  },
  sectionTitleRow: {
    display: 'flex', justifyContent: 'space-between',
    alignItems: 'center', marginBottom: '20px',
    paddingBottom: '10px', borderBottom: '2px solid #e8f0f8',
    flexWrap: 'wrap', gap: '10px',
  },
  sectionTitleRight: {
    display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap',
  },
  sectionTitle: { fontSize: '15px', fontWeight: '700', color: '#1a3c5e', margin: 0 },
  row:          { display: 'flex', gap: '16px', marginBottom: '4px' },
  field:        { flex: 1, marginBottom: '16px' },
  label: {
    display: 'block', marginBottom: '6px',
    fontSize: '13px', fontWeight: '600', color: '#444',
  },
  hint:         { fontSize: '12px', color: '#999', marginTop: '4px', marginBottom: '12px' },
  input: {
    width: '100%', padding: '9px 12px',
    borderRadius: '6px', border: '1px solid #ddd',
    fontSize: '13px', boxSizing: 'border-box',
  },
  currencySelector: { display: 'flex', alignItems: 'center', gap: '8px' },
  currencyLabel:    { fontSize: '13px', fontWeight: '600', color: '#444', whiteSpace: 'nowrap' },
  currencyDropdown: {
    padding: '7px 10px', borderRadius: '6px',
    border: '1px solid #ddd', fontSize: '13px', cursor: 'pointer',
  },
  templateBtn: {
    padding: '7px 12px', backgroundColor: '#fff',
    border: '1px solid #2e75b6', color: '#2e75b6',
    borderRadius: '6px', fontSize: '12px',
    fontWeight: '600', cursor: 'pointer', whiteSpace: 'nowrap',
  },
  uploadBtn: {
    padding: '7px 12px', backgroundColor: '#2e75b6',
    color: '#fff', borderRadius: '6px', fontSize: '12px',
    fontWeight: '600', whiteSpace: 'nowrap', display: 'inline-block',
  },
  bulkStatus: {
    padding: '10px 14px', borderRadius: '6px',
    borderWidth: '1px', borderStyle: 'solid', borderColor: '#ddd',
    fontSize: '13px', marginBottom: '12px', backgroundColor: '#f8f9fa',
  },
  tableHeader: {
    display: 'grid', gap: '6px',
    padding: '8px 6px', marginBottom: '4px',
    backgroundColor: '#f0f4f8', borderRadius: '6px',
    // gridTemplateColumns set inline (varies with extraColumns count)
  },
  thCell: {
    fontSize: '11px', fontWeight: '700',
    color: '#1a3c5e', padding: '4px 6px',
    textTransform: 'uppercase', letterSpacing: '0.3px',
    whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
  },
  partRow: {
    display: 'grid', gap: '6px',
    alignItems: 'center', marginBottom: '6px',
    paddingBottom: '6px', borderBottom: '1px solid #f5f5f5',
    // gridTemplateColumns set inline (varies with extraColumns count)
  },
  gridCell: {
    minWidth: 0,  // prevents grid cell from overflowing its column
  },
  cellInput: {
    width: '100%', padding: '8px 8px',
    borderRadius: '6px', border: '1px solid #ddd',
    fontSize: '12px', boxSizing: 'border-box',
    minWidth: '70px',
  },
  removeButton: {
    background: 'none', border: 'none',
    color: '#ccc', fontSize: '14px', cursor: 'pointer', padding: '4px',
  },
  addRowButton: {
    marginTop: '10px', padding: '7px 16px',
    backgroundColor: 'transparent', color: '#1a3c5e',
    border: '1px dashed #1a3c5e', borderRadius: '6px',
    fontSize: '13px', fontWeight: '600', cursor: 'pointer',
  },
  grandTotalRow: {
    display: 'flex', justifyContent: 'flex-end',
    alignItems: 'center', gap: '16px',
    marginTop: '16px', paddingTop: '16px',
    borderTop: '2px solid #1a3c5e',
  },
  grandTotalLabel: { fontSize: '15px', fontWeight: '700', color: '#1a3c5e' },
  grandTotalValue: { fontSize: '20px', fontWeight: '700', color: '#1a3c5e' },
  textarea: {
    width: '100%', padding: '12px',
    borderRadius: '6px', border: '1px solid #ddd',
    fontSize: '13px', lineHeight: '1.8',
    boxSizing: 'border-box', resize: 'vertical', fontFamily: 'inherit',
  },
  fileInput:  { marginTop: '8px' },
  fileList:   { marginTop: '12px' },
  fileItem: {
    padding: '8px 12px', backgroundColor: '#f8f9fa',
    borderRadius: '6px', marginBottom: '6px', fontSize: '13px',
  },
  fileSize:   { color: '#999', marginLeft: '8px', fontSize: '12px' },
  errorBox: {
    padding: '14px', backgroundColor: '#fff5f5',
    border: '1px solid #fc8181', borderRadius: '6px',
    color: '#c53030', marginBottom: '16px', fontSize: '14px',
  },
  submitRow:  { display: 'flex', justifyContent: 'flex-end', marginTop: '8px' },
  primaryButton: {
    padding: '12px 28px', backgroundColor: '#1a3c5e',
    color: '#fff', border: 'none', borderRadius: '6px',
    fontSize: '15px', fontWeight: '600', cursor: 'pointer',
  },
  secondaryButton: {
    padding: '12px 28px', backgroundColor: 'transparent',
    color: '#1a3c5e', border: '2px solid #1a3c5e',
    borderRadius: '6px', fontSize: '14px',
    fontWeight: '600', cursor: 'pointer',
  },
  successScreen: {
    display: 'flex', justifyContent: 'center',
    alignItems: 'center', minHeight: 'calc(100vh - 60px)',
    backgroundColor: '#f0f4f8',
  },
  successCard: {
    backgroundColor: '#fff', borderRadius: '12px',
    padding: '48px', textAlign: 'center',
    boxShadow: '0 4px 20px rgba(0,0,0,0.1)',
    maxWidth: '480px', width: '100%',
  },
  successIcon:    { fontSize: '48px', marginBottom: '16px' },
  successTitle:   { fontSize: '22px', fontWeight: '700', color: '#1a3c5e', marginBottom: '12px' },
  successQuoteNum:  { fontSize: '28px', fontWeight: '700', color: '#2e75b6', marginBottom: '8px' },
  successSub:     { color: '#666', marginBottom: '8px' },
  successTotal:   { fontSize: '18px', fontWeight: '600', color: '#276749', marginBottom: '28px' },
  successButtons: { display: 'flex', flexDirection: 'column', gap: '12px' },
}

export default NewQuotation
