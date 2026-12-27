import type { SceneId } from '../shared/themes'
import { Weather } from './Scenery'

// The ornaments have their own silhouettes and motion, independent of the header artwork.
function Ornaments({ id }: { id: SceneId }) {
  switch (id) {
    case 'wukong':
      return <>
        <svg className="prayer-wheel" viewBox="-150 -150 300 300" fill="none" stroke="currentColor">
          {[138,133,121,91,86,52,15].map(r => <circle key={r} r={r} />)}
          <circle r="127" strokeWidth="7" strokeDasharray="1.2 3.8" />
          {Array.from({ length: 16 }, (_, i) => <g key={i} transform={`rotate(${i * 22.5})`}>
            <path d="M0 21 Q-25 51 0 83 Q25 51 0 21 M0 32 Q-12 53 0 71 Q12 53 0 32" />
            <path d="M0 96 Q-13 102 -5 107 L0 103 L5 107 Q13 102 0 96 M0 108 L3 113 0 117 -3 113Z" fill="currentColor" />
            <circle cy="138" r="3" fill="#311a09" />
          </g>)}
        </svg>
        <svg className="temple-bell" viewBox="0 0 100 475" fill="none" stroke="#e7ab54" strokeWidth="1.5">
          <path d="M50 0V234 M47 0V220" />
          <path d="M48 213 Q62 228 49 238 Q36 226 48 213Z M49 222 Q54 228 49 231 Q44 228 49 222" fill="#781e16" />
          <path d="M35 249 Q50 220 65 249 L70 283 L82 295 Q50 306 18 295 L30 283Z" fill="#351d0d" />
          <path d="M34 255 Q50 264 66 255 M30 282 Q50 292 70 282 M20 292 Q50 300 80 292 M49 260 L58 271 49 282 40 271Z" />
          <g className="clapper">
            <circle cx="50" cy="304" r="6" fill="#efb559" />
            <path d="M50 310V330 M48 322L43 325 47 327 43 330 53 335" />
            <path d="M48 330 Q36 386 42 448 L51 427 60 464 Q53 417 59 356 L53 330Z" fill="#ad2a10" stroke="#cc4218" />
            <path d="M50 338Q41 397 48 441 M52 338Q49 390 55 452" stroke="#f0964b" />
          </g>
        </svg>
        <span className="incense-bank" />
      </>
    case 'blade':
      return <>
        <svg className="rain-lantern" viewBox="0 0 150 590">
          <defs><radialGradient id="lantern-light"><stop stopColor="#ffd179" /><stop offset=".45" stopColor="#ff5d32" /><stop offset="1" stopColor="#bc0714" /></radialGradient></defs>
          <path d="M75 0V240" stroke="#050e11" strokeWidth="7" />
          <path d="M75 0V240" stroke="#8bb6b7" strokeDasharray="3 4" strokeWidth="2" />
          <g className="lamp" stroke="#400c11" strokeWidth="2">
            <rect x="33" y="230" width="84" height="164" rx="38" fill="url(#lantern-light)" />
            <path d="M60 234 C35 258 35 367 60 389 M90 234 C115 258 115 367 90 389" fill="none" />
            {Array.from({ length: 12 }, (_, i) => <path key={i} d={`M34 ${255 + 10*i}q41 13 82 0`} stroke="#3d0711" opacity=".45" fill="none" />)}
            <path d="M41 228H109V241H41Z M41 383H109V396H41Z" fill="#112024" stroke="#f86d37" />
            <path fill="#29090c" d="M72 275 L64 305 87 286 74 325 93 311 66 357 77 325 56 338Z" />
          </g>
          <g className="lantern-tail" fill="#aa141c">
            <path d="M73 394 L78 394 78 419 87 557 76 540 71 574 65 525 68 432Z" />
            <path d="M72 406V563 M77 414L82 550 M69 426L65 564" stroke="#fc4225" fill="none" />
            <circle cx="75" cy="415" r="7" stroke="#da872e" />
          </g>
        </svg>
        <span className="storm-light" />
      </>
    case 'frontier':
      return <>
        <span className="prairie-dust" />
        <div className="tumbleweed">
          <svg viewBox="-60 -60 120 120" fill="none" stroke="currentColor" strokeWidth="2">
            {Array.from({ length: 17 }, (_, i) => <path key={i} transform={`rotate(${21*i}) scale(${1-(i*13%5)*.055})`}
              d="M-28 34 Q44 2 7-35 L-6 -53 M15-24 Q18-38 11-54 M14-33 L28-49 M8-24 Q-14 0 -21-28 Q-27-47-1-43 L12-38 M-19-26 L-33-42 M-1-10 L-9-30 M-3 8 L-18-11" />)}
          </svg>
        </div>
      </>
    case 'expedition':
      return <>
        <svg className="orrery" viewBox="-175 -175 350 350" fill="none" stroke="currentColor">
          <circle r="160" strokeDasharray="54 4 2 4" />
          <circle r="150" strokeWidth="7" strokeDasharray="1 5.28" />
          <circle r="136" />
          <g className="equinox">
            <circle r="116" strokeDasharray="6 7" />
            <ellipse rx="54" ry="132" transform="rotate(32)" />
            <ellipse rx="54" ry="132" transform="rotate(-32)" />
            {Array.from({ length: 8 }, (_, i) => <g key={i} transform={`rotate(${i * 45})`}>
              <path d="M0 18L-14 46 0 140 14 46Z M0 32V129" />
              <path d="M0 130L5 151 0 170 -5 151Z" fill="currentColor" />
              <circle cy="86" r="4" fill="#a13742" />
            </g>)}
          </g>
          <path d="M0 -19 L4 -4 19 0 4 4 0 19 -4 4 -19 0 -4 -4Z" fill="currentColor" />
        </svg>
        <span className="lumiere-surge" />
      </>
    case 'wild':
      return <>
        <svg className="sky-gust" viewBox="0 0 470 120" fill="none" stroke="#ffffed" strokeLinecap="round">
          <path d="M1 83 C153 25 267 155 299 50 C310 10 242 15 263 52 C284 91 333 15 460 33" strokeWidth="2.5" />
          <path d="M73 70 C112 71 184 113 245 95 M334 35 Q361 23 400 25" />
        </svg>
        <span className="meadow-light" />
      </>
  }
}

export function World({ id }: { id: SceneId }) {
  return <><Ornaments id={id} /><Weather id={id} /></>
}
