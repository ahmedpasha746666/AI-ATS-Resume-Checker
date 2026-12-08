import { useRef, useState } from 'react'
import { CircleAlert, CircleCheck, CircleX } from 'lucide-react'
import { scoreLevel, useCountUp } from '../utils.js'

/* ------------------------------------------------------------------ status label */
export function LevelBadge({ score, children }) {
  const lvl = scoreLevel(score)
  const Icon = lvl.key === 'good' ? CircleCheck : lvl.key === 'warning' ? CircleAlert : CircleX
  return (
    <span className={`level-badge lvl-${lvl.key}`}>
      {lvl.key !== 'none' && <Icon size={14} />}
      {children ?? lvl.label}
    </span>
  )
}

/* ------------------------------------------------------------------ tooltip */
export function useTooltip() {
  const ref = useRef(null)
  const [tip, setTip] = useState(null)
  const show = (e, content) => {
    const box = ref.current?.getBoundingClientRect()
    if (!box) return
    const src = e.currentTarget.getBoundingClientRect()
    const clientX = e.clientX || src.left + src.width / 2
    const clientY = e.clientY || src.top
    setTip({ x: clientX - box.left, y: clientY - box.top, w: box.width, content })
  }
  const hide = () => setTip(null)
  const node = tip && (
    <div
      className="tooltip"
      role="tooltip"
      style={{
        left: Math.min(Math.max(tip.x, 140), tip.w - 140),
        top: tip.y,
      }}
    >
      {tip.content}
    </div>
  )
  return { ref, show, hide, node }
}

/* ------------------------------------------------------------------ gauge (hero) */
function polar(cx, cy, r, deg) {
  const rad = ((deg - 90) * Math.PI) / 180
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)]
}

export function ScoreGauge({ score, size = 240 }) {
  const value = useCountUp(score, 1400)
  const lvl = scoreLevel(score)
  const r = 84
  const start = -120
  const end = 120
  const [sx, sy] = polar(100, 100, r, start)
  const [ex, ey] = polar(100, 100, r, end)
  const path = `M ${sx} ${sy} A ${r} ${r} 0 1 1 ${ex} ${ey}`
  const length = (2 * Math.PI * r * (end - start)) / 360
  const filled = (length * value) / 100

  return (
    <div className="gauge" style={{ width: size, height: size * 0.86 }} role="img" aria-label={`Overall ATS score ${score} out of 100, ${lvl.label}`}>
      <svg viewBox="0 0 200 172" width={size} height={size * 0.86}>
        <path d={path} className={`gauge-track lvl-${lvl.key}`} strokeWidth="14" fill="none" strokeLinecap="round" />
        <path
          d={path}
          className={`gauge-fill lvl-${lvl.key}`}
          strokeWidth="14"
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${length}`}
        />
        {[0, 100].map((t) => {
          const [x, y] = polar(100, 100, r + 16, start + ((end - start) * t) / 100)
          return <text key={t} x={x} y={y + 3} className="gauge-tick" textAnchor="middle">{t}</text>
        })}
      </svg>
      <div className="gauge-center">
        <span className="hero-figure">{value}</span>
        <span className="gauge-sub">ATS score / 100</span>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ meter */
export function Meter({ value, label }) {
  const lvl = scoreLevel(value)
  return (
    <div className={`meter lvl-${lvl.key}`} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value ?? 0} aria-label={label}>
      <div className="meter-fill" style={{ width: `${value ?? 0}%` }} />
    </div>
  )
}

/* ------------------------------------------------------------------ table view toggle */
export function ChartCard({ title, icon, subtitle, table, children, className = '', actions }) {
  const [showTable, setShowTable] = useState(false)
  return (
    <section className={`card chart-card ${className}`}>
      <div className="card-head">
        <div>
          <h2>{icon}{title}</h2>
          {subtitle && <p className="card-sub">{subtitle}</p>}
        </div>
        <div className="card-actions">
          {actions}
          {table && (
            <button className="link-btn" onClick={() => setShowTable((s) => !s)} aria-pressed={showTable}>
              {showTable ? 'Chart view' : 'Table view'}
            </button>
          )}
        </div>
      </div>
      {showTable ? table : children}
    </section>
  )
}

export function DataTable({ columns, rows }) {
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead><tr>{columns.map((c) => <th key={c.key} className={c.num ? 'num' : ''}>{c.label}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>{columns.map((c) => <td key={c.key} className={c.num ? 'num' : ''}>{r[c.key]}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/* ------------------------------------------------------------------ horizontal bars (single series) */
export function HBarChart({ rows }) {
  const tt = useTooltip()
  return (
    <div className="hbar" ref={tt.ref}>
      <div className="hbar-rows">
        {rows.map((r) => (
          <div
            key={r.label}
            className="hbar-row"
            tabIndex={0}
            onMouseMove={(e) => tt.show(e, <><strong>{r.label}</strong><span>{r.value == null ? 'Not available' : `${r.value} / 100 · ${scoreLevel(r.value).label}`}</span>{r.hint && <small>{r.hint}</small>}</>)}
            onFocus={(e) => tt.show(e, <><strong>{r.label}</strong><span>{r.value ?? 'N/A'} / 100</span></>)}
            onMouseLeave={tt.hide}
            onBlur={tt.hide}
          >
            <span className="hbar-label">{r.label}</span>
            <div className="hbar-track">
              {[25, 50, 75].map((g) => <span key={g} className="gridline-v" style={{ left: `${g}%` }} />)}
              {r.value != null && (
                <div className="hbar-bar-wrap" style={{ width: `${r.value}%` }}>
                  <div className="hbar-bar" />
                  <span className="hbar-value">{r.value}</span>
                </div>
              )}
              {r.value == null && <span className="hbar-na">N/A</span>}
            </div>
          </div>
        ))}
      </div>
      <div className="hbar-axis">
        <span />
        <div className="hbar-ticks">{[0, 25, 50, 75, 100].map((t) => <span key={t} style={{ left: `${t}%` }}>{t}</span>)}</div>
      </div>
      {tt.node}
    </div>
  )
}

/* ------------------------------------------------------------------ column chart (single series) */
export function ColumnChart({ data, height = 200, tooltip }) {
  const tt = useTooltip()
  if (!data.length) return <p className="muted">No data.</p>
  const max = Math.max(...data.map((d) => d.value))
  const min = Math.min(...data.map((d) => d.value))
  const maxIdx = data.findIndex((d) => d.value === max)
  const minIdx = data.findIndex((d) => d.value === min)
  const labelEvery = data.length > 16 ? Math.ceil(data.length / 12) : 1

  return (
    <div className="colchart" ref={tt.ref}>
      <div className="colchart-y" style={{ height }}>
        {[100, 75, 50, 25, 0].map((t) => <span key={t} style={{ bottom: `${t}%` }}>{t}</span>)}
      </div>
      <div className="colchart-body">
        <div className="colchart-plot" style={{ height }}>
          {[25, 50, 75, 100].map((t) => <span key={t} className="gridline-h" style={{ bottom: `${t}%` }} />)}
          {data.map((d, i) => (
            <button
              key={i}
              className="col-slot"
              onMouseMove={(e) => tt.show(e, tooltip(d))}
              onFocus={(e) => tt.show(e, tooltip(d))}
              onMouseLeave={tt.hide}
              onBlur={tt.hide}
              aria-label={`${d.label}: ${d.value}`}
            >
              <span className="col" style={{ height: `${d.value}%`, animationDelay: `${i * 30}ms` }}>
                {(i === maxIdx || (i === minIdx && data.length > 1 && min !== max)) && <span className="col-value">{d.value}</span>}
              </span>
            </button>
          ))}
        </div>
        <div className="colchart-x">
          {data.map((d, i) => <span key={i}>{i % labelEvery === 0 ? d.short : ''}</span>)}
        </div>
      </div>
      {tt.node}
    </div>
  )
}

/* ------------------------------------------------------------------ tall segmented bar */
export function SegmentedBar({ parts, label }) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1
  const tt = useTooltip()
  return (
    <div className="segbar-wrap" ref={tt.ref}>
      <div className="segbar" role="img" aria-label={`${label}: ${parts.map((p) => `${p.label} ${p.value}`).join(', ')}`}>
        {parts.filter((p) => p.value > 0).map((p) => {
          const share = p.value / total
          return (
            <div
              key={p.label}
              className={`seg seg-${p.tone}`}
              style={{ flexGrow: p.value }}
              onMouseMove={(e) => tt.show(e, <><strong>{p.label}</strong><span>{p.value} keywords · {Math.round(share * 100)}%</span></>)}
              onMouseLeave={tt.hide}
            >
              {share >= 0.12 && <span className="seg-label">{Math.round(share * 100)}%</span>}
            </div>
          )
        })}
      </div>
      <div className="legend">
        {parts.map((p) => (
          <span key={p.label} className="legend-item"><span className={`swatch seg-${p.tone}`} />{p.label} <strong>{p.value}</strong></span>
        ))}
      </div>
      {tt.node}
    </div>
  )
}
