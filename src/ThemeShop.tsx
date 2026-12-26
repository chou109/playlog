import { useLayoutEffect, useRef, useState } from 'react'
import './themes.css'
import './motion.css'

const themes = [
  { id: 'p5', zh: '绯红假面', en: 'Crimson Masquerade' },
  { id: 'p3', zh: '月夜深蓝', en: 'Midnight Blue' },
  { id: 'p4', zh: '黄金频道', en: 'Golden Channel' },
] as const
type Theme = typeof themes[number]
const findTheme = (id: string | null) => themes.find((theme) => theme.id === id)

export function ThemeShop({ language }: { language: 'zh' | 'en' }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [saved, setSaved] = useState(() => findTheme(localStorage.getItem('playlog-theme')) ?? themes[0])
  const [preview, setPreview] = useState(() => findTheme(new URLSearchParams(location.search).get('preview')))
  const active = preview ?? saved
  const zh = language === 'zh'
  const shop = zh ? '主题商店' : 'Theme shop'
  const name = (theme: Theme) => `${zh ? '女神异闻录' : 'Persona'} ${theme.id.slice(1)}`

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = active.id
  }, [active])

  function tryTheme(theme?: Theme) {
    dialog.current?.close()
    setPreview(theme)
    const url = new URL(location.href)
    if (theme) url.searchParams.set('preview', theme.id)
    else url.searchParams.delete('preview')
    history.replaceState(history.state, '', url)
  }

  function apply() {
    localStorage.setItem('playlog-theme', active.id)
    setSaved(active)
    tryTheme()
  }

  const cycle = (step: number) => tryTheme(themes[(themes.indexOf(active) + step + themes.length) % themes.length])

  return <>
    <button type="button" className="theme-trigger" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M12 3a9 9 0 0 0 0 18c3 0 3-2 2-3.5S13 14 16 14h2c5 0 3-11-6-11Z" />
        <path d="M7 12h.2M9 8h.2M14 7h.2M17 10h.2" strokeWidth="2.6" strokeLinecap="round" />
      </svg>{shop}
    </button>
    <dialog ref={dialog} className="theme-shop" aria-labelledby="theme-title"
      onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close() }}>
      <div className="shop-content">
        <div className="shop-heading">
          <h2 id="theme-title">{shop}</h2>
          <a href="/themes.html" target="_blank" rel="noopener">{zh ? '并排对比' : 'Compare'} ↗</a>
          <button type="button" className="icon-button" aria-label={zh ? '关闭' : 'Close'} onClick={() => dialog.current?.close()}>×</button>
        </div>
        <div className="theme-grid">
          {themes.map((theme) => (
            <button key={theme.id} type="button" className="theme-option" data-style={theme.id} onClick={() => tryTheme(theme)}>
              <span className="theme-art" aria-hidden="true" />
              <span className="theme-info">
                <strong>{name(theme)}</strong>
                <span>{theme[language]}</span>
                <span className="theme-action">
                  {theme === saved && <b>✓ {zh ? '使用中' : 'Active'}</b>}
                  <span>{zh ? '预览' : 'Preview'} →</span>
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </dialog>
    {preview && <div className="theme-preview" role="group" aria-label={zh ? '主题预览' : 'Theme preview'}>
      <button type="button" onClick={() => cycle(-1)} aria-label={zh ? '上一个主题' : 'Previous theme'}>‹</button>
      <strong aria-live="polite">{name(active)}</strong>
      <button type="button" onClick={() => cycle(1)} aria-label={zh ? '下一个主题' : 'Next theme'}>›</button>
      <button type="button" className="apply-theme" onClick={apply}>{zh ? '应用主题' : 'Apply theme'}</button>
      <button type="button" onClick={() => tryTheme()} aria-label={zh ? '取消预览' : 'Cancel preview'}>×</button>
    </div>}
  </>
}
