import { useRef, useState } from 'react'
import {
  ArrowRight, Brain, CircleAlert, ClipboardPaste, FileText, FileUp, History, ListChecks,
  Target, Trash2, Upload, X,
} from 'lucide-react'
import { scoreLevel } from '../utils.js'

const ACCEPT = '.pdf,.docx,.txt'
const OK_EXT = ['pdf', 'docx', 'txt']

function formatSize(bytes) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function Dropzone({ file, onFile, label, hint, maxUploadMb, compact }) {
  const inputRef = useRef(null)
  const [drag, setDrag] = useState(false)
  const [localError, setLocalError] = useState('')

  const accept = (f) => {
    if (!f) return
    const ext = f.name.split('.').pop().toLowerCase()
    if (!OK_EXT.includes(ext)) return setLocalError('Use a PDF, DOCX or TXT file.')
    if (f.size > maxUploadMb * 1024 * 1024) return setLocalError(`File is larger than ${maxUploadMb} MB.`)
    setLocalError('')
    onFile(f)
  }

  return (
    <div>
      <div
        className={`dropzone ${drag ? 'is-drag' : ''} ${file ? 'has-file' : ''} ${compact ? 'compact' : ''}`}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); accept(e.dataTransfer.files?.[0]) }}
        role="button"
        tabIndex={0}
        aria-label={file ? `${label}: ${file.name}. Click to replace.` : label}
      >
        <input ref={inputRef} type="file" accept={ACCEPT} hidden onChange={(e) => accept(e.target.files?.[0])} />
        {file ? (
          <div className="file-chip">
            <span className="file-icon"><FileText size={22} /></span>
            <span className="file-meta">
              <strong>{file.name}</strong>
              <small>{formatSize(file.size)} · click to replace</small>
            </span>
            <button
              type="button"
              className="icon-btn small"
              aria-label="Remove file"
              onClick={(e) => { e.stopPropagation(); onFile(null); if (inputRef.current) inputRef.current.value = '' }}
            >
              <X size={16} />
            </button>
          </div>
        ) : (
          <div className="dropzone-empty">
            <span className="drop-icon"><Upload size={compact ? 20 : 26} /></span>
            <strong>{label}</strong>
            <small>{hint}</small>
          </div>
        )}
      </div>
      {localError && <p className="field-error"><CircleAlert size={14} /> {localError}</p>}
    </div>
  )
}

export default function UploadForm({ onSubmit, error, onDismissError, history, onOpenHistory, onDeleteHistory, maxUploadMb }) {
  const [resumeFile, setResumeFile] = useState(null)
  const [jdMode, setJdMode] = useState('paste')
  const [jdText, setJdText] = useState('')
  const [jdFile, setJdFile] = useState(null)

  const jdReady = jdMode === 'paste' ? jdText.trim().length >= 60 : !!jdFile
  const ready = !!resumeFile && jdReady

  const submit = (e) => {
    e.preventDefault()
    if (!ready) return
    onSubmit({ resumeFile, jdText: jdMode === 'paste' ? jdText : '', jdFile: jdMode === 'upload' ? jdFile : null })
  }

  return (
    <div className="upload-page">
      <section className="hero">
        <span className="eyebrow"><Brain size={14} /> Semantic AI + LLM recruiter review</span>
        <h1>See your resume the way <span className="grad-text">the ATS does</span>.</h1>
        <p>Upload your resume and the job description. Get an ATS score, keyword gaps, a formatting audit and concrete fixes in seconds.</p>
      </section>

      {error && (
        <div className="alert alert-error" role="alert">
          <CircleAlert size={18} />
          <span>{error}</span>
          <button className="icon-btn small" onClick={onDismissError} aria-label="Dismiss"><X size={16} /></button>
        </div>
      )}

      <form className="card upload-card" onSubmit={submit}>
        <div className="upload-grid">
          <div className="upload-col">
            <div className="step-title"><span className="step-num">1</span> Your resume</div>
            <Dropzone
              file={resumeFile}
              onFile={setResumeFile}
              label="Drop your resume here"
              hint={`or click to browse · PDF, DOCX, TXT · up to ${maxUploadMb} MB`}
              maxUploadMb={maxUploadMb}
            />
          </div>

          <div className="upload-col">
            <div className="step-title-row">
              <div className="step-title"><span className="step-num">2</span> Job description</div>
              <div className="segmented" role="tablist" aria-label="Job description input">
                <button type="button" role="tab" aria-selected={jdMode === 'paste'} className={jdMode === 'paste' ? 'active' : ''} onClick={() => setJdMode('paste')}>
                  <ClipboardPaste size={14} /> Paste
                </button>
                <button type="button" role="tab" aria-selected={jdMode === 'upload'} className={jdMode === 'upload' ? 'active' : ''} onClick={() => setJdMode('upload')}>
                  <FileUp size={14} /> Upload
                </button>
              </div>
            </div>
            {jdMode === 'paste' ? (
              <div className="textarea-wrap">
                <textarea
                  value={jdText}
                  onChange={(e) => setJdText(e.target.value)}
                  placeholder="Paste the full job description: responsibilities, requirements, nice-to-haves…"
                  aria-label="Job description text"
                />
                <span className="char-count">{jdText.trim().split(/\s+/).filter(Boolean).length} words</span>
              </div>
            ) : (
              <Dropzone
                file={jdFile}
                onFile={setJdFile}
                label="Drop the job description"
                hint="PDF, DOCX or TXT"
                maxUploadMb={maxUploadMb}
              />
            )}
          </div>
        </div>

        <div className="upload-actions">
          <p className="muted small">
            {!resumeFile ? 'Add your resume to continue.' : !jdReady ? 'Add the job description (at least a few sentences).' : 'Ready when you are.'}
          </p>
          <button className="btn btn-primary btn-lg" type="submit" disabled={!ready}>
            Analyze resume <ArrowRight size={18} />
          </button>
        </div>
      </form>

      <section className="features">
        <div className="feature"><Target size={18} /><div><strong>Keyword verification</strong><span>Every keyword is checked against your actual resume text.</span></div></div>
        <div className="feature"><Brain size={18} /><div><strong>Semantic matching</strong><span>Finds related experience even when wording differs.</span></div></div>
        <div className="feature"><ListChecks size={18} /><div><strong>Formatting audit</strong><span>10 ATS checks: sections, contact info, metrics, verbs.</span></div></div>
      </section>

      {history.length > 0 && (
        <section className="card history">
          <div className="card-head"><h2><History size={16} /> Recent scans</h2><span className="muted small">Stored in this browser only</span></div>
          <ul className="history-list">
            {history.map((h) => {
              const lvl = scoreLevel(h.score)
              return (
                <li key={h.id}>
                  <button className="history-item" onClick={() => onOpenHistory(h)}>
                    <span className={`history-score lvl-${lvl.key}`}>{h.score}</span>
                    <span className="history-meta">
                      <strong>{h.jobTitle}</strong>
                      <small>{h.resumeName} · {new Date(h.date).toLocaleString()}</small>
                    </span>
                    <span className="history-rating">{lvl.label}</span>
                  </button>
                  <button className="icon-btn small" onClick={() => onDeleteHistory(h.id)} aria-label={`Delete scan for ${h.jobTitle}`}><Trash2 size={15} /></button>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}
