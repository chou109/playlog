import { useEffect, useRef } from 'react'
import type { SceneId } from '../shared/themes'
import './scenes.css'

const tau = Math.PI * 2
const wrap = (value: number, size: number) => (value % size + size) % size

export function SceneMark({ id }: { id: SceneId }) {
  const paths = {
    wukong: 'M16 3Q7 11 16 24Q25 11 16 3ZM16 24Q4 23 4 10Q11 11 13 16M16 24Q28 23 28 10Q21 11 19 16M4 25Q16 30 28 25',
    blade: 'M2 7L11 21L30 2L12 28L2 7ZM9 4L14 12L21 5',
    frontier: 'M16 2L20 11L30 12L22 19L25 29L16 23L7 29L10 19L2 12L12 11ZM16 11L20 17L16 21L12 17Z',
    expedition: 'M16 1L20 12L29 16L20 20L16 31L12 20L3 16L12 12ZM8 8A11 11 0 1 1 7.9 8ZM16 11L18 16L16 21L14 16Z',
    wild: 'M16 29V18M16 19Q1 24 3 6Q15 7 16 19ZM16 19Q29 20 29 3Q16 5 16 19ZM9 26H23M9 13L16 19L23 11',
  }
  return <svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
    <path d={paths[id]} />
  </svg>
}

// The art is a still landscape. Wind, precipitation and light are drawn in their own layer.
function paint(ctx: CanvasRenderingContext2D, id: SceneId, hero: boolean, w: number, h: number, t: number) {
  const count = Math.min(hero ? 110 : 190, Math.ceil(w / (hero ? 10 : 8)))
  const rain = id === 'blade'
  const petals = id === 'expedition'
  const leaves = id === 'wild'
  const dust = id === 'frontier'
  ctx.clearRect(0, 0, w, h)
  ctx.globalAlpha = 1
  if (rain) {
    // Lines of different lengths land at staggered intervals, with expanding surface ripples.
    ctx.strokeStyle = '#c3effa'
    for (let i = 0; i < count * 2; i++) {
      const depth = (i * .173) % 1
      const phase = (i * .313 + t * (.9 + depth * 1.3)) % 1
      const end = .7 + .31 * (i * .59 % 1)
      const y = h * end * (hero ? Math.min(1, phase / .85) : phase)
      const x = ((i * .618 % 1) * (w + h * .4)) - y * .36
      const size = (hero ? 9 : 19) + depth * 32
      ctx.globalAlpha = .1 + depth * .5
      ctx.lineWidth = .4 + depth * .8
      ctx.beginPath()
      if (phase < .85 || !hero) {
        ctx.moveTo(x, y)
        ctx.lineTo(x + size * .36, y - size)
      } else {
        ctx.globalAlpha = (1 - phase) * 2
        ctx.ellipse(x - (end * h - y) * .36, end * h, 110 * (phase - .85), 16 * (phase - .85), -.13, 0, tau)
      }
      ctx.stroke()
    }
    return
  }

  for (let i = 0; i < count; i++) {
    const depth = .4 + (i * .729 % 1)
    const a = t * depth + i * 13
    const drift = dust ? 85 : leaves ? 44 : petals ? -18 : 5
    const fall = dust ? -3 : leaves ? 10 : petals ? 32 : -28
    const x = wrap((i * .618 % 1) * w + t * depth * drift + 18 * Math.sin(a), w + 24) - 12
    const y = wrap((i * .423 % 1) * h + t * depth * fall + 9 * Math.sin(a * 1.4), h + 24) - 12
    ctx.globalAlpha = .65 + .32 * Math.cos(a * 1.8)
    if ((leaves || petals) && i % 3 === 0) {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(a + .65 * Math.sin(a))
      ctx.scale(depth * (.45 + .7 * Math.sin(a * 1.9)), depth)
      ctx.fillStyle = leaves ? (i % 2 ? '#a3cf45' : '#527f43') : (i % 2 ? '#b92139' : '#f56a63')
      ctx.beginPath()
      ctx.moveTo(-7, 0)
      ctx.bezierCurveTo(-1, -6, 4, -5, 8, 0)
      ctx.bezierCurveTo(3, 0, 2, 7, -7, 0)
      ctx.fill()
      ctx.strokeStyle = leaves ? '#edffa3' : '#ffb59f'
      ctx.lineWidth = .7
      ctx.stroke()
      ctx.restore()
    } else {
      ctx.fillStyle = leaves ? '#ffffdf' : dust ? '#ffcb73' : petals ? '#ffdb98' : (i % 3 ? '#ffc967' : '#ff762f')
      ctx.beginPath()
      ctx.ellipse(x, y, depth * (dust ? 2.4 : 1.1), depth * (id === 'wukong' ? 2.4 : 1), .25, 0, tau)
      ctx.fill()
      if (i % 5 === 0 && !dust) {
        ctx.globalAlpha *= .18
        ctx.beginPath()
        ctx.arc(x, y, 5 * depth, 0, tau)
        ctx.fill()
      }
    }
  }

  if (leaves && !hero) grass(ctx, w, h, t)
  if (dust) {
    // A small flock soars above the mesa.
    ctx.fillStyle = '#1c140f'
    for (let i = 0; i < 5; i++) {
      const x = (t * (hero ? 23 : 51) + 54 * i + w * (hero ? .52 : .09)) % (w + 170) - 30
      const y = h * (.16 + i * .032) + 7 * Math.sin(t + i)
      const lift = 5 * Math.sin(t * 3 + i) - 2
      ctx.globalAlpha = .82
      ctx.beginPath()
      ctx.moveTo(x - 12, y + lift)
      ctx.quadraticCurveTo(x - 6, y + lift - 2, x, y)
      ctx.quadraticCurveTo(x + 5, y + lift - 2, x + 11, y + lift)
      ctx.lineTo(x, y + 2)
      ctx.fill()
    }
  } else if (leaves || petals) {
    // Wind streamers follow the hillside. Fine, broken lines of gold shimmer on the water.
    ctx.lineWidth = 1.1
    ctx.strokeStyle = leaves ? '#fffff6' : '#ffd890'
    for (let i = 0; i < (leaves ? 3 : 28); i++) {
      const phase = (i * .37 + t * .21) % 1
      const x = leaves ? phase * (w + 380) - 380 : (.43 + .53 * (i * .239 % 1)) * w + phase * 20
      const y = h * (leaves ? .64 + .13 * Math.sin(phase * 6 + i) : .82 + .17 * (i * .133 % 1))
      ctx.globalAlpha = Math.sin(phase * Math.PI) * .6
      ctx.beginPath()
      ctx.moveTo(x, y)
      if (leaves) ctx.bezierCurveTo(x + 90, y + 40, x + 210, y - 80, x + 370, y - 28)
      else ctx.lineTo(x + 24 * Math.sin(phase * Math.PI), y)
      ctx.stroke()
    }
  } else {
    // Fading threads of incense twist up from the shrine.
    const origin = w * (hero ? .834 : .105)
    for (let i = 0; i < 9; i++) {
      ctx.beginPath()
      ctx.strokeStyle = '#fff0da'
      ctx.globalAlpha = .05
      ctx.lineWidth = i / 2 + 2
      for (let j = 0; j < 60; j++) {
        const p = j / 60
        const x = origin + p * (48 * Math.sin(7 * p + t + i * .07) + 96 * p)
        ctx.lineTo(x, h * (.68 - p * .6))
      }
      ctx.stroke()
    }
  }
}

// The gust propagates across the grass in waves. The roots stay planted.
function grass(ctx: CanvasRenderingContext2D, w: number, h: number, t: number) {
  const edge = Math.min(w * .32, 460)
  for (let i = 0; i < 172; i++) {
    const d = (i * .617) % 1
    const base = i % 2 ? edge * d : w - edge * d
    const height = (1 - .87 * d) * (32 + 127 * (i * .272 % 1))
    const wind = Math.sin(2.5 * t - base / 86) * .48 + Math.cos(t * 4 + i * .22) * .14
    const tip = base + height * (.26 + wind)
    const y = h - height * (1 - .38 * wind * wind)
    ctx.globalAlpha = .85
    ctx.fillStyle = ['#287c59', '#4eaa5b', '#8fc443', '#1a6b5b', '#bedb59'][i % 5]
    ctx.beginPath()
    ctx.moveTo(base - 5, h)
    ctx.quadraticCurveTo(base, h - height * .62, tip, y)
    ctx.quadraticCurveTo(base + 9, h - height * .55, base + 4, h)
    ctx.fill()
    if (i % 13 === 0) {
      ctx.fillStyle = '#75e4ff'
      ctx.beginPath()
      for (let j = 0; j < 5; j++) {
        const a = tau * j / 5 + .3 * wind
        ctx.ellipse(tip + 4 * Math.cos(a), y + 4 * Math.sin(a), 5, 2.4, a, 0, tau)
      }
      ctx.fill()
    }
  }
}

export function Weather({ id, hero = false }: { id: SceneId; hero?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const interval = window.top !== window.self || canvas.closest('.theme-art') ? 76 : id === 'blade' ? 24 : 33
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    let visible = false
    let last = 0
    let w = 0
    let h = 0
    function draw(time: number) {
      frame = requestAnimationFrame(draw)
      if (time - last < interval || !w || !h) return
      last = time
      paint(ctx!, id, hero, w, h, time * .001)
    }
    function sync() {
      cancelAnimationFrame(frame)
      if (!document.hidden && !reduced.matches && visible) frame = requestAnimationFrame(draw)
      else ctx!.clearRect(0, 0, w, h)
    }
    const resize = new ResizeObserver(([entry]) => {
      w = entry.contentRect.width
      h = entry.contentRect.height
      const ratio = Math.min(devicePixelRatio, hero ? 2 : 1)
      canvas.width = Math.round(w * ratio)
      canvas.height = Math.round(h * ratio)
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    })
    const view = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync() })
    resize.observe(canvas)
    view.observe(canvas)
    reduced.addEventListener('change', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      cancelAnimationFrame(frame)
      view.disconnect()
      resize.disconnect()
      reduced.removeEventListener('change', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [hero, id])
  return <canvas className="weather" ref={ref} aria-hidden="true" />
}
