// Small client for the FastAPI backend.

export async function getHealth() {
  const res = await fetch('/api/health')
  if (!res.ok) throw new Error(`Health check failed (${res.status})`)
  return res.json()
}

async function errorMessage(res) {
  try {
    const body = await res.json()
    return typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail)
  } catch {
    return `Request failed (${res.status})`
  }
}

/**
 * Upload the resume + JD and stream progress.
 * onProgress({stage, message, percent}) is called for every progress event.
 * Resolves with the final result object.
 */
export async function analyzeStream({ resumeFile, jdText, jdFile }, onProgress, signal) {
  const form = new FormData()
  form.append('resume', resumeFile)
  if (jdText?.trim()) form.append('jd_text', jdText.trim())
  else if (jdFile) form.append('jd_file', jdFile)

  let res
  try {
    res = await fetch('/api/analyze/stream', { method: 'POST', body: form, signal })
  } catch (err) {
    if (err.name === 'AbortError') throw err
    throw new Error('Cannot reach the backend. Is the API server running on port 8001?')
  }
  if (!res.ok) throw new Error(await errorMessage(res))

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let result = null

  const handle = (line) => {
    if (!line.trim()) return
    const event = JSON.parse(line)
    if (event.type === 'progress') onProgress?.(event)
    else if (event.type === 'result') result = event.data
    else if (event.type === 'error') throw new Error(event.message)
  }

  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop()
    lines.forEach(handle)
  }
  handle(buffer)
  if (!result) throw new Error('The analysis ended without a result. Please try again.')
  return result
}
