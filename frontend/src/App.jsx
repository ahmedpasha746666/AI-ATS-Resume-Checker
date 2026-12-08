import { useCallback, useEffect, useRef, useState } from 'react'
import Header from './components/Header.jsx'
import UploadForm from './components/UploadForm.jsx'
import AnalyzingView from './components/AnalyzingView.jsx'
import Dashboard from './components/Dashboard.jsx'
import { analyzeStream, getHealth } from './api.js'
import { loadHistory, removeFromHistory, saveToHistory } from './utils.js'

export default function App() {
  const [view, setView] = useState('upload') // upload | analyzing | dashboard
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || 'dark')
  const [health, setHealth] = useState(null)
  const [healthError, setHealthError] = useState(false)
  const [progress, setProgress] = useState({ stage: 'upload', percent: 3, message: 'Uploading documents' })
  const [result, setResult] = useState(null)
  const [resumeName, setResumeName] = useState('')
  const [error, setError] = useState('')
  const [history, setHistory] = useState(loadHistory)
  const [jdPreview, setJdPreview] = useState('')
  const abortRef = useRef(null)

  // Theme
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try { localStorage.setItem('ats.theme', theme) } catch { /* ignore */ }
  }, [theme])

  // Poll /api/health until the embedding model is ready
  useEffect(() => {
    let timer
    let cancelled = false
    const poll = async () => {
      try {
        const h = await getHealth()
        if (cancelled) return
        setHealth(h)
        setHealthError(false)
        if (!h.embeddings_ready && !h.embedding_error) timer = setTimeout(poll, 3000)
      } catch {
        if (cancelled) return
        setHealthError(true)
        timer = setTimeout(poll, 5000)
      }
    }
    poll()
    return () => { cancelled = true; clearTimeout(timer) }
  }, [])

  const runAnalysis = useCallback(async ({ resumeFile, jdText, jdFile }) => {
    setError('')
    setResumeName(resumeFile.name)
    setJdPreview(jdText || '')
    setProgress({ stage: 'upload', percent: 3, message: 'Uploading documents' })
    setView('analyzing')
    const controller = new AbortController()
    abortRef.current = controller
    try {
      const data = await analyzeStream({ resumeFile, jdText, jdFile }, setProgress, controller.signal)
      setResult(data)
      setHistory(saveToHistory(data, resumeFile.name))
      setView('dashboard')
      window.scrollTo({ top: 0 })
    } catch (err) {
      if (err.name !== 'AbortError') setError(err.message || String(err))
      setView('upload')
    }
  }, [])

  const cancel = () => abortRef.current?.abort()

  const openFromHistory = (entry) => {
    setResult(entry.result)
    setResumeName(entry.resumeName)
    setView('dashboard')
    window.scrollTo({ top: 0 })
  }

  return (
    <div className="app">
      <div className="bg-glow" aria-hidden="true" />
      <Header
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        health={health}
        healthError={healthError}
        onHome={view === 'dashboard' ? () => setView('upload') : undefined}
      />
      <main className="main">
        {view === 'upload' && (
          <UploadForm
            onSubmit={runAnalysis}
            error={error}
            onDismissError={() => setError('')}
            history={history}
            onOpenHistory={openFromHistory}
            onDeleteHistory={(id) => setHistory(removeFromHistory(id))}
            maxUploadMb={health?.max_upload_mb ?? 10}
          />
        )}
        {view === 'analyzing' && (
          <AnalyzingView progress={progress} resumeName={resumeName} jdText={jdPreview} onCancel={cancel} />
        )}
        {view === 'dashboard' && result && (
          <Dashboard result={result} resumeName={resumeName} onNewScan={() => setView('upload')} />
        )}
      </main>
      <footer className="footer">
        AI ATS Resume Checker · {health ? `${health.embedding_provider === 'openai' ? 'OpenAI' : 'Hugging Face'} embeddings + ${health.llm_provider} ${health.llm_model}` : 'AI-powered analysis'} · Your files are processed in memory and never stored.
      </footer>
    </div>
  )
}
