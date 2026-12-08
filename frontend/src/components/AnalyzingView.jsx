import { useEffect, useMemo, useState } from 'react'
import { Check, LoaderCircle, X } from 'lucide-react'

// Real backend stages, in order, with the percent at which each one starts.
const STAGES = [
  { key: 'parse', label: 'Reading your documents', detail: 'Extracting text from resume and job description', start: 3 },
  { key: 'semantic', label: 'Semantic matching', detail: 'Embedding both documents and comparing meaning', start: 20 },
  { key: 'format', label: 'ATS formatting audit', detail: 'Sections, contact info, metrics, action verbs', start: 40 },
  { key: 'llm', label: 'AI recruiter review', detail: 'LLM evaluates skills, experience and gaps', start: 55 },
  { key: 'score', label: 'Verifying keywords & scoring', detail: 'Cross-checking every keyword against your resume', start: 90 },
]
const ORDER = ['upload', 'parse', 'semantic', 'format', 'llm', 'score', 'done']

const TIPS = [
  'ATS systems rank resumes by keyword overlap with the job description: mirror the JD’s exact wording.',
  'Bullets that start with an action verb and end with a number get read 2× more often.',
  'Use standard headings like “Experience”, “Education” and “Skills” so parsers can find them.',
  'Avoid tables, text boxes and icons. Many ATS parsers read them as gibberish.',
  'Tailor your summary to the job title. It is the first thing both bots and humans read.',
  'Spell out acronyms once, e.g. “Continuous Integration (CI/CD)”, to match both forms.',
]

const STOP = new Set(('The We You Our This That They Your With And For Are Will Have Has Can Must Should About Who What When Where Why How ' +
  'Responsibilities Requirements Qualifications Preferred Required Benefits Job Role Team Company Position Description Experience ' +
  'Strong Excellent Ability Plus Nice Work Working Years Year Senior Junior Lead Looking Join Apply Salary Location Remote Hybrid ' +
  'Monday Friday January Equal Opportunity Employer All Any Each Including').split(' '))

function pickChips(jdText) {
  const fallback = ['Skills', 'Experience', 'Keywords', 'Impact', 'Education', 'Formatting', 'Leadership', 'Tools']
  if (!jdText) return fallback
  const seen = new Set()
  const found = []
  for (const m of jdText.matchAll(/\b([A-Z][A-Za-z0-9+#./-]{1,18}|[A-Z]{2,8})\b/g)) {
    const w = m[1].replace(/[./-]+$/, '')
    if (w.length < 2 || STOP.has(w) || seen.has(w.toLowerCase())) continue
    seen.add(w.toLowerCase())
    found.push(w)
    if (found.length >= 10) break
  }
  return found.length >= 4 ? found : fallback
}

// Decorative resume skeleton: [x, y, width] for each text line.
const DOC_LINES = [
  [58, 46, 120], [58, 60, 80],
  [24, 92, 60], [24, 106, 190], [24, 118, 170], [24, 130, 182],
  [24, 156, 70], [24, 170, 186], [24, 182, 160], [24, 194, 176], [24, 206, 140],
  [24, 232, 50], [24, 246, 120], [24, 258, 150],
  [24, 284, 56], [24, 298, 96], [126, 298, 70], [24, 310, 110], [140, 310, 60],
]
const SCAN_PERIOD = 2.8 // seconds, must match .scan-beam animation

function ScannerGraphic({ chips }) {
  return (
    <div className="scanner" aria-hidden="true">
      <div className="orbit orbit-1"><span /></div>
      <div className="orbit orbit-2"><span /></div>
      <svg className="doc" viewBox="0 0 240 340" width="240" height="340">
        <defs>
          <linearGradient id="beam" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--accent)', stopOpacity: 0 }} />
            <stop offset="0.85" style={{ stopColor: 'var(--accent)', stopOpacity: 0.35 }} />
            <stop offset="1" style={{ stopColor: 'var(--accent)', stopOpacity: 0.9 }} />
          </linearGradient>
          <clipPath id="docClip"><rect x="0" y="0" width="240" height="340" rx="16" /></clipPath>
        </defs>
        <rect className="doc-page" x="0.5" y="0.5" width="239" height="339" rx="16" />
        <circle className="doc-avatar" cx="36" cy="52" r="16" />
        {DOC_LINES.map(([x, y, w], i) => (
          <rect
            key={i}
            className="doc-line"
            x={x} y={y} width={w} height={i < 2 ? 8 : 6} rx="3"
            style={{ animationDelay: `${((y / 340) * SCAN_PERIOD).toFixed(2)}s` }}
          />
        ))}
        <g clipPath="url(#docClip)">
          <g className="scan-beam">
            <rect x="0" y="-60" width="240" height="60" fill="url(#beam)" />
            <rect x="0" y="-2" width="240" height="2" style={{ fill: 'var(--accent)' }} />
          </g>
        </g>
      </svg>
      <div className="chips-float">
        {chips.map((c, i) => (
          <span key={c} className="float-chip" style={{ '--i': i, '--x': `${(i % 2 ? 1 : -1) * (150 + (i * 37) % 60)}px` }}>
            {c}
          </span>
        ))}
      </div>
    </div>
  )
}

export default function AnalyzingView({ progress, resumeName, jdText, onCancel }) {
  const chips = useMemo(() => pickChips(jdText), [jdText])
  const [shown, setShown] = useState(progress.percent)
  const [elapsed, setElapsed] = useState(0)
  const [tip, setTip] = useState(0)

  const currentIdx = Math.max(0, ORDER.indexOf(progress.stage))

  // Smoothly creep the bar toward the next stage while the backend works.
  useEffect(() => {
    const next = STAGES.find((s) => s.start > progress.percent)
    const cap = next ? next.start - 2 : 99
    const id = setInterval(() => {
      setShown((v) => {
        const base = Math.max(v, progress.percent)
        return base >= cap ? base : base + Math.max(0.05, (cap - base) * 0.025)
      })
    }, 120)
    return () => clearInterval(id)
  }, [progress.percent])

  useEffect(() => {
    const t0 = Date.now()
    const a = setInterval(() => setElapsed(Math.floor((Date.now() - t0) / 1000)), 1000)
    const b = setInterval(() => setTip((t) => (t + 1) % TIPS.length), 5000)
    return () => { clearInterval(a); clearInterval(b) }
  }, [])

  const pct = Math.min(100, Math.round(shown))

  return (
    <div className="analyzing">
      <div className="card analyzing-card">
        <ScannerGraphic chips={chips} />

        <div className="analyzing-side">
          <div>
            <span className="eyebrow">Analyzing</span>
            <h2 className="analyzing-title">{resumeName}</h2>
            <p className="muted">{progress.message || 'Working…'}</p>
          </div>

          <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Analysis progress">
            <div className="progress-track"><div className="progress-fill" style={{ width: `${pct}%` }} /></div>
            <div className="progress-meta"><strong>{pct}%</strong><span className="muted">{elapsed}s elapsed</span></div>
          </div>

          <ol className="stage-list">
            {STAGES.map((s) => {
              const idx = ORDER.indexOf(s.key)
              const state = currentIdx > idx ? 'done' : currentIdx === idx || (s.key === 'parse' && currentIdx === 0) ? 'active' : 'pending'
              return (
                <li key={s.key} className={`stage stage-${state}`}>
                  <span className="stage-icon">
                    {state === 'done' ? <Check size={14} strokeWidth={3} /> : state === 'active' ? <LoaderCircle size={16} className="spin" /> : null}
                  </span>
                  <span className="stage-text">
                    <strong>{s.label}</strong>
                    <small>{state === 'done' ? 'Done' : state === 'active' ? s.detail : 'Waiting'}</small>
                  </span>
                </li>
              )
            })}
          </ol>

          <div className="tip" key={tip}>
            <span className="tip-label">ATS tip</span>
            <p>{TIPS[tip]}</p>
          </div>

          <button className="btn btn-ghost" onClick={onCancel}><X size={16} /> Cancel</button>
        </div>
      </div>
    </div>
  )
}
