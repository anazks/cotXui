// main.jsx — Entry point of the React application.
// Wraps everything with:
//   React.StrictMode     → catches bugs in development (free, zero prod impact)
//   ErrorBoundary        → prevents full white-screen on any component crash
//   QueryClientProvider  → enables React Query caching across the whole app
//   BrowserRouter        → handles client-side URL routing
//   AuthProvider         → global auth state (user, token, tools)

import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider } from './context/AuthContext'
import ErrorBoundary from './components/ErrorBoundary'
import ErrorPage from './pages/ErrorPage'
import App from './App'
import './styles/index.css'

// Create one QueryClient for the whole app.
// staleTime: 5 minutes — data fetched within this window won't re-fetch on navigation.
// retry: 1 — failed API calls retry once before showing an error.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,
      retry: 1,
    },
  },
})

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {/* ErrorBoundary is outermost — catches crashes from any child, including router errors */}
    <ErrorBoundary fallback={<ErrorPage />}>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AuthProvider>
            <App />
          </AuthProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  </React.StrictMode>
)
