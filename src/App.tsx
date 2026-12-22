import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import type { Category, TimelineItem } from './data/seed'
import { getSummary, listItems, removeItem, saveItem } from './api'
import type { Summary } from './api'
import './App.css'

type Language = 'zh' | 'en'
type Theme = 'dark' | 'light'
type PlayedFilter = 'all' | 'played' | 'unplayed'
type Draft = { id?: string; date: string; title: string; category: Category; price: number; played: boolean; source: string; description: string; cover: string; gallery: string[]; coverFile?: File | null; galleryFiles: File[] }

const categories: Category[] = ['game', 'hardware', 'subscription', 'music', 'event', 'other']
const currentYear = new Date().getFullYear()
const copy = {
  zh: { eyebrow: 'PERSONAL LIBRARY / 个人档案', title: '游迹册', subtitle: '把每一次购买、每一段体验，整理成一条可回看的时间轴。', timeline: '时间轴', records: '条记录', total: '累计支出', games: '游戏记录', unplayed: '尚未游玩', add: '添加记录', search: '搜索名称、备注或来源', allCategories: '全部分类', allStatus: '全部状态', played: '玩过', unplayedStatus: '没玩过', monthTotal: '本月合计', empty: '没有找到匹配的记录', emptyHint: '换一个关键词，或者添加一条新的收藏记录。', detail: '记录详情', edit: '编辑', delete: '删除', close: '关闭', save: '保存记录', cancel: '取消', lightTheme: '浅色主题', darkTheme: '深色主题', createTitle: '添加一条记录', editTitle: '编辑记录', name: '名称', date: '日期', category: '分类', price: '价格', source: '来源 / 标签', intro: '简介', cover: '封面', gallery: '相册图片', uploadCover: '上传封面', uploadGallery: '添加图片', noIntro: '还没有简介，点击编辑补充这段记录。', noGallery: '暂时没有相册图片', playedLabel: '我玩过了', local: '数据已连接', localHint: '记录保存在 SQLite 数据库中', dataNote: '金额根据明细实时计算', loading: '正在读取档案…', error: '接口暂时无法连接，请先启动 API 服务', categoryNames: { game: '游戏', hardware: '外设 / 主机', subscription: '订阅', music: '音乐', event: '活动', other: '其他' } },
  en: { eyebrow: 'PERSONAL LIBRARY / 个人档案', title: 'Playlog', subtitle: 'Turn every purchase and playthrough into a timeline worth revisiting.', timeline: 'Timeline', records: 'records', total: 'Total spent', games: 'Game records', unplayed: 'Backlog', add: 'Add record', search: 'Search title, note or source', allCategories: 'All categories', allStatus: 'All status', played: 'Played', unplayedStatus: 'Unplayed', monthTotal: 'Month total', empty: 'No matching records', emptyHint: 'Try another keyword or add a new entry to your library.', detail: 'Record details', edit: 'Edit', delete: 'Delete', close: 'Close', save: 'Save record', cancel: 'Cancel', lightTheme: 'Light theme', darkTheme: 'Dark theme', createTitle: 'Add a record', editTitle: 'Edit record', name: 'Title', date: 'Date', category: 'Category', price: 'Price', source: 'Source / tag', intro: 'Description', cover: 'Cover', gallery: 'Gallery images', uploadCover: 'Upload cover', uploadGallery: 'Add images', noIntro: 'No description yet. Add one when you edit this record.', noGallery: 'No gallery images yet', playedLabel: 'I have played it', local: 'API connected', localHint: 'Records are stored in SQLite', dataNote: 'Totals are calculated from item prices', loading: 'Loading library…', error: 'The API is unavailable. Start the server first.', categoryNames: { game: 'Games', hardware: 'Hardware', subscription: 'Subscriptions', music: 'Music', event: 'Events', other: 'Other' } },
} as const

const categoryIcons: Record<Category, string> = { game: '✦', hardware: '⌁', subscription: '◌', music: '♫', event: '◎', other: '◇' }
const formatPrice = (value: number, language: Language) => `¥${new Intl.NumberFormat(language === 'zh' ? 'zh-CN' : 'en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(value)}`
const formatMonth = (date: string, language: Language) => new Intl.DateTimeFormat(language === 'zh' ? 'zh-CN' : 'en-US', { year: 'numeric', month: 'long' }).format(new Date(`${date.slice(0, 7)}-01T00:00:00`))
const getInitials = (title: string) => title.replace(/[^\p{Script=Han}A-Za-z0-9]/gu, '').slice(0, 2).toUpperCase() || 'PL'

function Cover({ item, size = 'normal' }: { item: TimelineItem; size?: 'normal' | 'large' }) {
  return <div className={`cover cover-${item.category} cover-${size}`}>{item.cover ? <img src={item.cover} alt="" /> : <span>{getInitials(item.title)}</span>}<i>{categoryIcons[item.category]}</i></div>
}

const draftFrom = (item?: TimelineItem): Draft => item ? { ...item, source: item.source || '', description: item.description || '', cover: item.cover || '', gallery: item.gallery || [], galleryFiles: [] } : { date: new Date().toISOString().slice(0, 10), title: '', category: 'game', price: 0, played: false, source: '', description: '', cover: '', gallery: [], galleryFiles: [] }

function App() {
  const [language, setLanguage] = useState<Language>(() => (localStorage.getItem('playlog-language') as Language) || 'zh')
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem('playlog-theme') as Theme) || 'dark')
  const [items, setItems] = useState<TimelineItem[]>([])
  const [summary, setSummary] = useState<Summary>({ total: 0, records: 0, games: 0, unplayed: 0 })
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<'all' | Category>('all')
  const [playedFilter, setPlayedFilter] = useState<PlayedFilter>('all')
  const [selected, setSelected] = useState<TimelineItem | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const t = copy[language]

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [nextItems, nextSummary] = await Promise.all([listItems({ search, category, played: playedFilter }), getSummary()])
      setItems(nextItems)
      setSummary(nextSummary)
      setError(false)
    } catch { setError(true) } finally { setLoading(false) }
  }, [search, category, playedFilter])

  useEffect(() => { localStorage.setItem('playlog-language', language) }, [language])
  useEffect(() => { localStorage.setItem('playlog-theme', theme) }, [theme])
  useEffect(() => { void Promise.resolve().then(load) }, [load])

  const grouped = useMemo(() => items.reduce<Record<string, TimelineItem[]>>((groups, item) => { const key = item.date.slice(0, 7); groups[key] = groups[key] || []; groups[key].push(item); return groups }, {}), [items])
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

  const uploadCover = (event: ChangeEvent<HTMLInputElement>) => { const file = event.target.files?.[0]; if (file) updateDraft('coverFile', file) }
  const uploadGallery = (event: ChangeEvent<HTMLInputElement>) => { const files = Array.from(event.target.files || []); if (files.length) updateDraft('galleryFiles', [...(draft?.galleryFiles || []), ...files]) }

  return <div className={`app-shell theme-${theme}`}>
    <aside className="sidebar"><div className="brand-mark"><span>PL</span><em>游迹册</em></div><div className="side-rule" /><nav><button className="nav-item active"><span className="nav-icon">◒</span>{t.timeline}<small>{summary.records}</small></button><div className="side-label">{language === 'zh' ? '档案概览' : 'OVERVIEW'}</div><div className="side-stat"><span>{t.local}</span><b>●</b></div><p className="side-hint">{t.localHint}</p></nav><div className="sidebar-footer">PLAYLOG<br /><span>VERSION 0.1</span></div></aside>
    <main className="main-content"><header className="topbar"><div className="topbar-spacer" /><div className="topbar-actions"><span className="sync-dot"><i /> {t.local}</span><button className="theme-switch" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? t.lightTheme : t.darkTheme} title={theme === 'dark' ? t.lightTheme : t.darkTheme}><span aria-hidden="true">{theme === 'dark' ? '☼' : '☾'}</span><small>{theme === 'dark' ? t.lightTheme : t.darkTheme}</small></button><button className="language-switch" onClick={() => setLanguage(language === 'zh' ? 'en' : 'zh')} aria-label="Switch language"><span className={language === 'zh' ? 'selected' : ''}>中</span><span>/</span><span className={language === 'en' ? 'selected' : ''}>EN</span></button><button className="avatar">Z</button></div></header>
      <div className="content-wrap"><section className="hero"><div><p className="eyebrow">{t.eyebrow}</p><h1>{t.title}<span>.</span></h1><p className="hero-subtitle">{t.subtitle}</p></div><div className="hero-note"><span>✦</span>{t.dataNote}</div></section>
        <section className="metrics-grid"><article className="metric-card metric-primary"><span>{t.total}</span><strong>{formatPrice(summary.total, language)}</strong><small>FROM {summary.records} {language === 'zh' ? '条记录' : 'ENTRIES'}</small></article><article className="metric-card"><span>{t.games}</span><strong>{summary.games}</strong><small>{t.records}</small></article><article className="metric-card"><span>{t.unplayed}</span><strong>{summary.unplayed}</strong><small>{summary.records ? `${Math.round((summary.unplayed / summary.records) * 100)}%` : '0%'}</small></article></section>
        <section className="toolbar"><div className="section-heading"><p className="eyebrow">COLLECTION / {language === 'zh' ? '收藏' : 'LIBRARY'}</p><h2>{t.timeline}</h2></div><button className="primary-button" onClick={() => setDraft(draftFrom())}><span>＋</span>{t.add}</button></section>
        <section className="filters"><label className="search-field"><span>⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t.search} /></label><select value={category} onChange={(event) => setCategory(event.target.value as 'all' | Category)}><option value="all">{t.allCategories}</option>{categories.map((entry) => <option key={entry} value={entry}>{t.categoryNames[entry]}</option>)}</select><select value={playedFilter} onChange={(event) => setPlayedFilter(event.target.value as PlayedFilter)}><option value="all">{t.allStatus}</option><option value="played">{t.played}</option><option value="unplayed">{t.unplayedStatus}</option></select><span className="result-count">{items.length} {t.records}</span></section>
        {error && <div className="error-banner">{t.error}<button onClick={() => void load()}>↻</button></div>}
        <section className="timeline-list">{loading ? <div className="empty-state"><span>⌁</span><strong>{t.loading}</strong></div> : Object.keys(grouped).map((monthKey) => { const monthItems = grouped[monthKey]; const monthTotal = monthItems.reduce((sum, item) => sum + Number(item.price || 0), 0); return <div className="month-group" key={monthKey}><div className="month-marker"><span>{formatMonth(`${monthKey}-01`, language)}</span><b>{formatPrice(monthTotal, language)}</b><i /></div><div className="month-items">{monthItems.map((item) => <button className="record-row" key={item.id} onClick={() => setSelected(item)}><Cover item={item} /><span className="record-copy"><strong>{item.title}</strong><span>{t.categoryNames[item.category]}{item.source ? ` · ${item.source}` : ''}</span></span><span className={`played-pill ${item.played ? 'is-played' : ''}`}>{item.played ? `✓ ${t.played}` : t.unplayedStatus}</span><strong className="record-price">{formatPrice(item.price, language)}</strong><span className="row-arrow">↗</span></button>)}</div></div> })}{!loading && items.length === 0 && <div className="empty-state"><span>⌁</span><strong>{t.empty}</strong><p>{t.emptyHint}</p></div>}</section>
        <footer className="app-footer"><span>PLAYLOG · {currentYear}</span><span>{t.dataNote}</span></footer>
      </div></main>

    {selected && <div className="overlay" onClick={() => setSelected(null)}><aside className="detail-drawer" onClick={(event) => event.stopPropagation()}><div className="drawer-top"><span className="eyebrow">{t.detail}</span><button className="icon-button" onClick={() => setSelected(null)}>×</button></div><Cover item={selected} size="large" /><div className="drawer-title-row"><div><h2>{selected.title}</h2><p>{t.categoryNames[selected.category]}{selected.source ? ` · ${selected.source}` : ''}</p></div><strong>{formatPrice(selected.price, language)}</strong></div><button className={`played-toggle ${selected.played ? 'checked' : ''}`} onClick={() => void togglePlayed()}><span>{selected.played ? '✓' : '○'}</span>{selected.played ? t.played : t.playedLabel}</button><div className="detail-section"><span className="detail-label">{t.intro}</span><p className="description">{selected.description || t.noIntro}</p></div><div className="detail-section"><span className="detail-label">{t.gallery}</span>{selected.gallery?.length ? <div className="gallery-grid">{selected.gallery.map((image, index) => <img key={`${image}-${index}`} src={image} alt="" />)}</div> : <p className="muted-text">{t.noGallery}</p>}</div><div className="drawer-actions"><button className="secondary-button" onClick={() => setDraft(draftFrom(selected))}>{t.edit}</button><button className="danger-button" onClick={() => void removeSelected()}>{t.delete}</button></div></aside></div>}

    {draft && <div className="overlay" onClick={() => setDraft(null)}><form className="edit-modal" onSubmit={(event) => void saveDraft(event)} onClick={(event) => event.stopPropagation()}><div className="drawer-top"><span className="eyebrow">{draft.id ? t.editTitle : t.createTitle}</span><button type="button" className="icon-button" onClick={() => setDraft(null)}>×</button></div><div className="form-grid"><label><span>{t.name}</span><input required value={draft.title} onChange={(event) => updateDraft('title', event.target.value)} /></label><label><span>{t.date}</span><input required type="date" value={draft.date} onChange={(event) => updateDraft('date', event.target.value)} /></label><label><span>{t.category}</span><select value={draft.category} onChange={(event) => updateDraft('category', event.target.value as Category)}>{categories.map((entry) => <option key={entry} value={entry}>{t.categoryNames[entry]}</option>)}</select></label><label><span>{t.price}</span><input min="0" step="0.01" type="number" value={draft.price} onChange={(event) => updateDraft('price', Number(event.target.value))} /></label><label className="span-two"><span>{t.source}</span><input value={draft.source} onChange={(event) => updateDraft('source', event.target.value)} placeholder="XGP / 家庭库 / Epic…" /></label><label className="span-two"><span>{t.intro}</span><textarea rows={4} value={draft.description} onChange={(event) => updateDraft('description', event.target.value)} /></label></div><div className="upload-grid"><div><span className="detail-label">{t.cover}</span><div className="upload-cover-box">{draft.cover ? <img src={draft.cover} alt="" /> : <Cover item={{ ...draft, id: draft.id || 'draft' } as TimelineItem} />}<label className="upload-button">{t.uploadCover}<input type="file" accept="image/*" onChange={uploadCover} /></label>{draft.coverFile && <small>{draft.coverFile.name}</small>}</div></div><div><span className="detail-label">{t.gallery}</span><div className="upload-gallery-box">{draft.gallery.map((image, index) => <img key={`${image}-${index}`} src={image} alt="" />)}{draft.galleryFiles.map((file) => <span className="file-chip" key={file.name}>{file.name}</span>)}<label className="upload-button">＋ {t.uploadGallery}<input type="file" accept="image/*" multiple onChange={uploadGallery} /></label></div></div></div><label className="played-check"><input type="checkbox" checked={draft.played} onChange={(event) => updateDraft('played', event.target.checked)} /> <span>{t.playedLabel}</span></label><div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setDraft(null)}>{t.cancel}</button><button className="primary-button" type="submit">{t.save}</button></div></form></div>}
  </div>
}

export default App
