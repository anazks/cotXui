// ErrorPage.jsx
// Shown by ErrorBoundary when any component in the app crashes.
// Receives `onReset` (try again without reload) and `error` (the actual JS error)
// as props — injected automatically by ErrorBoundary via React.cloneElement.
//
// Designed to match SourceHUB's clean style without importing any external UI libs.

import React, { useState } from 'react'

function ErrorPage({ onReset, error }) {
  const [showDetail, setShowDetail] = useState(false)

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: '#f9f9f8',
      fontFamily: 'system-ui, sans-serif',
      padding: '2rem',
    }}>
      <div style={{
        maxWidth: '480px',
        width: '100%',
        background: '#ffffff',
        border: '0.5px solid #e0dfd8',
        borderRadius: '12px',
        padding: '2rem 2.5rem',
        textAlign: 'center',
      }}>

        {/* Icon */}
        <div style={{
          width: '56px',
          height: '56px',
          borderRadius: '50%',
          background: '#faeeda',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 1.5rem',
          fontSize: '24px',
        }}>
          ⚠
        </div>

        <h1 style={{
          fontSize: '18px',
          fontWeight: '500',
          color: '#2c2c2a',
          margin: '0 0 0.5rem',
        }}>
          Something went wrong
        </h1>

        <p style={{
          fontSize: '14px',
          color: '#5f5e5a',
          lineHeight: '1.6',
          margin: '0 0 1.5rem',
        }}>
          SourceHUB ran into an unexpected error. Your data is safe —
          this is a display issue only. You can try again or refresh the page.
        </p>

        {/* Action buttons */}
        <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
          {onReset && (
            <button
              onClick={onReset}
              style={{
                padding: '8px 20px',
                fontSize: '13px',
                borderRadius: '8px',
                border: '0.5px solid #d3d1c7',
                background: '#ffffff',
                color: '#2c2c2a',
                cursor: 'pointer',
                fontWeight: '500',
              }}
            >
              Try again
            </button>
          )}
          <button
            onClick={() => window.location.reload()}
            style={{
              padding: '8px 20px',
              fontSize: '13px',
              borderRadius: '8px',
              border: '0.5px solid #d3d1c7',
              background: '#2c2c2a',
              color: '#ffffff',
              cursor: 'pointer',
              fontWeight: '500',
            }}
          >
            Refresh page
          </button>
        </div>

        {/* Collapsible error detail — useful for you during development */}
        {error && (
          <div style={{ marginTop: '1.5rem', textAlign: 'left' }}>
            <button
              onClick={() => setShowDetail(prev => !prev)}
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                fontSize: '12px',
                color: '#888780',
                padding: '0',
              }}
            >
              {showDetail ? '▾ Hide error detail' : '▸ Show error detail'}
            </button>
            {showDetail && (
              <pre style={{
                marginTop: '8px',
                padding: '10px 12px',
                background: '#f1efe8',
                borderRadius: '6px',
                fontSize: '11px',
                color: '#5f5e5a',
                overflowX: 'auto',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                lineHeight: '1.5',
              }}>
                {error.toString()}
              </pre>
            )}
          </div>
        )}

      </div>
    </div>
  )
}

export default ErrorPage
