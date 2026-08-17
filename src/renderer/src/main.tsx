import ReactDOM from 'react-dom/client'
import { App } from './App'
import './styles/main.css'

const themePref = localStorage.getItem('neocrawl:themePref') ?? 'system'
const resolvedTheme =
  themePref === 'dark' ||
  (themePref === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches)
    ? 'dark'
    : 'light'
document.documentElement.dataset.theme = resolvedTheme

const root = ReactDOM.createRoot(document.getElementById('root') as HTMLElement)
// StrictMode is omitted: its dev-only double-invoke of effects would start a
// crawl twice from a single Start click once the engine is wired up.
root.render(<App />)
