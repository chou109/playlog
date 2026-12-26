import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ChangeEvent, FormEvent, PointerEvent } from 'react'
import type { Category, TimelineItem } from './data/seed'
import { addCategory, getSummary, importCover, listCategories, listItems, removeItem, saveItem, searchCovers } from './api'
import type { CategoryOption, CoverOrientation, CoverSearchResult, Summary } from './api'
import './App.css'
import { ThemeShop } from './ThemeShop'

type Language = 'zh' | 'en'
type PlayedFilter = 'all' | 'played' | 'unplayed'
type Draft = { id?: string; date: string; title: string; category: Category; price: number; played: boolean; source: string; description: string; cover: string; coverPath?: string; gallery: string[]; coverFile?: File | null; galleryFiles: File[] }
type CoverSearchState = { query: string; results: CoverSearchResult[]; loading: boolean; error: string }

const currentYear = new Date().getFullYear()
const copy = {
  zh: { eyebrow: 'PERSONAL LIBRARY / 个人档案', title: '游迹册', subtitle: '把每一次购买、每一段体验，整理成一条可回看的时间轴。', timeline: '时间轴', records: '条记录', total: '累计支出', games: '游戏记录', unplayed: '尚未游玩', add: '添加记录', search: '搜索名称、备注或来源', allCategories: '全部分类', allStatus: '全部状态', played: '玩过', unplayedStatus: '没玩过', monthTotal: '本月合计', empty: '没有找到匹配的记录', emptyHint: '换一个关键词，或者添加一条新的收藏记录。', detail: '记录详情', edit: '编辑', delete: '删除', close: '关闭', save: '保存记录', cancel: '取消', createTitle: '添加一条记录', editTitle: '编辑记录', name: '名称', date: '日期', category: '分类', price: '价格', source: '来源 / 标签', intro: '简介', cover: '封面', gallery: '相册图片', uploadCover: '上传封面', uploadGallery: '添加图片', noIntro: '还没有简介，点击编辑补充这段记录。', noGallery: '暂时没有相册图片', playedLabel: '我玩过了', local: '数据已连接', localHint: '记录保存在 SQLite 数据库中', dataNote: '金额根据明细实时计算', loading: '正在读取档案…', error: '接口暂时无法连接，请先启动 API 服务' },
  en: { eyebrow: 'PERSONAL LIBRARY / 个人档案', title: 'Playlog', subtitle: 'Turn every purchase and playthrough into a timeline worth revisiting.', timeline: 'Timeline', records: 'records', total: 'Total spent', games: 'Games', unplayed: 'Backlog', add: 'Add record', search: 'Search title, note or source', allCategories: 'All categories', allStatus: 'All status', played: 'Played', unplayedStatus: 'Unplayed', monthTotal: 'Month total', empty: 'No matching records', emptyHint: 'Try another keyword or add a new entry to your library.', detail: 'Record details', edit: 'Edit', delete: 'Delete', close: 'Close', save: 'Save record', cancel: 'Cancel', createTitle: 'Add a record', editTitle: 'Edit record', name: 'Title', date: 'Date', category: 'Category', price: 'Price', source: 'Source / tag', intro: 'Description', cover: 'Cover', gallery: 'Gallery images', uploadCover: 'Upload cover', uploadGallery: 'Add images', noIntro: 'No description yet. Add one when you edit this record.', noGallery: 'No gallery images yet', playedLabel: 'I have played it', local: 'API connected', localHint: 'Records are stored in SQLite', dataNote: 'Totals are calculated from item prices', loading: 'Loading library…', error: 'The API is unavailable. Start the server first.' },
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
const getInitials = (title: string) => title.replace(/[^\p{Script=Han}A-Za-z0-9]/gu, '').slice(0, 2).toUpperCase() || 'PL'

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

function Cover({ item, size = 'normal' }: { item: TimelineItem; size?: 'normal' | 'large' }) {
  return <div className={`cover cover-${item.category} cover-${size} ${item.played ? 'cover-played' : 'cover-unplayed'}`}>{item.cover ? <img src={item.cover} alt="" /> : <span>{getInitials(item.title)}</span>}</div>
}

const draftFrom = (item?: TimelineItem): Draft => item ? { ...item, source: item.source || '', description: item.description || '', cover: item.cover || '', coverPath: item.cover || '', gallery: item.gallery || [], galleryFiles: [] } : { date: new Date().toISOString().slice(0, 10), title: '', category: 'game', price: 0, played: false, source: '', description: '', cover: '', gallery: [], galleryFiles: [] }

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
  const refreshAfterMutation = async (nextSelected?: TimelineItem | null) => { setDraft(null); if (nextSelected) setSelected(nextSelected); await load() }

  const saveDraft = async (event: FormEvent) => {
    event.preventDefault()
    if (!draft || !draft.title.trim()) return
    try {
      const saved = await saveItem({ ...draft, title: draft.title.trim(), price: Number(draft.price) || 0 })
      await refreshAfterMutation(saved)
    } catch { setError(true) }
  }

  const removeSelected = async () => {
    if (!selected || !window.confirm(language === 'zh' ? `确定删除「${selected.title}」吗？` : `Delete “${selected.title}”?`)) return
    try { await removeItem(selected.id); setSelected(null); await load() } catch { setError(true) }
  }

  const togglePlayed = async () => {
    if (!selected) return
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
      setNewCategoryName('')
      setAddingCategory(false)
    } catch (categoryError) {
      setError(true)
      if (categoryError instanceof Error) window.alert(categoryError.message)
    }
  }

  return <div className={`app-shell cover-mode-${coverOrientation}`}>
    <main className="main-content">
      <header className="topbar">
        <div className="topbar-brand"><div className="brand-mark"><span>PL</span><em>游迹册</em></div></div>
        <div className="topbar-actions">
          <span className="sync-dot"><i /> {t.local}</span>
          <ThemeShop language={language} />
          <button className="language-switch" onClick={() => setLanguage(language === 'zh' ? 'en' : 'zh')} aria-label="Switch language"><span className={language === 'zh' ? 'selected' : ''}>中</span><span>/</span><span className={language === 'en' ? 'selected' : ''}>EN</span></button>
          <button className="avatar">Z</button>
        </div>
      </header>
      <div className="content-wrap"><section className="hero"><div><p className="eyebrow">{t.eyebrow}</p><h1>{t.title}<span>.</span></h1><p className="hero-subtitle">{t.subtitle}</p></div><div className="hero-note"><span>✦</span>{t.dataNote}</div></section>
        <section className="metrics-grid">
          <article className="metric-card metric-primary">
            <span>{t.total}<small>{summary.records} {t.records}</small></span>
            <strong>{formatPrice(summary.total, language)}</strong>
          </article>
          <article className="metric-card"><span>{t.games}</span><strong>{summary.games}</strong></article>
          <article className="metric-card">
            <span>{t.unplayed}<small>{summary.records ? Math.round((summary.unplayed / summary.records) * 100) : 0}%</small></span>
            <strong>{summary.unplayed}</strong>
          </article>
        </section>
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
            <select aria-label={t.category} value={category} onChange={(event) => setCategory(event.target.value as 'all' | Category)}>
              <option value="all">{t.allCategories}</option>
              {categoryOptions.map((entry) => <option key={entry.id} value={entry.id}>{getCategoryLabel(entry.id, categoryOptions, language)}</option>)}
            </select>
            <select aria-label={t.allStatus} value={playedFilter} onChange={(event) => setPlayedFilter(event.target.value as PlayedFilter)}>
              <option value="all">{t.allStatus}</option><option value="played">{t.played}</option><option value="unplayed">{t.unplayedStatus}</option>
            </select>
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
                      aria-controls={`items-${key}`} onClick={() => toggleMonths([month], !folded)}>
                      <span className="month-summary"><span>{label}</span><b>{price}</b></span>
                      <i className="month-marker" aria-hidden="true" />
                    </button>
                    <div className="month-items" id={`items-${key}`} hidden={folded}>
                      {!folded && month.items.map((item) => <button className="record-row timeline-card" key={item.id} onClick={() => setSelected(item)} aria-label={`${item.title}, ${formatRecordPrice(item, language)}`}><span className="record-copy"><strong>{item.title}</strong><strong className="record-price">{formatRecordPrice(item, language)}</strong></span><span className="cover-stage"><Cover item={item} /></span></button>)}
                    </div>
                  </div>
                })}
              </section>
            </>}
        </section>
        <footer className="app-footer"><span>PLAYLOG · {currentYear}</span><span>{t.dataNote}</span></footer>
      </div></main>

    {selected && <div className="overlay" onClick={() => setSelected(null)}><aside className="detail-drawer" onClick={(event) => event.stopPropagation()}><div className="drawer-top"><span className="eyebrow">{t.detail}</span><button className="icon-button" onClick={() => setSelected(null)}>×</button></div><Cover item={selected} size="large" /><div className="drawer-title-row"><div><h2>{selected.title}</h2><p>{getCategoryLabel(selected.category, categoryOptions, language)}{selected.source ? ` · ${selected.source}` : ''}</p></div><strong>{formatPrice(selected.price, language)}</strong></div><button className={`played-toggle ${selected.played ? 'checked' : ''}`} onClick={() => void togglePlayed()}><span>{selected.played ? '✓' : '○'}</span>{selected.played ? t.played : t.playedLabel}</button><div className="detail-section"><span className="detail-label">{t.intro}</span><p className="description">{selected.description || t.noIntro}</p></div><div className="detail-section"><span className="detail-label">{t.gallery}</span>{selected.gallery?.length ? <div className="gallery-grid">{selected.gallery.map((image, index) => <img key={`${image}-${index}`} src={image} alt="" />)}</div> : <p className="muted-text">{t.noGallery}</p>}</div><div className="drawer-actions"><button className="secondary-button" onClick={() => setDraft(draftFrom(selected))}>{t.edit}</button><button className="danger-button" onClick={() => void removeSelected()}>{t.delete}</button></div></aside></div>}

    {draft && <div className="overlay" onClick={() => setDraft(null)}><form className="edit-modal" onSubmit={(event) => void saveDraft(event)} onClick={(event) => event.stopPropagation()}>
      <div className="drawer-top"><span className="eyebrow">{draft.id ? t.editTitle : t.createTitle}</span><button type="button" className="icon-button" onClick={() => setDraft(null)}>×</button></div>
      <div className="form-grid">
        <label><span>{t.name}</span><input required value={draft.title} onChange={(event) => updateDraft('title', event.target.value)} /></label>
        <label><span>{t.date}</span><input required type="date" value={draft.date} onChange={(event) => updateDraft('date', event.target.value)} /></label>
        <label className="category-field"><span>{t.category}</span><div className="category-select-row"><select value={draft.category} onChange={(event) => updateDraft('category', event.target.value as Category)}>{categoryOptions.map((entry) => <option key={entry.id} value={entry.id}>{getCategoryLabel(entry.id, categoryOptions, language)}</option>)}</select><button type="button" className="add-type-button" onClick={() => setAddingCategory((current) => !current)}>＋</button></div>{addingCategory && <div className="inline-category-form"><input value={newCategoryName} onChange={(event) => setNewCategoryName(event.target.value)} placeholder={t.newType} autoFocus /><button type="button" className="primary-button" onClick={() => void createCategory()}>{t.createType}</button><button type="button" className="secondary-button" onClick={() => { setAddingCategory(false); setNewCategoryName('') }}>{t.cancelType}</button></div>}</label>
        <label><span>{t.price}</span><input min="0" step="0.01" type="number" value={draft.price} onChange={(event) => updateDraft('price', Number(event.target.value))} /></label>
        <label className="span-two"><span>{t.source}</span><input value={draft.source} onChange={(event) => updateDraft('source', event.target.value)} placeholder="XGP / 家庭库 / Epic…" /></label>
        <label className="span-two"><span>{t.intro}</span><textarea rows={4} value={draft.description} onChange={(event) => updateDraft('description', event.target.value)} /></label>
      </div>
      <div className="upload-grid">
        <div>
          <span className="detail-label">{t.cover}</span>
          <div className="upload-cover-box">
            <div className="cover-preview">{draft.cover ? <img src={draft.cover} alt="" /> : <Cover item={{ ...draft, id: draft.id || 'draft' } as TimelineItem} />}</div>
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
          <div className="upload-gallery-box">{draft.gallery.map((image, index) => <img key={`${image}-${index}`} src={image} alt="" />)}{draft.galleryFiles.map((file) => <span className="file-chip" key={file.name}>{file.name}</span>)}<label className="upload-button">＋ {t.uploadGallery}<input type="file" accept="image/*" multiple onChange={uploadGallery} /></label></div>
        </div>
      </div>
      <label className="played-check"><input type="checkbox" checked={draft.played} onChange={(event) => updateDraft('played', event.target.checked)} /> <span>{t.playedLabel}</span></label><div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setDraft(null)}>{t.cancel}</button><button className="primary-button" type="submit">{t.save}</button></div>
    </form></div>}
  </div>
}

export default App
