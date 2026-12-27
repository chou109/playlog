import { useLayoutEffect, useRef } from 'react'
import { isScene, themes } from '../shared/themes'
import type { Theme } from '../shared/themes'
import './themes.css'
import './motion.css'
import { Weather } from './Scenery'

type Props = { language: 'zh' | 'en'; active: Theme; onChange: (id: Theme['id']) => void }
export function ThemeShop({ language, active, onChange }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const zh = language === 'zh'
  const shop = zh ? '主题商店' : 'Theme shop'

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = active.id
    document.documentElement.lang = zh ? 'zh-CN' : 'en'
    const url = new URL(location.href)
    if (window.self === window.top && url.searchParams.has('preview')) {
      url.searchParams.delete('preview')
      history.replaceState(history.state, '', url)
    }
  }, [active, zh])

  function apply(theme: Theme) {
    onChange(theme.id)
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
              <span className="theme-art" aria-hidden="true">{isScene(theme.id) && <Weather id={theme.id} hero />}</span>
              <span className="theme-info">
                <strong>{theme[language][0]}</strong>
                <span>{theme[language][1]}</span>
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
