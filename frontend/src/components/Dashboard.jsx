import { useMemo, useState } from 'react'
import {
  ArrowRight, Briefcase, ChartBar, ChartColumn, Check, CircleAlert, CircleCheck, CircleX, Download,
  Gauge, Lightbulb, ListChecks, Printer, RotateCcw, Sparkles, Target, TrendingUp, TriangleAlert, Wand2, X, Zap,
} from 'lucide-react'
import {
  ChartCard, ColumnChart, DataTable, HBarChart, LevelBadge, Meter, ScoreGauge, SegmentedBar,
} from './charts.jsx'
import { CATEGORY_LABELS, COMPONENT_INFO, DIMENSION_LABELS, downloadJson, scoreLevel } from '../utils.js'

/* ------------------------------------------------------------------ hero */
function Hero({ r }) {
  const exp = r.experience || {}
  const expText = {
    below: 'Below required experience',
    meets: 'Meets experience requirement',
    exceeds: 'Exceeds experience requirement',
  }[exp.verdict]
  return (
    <section className="card hero-card">
      <div className="hero-gauge">
        <ScoreGauge score={r.overall_score} />
        <LevelBadge score={r.overall_score} />
      </div>
      <div className="hero-body">
        <span className="eyebrow"><Sparkles size={14} /> AI verdict</span>
        <h1 className="hero-title">
          {r.job_title || 'Job match report'}
        </h1>
        {r.candidate_title && (
          <p className="role-line"><Briefcase size={15} /> Your profile: <strong>{r.candidate_title}</strong></p>
        )}
        <p className="summary">{r.summary || 'AI summary unavailable. The score below is based on semantic matching and formatting checks.'}</p>
        <div className="pill-row">
          {expText && (
            <span className={`pill pill-${exp.verdict === 'below' ? 'warning' : 'good'}`}>
              {exp.verdict === 'below' ? <TriangleAlert size={14} /> : <CircleCheck size={14} />}
              {expText}
              {(exp.candidate_years != null || exp.required_years != null) && (
                <span className="pill-meta">
                  {exp.candidate_years ?? '?'} yrs vs {exp.required_years ?? '?'} required
                </span>
              )}
            </span>
          )}
          <span className="pill"><Target size={14} /> {r.keywords.filter((k) => k.found).length}/{r.keywords.length} keywords matched</span>
          <span className="pill"><ListChecks size={14} /> {r.formatting.checks.filter((c) => c.status === 'pass').length}/{r.formatting.checks.length} format checks passed</span>
        </div>
        {r.warnings?.length > 0 && r.warnings.map((w) => (
          <div key={w} className="alert alert-warning"><TriangleAlert size={16} /><span>{w}</span></div>
        ))}
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ stat tiles */
function StatTiles({ r }) {
  return (
    <section className="tiles" aria-label="Score components">
      {Object.entries(COMPONENT_INFO).map(([key, info]) => {
        const v = r.components[key]
        return (
          <div key={key} className="card tile" title={info.hint}>
            <div className="tile-top">
              <span className="tile-label">{info.label}</span>
              <span className="tile-weight">{Math.round((r.weights?.[key] ?? 0) * 100)}% weight</span>
            </div>
            <div className="tile-value">
              {v ?? '—'}<span className="tile-unit">{v != null && '/100'}</span>
            </div>
            <Meter value={v} label={info.label} />
            <div className="tile-foot">
              <LevelBadge score={v} />
              <span className="muted small">{info.hint}</span>
            </div>
          </div>
        )
      })}
    </section>
  )
}

/* ------------------------------------------------------------------ fit by dimension */
function FitChart({ r }) {
  const rows = [
    ...Object.entries(DIMENSION_LABELS).map(([k, label]) => ({ label, value: r.dimension_scores?.[k] ?? null, hint: 'AI recruiter rating' })),
    { label: 'Keywords', value: r.components.keywords, hint: COMPONENT_INFO.keywords.hint },
    { label: 'Semantic', value: r.components.semantic, hint: COMPONENT_INFO.semantic.hint },
    { label: 'Formatting', value: r.components.formatting, hint: COMPONENT_INFO.formatting.hint },
  ]
  return (
    <ChartCard
      className="span-6"
      title="Fit by dimension"
      icon={<ChartBar size={16} />}
      subtitle="Score out of 100 for each part of the evaluation"
      table={<DataTable columns={[{ key: 'label', label: 'Dimension' }, { key: 'value', label: 'Score', num: true }]} rows={rows.map((x) => ({ ...x, value: x.value ?? 'N/A' }))} />}
    >
      <HBarChart rows={rows} />
    </ChartCard>
  )
}

/* ------------------------------------------------------------------ keyword overview */
function KeywordOverview({ r }) {
  const kws = r.keywords
  const matched = kws.filter((k) => k.found).length
  const missing = kws.length - matched
  const highMissing = kws.filter((k) => !k.found && k.importance === 'high')
  const byCat = Object.keys(CATEGORY_LABELS)
    .map((c) => ({ c, total: kws.filter((k) => k.category === c).length, found: kws.filter((k) => k.category === c && k.found).length }))
    .filter((x) => x.total)

  return (
    <ChartCard
      className="span-6"
      title="Keyword coverage"
      icon={<Target size={16} />}
      subtitle="Job-description keywords found in your resume"
      table={<DataTable
        columns={[{ key: 'cat', label: 'Category' }, { key: 'found', label: 'Matched', num: true }, { key: 'total', label: 'Total', num: true }]}
        rows={byCat.map((x) => ({ cat: CATEGORY_LABELS[x.c], found: x.found, total: x.total }))}
      />}
    >
      {kws.length ? (
        <>
          <SegmentedBar
            label="Keyword coverage"
            parts={[
              { label: 'Matched', value: matched, tone: 'matched' },
              { label: 'Missing', value: missing, tone: 'missing' },
            ]}
          />
          <div className="cat-list">
            {byCat.map((x) => (
              <div key={x.c} className="cat-row">
                <span>{CATEGORY_LABELS[x.c]}</span>
                <div className="cat-track"><div className="cat-fill" style={{ width: `${(x.found / x.total) * 100}%` }} /></div>
                <span className="num">{x.found}/{x.total}</span>
              </div>
            ))}
          </div>
          {highMissing.length > 0 && (
            <div className="callout">
              <Zap size={16} />
              <span><strong>Must-have keywords missing:</strong> {highMissing.map((k) => k.keyword).join(', ')}</span>
            </div>
          )}
        </>
      ) : (
        <p className="muted">Keyword analysis needs the AI model. Check the API key in .env (OPENAI_API_KEY).</p>
      )}
    </ChartCard>
  )
}

/* ------------------------------------------------------------------ keyword explorer */
function KeywordExplorer({ r }) {
  const [filter, setFilter] = useState('all')
  const [cat, setCat] = useState('all')
  const cats = [...new Set(r.keywords.map((k) => k.category))]
  const list = r.keywords.filter((k) =>
    (filter === 'all' || (filter === 'matched' ? k.found : !k.found)) && (cat === 'all' || k.category === cat))

  if (!r.keywords.length) return null
  return (
    <section className="card span-12">
      <div className="card-head wrap">
        <div>
          <h2><Sparkles size={16} /> Keyword explorer</h2>
          <p className="card-sub">Sorted by importance. ≈ means the AI found the skill under different wording. Exact text was not found.</p>
        </div>
        <div className="filters">
          <div className="segmented">
            {['all', 'matched', 'missing'].map((f) => (
              <button key={f} className={filter === f ? 'active' : ''} onClick={() => setFilter(f)} aria-pressed={filter === f}>
                {f[0].toUpperCase() + f.slice(1)}
              </button>
            ))}
          </div>
          <select className="select" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Filter by category">
            <option value="all">All categories</option>
            {cats.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c] || c}</option>)}
          </select>
        </div>
      </div>
      <div className="kw-grid">
        {list.map((k) => (
          <span key={k.keyword} className={`kw kw-${k.match_type}`} title={`${CATEGORY_LABELS[k.category]} · ${k.importance} importance · ${k.match_type === 'exact' ? 'found in resume' : k.match_type === 'semantic' ? 'similar skill found' : 'not found'}`}>
            <span className="kw-icon">
              {k.match_type === 'exact' ? <Check size={13} strokeWidth={3} /> : k.match_type === 'semantic' ? '≈' : <X size={13} strokeWidth={3} />}
            </span>
            {k.keyword}
            <span className={`imp imp-${k.importance}`} aria-label={`${k.importance} importance`}>
              {k.importance === 'high' ? 'Must-have' : k.importance === 'medium' ? 'Important' : 'Nice'}
            </span>
          </span>
        ))}
        {!list.length && <p className="muted">No keywords match this filter.</p>}
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ JD coverage */
function CoverageChart({ r }) {
  const data = (r.coverage || []).map((c) => ({ ...c, value: c.score, label: `JD part ${c.index}`, short: String(c.index) }))
  if (!data.length) return null
  const weak = data.filter((d) => d.value < 45).length
  return (
    <ChartCard
      className="span-12"
      title="Job-description coverage"
      icon={<ChartColumn size={16} />}
      subtitle={`How closely each part of the JD is covered by your resume (semantic similarity, 0–100). ${weak ? `${weak} part${weak > 1 ? 's' : ''} weakly covered.` : 'Every part has a reasonable match.'} Hover a column for details.`}
      table={<DataTable
        columns={[{ key: 'index', label: '#', num: true }, { key: 'jd_excerpt', label: 'Job description excerpt' }, { key: 'score', label: 'Coverage', num: true }]}
        rows={data}
      />}
    >
      <ColumnChart
        data={data}
        tooltip={(d) => (
          <>
            <strong>JD part {d.index} · coverage {d.value}</strong>
            <span className="tt-quote">“{d.jd_excerpt}”</span>
            <small>Closest resume text:</small>
            <span className="tt-quote">“{d.resume_excerpt}”</span>
          </>
        )}
      />
    </ChartCard>
  )
}

/* ------------------------------------------------------------------ insight lists */
function InsightList({ title, icon, items, tone, empty }) {
  return (
    <section className={`card insight insight-${tone} span-4`}>
      <div className="card-head"><h2>{icon}{title}</h2><span className="count">{items.length}</span></div>
      {items.length ? (
        <ul className="insight-list">
          {items.map((t, i) => <li key={i} style={{ animationDelay: `${i * 60}ms` }}>{t}</li>)}
        </ul>
      ) : <p className="muted">{empty}</p>}
    </section>
  )
}

function Suggestions({ items }) {
  const order = { high: 0, medium: 1, low: 2 }
  const sorted = [...items].sort((a, b) => order[a.priority] - order[b.priority])
  return (
    <section className="card insight insight-tip span-4">
      <div className="card-head"><h2><Lightbulb size={16} />Suggestions</h2><span className="count">{items.length}</span></div>
      {sorted.length ? (
        <ul className="suggest-list">
          {sorted.map((s, i) => (
            <li key={i} style={{ animationDelay: `${i * 60}ms` }}>
              <span className={`prio prio-${s.priority}`}>{s.priority}</span>
              <span>{s.text}</span>
            </li>
          ))}
        </ul>
      ) : <p className="muted">No suggestions available.</p>}
    </section>
  )
}

/* ------------------------------------------------------------------ rewrites */
function Rewrites({ items }) {
  if (!items?.length) return null
  return (
    <section className="card span-7">
      <div className="card-head"><div><h2><Wand2 size={16} /> Bullet rewrites</h2><p className="card-sub">AI-improved versions of lines from your resume. Adjust numbers to match reality.</p></div></div>
      <div className="rewrites">
        {items.map((rw, i) => (
          <div key={i} className="rewrite">
            <div className="rw-before"><span className="rw-tag">Before</span><p>{rw.before}</p></div>
            <ArrowRight className="rw-arrow" size={18} />
            <div className="rw-after">
              <span className="rw-tag">After</span>
              <p>{rw.after}</p>
              <button className="link-btn" onClick={() => navigator.clipboard?.writeText(rw.after)}>Copy</button>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ formatting checklist */
function Checklist({ formatting, wide }) {
  const s = formatting.stats
  const icon = { pass: <CircleCheck size={18} />, warn: <CircleAlert size={18} />, fail: <CircleX size={18} /> }
  const label = { pass: 'Pass', warn: 'Improve', fail: 'Fix' }
  return (
    <section className={`card ${wide ? 'span-12' : 'span-5'}`}>
      <div className="card-head">
        <div><h2><ListChecks size={16} /> ATS formatting audit</h2><p className="card-sub">Rule-based checks that ATS parsers care about</p></div>
        <LevelBadge score={formatting.score}>{formatting.score}/100</LevelBadge>
      </div>
      <div className="mini-stats">
        <div><strong>{s.word_count}</strong><span>words</span></div>
        <div><strong>~{s.estimated_pages}</strong><span>page{s.estimated_pages > 1 ? 's' : ''}</span></div>
        <div><strong>{s.bullet_points}</strong><span>bullets</span></div>
        <div><strong>{s.quantified_bullets}</strong><span>with metrics</span></div>
      </div>
      <ul className="checklist">
        {formatting.checks.map((c) => (
          <li key={c.id} className={`check check-${c.status}`}>
            <span className="check-icon">{icon[c.status]}</span>
            <div>
              <div className="check-head"><strong>{c.label}</strong><span className="check-status">{label[c.status]}</span></div>
              <p>{c.detail}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

/* ------------------------------------------------------------------ page */
export default function Dashboard({ result: r, resumeName, onNewScan }) {
  const fileBase = useMemo(() => (resumeName || 'resume').replace(/\.[^.]+$/, ''), [resumeName])
  const lvl = scoreLevel(r.overall_score)

  return (
    <div className="dashboard">
      <div className="toolbar no-print">
        <button className="btn btn-ghost" onClick={onNewScan}><RotateCcw size={16} /> New scan</button>
        <div className="toolbar-meta muted small">
          <Gauge size={14} /> {resumeName} · {lvl.label} match · analyzed in {r.elapsed_seconds}s{r.cached ? ' (cached)' : ''} · {r.provider ? `${r.provider} ` : ''}{r.model}
        </div>
        <div className="toolbar-right">
          <button className="btn btn-ghost" onClick={() => downloadJson(r, `ats-report-${fileBase}.json`)}><Download size={16} /> JSON</button>
          <button className="btn btn-ghost" onClick={() => window.print()}><Printer size={16} /> Print / PDF</button>
        </div>
      </div>

      <Hero r={r} />
      <StatTiles r={r} />

      <div className="grid">
        <FitChart r={r} />
        <KeywordOverview r={r} />
        <KeywordExplorer r={r} />
        <CoverageChart r={r} />
        <InsightList title="Strengths" icon={<TrendingUp size={16} />} items={r.strengths} tone="good" empty="No strengths reported." />
        <InsightList title="Gaps" icon={<TriangleAlert size={16} />} items={r.gaps} tone="warn" empty="No gaps reported." />
        <Suggestions items={r.suggestions} />
        <Rewrites items={r.bullet_rewrites} />
        <Checklist formatting={r.formatting} wide={!r.bullet_rewrites?.length} />
      </div>
    </div>
  )
}
