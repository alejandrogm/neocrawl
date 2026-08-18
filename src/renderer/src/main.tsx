import ReactDOM from 'react-dom/client'
import { App } from './App'
import { applyTheme, getThemePref } from './lib/theme'
import './styles/main.css'

applyTheme(getThemePref())

const root = ReactDOM.createRoot(document.getElementById('root') as HTMLElement)
// StrictMode is omitted: its dev-only double-invoke of effects would start a
// crawl twice from a single Start click once the engine is wired up.
root.render(<App />)
