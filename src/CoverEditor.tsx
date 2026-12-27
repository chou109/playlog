import { useEffect, useRef, useState } from 'react'
import { importCover, searchCovers } from './api'
import type { CoverOrientation, CoverSearchResult } from './api'
import { platformHint } from '../shared/coverPlatform'
import { FilePreview } from './RecordDialog'

export type CoverDraft = { portraitCover: string | File; landscapeCover: string | File; shareCover: boolean }
type Props = {
  language: 'zh' | 'en'
  draft: CoverDraft & { title: string; category: string; source: string }
  onChange: (covers: CoverDraft) => void
  onImporting: (pending: boolean) => void
}

const copy = {
  zh: {
    portrait: '竖版封面', landscape: '横版封面', upload: '本地上传', remove: '移除', search: '联网搜索',
    url: '图片地址', use: '导入', importing: '正在导入…', shared: '共用',
    sharePortrait: '横版也使用这张竖版封面', shareLandscape: '竖版也使用这张横版封面',
    hint: '按名称搜索游戏或图片', searching: '正在搜索…', results: '搜索结果', close: '关闭搜索',
    note: '点击封面导入当前版式，保存记录后生效。', library: '库封面', store: '商店封面', header: '横幅',
    box: '盒装封面', poster: '海报', artwork: '背景图', platform: '搜索平台', auto: '自动匹配',
    reconstructed: '修复版盒绘', titleScreen: '标题画面', related: '相关候选，请核对游戏名和平台后选图。',
    empty: '没有找到这个版式的封面，试试系列名、副标题或其他平台。',
    emptyImage: '未找到图片，试试其他关键词。',
    previewOnly: '原图暂时无法下载，已导入同一张图的预览版，分辨率可能较低。',
    searchError: '封面服务连接失败，请检查网络或代理后重试。', importError: '图片导入失败，请检查图片地址或网络后重试。',
  },
  en: {
    portrait: 'Portrait cover', landscape: 'Landscape cover', upload: 'Upload', remove: 'Remove', search: 'Search online',
    url: 'Image URL', use: 'Import', importing: 'Importing…', shared: 'Shared',
    sharePortrait: 'Use the portrait cover in landscape view too', shareLandscape: 'Use the landscape cover in portrait view too',
    hint: 'Search for a game or image by name', searching: 'Searching…', results: 'Search results', close: 'Close search',
    note: 'Select a cover for this layout. Save the record to apply it.', library: 'Library', store: 'Store', header: 'Banner',
    box: 'Box art', poster: 'Poster', artwork: 'Background', platform: 'Search platform', auto: 'Auto',
    reconstructed: 'Reconstructed box', titleScreen: 'Title screen', related: 'Related results. Check the title and platform before choosing.',
    empty: 'No covers for this layout. Try a series name, subtitle or another platform.',
    emptyImage: 'No images found. Try different keywords.',
    previewOnly: 'The original was unavailable. The preview was imported instead and may have a lower resolution.',
    searchError: 'Could not reach the cover service. Check your connection or proxy and try again.',
    importError: 'Could not import the image. Check the URL or your connection and try again.',
  },
}
const modes = ['portrait', 'landscape'] as const
const scrollWithinDialog = { block: 'nearest', container: 'nearest' } as const
const fields = { portrait: 'portraitCover', landscape: 'landscapeCover' } as const
const platforms = { switch: 'Switch / Switch 2', playstation: 'PlayStation', xbox: 'Xbox', steam: 'Steam', launchbox: 'LaunchBox' }
const regions: Record<string, string> = {
  'North America': '北美', Europe: '欧洲', Japan: '日本', Germany: '德国', China: '中国', Australia: '澳大利亚',
  Canada: '加拿大', World: '全球', 'The Netherlands': '荷兰', Korea: '韩国', Brazil: '巴西', France: '法国',
}

export function CoverEditor({ language, draft, onChange, onImporting }: Props) {
  const t = copy[language]
  const { portraitCover, landscapeCover, shareCover } = draft
  const [urls, setUrls] = useState({ portrait: '', landscape: '' })
  const [mode, setMode] = useState<CoverOrientation | null>(null)
  const [query, setQuery] = useState('')
  const [platform, setPlatform] = useState('auto')
  const hint = platformHint(draft.source)
  const [results, setResults] = useState<CoverSearchResult[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [importing, setImporting] = useState<CoverOrientation | null>(null)
  const [previewOnly, setPreviewOnly] = useState(false)
  const [error, setError] = useState('')
  const request = useRef<AbortController | null>(null)
  const panel = useRef<HTMLDivElement>(null)
  const slots = useRef<HTMLDivElement>(null)

  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => {
    if (mode) panel.current?.scrollIntoView(scrollWithinDialog)
  }, [mode, results, error])

  const resetSearch = () => {
    request.current?.abort()
    setSearching(false)
    setResults(null)
    setError('')
  }
  const changeCover = (target: CoverOrientation, image: string | File) => {
    setPreviewOnly(false)
    const next = { portraitCover, landscapeCover, [fields[target]]: image }
    onChange({ ...next, shareCover: shareCover && Boolean(next.portraitCover) !== Boolean(next.landscapeCover) })
    resetSearch()
    setMode(null)
    setUrls((current) => ({ ...current, [target]: '' }))
    if (mode) slots.current?.scrollIntoView(scrollWithinDialog)
  }
  const search = async (target: CoverOrientation, term: string, selected = platform) => {
    resetSearch()
    setMode(target)
    setQuery(term)
    if (!term.trim()) return
    const controller = new AbortController()
    request.current = controller
    setSearching(true)
    try {
      const provider = selected === 'auto' && hint ? hint : selected
      const covers = await searchCovers(term.trim(), draft.category, target, provider, controller.signal, draft.title.trim())
      if (!controller.signal.aborted) setResults(covers)
    } catch {
      if (!controller.signal.aborted) setError(t.searchError)
    } finally {
      if (!controller.signal.aborted) setSearching(false)
    }
  }
  const download = async (target: CoverOrientation, url: string, thumbnail?: string) => {
    if (!url.trim() || importing) return
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setSearching(false)
    setError('')
    setImporting(target)
    onImporting(true)
    try {
      const imported = await importCover(url.trim(), controller.signal, thumbnail)
      if (!controller.signal.aborted) {
        changeCover(target, imported.path)
        setPreviewOnly(imported.preview)
      }
    } catch {
      if (!controller.signal.aborted) setError(t.importError)
    } finally {
      setImporting(null)
      onImporting(false)
    }
  }

  return <div className="cover-editor" data-product={draft.category !== 'game' || undefined}>
    <div className="cover-slots" ref={slots}>
      {modes.map((target) => {
        const own = draft[fields[target]]
        const preview = own || (shareCover && (portraitCover || landscapeCover))
        return <section className="cover-slot" key={target} data-orientation={target} aria-label={t[target]}>
          <div className="cover-slot-title">
            <strong>{t[target]}</strong>
            {!own && preview && <small>{t.shared}</small>}
            {own && <button type="button" disabled={!!importing} onClick={() => changeCover(target, '')}>{t.remove}</button>}
          </div>
          <div className="cover-preview">
            {preview instanceof File ? <FilePreview file={preview} /> : preview ? <img src={preview} alt={t[target]} /> : <span>{target === 'portrait' ? '2:3' : '16:9'}</span>}
          </div>
          <div className="cover-actions">
            <div className="cover-buttons">
              <label className="upload-button">{t.upload}<input type="file" accept="image/*" aria-label={`${t.upload} · ${t[target]}`} disabled={!!importing} onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) changeCover(target, file)
                event.target.value = ''
              }} /></label>
              <button type="button" className="upload-button" aria-label={`${t.search} · ${t[target]}`} disabled={!!importing}
                onClick={() => void search(target, draft.title)}>{t.search}</button>
            </div>
            <div className="cover-url-row">
              <input aria-label={`${t[target]} · ${t.url}`} value={urls[target]} placeholder={t.url} onChange={({ target: input }) => setUrls({ ...urls, [target]: input.value })} />
              <button type="button" className="secondary-button" disabled={!!importing || !urls[target].trim()} onClick={() => void download(target, urls[target])}>{t.use}</button>
            </div>
          </div>
        </section>
      })}
    </div>
    {Boolean(portraitCover) !== Boolean(landscapeCover) && <label className="played-check cover-sharing">
      <input type="checkbox" checked={shareCover} onChange={(event) => onChange({ portraitCover, landscapeCover, shareCover: event.target.checked })} />
      {portraitCover ? t.sharePortrait : t.shareLandscape}
    </label>}
    {mode && <div ref={panel} className="cover-search-panel">
      <div className="cover-tabs" role="group" aria-label={t.results}>
        {modes.map((target) => <button type="button" key={target} aria-pressed={mode === target} disabled={!!importing}
          onClick={() => { if (mode !== target) void search(target, query) }}>{t[target]}</button>)}
        <button type="button" aria-label={t.close} disabled={!!importing} onClick={() => { resetSearch(); setMode(null) }}>×</button>
      </div>
      <div className="cover-search-head">
        {draft.category === 'game' && <select aria-label={t.platform} value={platform} disabled={!!importing}
          onChange={({ target }) => { setPlatform(target.value); void search(mode, query, target.value) }}>
          <option value="auto">{hint ? `${t.auto} · ${platforms[hint]}` : t.auto}</option>
          {Object.entries(platforms).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select>}
        <input value={query} placeholder={t.hint} aria-label={t.hint} disabled={!!importing} onChange={(event) => { resetSearch(); setQuery(event.target.value) }}
          onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); void search(mode, query) } }} />
        <button type="button" className="primary-button" disabled={searching || !!importing || !query.trim()} onClick={() => void search(mode, query)}>{searching ? t.searching : t.search}</button>
      </div>
      {results?.length ? <>
        <p className="cover-search-note" role="status">{results.some((item) => item.manualOnly) ? t.related : t.note}</p>
        <div className="cover-result-grid" data-orientation={mode} role="group" aria-label={t[mode]}>
          {results.map((result) => <button type="button" className="cover-result" key={result.id} disabled={!!importing} onClick={() => void download(mode, result.url, result.thumbnail)}>
            <img src={result.thumbnail || result.url} alt="" onError={({ currentTarget }) => {
              if (currentTarget.getAttribute('src') !== result.url) currentTarget.src = result.url
              else if (draft.category !== 'game') setResults((current) => current?.filter((item) => item !== result) ?? null)
            }} />
            <span title={result.title}>{result.title}</span>
            <small>{[result.provider, result.variant && t[result.variant], result.region && (language === 'zh' ? regions[result.region] || result.region : result.region)].filter(Boolean).join(' · ')}</small>
          </button>)}
        </div>
      </> : results && !error && <p className="muted-text" role="status">{draft.category === 'game' ? t.empty : t.emptyImage}</p>}
    </div>}
    {importing && <p className="cover-search-note" role="status">{t.importing}</p>}
    {previewOnly && <p className="cover-search-note" role="status">{t.previewOnly}</p>}
    {error && <p className="cover-search-error" role="alert">{error}</p>}
  </div>
}
