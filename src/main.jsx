import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import './index.css'
import App from './App.jsx'

console.log('--- main.jsx DEBUG START ---')

const rootElement = document.getElementById('root')
if (rootElement) {
  console.log('--- root element found, rendering ---')
  createRoot(rootElement).render(
    <StrictMode>
      <BrowserRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    </StrictMode>
  )
} else {
  console.error('--- root element NOT FOUND ---')
}
