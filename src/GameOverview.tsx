import type { CSSProperties } from 'react'
import type { Theme } from '../shared/themes'
import type { Summary } from './api'
import { SceneMark, Weather } from './Scenery'
import './gameOverview.css'

type Props = {
  skin: Theme
  language: 'zh' | 'en'
  summary: Summary
  amount: string
  backlogSpend: { label: string; amount: string; share: string }
  labels: { title: string; total: string; games: string; unplayed: string; records: string }
}

export function GameOverview({ skin, language, summary, amount, backlogSpend, labels }: Props) {
  const { games, unplayed, records } = summary
  const ratio = games ? Math.round(unplayed / games * 100) : 0
  const [name, location] = skin[language]
  const zh = language === 'zh'
  const count = `${records} ${!zh && records === 1 ? 'record' : labels.records}`
  const title = <h1 aria-label={labels.title}>{Array.from(labels.title, (letter, i) => <span key={i}>{letter}</span>)}</h1>
  const spending = <div className="backlog-spend">
    <span>{backlogSpend.label}</span>
    <b>{backlogSpend.amount}</b>
    <small>{backlogSpend.share}</small>
  </div>

  switch (skin.id) {
    case 'wukong':
      return <section className="sutra">
        <div className="hero-art" aria-hidden="true" />
        <Weather id="wukong" hero />
        <div className="sutra-name">
          <p>{name}</p>{title}<b aria-hidden="true">{zh ? '山行' : 'PL'}</b>
        </div>
        <div className="sutra-ledger">
          <h2><SceneMark id="wukong" />{location}</h2>
          <p>{labels.total} <small>〔 {count} 〕</small></p>
          <strong>{amount}</strong>
          {spending}
          <dl>
            <div><dt>{labels.games}</dt><dd>{games}</dd></div>
            <div><dt>{labels.unplayed}</dt><dd>{unplayed} <small>{ratio}%</small></dd></div>
          </dl>
        </div>
      </section>
    case 'blade':
      return <section className="mission">
        <div className="hero-art" aria-hidden="true" />
        <Weather id="blade" hero />
        <div className="mission-name">
          <p><SceneMark id="blade" />{name}</p>
          {title}
          <small>{location}</small>
        </div>
        <section className="mission-report">
          <p>{labels.total}<span>{count}</span></p>
          <strong>{amount}</strong>
          {spending}
          <div className="blade-meter">
            <p>{labels.games}<b>{games}</b></p>
            <div><i style={{ width: (records ? games / records * 100 : 0) + '%' }} /></div>
          </div>
          <div className="blade-meter">
            <p>{labels.unplayed}<small>{ratio}%</small><b>{unplayed}</b></p>
            <div><i style={{ width: ratio + '%' }} /></div>
          </div>
        </section>
      </section>
    case 'frontier':
      return <section className="gazette">
        <header className="gazette-name">
          <p><SceneMark id="frontier" />{name}</p>
          {title}
          <p>{location}<SceneMark id="frontier" /></p>
        </header>
        <div className="canyon">
          <div className="hero-art" aria-hidden="true" />
          <Weather id="frontier" hero />
          <div className="ledger-slip">
            <p>{labels.total}<small>{count}</small></p>
            <strong>{amount}</strong>
            {spending}
            <dl>
              <div><dt>{labels.games}</dt><dd>{games}</dd></div>
              <div><dt>{labels.unplayed} <small>({ratio}%)</small></dt><dd>{unplayed}</dd></div>
            </dl>
          </div>
        </div>
      </section>
    case 'expedition':
      return <>
        <aside className="expedition-book">
          <div className="expedition-name"><SceneMark id="expedition" />{name}</div>
          <section className="compass" style={{ '--remaining': ratio * 3.6 + 'deg' } as CSSProperties}>
            <span>{labels.unplayed}</span><strong>{unplayed}</strong><small>{ratio}%</small>
          </section>
          <div className="book-entries">
            <span>{labels.games} <b>{games}</b></span>
            <div><small>{labels.total}</small><strong>{amount}</strong><em>{count}</em></div>
            {spending}
          </div>
        </aside>
        <section className="painted-sky">
          <div className="hero-art" aria-hidden="true" />
          <Weather id="expedition" hero />
          <div className="expedition-title">{title}<p>{location}</p></div>
        </section>
      </>
    case 'wild': {
      const percent = games ? 100 - ratio : 0
      return <section className="field-view">
        <div className="hero-art" aria-hidden="true" />
        <Weather id="wild" hero />
        <div className="field-hud">
          <div className="field-status">
            <div className="field-hearts" title={zh ? `已玩 ${percent}%` : `${percent}% played`} aria-hidden="true">
              {Array.from({ length: 10 }, (_, i) => <i key={i} style={{ '--fill': Math.min(100, Math.max(0, (percent - i * 10) * 10)) + '%' } as CSSProperties} />)}
            </div>
            <span>{labels.games} <b>{games}</b></span>
            <span>{labels.unplayed} <b>{unplayed}</b> <small>{ratio}%</small></span>
          </div>
          <div className="rupee-pouch">
            <span>{labels.total}</span><strong>{amount}</strong><small>{count}</small>
            {spending}
          </div>
          <div className="field-title"><p><SceneMark id="wild" />{name}</p>{title}<em>{location}</em></div>
          <div className="wind-compass" aria-hidden="true"><span>N</span><i /></div>
        </div>
      </section>
    }
    default: return null
  }
}
