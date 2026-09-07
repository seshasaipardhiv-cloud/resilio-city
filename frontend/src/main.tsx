import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import ResilioErrorBoundary from './components/ResilioErrorBoundary'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ResilioErrorBoundary scope="GLOBAL">
      <App />
    </ResilioErrorBoundary>
  </StrictMode>,
)
