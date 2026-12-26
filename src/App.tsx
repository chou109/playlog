import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ChangeEvent, CSSProperties, FormEvent, MouseEvent, PointerEvent } from 'react'
import type { Category, TimelineItem } from './data/seed'
import { addCategory, getSummary, importCover, listCategories, listItems, removeItem, saveItem, searchCovers } from './api'
import type { CategoryOption, CoverOrientation, CoverSearchResult, Summary } from './api'
import './App.css'
import { ThemeShop } from './ThemeShop'
import { FilePreview, RecordDialog } from './RecordDialog'

type Language = 'zh' | 'en'
type PlayedFilter = 'all' | 'played' | 'unplayed'
type Draft = { id?: string; date: string; title: string; category: Category; price: number; played: boolean; source: string; description: string; cover: string; coverPath?: string; gallery: string[]; coverFile?: File | null; galleryFiles: File[] }
type CoverSearchState = { query: string; results: CoverSearchResult[]; loading: boolean; error: string }

const currentYear = new Date().getFullYear()
const copy = {
  zh: { eyebrow: 'PERSONAL LIBRARY / 个人档案', title: '游迹册', subtitle: '从第一款游戏开始，记下每一笔花费。', timeline: '时间轴', records: '条记录', total: '累计支出', games: '游戏记录', unplayed: '尚未游玩', add: '添加记录', search: '搜索名称、备注或来源', allCategories: '全部分类', allStatus: '全部状态', played: '玩过', unplayedStatus: '没玩过', monthTotal: '本月合计', empty: '没有找到匹配的记录', emptyHint: '换一个关键词，或者添加一条新的收藏记录。', detail: '记录详情', edit: '编辑', delete: '删除', close: '关闭', save: '保存记录', cancel: '取消', createTitle: '添加一条记录', editTitle: '编辑记录', name: '名称', date: '日期', category: '分类', price: '价格', source: '来源 / 标签', intro: '简介', cover: '封面', gallery: '相册图片', uploadCover: '上传封面', uploadGallery: '添加图片', noIntro: '还没有简介，点击编辑补充这段记录。', noGallery: '暂时没有相册图片', playedLabel: '我玩过了', local: '数据已连接', localHint: '记录保存在 SQLite 数据库中', dataNote: '金额根据明细实时计算', loading: '正在读取档案…', error: '接口暂时无法连接，请先启动 API 服务' },
  en: { eyebrow: 'PERSONAL LIBRARY', title: 'Playlog', subtitle: 'Your collection and spending, in one timeline.', timeline: 'Timeline', records: 'records', total: 'Total spent', games: 'Games', unplayed: 'Backlog', add: 'Add record', search: 'Search title, note or source', allCategories: 'All categories', allStatus: 'All status', played: 'Played', unplayedStatus: 'Unplayed', monthTotal: 'Month total', empty: 'No matching records', emptyHint: 'Try another keyword or add a new entry to your library.', detail: 'Record details', edit: 'Edit', delete: 'Delete', close: 'Close', save: 'Save record', cancel: 'Cancel', createTitle: 'Add a record', editTitle: 'Edit record', name: 'Title', date: 'Date', category: 'Category', price: 'Price', source: 'Source / tag', intro: 'Description', cover: 'Cover', gallery: 'Gallery images', uploadCover: 'Upload cover', uploadGallery: 'Add images', noIntro: 'No description yet. Add one when you edit this record.', noGallery: 'No gallery images yet', playedLabel: 'I have played it', local: 'API connected', localHint: 'Records are stored in SQLite', dataNote: 'Totals are calculated from item prices', loading: 'Loading library…', error: 'The API is unavailable. Start the server first.' },
} as const

const extraCopy = {
  zh: { searchCover: '联网搜索封面', coverUrl: '图片地址', importUrl: '使用地址', coverSearchHint: '按名称搜索游戏或图片', searchResults: '搜索结果', noCoverResults: '没有找到合适的封面', coverSearchError: '封面搜索暂时不可用', searching: '正在搜索…', importing: '正在保存图片…', portrait: '竖版', landscape: '横版', displayMode: '显示方式', addType: '添加自定义类型', newType: '新类型名称', createType: '保存类型', cancelType: '取消', provider: '来源', categoryGroup: '类型', customCategory: '自定义类型', coverSearchNote: '联网结果会保存到 server/uploads', manualUrl: '粘贴图片地址后导入' },
  en: { searchCover: 'Search cover online', coverUrl: 'Image URL', importUrl: 'Use URL', coverSearchHint: 'Search for a game or image by name', searchResults: 'Search results', noCoverResults: 'No suitable covers found', coverSearchError: 'Cover search is temporarily unavailable', searching: 'Searching…', importing: 'Saving image…', portrait: 'Portrait', landscape: 'Landscape', displayMode: 'Display', addType: 'Add custom type', newType: 'New type name', createType: 'Save type', cancelType: 'Cancel', provider: 'Source', categoryGroup: 'Types', customCategory: 'Custom types', coverSearchNote: 'Online results are saved to server/uploads', manualUrl: 'Paste an image URL to import' },
} as const

const builtinCategoryNames: Record<string, { zh: string; en: string }> = {
  game: { zh: '游戏', en: 'Games' },
  console: { zh: '游戏机', en: 'Consoles' },
  peripheral: { zh: '外设', en: 'Peripherals' },
  subscription: { zh: '订阅', en: 'Subscriptions' },
}

const defaultCategoryOptions: CategoryOption[] = [
  { id: 'game', name: '游戏', builtin: true },
  { id: 'console', name: '游戏机', builtin: true },
  { id: 'peripheral', name: '外设', builtin: true },
  { id: 'subscription', name: '订阅', builtin: true },
]

const getCategoryLabel = (category: string, options: CategoryOption[], language: Language) => {
  const builtin = builtinCategoryNames[category]
  if (builtin) return builtin[language]
  return options.find((entry) => entry.id === category)?.name || category
}

const formatPrice = (value: number, language: Language) => `¥${new Intl.NumberFormat(language === 'zh' ? 'zh-CN' : 'en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(value)}`
const formatRecordPrice = (item: TimelineItem, language: Language) => item.source?.includes('喜加一') ? `${language === 'zh' ? '喜加一' : 'Freebie'} · ${formatPrice(item.price, language)}` : formatPrice(item.price, language)
const formatMonth = (date: string, language: Language) => new Intl.DateTimeFormat(language === 'zh' ? 'zh-CN' : 'en-US', { year: 'numeric', month: 'long' }).format(new Date(`${date.slice(0, 7)}-01T00:00:00`))

type Month = { key: string; label: string; items: TimelineItem[]; price: string }

function showMonth(id: string) {
  const heading = document.getElementById(id)
  heading?.focus({ preventScroll: true })
  heading?.scrollIntoView({ block: 'start' })
}

function keepReadingMonth() {
  const active = document.querySelector('.month-nav [aria-current]')?.getAttribute('aria-controls')
  if (!active || document.querySelector('.timeline-section')!.getBoundingClientRect().top >= 0) return
  requestAnimationFrame(() => showMonth(active))
}

function MonthNav({ months, language }: { months: Month[]; language: Language }) {
  const [active, setActive] = useState(months[0].key)
  const [touchIndex, setTouchIndex] = useState<number | null>(null)

  useEffect(() => {
    const headings = months.map(({ key }) => document.getElementById(`month-${key}`)!)
    const sync = () => {
      const top = parseFloat(getComputedStyle(headings[0]).scrollMarginTop) + 1
      let index = headings.findLastIndex((heading) => heading.getBoundingClientRect().top <= top)
      // Several compact rows can share the same final scroll position.
      if (window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1) {
        const focused = headings.findIndex((heading) => heading === document.activeElement && heading.getBoundingClientRect().top >= top - 2)
        index = focused >= 0 ? focused : headings.length - 1
      }
      setActive(months[Math.max(index, 0)].key)
    }
    const observer = new ResizeObserver(sync)
    observer.observe(document.getElementById('timeline-months')!)
    window.addEventListener('scroll', sync, { passive: true })
    window.addEventListener('resize', sync)
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', sync)
      window.removeEventListener('resize', sync)
    }
  }, [months])

  const jump = (key: string) => {
    showMonth(`month-${key}`)
    setActive(key)
  }

  const previewTouch = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType !== 'touch') return
    if (event.type === 'pointerdown') event.currentTarget.setPointerCapture(event.pointerId)
    const { top, height } = event.currentTarget.getBoundingClientRect()
    const index = Math.floor((event.clientY - top) / height * months.length)
    setTouchIndex(Math.min(months.length - 1, Math.max(0, index)))
  }

  return <nav className="month-nav" aria-label={language === 'zh' ? '快速定位' : 'Jump to month'}
    onPointerDown={previewTouch} onPointerMove={previewTouch} onPointerCancel={() => setTouchIndex(null)}
    onPointerUp={() => {
      if (touchIndex !== null) jump(months[touchIndex].key)
      setTouchIndex(null)
    }}>
    {months.map(({ key, label, price, items }, index) => (
      <button type="button" key={key} aria-label={label} aria-controls={`month-${key}`}
        aria-current={key === active ? 'location' : undefined} onClick={() => jump(key)}
        data-year-start={key.slice(0, 4) !== months[index - 1]?.key.slice(0, 4) || undefined}
        data-preview={index === touchIndex || undefined}>
        <span className="month-preview" aria-hidden="true">
          <strong>{label}<b>{price}</b></strong>
          <span>{items.map((item) => item.title).join(language === 'zh' ? '、' : ' · ')}</span>
        </span>
      </button>
    ))}
  </nav>
}

const coverIcons: Record<string, string> = {
  game: 'M9 6h6c3-2 5 0 6 4l1 6c0 4-3 4-5 1l-2-2H9l-2 2c-2 3-5 3-5-1l1-6c1-4 3-6 6-4ZM6 11h4M8 9v4m7-1h.1m2.4-2h.1',
  console: 'M5 5h14q3 0 3 3v8q0 3-3 3H5q-3 0-3-3V8q0-3 3-3ZM7 5v14m10-14v14M4.5 10h.1m14.9 4h.1',
  peripheral: 'M3 16v-4a9 9 0 0 1 18 0v4M3 12h4v8H5q-2 0-2-2Zm18 0h-4v8h2q2 0 2-2ZM17 20q-1 2-5 2',
  subscription: 'M2 5h20v5a2 2 0 0 0 0 4v5H2v-5a2 2 0 0 0 0-4ZM10 9l5 3-5 3Z',
}

function Cover({ item, size = 'normal' }: { item: TimelineItem; size?: 'normal' | 'large' }) {
  const status = item.category === 'game' ? (item.played ? ' cover-played' : ' cover-unplayed') : ''
  return <div className={`cover cover-${size}${status}`} aria-hidden="true">
    {item.cover ? <img src={item.cover} alt="" /> : <>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d={coverIcons[item.category] ?? 'M12 2l10 6-10 6L2 8ZM2 12l10 6 10-6M2 16l10 6 10-6'} />
      </svg>
      {item.category === 'game' && item.title && <b>{item.title.replace(/[^\p{L}\d]/gu, '').slice(0, 2).toUpperCase()}</b>}
    </>}
  </div>
}

const draftFrom = (item?: TimelineItem): Draft => item ? { ...item, played: item.played ?? false, source: item.source || '', description: item.description || '', cover: item.cover || '', coverPath: item.cover || '', gallery: item.gallery || [], galleryFiles: [] } : { date: new Date().toISOString().slice(0, 10), title: '', category: 'game', price: 0, played: false, source: '', description: '', cover: '', gallery: [], galleryFiles: [] }

const showsPlayFilter = (category: Category) => category === 'all' || category === 'game'

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

function moveArtwork(event: PointerEvent<HTMLDivElement>) {
  if (event.pointerType !== 'mouse' || reduceMotion.matches) return
  const { currentTarget: scene, clientX, clientY } = event
  const { left, top, width, height } = scene.getBoundingClientRect()
  const reset = event.type === 'pointerleave'
  scene.style.setProperty('--look-x', reset ? '0' : ((clientX - left) / width * 2 - 1).toFixed(2))
  scene.style.setProperty('--look-y', reset ? '0' : ((clientY - top) / height * 2 - 1).toFixed(2))
}

function showClick(event: MouseEvent<HTMLDivElement>) {
  if (!event.detail || reduceMotion.matches || !(event.target as Element).closest('button, .overview, .played-check')) return
  const pulse = event.currentTarget.querySelector<HTMLElement>('.click-pulse')!
  pulse.style.left = event.clientX + 'px'
  pulse.style.top = event.clientY + 'px'
  pulse.animate([
    { scale: '.25', opacity: 1 },
    { scale: '.76', opacity: .95, offset: .32 },
    { scale: '1.15', opacity: 0 },
  ], { duration: 440, easing: 'ease-out' })
}

function App() {
  const [language, setLanguage] = useState<Language>(() => (localStorage.getItem('playlog-language') as Language) || 'zh')
  const [items, setItems] = useState<TimelineItem[]>([])
  const [summary, setSummary] = useState<Summary>({ total: 0, records: 0, games: 0, unplayed: 0 })
  const [categoryOptions, setCategoryOptions] = useState<CategoryOption[]>(defaultCategoryOptions)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<'all' | Category>('all')
  const [playedFilter, setPlayedFilter] = useState<PlayedFilter>('all')
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())
  const [coverOrientation, setCoverOrientation] = useState<CoverOrientation>(() => (localStorage.getItem('playlog-cover-orientation') as CoverOrientation) || 'portrait')
  const [selected, setSelected] = useState<TimelineItem | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [dialogError, setDialogError] = useState('')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [coverSearchOpen, setCoverSearchOpen] = useState(false)
  const [coverSearchState, setCoverSearchState] = useState<CoverSearchState>({ query: '', results: [], loading: false, error: '' })
  const [coverUrl, setCoverUrl] = useState('')
  const [coverImporting, setCoverImporting] = useState(false)
  const [addingCategory, setAddingCategory] = useState(false)
  const [newCategoryName, setNewCategoryName] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const t = { ...copy[language], ...extraCopy[language] }
  const backlog = summary.games ? Math.round(summary.unplayed / summary.games * 100) : 0

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [nextItems, nextSummary, nextCategories] = await Promise.all([listItems({ search, category, played: playedFilter }), getSummary(), listCategories()])
      setItems(nextItems)
      setSummary(nextSummary)
      setCategoryOptions(nextCategories)
      setError(false)
    } catch { setError(true) } finally { setLoading(false) }
  }, [search, category, playedFilter])

  useEffect(() => { localStorage.setItem('playlog-language', language) }, [language])
  useEffect(() => { localStorage.setItem('playlog-cover-orientation', coverOrientation) }, [coverOrientation])
  useEffect(() => { void Promise.resolve().then(load) }, [load])

  const months = useMemo(() => {
    const groups: Record<string, TimelineItem[]> = {}
    for (const item of items) {
      const key = item.date.slice(0, 7)
      groups[key] ??= []
      groups[key].push(item)
    }
    return Object.entries(groups).map(([key, entries]) => ({
      key, label: formatMonth(key, language), items: entries,
      price: formatPrice(entries.reduce((sum, item) => sum + Number(item.price || 0), 0), language),
    }))
  }, [items, language])
  const allCollapsed = months.every(({ key }) => collapsed.has(key))
  const toggleLabel = language === 'zh' ? (allCollapsed ? '全部展开' : '全部折叠') : (allCollapsed ? 'Expand all' : 'Collapse all')
  const toggleMonths = (entries: Month[], fold: boolean) => {
    const next = new Set(collapsed)
    for (const { key } of entries) {
      if (fold) next.add(key)
      else next.delete(key)
    }
    setCollapsed(next)
  }
  const updateDraft = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((current) => current ? { ...current, [key]: value } : current)
  const closeForm = () => {
    setDraft(null)
    setDialogError('')
    setAddingCategory(false)
    setNewCategoryName('')
    setCoverUrl('')
    setCoverSearchOpen(false)
    setCoverSearchState({ query: '', results: [], loading: false, error: '' })
  }

  const saveDraft = async (event: FormEvent) => {
    event.preventDefault()
    if (!draft || !draft.title.trim()) return
    try {
      const saved = await saveItem({ ...draft, title: draft.title.trim(), price: Number(draft.price) || 0 })
      closeForm()
      setSelected(saved)
      await load()
    } catch { setDialogError(language === 'zh' ? '记录未保存，请检查连接后重试。' : 'Could not save the record. Check your connection and try again.') }
  }

  const removeSelected = async () => {
    if (!selected || !confirmingDelete) return
    try {
      await removeItem(selected.id)
      setConfirmingDelete(false)
      setSelected(null)
      setDialogError('')
      await load()
    } catch { setDialogError(language === 'zh' ? '删除失败，请重试。' : 'Could not delete this record. Try again.') }
  }

  const togglePlayed = async () => {
    if (selected?.category !== 'game') return
    try { const saved = await saveItem({ ...selected, played: !selected.played, source: selected.source || '', description: selected.description || '', cover: selected.cover || '', gallery: selected.gallery || [], galleryFiles: [] }); setSelected(saved); await load() } catch { setError(true) }
  }

  const uploadCover = (event: ChangeEvent<HTMLInputElement>) => { const file = event.target.files?.[0]; if (file) { updateDraft('coverFile', file); updateDraft('coverPath', '') } }
  const uploadGallery = (event: ChangeEvent<HTMLInputElement>) => { const files = Array.from(event.target.files || []); if (files.length) updateDraft('galleryFiles', [...(draft?.galleryFiles || []), ...files]) }
  const runCoverSearch = async (query = coverSearchState.query) => {
    const normalizedQuery = query.trim()
    if (!normalizedQuery || !draft) return
    setCoverSearchState((current) => ({ ...current, query: normalizedQuery, loading: true, error: '' }))
    try {
      const results = await searchCovers(normalizedQuery, draft.category, coverOrientation)
      setCoverSearchState((current) => ({ ...current, results, loading: false }))
    } catch (searchError) {
      setCoverSearchState((current) => ({ ...current, results: [], loading: false, error: searchError instanceof Error ? searchError.message : t.coverSearchError }))
    }
  }
  const importCoverFromUrl = async (url: string) => {
    if (!url.trim()) return
    setCoverImporting(true)
    try {
      const imported = await importCover(url.trim())
      updateDraft('cover', imported.path)
      updateDraft('coverPath', imported.path)
      updateDraft('coverFile', null)
      setCoverUrl('')
    } catch (importError) {
      setCoverSearchState((current) => ({ ...current, error: importError instanceof Error ? importError.message : t.coverSearchError }))
    } finally { setCoverImporting(false) }
  }
  const selectCoverResult = async (result: CoverSearchResult) => { await importCoverFromUrl(result.url) }
  const createCategory = async () => {
    const name = newCategoryName.trim()
    if (!name || !draft) return
    try {
      const created = await addCategory(name)
      setCategoryOptions((current) => [...current, created])
      updateDraft('category', created.id)
      setDialogError('')
      setNewCategoryName('')
      setAddingCategory(false)
    } catch (categoryError) {
      const duplicate = categoryError instanceof Error && categoryError.message === 'Category already exists'
      setDialogError(duplicate ? (language === 'zh' ? '此分类已存在，请直接选择。' : 'This category already exists. Select it from the list.') : t.error)
    }
  }

  return <div className={`app-shell cover-mode-${coverOrientation}`} lang={language} onClickCapture={showClick}>
    <div className="ambient" aria-hidden="true"><i /><i /><i /></div>
    <span className="click-pulse" aria-hidden="true" />
    <main className="main-content">
      <header className="topbar">
        <div className="topbar-brand"><div className="brand-mark"><span>PL</span><em>{t.title}</em></div></div>
        <div className="topbar-actions">
          <span className="sync-dot"><i /> {t.local}</span>
          <ThemeShop language={language} />
          <button className="language-switch" onClick={() => setLanguage(language === 'zh' ? 'en' : 'zh')} aria-label="Switch language"><span className={language === 'zh' ? 'selected' : ''}>中</span><span>/</span><span className={language === 'en' ? 'selected' : ''}>EN</span></button>
          <button className="avatar">Z</button>
        </div>
      </header>
      <div className="content-wrap" lang={language}>
        <div className="overview" onPointerMove={moveArtwork} onPointerLeave={moveArtwork}>
          <section className="hero">
            <div className="hero-art" aria-hidden="true" />
            <div className="hero-title">
              <p className="eyebrow">{t.eyebrow}</p>
              <h1 aria-label={t.title}>{Array.from(t.title, (letter, i) => <span key={i}>{letter}</span>)}</h1>
              <p className="hero-subtitle">{t.subtitle}</p>
            </div>
          </section>
          <section className="metrics-grid">
            <article className="metric-card metric-primary">
              <span>{t.total}<small>{summary.records} {t.records}</small></span>
              <strong>{formatPrice(summary.total, language)}</strong>
            </article>
            <article className="metric-card"><span>{t.games}</span><strong>{summary.games}</strong></article>
            <article className="metric-card">
              <span>{t.unplayed}<small style={{ '--backlog': `${backlog}%` } as CSSProperties}>{backlog}%</small></span>
              <strong>{summary.unplayed}</strong>
            </article>
          </section>
        </div>
        <section className="timeline-section" aria-label={t.timeline} lang={language} onChange={({ currentTarget }) => {
          if (currentTarget.getBoundingClientRect().top < 0) currentTarget.scrollIntoView()
        }}>
          <div className="toolbar">
            <label className="search-field">
              <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="8" cy="8" r="6" /><path d="M12.5 12.5L18 18" />
              </svg>
              <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} aria-label={t.search}
                title={t.search} placeholder={language === 'zh' ? '搜索记录' : 'Search'} />
              <span className="result-count" title={`${items.length} ${t.records}`}>{items.length}<span> {t.records}</span></span>
            </label>
            <select aria-label={t.category} value={category} onChange={({ target }) => {
              setCategory(target.value)
              if (!showsPlayFilter(target.value)) setPlayedFilter('all')
            }}>
              <option value="all">{t.allCategories}</option>
              {categoryOptions.map((entry) => <option key={entry.id} value={entry.id}>{getCategoryLabel(entry.id, categoryOptions, language)}</option>)}
            </select>
            {showsPlayFilter(category) && <select aria-label={t.allStatus} value={playedFilter} onChange={(event) => setPlayedFilter(event.target.value as PlayedFilter)}>
              <option value="all">{t.allStatus}</option><option value="played">{t.played}</option><option value="unplayed">{t.unplayedStatus}</option>
            </select>}
            <div className="display-mode" role="group" aria-label={t.displayMode}>
              {(['portrait', 'landscape'] as const).map((mode) => <button type="button" key={mode}
                aria-pressed={coverOrientation === mode} title={t[mode]} aria-label={t[mode]}
                onClick={() => { if (mode !== coverOrientation) keepReadingMonth(); setCoverOrientation(mode) }}>
                <span>{t[mode]}</span>
              </button>)}
            </div>
            <div className="toolbar-actions">
              <button type="button" className="toggle-months" aria-controls="timeline-months" disabled={loading || !months.length}
                title={toggleLabel} aria-label={toggleLabel} onClick={() => { keepReadingMonth(); toggleMonths(months, !allCollapsed) }}>
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d={allCollapsed ? 'M3 6L8 1L13 6M3 10L8 15L13 10' : 'M3 1L8 6L13 1M3 15L8 10L13 15'} />
                </svg>
                <span>{toggleLabel}</span>
              </button>
              <button type="button" className="primary-button" title={t.add} aria-label={t.add} onClick={() => setDraft(draftFrom())}>
                <svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="M1 8H15M8 1V15" /></svg>
                <span>{t.add}</span>
              </button>
            </div>
          </div>
          {error && <div className="error-banner">{t.error}<button onClick={() => void load()}>↻</button></div>}
          {loading ? <div className="empty-state"><span>⌁</span><strong>{t.loading}</strong></div>
            : !months.length ? <div className="empty-state"><span>⌁</span><strong>{t.empty}</strong><p>{t.emptyHint}</p></div>
            : <>
              <MonthNav months={months} language={language} />
              <section className="timeline-list" id="timeline-months">
                {months.map((month, index) => {
                  const { key, label, price } = month
                  const folded = collapsed.has(key)
                  return <div className={`month-group ${index % 2 ? 'right' : 'left'}${folded ? ' is-folded' : ''}`} key={key}>
                    <button type="button" className="month-heading" id={`month-${key}`} aria-expanded={!folded}
                      aria-label={`${label} ${price}`} aria-controls={`items-${key}`} onClick={() => toggleMonths([month], !folded)}>
                      <span className="month-summary">
                        <time dateTime={key}><span>{key.slice(0, 4)}{language === 'zh' && '年'}</span>{language === 'zh' ? `${Number(key.slice(5))}月` : label.slice(0, 3)}</time>
                        <b>{price}</b>
                      </span>
                      <i className="month-marker" aria-hidden="true" />
                    </button>
                    <div className="month-items" id={`items-${key}`} hidden={folded}>
                      {!folded && month.items.map((item) => {
                        const cost = formatRecordPrice(item, language)
                        return <button className="record-row timeline-card" key={item.id} onClick={() => setSelected(item)}
                          aria-label={`${item.title}, ${cost}`} aria-description={item.category === 'game' ? (item.played ? t.played : t.unplayedStatus) : undefined}>
                          <span className="record-copy">
                            <strong>{item.title}</strong><strong className="record-price">{cost}</strong>
                          </span>
                          <span className="cover-stage"><Cover item={item} /></span>
                        </button>
                      })}
                    </div>
                  </div>
                })}
              </section>
            </>}
        </section>
        <footer className="app-footer"><span>PLAYLOG · {currentYear}</span><span>{t.dataNote}</span></footer>
      </div></main>

    {selected && !draft && !confirmingDelete && <RecordDialog mode="detail" title={t.detail} closeLabel={t.close} onClose={() => setSelected(null)}>
      <div className="dialog-body">
        <div className="record-summary">
          <Cover item={selected} size="large" />
          <div className="record-meta">
            <div className="record-kicker">
              <span>{getCategoryLabel(selected.category, categoryOptions, language)}</span>
              <time dateTime={selected.date}>{new Date(`${selected.date}T00:00:00`).toLocaleDateString(language === 'zh' ? 'zh-CN' : 'en-US', { dateStyle: 'long' })}</time>
            </div>
            <h3>{selected.title}</h3>
            {selected.source && <p>{selected.source}</p>}
            <strong>{formatPrice(selected.price, language)}</strong>
            {selected.category === 'game' && <button className={`played-toggle ${selected.played ? 'checked' : ''}`} aria-pressed={selected.played} onClick={() => void togglePlayed()}>
              <span aria-hidden="true">{selected.played ? '✓' : '○'}</span>{selected.played ? t.played : t.unplayedStatus}
              <small>{language === 'zh' ? (selected.played ? '标为没玩过' : '标为玩过') : (selected.played ? 'Mark unplayed' : 'Mark played')}</small>
            </button>}
          </div>
        </div>
        <div className="detail-section"><span className="detail-label">{t.intro}</span><p className="description">{selected.description || t.noIntro}</p></div>
        <div className="detail-section">
          <span className="detail-label">{t.gallery}</span>
          {selected.gallery?.length ? <div className="gallery-grid">{selected.gallery.map((image, index) =>
            <img key={image} src={image} alt={`${selected.title} · ${index + 1}`} />)}</div> : <p className="muted-text">{t.noGallery}</p>}
        </div>
      </div>
      <div className="drawer-actions">
        <button className="danger-button" onClick={() => setConfirmingDelete(true)}>{t.delete}</button>
        <button className="primary-button" onClick={() => setDraft(draftFrom(selected))}>{t.edit}</button>
      </div>
    </RecordDialog>}

    {selected && confirmingDelete && <RecordDialog mode="delete" title={language === 'zh' ? '确认删除' : 'Delete record'} closeLabel={t.close}
      onClose={() => { setConfirmingDelete(false); setDialogError('') }}>
      <div className="dialog-body">
        <h3>{selected.title}</h3>
        <p>{language === 'zh' ? '这条记录将从时间轴中永久移除，累计支出会重新计算。' : 'This will permanently remove the record from your timeline and update your total spending.'}</p>
        {dialogError && <p className="dialog-error" role="alert">{dialogError}</p>}
      </div>
      <div className="modal-actions">
        <button className="secondary-button" onClick={() => { setConfirmingDelete(false); setDialogError('') }}>{t.cancel}</button>
        <button className="danger-button" onClick={() => void removeSelected()}>{t.delete}</button>
      </div>
    </RecordDialog>}

    {draft && <RecordDialog mode="edit" title={draft.id ? t.editTitle : t.createTitle} closeLabel={t.close} onClose={closeForm}>
      <form className="edit-modal" onSubmit={(event) => void saveDraft(event)}>
        <div className="dialog-body">
          <div className="form-grid">
            <label><span>{t.name}</span><input required placeholder={language === 'zh' ? '输入名称' : 'Enter a title'} value={draft.title} onChange={(event) => updateDraft('title', event.target.value)} /></label>
            <label><span>{t.date}</span><input required type="date" value={draft.date} onChange={(event) => updateDraft('date', event.target.value)} /></label>
            <div className="category-field"><label htmlFor="entry-category">{t.category}</label><div className="category-select-row"><select id="entry-category" value={draft.category} onChange={(event) => updateDraft('category', event.target.value as Category)}>{categoryOptions.map((entry) => <option key={entry.id} value={entry.id}>{getCategoryLabel(entry.id, categoryOptions, language)}</option>)}</select><button type="button" className="add-type-button" aria-label={t.addType} aria-expanded={addingCategory} onClick={() => setAddingCategory((current) => !current)}>＋</button></div>{addingCategory && <div className="inline-category-form"><input value={newCategoryName} onChange={(event) => setNewCategoryName(event.target.value)} placeholder={t.newType} autoFocus /><button type="button" className="primary-button" onClick={() => void createCategory()}>{t.createType}</button><button type="button" className="secondary-button" onClick={() => { setAddingCategory(false); setNewCategoryName('') }}>{t.cancelType}</button></div>}</div>
            <label><span>{t.price}</span><input min="0" step="0.01" type="number" value={draft.price} onChange={(event) => updateDraft('price', Number(event.target.value))} /></label>
            <label className="span-two"><span>{t.source}</span><input value={draft.source} onChange={(event) => updateDraft('source', event.target.value)} placeholder={language === 'zh' ? 'XGP / 家庭库 / Epic…' : 'XGP / Family Library / Epic…'} /></label>
            <label className="span-two"><span>{t.intro}</span><textarea rows={3} placeholder={language === 'zh' ? '写下简介或游玩感受…' : 'Add a description or notes…'} value={draft.description} onChange={(event) => updateDraft('description', event.target.value)} /></label>
          </div>
          <div className="upload-grid">
            <div>
              <span className="detail-label">{t.cover}</span>
              <div className="upload-cover-box">
                <div className="cover-preview">{draft.coverFile ? <FilePreview file={draft.coverFile} /> : draft.cover ? <img src={draft.cover} alt="" /> : <Cover item={{ ...draft, id: draft.id || 'draft' } as TimelineItem} />}</div>
                <div className="cover-actions">
                  <button type="button" className="upload-button" onClick={() => { setCoverSearchOpen(true); setCoverSearchState({ query: draft.title, results: [], loading: false, error: '' }); void runCoverSearch(draft.title) }}>{t.searchCover}</button>
                  <label className="upload-button">{t.uploadCover}<input type="file" accept="image/*" onChange={uploadCover} /></label>
                  <div className="cover-url-row"><input value={coverUrl} onChange={(event) => setCoverUrl(event.target.value)} placeholder={t.coverUrl} /><button type="button" className="secondary-button" disabled={coverImporting} onClick={() => void importCoverFromUrl(coverUrl)}>{coverImporting ? t.importing : t.importUrl}</button></div>
                  {draft.coverFile && <small>{draft.coverFile.name}</small>}
                  {coverSearchState.error && <small className="cover-search-error">{coverSearchState.error}</small>}
                </div>
                {coverSearchOpen && <div className="cover-search-panel">
                  <div className="cover-search-head"><input value={coverSearchState.query} onChange={(event) => setCoverSearchState((current) => ({ ...current, query: event.target.value }))} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void runCoverSearch() } }} placeholder={t.coverSearchHint} /><button type="button" className="primary-button" onClick={() => void runCoverSearch()}>{coverSearchState.loading ? t.searching : t.searchCover}</button></div>
                  <p className="cover-search-note">{t.coverSearchNote}</p>
                  {coverSearchState.results.length ? <div className="cover-result-grid">{coverSearchState.results.map((result) => <button type="button" className="cover-result" key={result.id} onClick={() => void selectCoverResult(result)}><img src={result.thumbnail || result.url} alt="" /><span>{result.title}</span><small>{result.provider}</small></button>)}</div> : !coverSearchState.loading && <p className="muted-text">{t.noCoverResults}</p>}
                </div>}
              </div>
            </div>
            <div>
              <span className="detail-label">{t.gallery}</span>
              <div className="upload-gallery-box">{draft.gallery.map((image, index) => <img key={`${image}-${index}`} src={image} alt="" />)}{draft.galleryFiles.map((file, index) => <FilePreview file={file} key={index} />)}<label className="upload-button">＋ {t.uploadGallery}<input type="file" accept="image/*" multiple onChange={uploadGallery} /></label></div>
            </div>
          </div>
          {draft.category === 'game' && <label className="played-check"><input type="checkbox" checked={draft.played} onChange={(event) => updateDraft('played', event.target.checked)} /> <span>{t.playedLabel}</span></label>}
        </div>
        <div className="modal-actions">
          {dialogError && <span className="dialog-error" role="alert">{dialogError}</span>}
          <button type="button" className="secondary-button" onClick={closeForm}>{t.cancel}</button>
          <button className="primary-button" type="submit">{t.save}</button>
        </div>
      </form>
    </RecordDialog>}
  </div>
}

export default App
