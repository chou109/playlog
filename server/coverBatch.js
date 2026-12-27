import { unlink } from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { platformHint } from '../shared/coverPlatform.ts'

const layouts = ['landscape', 'portrait']

// One serial queue per open library. The database remains the source of truth after a restart.
export function installCoverBatch(router, database, uploadDir, { search, download }) {
  const missing = database.prepare(`SELECT id, title, category, source, portrait_cover, landscape_cover, share_cover
    FROM items WHERE landscape_cover = '' OR portrait_cover = '' ORDER BY date DESC, created_at DESC`)
  const save = Object.fromEntries(layouts.map((layout) => [layout, database.prepare(`
    UPDATE items SET ${layout}_cover = @file, share_cover = 0, updated_at = @now
    WHERE id = @id AND ${layout}_cover = '' AND title = @title AND category = @category AND source = @source
      AND share_cover = @share_cover`)]))
  let job = null
  let controller

  const status = () => {
    const counts = { landscape: 0, portrait: 0, shared: { landscape: 0, portrait: 0 } }
    for (const row of missing.all()) {
      const group = row.share_cover ? counts.shared : counts
      for (const layout of layouts) if (!row[layout + '_cover']) group[layout]++
    }
    return { counts, job }
  }
  const running = () => job?.state === 'running' || job?.state === 'stopping'
  const cancel = () => {
    if (running()) {
      job.state = 'stopping'
      controller.abort()
    }
  }

  async function run(queue, signal) {
    for (const { row, layout } of queue) {
      if (signal.aborted) break
      const { title, source, category } = row
      job.current = { title, layout }
      let file
      let preview = false
      let reason = 'search'
      try {
        const platform = category === 'game' ? platformHint(source) || 'auto' : 'auto'
        const [first] = await search(title, category, layout, platform)
        if (signal.aborted) break
        if (!first || first.manualOnly) {
          job.issues.push({ title, layout, reason: first ? 'manual' : 'empty' })
        } else {
          reason = 'download'
          try {
            file = await download(uploadDir, first.url, signal)
          } catch (error) {
            if (signal.aborted || !first.thumbnail || first.thumbnail === first.url) throw error
            file = await download(uploadDir, first.thumbnail, signal)
            preview = true
          }
          if (signal.aborted) break
          // Never replace a manual upload or attach a stale match to a renamed record.
          if (save[layout].run({ ...row, file, now: new Date().toISOString() }).changes) {
            job.saved++
            if (preview) job.previews++
            file = undefined
          } else job.skipped++
        }
      } catch {
        if (signal.aborted) break
        job.issues.push({ title, layout, reason })
      } finally {
        if (file) await unlink(path.join(uploadDir, file)).catch(() => {})
      }
      job.done++
      if (job.done < job.total) await pause(350, null, { signal }).catch(() => {})
    }
    job.state = signal.aborted ? 'cancelled' : 'completed'
    job.current = null
  }

  router.get('/api/cover-batch', (_req, res) => res.json(status()))
  router.post('/api/cover-batch', (req, res) => {
    const { orientation, includeShared = false } = req.body || {}
    if (![...layouts, 'both'].includes(orientation) || typeof includeShared !== 'boolean') {
      return res.status(400).json({ message: 'Invalid cover options' })
    }
    if (running()) return res.status(409).json(status())
    const queue = []
    for (const row of missing.all()) {
      if (!includeShared && row.share_cover) continue
      for (const layout of layouts) {
        if ((orientation === layout || orientation === 'both') && !row[layout + '_cover']) queue.push({ row, layout })
      }
    }
    controller = new AbortController()
    job = { state: 'running', orientation, includeShared, total: queue.length, done: 0, saved: 0, previews: 0, skipped: 0, issues: [] }
    void run(queue, controller.signal)
    res.status(202).json(status())
  })
  router.delete('/api/cover-batch', (_req, res) => {
    cancel()
    res.json(status())
  })
  return { running, cancel }
}
