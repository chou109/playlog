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
  const [active, setActive] = useState(() => {
    const preview = window.self !== window.top && findTheme(new URLSearchParams(location.search).get('preview'))
    return preview || findTheme(localStorage.getItem('playlog-theme')) || themes[0]
  })
  const zh = language === 'zh'
  const shop = zh ? '主题商店' : 'Theme shop'
  const name = (theme: Theme) => `${zh ? '女神异闻录' : 'Persona'} ${theme.id.slice(1)}`

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = active.id
    const url = new URL(location.href)
    if (window.self === window.top && url.searchParams.has('preview')) {
      url.searchParams.delete('preview')
      history.replaceState(history.state, '', url)
    }
  }, [active])

  function apply(theme: Theme) {
    localStorage.setItem('playlog-theme', theme.id)
    setActive(theme)
    dialog.current?.close()
  }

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
            <button key={theme.id} type="button" className="theme-option" data-style={theme.id} aria-pressed={theme === active} onClick={() => apply(theme)}>
              <span className="theme-art" aria-hidden="true" />
              <span className="theme-info">
                <strong>{name(theme)}</strong>
                <span>{theme[language]}</span>
                <span className="theme-action">
                  {theme === active ? <b>✓ {zh ? '使用中' : 'Active'}</b> : <span>{zh ? '应用主题' : 'Apply theme'} →</span>}
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </dialog>
  </>
}
