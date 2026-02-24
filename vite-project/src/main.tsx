import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

console.log('=== MAIN.TSX DEBUG ===')
console.log('main.tsx: Starting React app initialization...')
console.log('main.tsx: Document ready state:', document.readyState)
console.log('main.tsx: User agent:', navigator.userAgent)
console.log('main.tsx: Window location:', window.location.href)

// Hide loading indicator
const loadingEl = document.getElementById('loading')
if (loadingEl) {
  console.log('main.tsx: Hiding loading indicator')
  loadingEl.style.display = 'none'
}

// Add error handling
try {
  console.log('main.tsx: Looking for root element...')
  const rootElement = document.getElementById('root')
  console.log('main.tsx: Root element found:', !!rootElement)
  console.log('main.tsx: Root element HTML:', rootElement?.outerHTML)
  
  if (!rootElement) {
    console.error('main.tsx: ROOT ELEMENT NOT FOUND!')
    const errorDiv = document.getElementById('error')
    if (errorDiv) {
      errorDiv.style.display = 'block'
      const errorMsg = document.getElementById('error-message')
      if (errorMsg) errorMsg.textContent = 'Root element not found in DOM'
    }
    throw new Error('Root element not found')
  }
  
  console.log('main.tsx: Creating React root...')
  const root = createRoot(rootElement)
  console.log('main.tsx: React root created successfully')
  
  console.log('main.tsx: Attempting to render App component...')
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
  
  console.log('main.tsx: React app render call completed!')
  
  // Verify rendering worked
  setTimeout(() => {
    console.log('main.tsx: Checking if app rendered...')
    console.log('main.tsx: Root innerHTML length:', rootElement.innerHTML.length)
    console.log('main.tsx: Root content preview:', rootElement.innerHTML.substring(0, 200))
    if (rootElement.innerHTML.trim() === '') {
      console.error('main.tsx: Root element is still empty after render!')
    } else {
      console.log('main.tsx: ✅ React app rendered successfully!')
    }
  }, 1000)
  
} catch (error) {
  console.error('main.tsx: ❌ Error initializing React:', error)
  console.error('main.tsx: Error stack:', error instanceof Error ? error.stack : 'No stack trace')
  
  const errorDiv = document.getElementById('error')
  const errorMsg = document.getElementById('error-message')
  
  if (errorDiv && errorMsg) {
    errorDiv.style.display = 'block'
    const errorMessage = error instanceof Error ? error.message : String(error)
    errorMsg.textContent = `React Error: ${errorMessage}`
  } else {
    // Fallback error display
    document.body.innerHTML = `<div style="color: white; background: #ef4444; padding: 20px; font-size: 18px;">
      <h1>React Initialization Error</h1>
      <pre>${error instanceof Error ? error.message : String(error)}</pre>
      <p>Check console for details</p>
    </div>`
  }
}
