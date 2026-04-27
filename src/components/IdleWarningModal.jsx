// IdleWarningModal.jsx
// Shown by App.jsx when AuthContext.showIdleWarning becomes true
// (fires 5 minutes before the 3-hour idle logout).
//
// Place at: client/src/components/IdleWarningModal.jsx
//
// HOW TO USE IN App.jsx:
//   import IdleWarningModal from './components/IdleWarningModal'
//   const { showIdleWarning, stayLoggedIn, logout } = useAuth()
//   ...
//   {showIdleWarning && (
//     <IdleWarningModal
//       onStay={stayLoggedIn}
//       onLogout={() => logout('manual')}
//     />
//   )}

import { useState, useEffect } from 'react'

const COUNTDOWN_SECONDS = 5 * 60 // 5 minutes = 300 seconds

function IdleWarningModal({ onStay, onLogout }) {
  const [secondsLeft, setSecondsLeft] = useState(COUNTDOWN_SECONDS)

  // Count down every second — purely visual, the real logout timer
  // is managed by AuthContext. This just shows the user how much time is left.
  useEffect(() => {
    const interval = setInterval(() => {
      setSecondsLeft(prev => {
        if (prev <= 1) { clearInterval(interval); return 0 }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(interval)
  }, [])

  const minutes = Math.floor(secondsLeft / 60)
  const seconds = String(secondsLeft % 60).padStart(2, '0')

  return (
    // Full-screen backdrop — fixed position faux-viewport so ErrorBoundary doesn't collapse it
    <div style={{
      position:       'fixed',
      inset:          0,
      background:     'rgba(8,16,32,0.65)',
      backdropFilter: 'blur(6px)',
      WebkitBackdropFilter: 'blur(6px)',
      display:        'flex',
      alignItems:     'center',
      justifyContent: 'center',
      zIndex:         9999,
      fontFamily:     "'DM Sans', 'system-ui', sans-serif",
    }}>
      <div style={{
        background:      'rgba(255,255,255,0.09)',
        backdropFilter:  'blur(32px)',
        WebkitBackdropFilter: 'blur(32px)',
        border:          '1px solid rgba(255,255,255,0.16)',
        borderRadius:    '16px',
        padding:         '2rem 2.5rem',
        maxWidth:        '400px',
        width:           '90%',
        textAlign:       'center',
        boxShadow:       '0 32px 64px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.14)',
      }}>

        {/* Icon */}
        <div style={{
          width:          '52px',
          height:         '52px',
          borderRadius:   '50%',
          background:     'rgba(255,200,80,0.15)',
          border:         '1px solid rgba(255,200,80,0.25)',
          backdropFilter: 'blur(8px)',
          WebkitBackdropFilter: 'blur(8px)',
          display:        'flex',
          alignItems:     'center',
          justifyContent: 'center',
          margin:         '0 auto 1.25rem',
          fontSize:       '22px',
        }}>
          ⏱
        </div>

        <h2 style={{
          fontSize:   '17px',
          fontWeight: '600',
          color:      '#ffffff',
          margin:     '0 0 0.5rem',
          fontFamily: "'Sora', 'system-ui', sans-serif",
          letterSpacing: '-0.2px',
        }}>
          Still there?
        </h2>

        <p style={{
          fontSize:   '13px',
          color:      'rgba(255,255,255,0.6)',
          lineHeight: '1.6',
          margin:     '0 0 0.5rem',
        }}>
          You have been inactive for a while. For your security, you will be
          automatically logged out in:
        </p>

        {/* Countdown */}
        <p style={{
          fontSize:   '28px',
          fontWeight: '500',
          color:      secondsLeft < 60 ? '#ff6b6b' : '#ffffff',
          margin:     '0.75rem 0 1.5rem',
          fontVariantNumeric: 'tabular-nums',
        }}>
          {minutes}:{seconds}
        </p>

        {/* Buttons */}
        <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
          <button
            onClick={onLogout}
            style={{
              padding:         '8px 20px',
              fontSize:        '13px',
              borderRadius:    '8px',
              border:          '1px solid rgba(255,255,255,0.2)',
              background:      'rgba(255,255,255,0.08)',
              backdropFilter:  'blur(8px)',
              WebkitBackdropFilter: 'blur(8px)',
              color:           'rgba(255,255,255,0.7)',
              cursor:          'pointer',
              transition:      'all 0.2s',
            }}
          >
            Log out now
          </button>
          <button
            onClick={onStay}
            style={{
              padding:         '8px 20px',
              fontSize:        '13px',
              borderRadius:    '8px',
              border:          '1px solid rgba(46,117,182,0.6)',
              background:      'rgba(46,117,182,0.75)',
              backdropFilter:  'blur(8px)',
              WebkitBackdropFilter: 'blur(8px)',
              color:           '#ffffff',
              cursor:          'pointer',
              fontWeight:      '600',
              boxShadow:       '0 4px 16px rgba(46,117,182,0.3)',
              transition:      'all 0.2s',
            }}
          >
            Stay logged in
          </button>
        </div>

      </div>
    </div>
  )
}

export default IdleWarningModal
