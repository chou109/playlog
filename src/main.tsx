import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { AuthScreen } from './Account'
import { getPreferences, getSession } from './api'
import { loadPreferences } from './usePreferences'

const root = createRoot(document.getElementById('root')!)
if ('BroadcastChannel' in window) {
  const channel = new BroadcastChannel('playlog-account')
  channel.onmessage = () => location.reload()
}
window.addEventListener('pageshow', (event) => { if (event.persisted) location.reload() })

async function start() {
  try {
    const { user, setupNeeded } = await getSession()
    if (!user) {
      if (window.self === window.top) root.render(<AuthScreen setup={setupNeeded} />)
      return
    }
    const initial = await (user.role === 'admin' ? loadPreferences() : getPreferences())
    root.render(<StrictMode><App initial={initial} user={user} /></StrictMode>)
  } catch {
    root.render(<div className="error-banner" role="alert">
      无法连接游迹册 / Unable to connect to Playlog
      <button onClick={() => void start()}>重试 / Retry</button>
    </div>)
  }
}
void start()
