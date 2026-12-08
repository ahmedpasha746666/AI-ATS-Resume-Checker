import { Moon, ScanSearch, Sun } from 'lucide-react'

function StatusPill({ health, healthError }) {
  let state = 'pending'
  let label = 'Connecting…'
  let title = ''
  if (healthError) {
    state = 'critical'
    label = 'API offline'
    title = 'Start the backend: uvicorn server:app --port 8001'
  } else if (health) {
    if (health.embedding_error) {
      state = 'critical'
      label = 'Embedding model failed'
      title = health.embedding_error
    } else if (!health.embeddings_ready) {
      state = 'warning'
      label = 'Loading AI model…'
    } else if (!health.llm_configured) {
      state = 'warning'
      label = 'No API key: limited mode'
      title = `Add the ${health.llm_provider} API key to .env for the full AI analysis`
    } else {
      state = 'good'
      label = `AI ready · ${health.llm_model}`
      title = `${health.llm_provider} ${health.llm_model} · embeddings: ${health.embedding_model}`
    }
  }
  return (
    <span className={`status-pill status-${state}`} title={title} role="status">
      <span className="status-dot" aria-hidden="true" />
      {label}
    </span>
  )
}

export default function Header({ theme, onToggleTheme, health, healthError, onHome }) {
  return (
    <header className="header">
      <button className="brand" onClick={onHome} disabled={!onHome} aria-label="AI ATS Resume Checker home">
        <span className="brand-mark"><ScanSearch size={20} strokeWidth={2.2} /></span>
        <span className="brand-text">
          <strong>ATS</strong> Resume Checker
          <small>AI-powered</small>
        </span>
      </button>
      <div className="header-right">
        <StatusPill health={health} healthError={healthError} />
        <button className="icon-btn" onClick={onToggleTheme} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}>
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </div>
    </header>
  )
}
