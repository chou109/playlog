import { useEffect, useEffectEvent, useState } from 'react'
import { requestJson } from './api'
import type { CoverOrientation } from './api'
import { RecordDialog } from './RecordDialog'
import './coverBatch.css'

type Choice = CoverOrientation | 'both'
type Match = { title: string; layout: CoverOrientation }
type Count = Record<CoverOrientation, number>
type Batch = {
  counts: Count & { shared: Count }
  job: null | {
    orientation: Choice; includeShared: boolean
    state: 'running' | 'stopping' | 'cancelled' | 'completed'
    done: number; saved: number; total: number; skipped: number; previews: number
    current: Match | null
    issues: (Match & { reason: 'empty' | 'manual' | 'search' | 'download' })[]
  }
}
type Props = { language: 'zh' | 'en'; orientation: CoverOrientation; reload: (preserve: boolean) => Promise<void> }
const endpoint = '/api/cover-batch'
const labels = {
  zh: {
    title: '补全封面', headline: '批量补全封面', close: '关闭', landscape: '横版', portrait: '竖版', both: '横竖都补',
    hint: '搜索全部记录，空位使用首张匹配图。仅有相近游戏时留给你手选，已有图片保持不变。',
    shared: '共用封面的空位也单独补图', start: '一键补全', none: '当前选项的封面已齐全', retry: '重试', missing: '待补',
    running: '正在补全', stopping: '正在停止', completed: '补全完成', cancelled: '已停止',
    background: '后台继续', cancel: '停止任务', saved: '已保存', skipped: '跳过', failed: '未补全', previews: '含预览图',
    empty: '无结果', manual: '请手动选图', search: '搜索失败', download: '下载失败', issues: '查看未补全明细',
    error: '无法同步任务，检查网络后重试。', progress: '任务进度', loading: '正在检查封面…',
  },
  en: {
    title: 'Fill covers', headline: 'Fill missing covers', close: 'Close', landscape: 'Landscape', portrait: 'Portrait', both: 'Both',
    hint: 'Search your whole library and fill empty slots with the first match. Related titles need your choice. Existing images are kept.',
    shared: 'Also fill slots that share the other cover', start: 'Fill covers', none: 'No missing covers for this selection', retry: 'Retry', missing: 'Missing',
    running: 'Filling covers', stopping: 'Stopping', completed: 'Task completed', cancelled: 'Stopped',
    background: 'Run in background', cancel: 'Stop task', saved: 'Saved', skipped: 'Skipped', failed: 'Unfilled', previews: 'Previews used',
    empty: 'No results', manual: 'Select a cover manually', search: 'Search failed', download: 'Download failed', issues: 'View missing covers',
    error: 'Could not sync the task. Check your connection and try again.', progress: 'Task progress', loading: 'Checking covers…',
  },
}
const active = (job?: Batch['job']): job is NonNullable<Batch['job']> & { state: 'running' | 'stopping' } =>
  job?.state === 'running' || job?.state === 'stopping'

export function CoverBatch({ language, orientation, reload }: Props) {
  const [open, setOpen] = useState(false)
  const [batch, setBatch] = useState<Batch | null>(null)
  const [choice, setChoice] = useState<Choice>(orientation)
  const [shared, setShared] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const t = labels[language]
  const job = batch?.job
  const running = active(job)
  const counts = batch?.counts
  const count = (layout: CoverOrientation) => counts ? counts[layout] + (shared ? counts.shared[layout] : 0) : 0
  const missing = { landscape: count('landscape'), portrait: count('portrait'), both: count('landscape') + count('portrait') }

  const sync = useEffectEvent((next: Batch) => {
    if (active(next.job)) {
      setChoice(next.job.orientation)
      setShared(next.job.includeShared)
    }
    if (running && (!active(next.job) || Math.floor(job.saved / 4) !== Math.floor(next.job.saved / 4))) void reload(true)
    setBatch(next)
    setFailed(false)
  })

  // Recover an active server task on reload. Closing the panel only hides it.
  useEffect(() => {
    if (busy || window.self !== window.top) return
    const controller = new AbortController()
    let timer: number
    async function poll() {
      try {
        const result = await requestJson<Batch>(endpoint, { signal: controller.signal })
        if (controller.signal.aborted) return
        sync(result)
        if (active(result.job)) timer = window.setTimeout(poll, 1400)
      } catch {
        if (controller.signal.aborted) return
        setFailed(true)
        if (running || open) timer = window.setTimeout(poll, 4500)
      }
    }
    void poll()
    return () => { controller.abort(); clearTimeout(timer) }
  }, [open, busy, running])

  async function change(method: 'POST' | 'DELETE' | 'GET') {
    setBusy(true)
    try {
      const next = await requestJson<Batch>(endpoint, method === 'POST' ? {
        method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orientation: choice, includeShared: shared }),
      } : { method })
      setBatch(next)
      setFailed(false)
    } catch { setFailed(true) } finally { setBusy(false) }
  }

  return <>
    <button type="button" className="theme-trigger batch-trigger" title={t.headline} aria-label={t.headline} aria-haspopup="dialog"
      onClick={() => {
        if (!running) { setChoice(orientation); setShared(false) }
        setOpen(true)
      }}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
        <path d="M13 4H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-8M2 17l6-6 4 4 3-3 5 5" />
        <path d="m19 1 1.2 3.8L24 6l-3.8 1.2L19 11l-1.2-3.8L14 6l3.8-1.2Z" fill="currentColor" stroke="none" />
      </svg>
      {running ? <b>{Math.floor(job.done * 100 / job.total)}%</b> : <span>{t.title}</span>}
    </button>
    {open && <RecordDialog mode="detail" title={t.headline} closeLabel={t.close} onClose={() => setOpen(false)}>
      <div className="dialog-body batch-body">
        <p>{t.hint}</p>
        {counts ? <>
          <div className="batch-choices">
            {(['landscape', 'portrait', 'both'] as const).map((layout) =>
              <button key={layout} type="button" disabled={busy || running} aria-pressed={layout === choice} onClick={() => setChoice(layout)}>
                <span className="batch-icon" data-layout={layout} aria-hidden="true" />
                <strong>{t[layout]}</strong>
                <small>{t.missing} {missing[layout]}</small>
              </button>)}
          </div>
          {!!(counts.shared.landscape + counts.shared.portrait) && <label>
            <input type="checkbox" checked={shared} disabled={busy || running} onChange={(event) => setShared(event.target.checked)} />
            {t.shared} ({counts.shared.landscape + counts.shared.portrait})
          </label>}
          {!running && !missing[choice] && <p>{t.none}</p>}
        </> : !failed && <p>{t.loading}</p>}
        {job && <section className="batch-status">
          <div><strong role="status">{t[job.state]}</strong><b>{job.done} / {job.total}</b></div>
          <progress aria-label={t.progress} value={job.done} max={job.total || 1} />
          {job.current && <p>{t[job.current.layout]} · {job.current.title}</p>}
          <p>{t.saved} {job.saved}　{t.skipped} {job.skipped}　{t.failed} {job.issues.length}
            {job.previews > 0 && `　${t.previews} ${job.previews}`}</p>
          {!!job.issues.length && <details>
            <summary>{t.issues} ({job.issues.length})</summary>
            {job.issues.map((issue, index) => <div key={index}><span>{issue.title}</span><small>{t[issue.layout]} · {t[issue.reason]}</small></div>)}
          </details>}
        </section>}
        {failed && <p role="alert">{t.error}</p>}
      </div>
      <div className="modal-actions batch-actions">
        <button type="button" className="secondary-button" onClick={() => setOpen(false)}>{running ? t.background : t.close}</button>
        {failed ? <button className="primary-button" disabled={busy} onClick={() => void change('GET')}>{t.retry}</button>
          : running ? <button className="danger-button" disabled={busy || job.state === 'stopping'} onClick={() => void change('DELETE')}>{t.cancel}</button>
            : <button className="primary-button" disabled={busy || !missing[choice]} onClick={() => void change('POST')}>{t.start} · {missing[choice]}</button>}
      </div>
    </RecordDialog>}
  </>
}
