import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { loadPreferences } from './usePreferences'

const root = createRoot(document.getElementById('root')!)
async function start() {
  try {
    const initial = await loadPreferences()
    root.render(<StrictMode><App initial={initial} /></StrictMode>)
  } catch {
    root.render(<div className="error-banner" role="alert">
      无法读取偏好设置 / Could not load preferences
      <button onClick={() => void start()}>重试 / Retry</button>
    </div>)
  }
}
void start()
