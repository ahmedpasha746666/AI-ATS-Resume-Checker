import { useEffect, useRef, useState } from 'react'

/** Score -> status level used for meters, gauge and labels. */
export function scoreLevel(score) {
  if (score == null) return { key: 'none', label: 'N/A' }
  if (score >= 80) return { key: 'good', label: 'Excellent' }
  if (score >= 65) return { key: 'good', label: 'Good' }
  if (score >= 50) return { key: 'warning', label: 'Fair' }
  return { key: 'critical', label: 'Needs work' }
}

export const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Animate a number from 0 to `target`. */
export function useCountUp(target, duration = 1200) {
  const [value, setValue] = useState(reducedMotion() ? target : 0)
  const raf = useRef()
  useEffect(() => {
    if (target == null) return
    if (reducedMotion()) { setValue(target); return }
    const start = performance.now()
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - t, 3)
      setValue(Math.round(target * eased))
      if (t < 1) raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
  }, [target, duration])
  return value
}

export const CATEGORY_LABELS = {
  hard_skill: 'Hard skills',
  tool: 'Tools',
  soft_skill: 'Soft skills',
  certification: 'Certifications',
  domain: 'Domain',
}

export const DIMENSION_LABELS = {
  skills: 'Skills match',
  experience: 'Experience',
  role_alignment: 'Role alignment',
  education: 'Education',
}

export const COMPONENT_INFO = {
  keywords: { label: 'Keyword match', hint: 'JD keywords found in your resume, weighted by importance' },
  semantic: { label: 'Semantic match', hint: 'Meaning-level similarity from AI embeddings' },
  ai_fit: { label: 'AI recruiter fit', hint: 'LLM rating of skills, experience, role and education' },
  formatting: { label: 'ATS formatting', hint: 'Structure, contact info, metrics and readability' },
}

// ---- Recent scans (kept in the browser only) ----
const HISTORY_KEY = 'ats.history'
const HISTORY_MAX = 6

export function loadHistory() {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY)) || [] } catch { return [] }
}

export function saveToHistory(result, resumeName) {
  const entry = {
    id: Date.now().toString(36),
    date: new Date().toISOString(),
    resumeName,
    jobTitle: result.job_title || 'Untitled role',
    score: result.overall_score,
    result,
  }
  const list = [entry, ...loadHistory()].slice(0, HISTORY_MAX)
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(list)) } catch { /* storage full */ }
  return list
}

export function removeFromHistory(id) {
  const list = loadHistory().filter((e) => e.id !== id)
  localStorage.setItem(HISTORY_KEY, JSON.stringify(list))
  return list
}

export function downloadJson(data, filename) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = Object.assign(document.createElement('a'), { href: url, download: filename })
  a.click()
  URL.revokeObjectURL(url)
}
