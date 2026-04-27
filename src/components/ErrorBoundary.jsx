// ErrorBoundary.jsx
// A class component (must be a class — React does not support error boundaries as function components).
// Wraps children and catches any JavaScript error thrown during rendering.
// Instead of a blank white screen, the user sees whatever `fallback` you pass in.
//
// Usage in main.jsx:
//   <ErrorBoundary fallback={<ErrorPage />}>
//     <App />
//   </ErrorBoundary>
//
// You can also use it around a single risky section of a page:
//   <ErrorBoundary fallback={<p>This section failed to load.</p>}>
//     <TrackerTable />
//   </ErrorBoundary>

import React from 'react'

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = {
      hasError: false,
      error: null,
    }
  }

  // Called when any child component throws an error during render.
  // Update state so the next render shows the fallback UI.
  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  // Called after getDerivedStateFromError.
  // Use this to log the error to a monitoring service (e.g. Sentry) in the future.
  componentDidCatch(error, info) {
    console.error('[ErrorBoundary] Caught an error:', error)
    console.error('[ErrorBoundary] Component stack:', info.componentStack)
    // TODO (when ready): Sentry.captureException(error, { extra: info })
  }

  handleReset = () => {
    // Resets the error state so the user can try again without a full page reload.
    this.setState({ hasError: false, error: null })
  }

  render() {
    if (this.state.hasError) {
      // If a fallback prop was passed, render it.
      // Also inject an onReset callback so the fallback can offer a "Try again" button.
      if (this.props.fallback) {
        return React.cloneElement(this.props.fallback, {
          onReset: this.handleReset,
          error: this.state.error,
        })
      }
      // Default minimal fallback if no fallback prop provided.
      return (
        <div style={{ padding: '2rem', textAlign: 'center' }}>
          <p>Something went wrong. Please refresh the page.</p>
          <button onClick={this.handleReset}>Try again</button>
        </div>
      )
    }

    return this.props.children
  }
}

export default ErrorBoundary
