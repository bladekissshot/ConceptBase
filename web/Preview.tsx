import { lazy, Suspense, useId } from 'react'
import {
  Mountain,
  Box,
  Layers,
  FileCode2,
  Cloud,
  ShieldCheck,
  ArrowRight,
  Database,
  Repeat2,
  Timer,
  Quote,
  Eye,
  MapPin,
  Folder,
  Clapperboard,
} from 'lucide-react'
import './preview.css'
const Wire = lazy(() => import('./Wire'))
const mountainPaths = [
  'M-65 143L-17 113 8 119 39 98 67 107 121 68 156 96 181 104 205 97 259 116 302 94 322 103 349 91 399 114 457 117',
  'M-65 132L5 103 37 113 77 100 102 110 141 124 166 128 193 117 217 119 260 90 278 99 300 96 319 114 372 103 450 116',
  'M-65 144L-4 119 24 123 75 145 112 136 134 142 164 144 215 132 240 137 270 125 298 130 337 111 386 122 430 118',
  'M-65 120L-4 111 20 124 93 152 125 151 159 165 223 152 258 157 343 131 394 148 438 121',
  'M-65 166L20 152 92 164 149 186 228 166 255 163 282 146 328 141 375 114 450 154',
]
function Mountains({ value }: { value: number }) {
  const id = useId()
  return (
    <svg viewBox="0 0 360 200" preserveAspectRatio="xMidYMid slice" className="panorama">
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor="#709dff" />
          <stop offset=".45" stopColor="#ffccc5" />
          <stop offset=".61" stopColor="#ffe5b0" />
        </linearGradient>
        <path id={id + 't'} d="M0 0l-4 13 2-1-5 10 3-2-5 12h18L4 20l3 2-5-10 2 1Z" />
      </defs>
      <rect width="360" height="200" fill={'url(#' + id + ')'} />
      <circle cx="222" cy="81" r="29" fill="#ffdfb2" opacity=".38" />
      <circle cx="222" cy="81" r="24" fill="#fffbd7" />
      <path
        d="M0 61h58l21 2h-102M243 69h59l-40 2h-50M83 84h99l-18 2h-48"
        fill="#ffe9da"
        opacity=".66"
      />
      {mountainPaths.map((d, i) => (
        <g
          key={i}
          style={{ transform: 'translateX(' + (value - 50) * 0.19 * (i + 1) + 'px)' }}
          fill={['#a692ce', '#7d7ccc', '#5061ad', '#2b478b', '#172e62'][i]}
        >
          <path d={d + 'V223H-65Z'} />
          {i === 4 &&
            Array.from({ length: 103 }, (_, j) => {
              const x = j * 5 - 70,
                y = 180 - 37 * Math.cos((x + 34) / 64) - 22 * Math.sin(x / 43),
                s = (0.26 + Math.sin(j * 56) ** 2 * 0.68) * (0.44 + Math.abs(x - 164) / 170)
              return (
                <g key={j}>
                  <path d={'M' + (x - 2) + ' ' + y + 'h4v80h-4Z'} />
                  <use
                    href={'#' + id + 't'}
                    transform={'translate(' + x + ',' + (y - 24 * s) + ') scale(' + s + ')'}
                  />
                </g>
              )
            })}
        </g>
      ))}
      <path
        d="M153 53q6-2 9 4 2-7 9-8M139 40q6-1 8 3 1-5 6-6M175 64q4-1 6 3 2-5 5-5"
        fill="none"
        stroke="#484172"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  )
}
const rnd = (i: number) => Math.abs(Math.sin(38.232 * i) * 3581) % 1
function Diagram({ mode, v }: { mode: string; v: number }) {
  switch (mode) {
    case 'bezier':
      return (
        <svg viewBox="0 0 360 200" className="chart" fill="none" stroke="#7852fa" strokeWidth="4">
          <path
            d={'M60 159L110 ' + (145 - v * 1.4) + 'M300 41L235 93'}
            strokeWidth="2"
            strokeDasharray="5 4"
          />
          <path d={'M60 159 C110 ' + (145 - v * 1.4) + ' 235 93 300 41'} />
          {[
            [60, 159],
            [110, 145 - v * 1.4],
            [235, 93],
            [300, 41],
          ].map(([x, y], i) => (
            <circle
              key={i}
              cx={x}
              cy={y}
              r="6"
              strokeWidth="3"
              fill={i % 3 ? 'white' : '#7852fa'}
            />
          ))}
        </svg>
      )
    case 'particles':
      return (
        <svg viewBox="0 0 360 200" className="dust">
          {Array.from({ length: Math.round(70 + 8 * v) }, (_, i) => {
            let x = rnd(i) * 390 - 14,
              y =
                93 +
                Math.sin(x / 74 + 1) * 41 +
                (rnd(i + 341) - 0.5) * (i % 4 ? rnd(i + 23) * 120 : 234)
            return (
              <circle
                key={i}
                cx={x}
                cy={y}
                r={0.4 + rnd(i + 3) ** 4 * 2}
                fill={['#8cfbff', '#ffbcfb', '#a790ff', '#fff'][i % 4]}
                opacity={rnd(i + 5) + 0.25}
              />
            )
          })}
        </svg>
      )
    case 'wire':
      return (
        <svg
          className="chart"
          viewBox="-180 -100 360 200"
          fill="none"
          stroke="#67f3e4"
          strokeWidth=".9"
        >
          <g transform="rotate(-25)">
            {Array.from({ length: 42 }, (_, i) => {
              let a = (i * Math.PI) / 21
              return (
                <ellipse
                  key={i}
                  rx="32"
                  ry="26"
                  cx={Math.cos(a) * 83}
                  cy={Math.sin(a) * 47}
                  transform={
                    'rotate(' + a * 57 + ' ' + Math.cos(a) * 83 + ' ' + Math.sin(a) * 47 + ')'
                  }
                />
              )
            })}
          </g>
        </svg>
      )
  }
}
const glyphs: Record<string, typeof Box> = {
  cache: Database,
  queue: ArrowRight,
  idem: ShieldCheck,
  limit: Timer,
  irony: Quote,
  foreshadow: Eye,
  environment: MapPin,
  loop: Repeat2,
  loading: Cloud,
  frontend: FileCode2,
  ui: Layers,
  game: Mountain,
  writing: Clapperboard,
  home: Folder,
}
export function Preview({
  id,
  v = 50,
  live = false,
  paused = false,
}: {
  id: string
  v?: number
  live?: boolean
  paused?: boolean
}) {
  const Icon = glyphs[id] || Box
  function draw() {
    switch (id) {
      case 'glass':
        return (
          <>
            <i />
            <i />
            <i />
            <div className="credit" style={{ backdropFilter: 'blur(' + v * 0.25 + 'px)' }}>
              <strong>Glass</strong>
              <b />
              <span>••••　 ••••　 ••••　 0824</span>
            </div>
          </>
        )
      case 'skeleton':
      case 'static':
      case 'whitespace':
        return (
          <div
            className="mock"
            style={{
              padding: id === 'whitespace' ? v * 0.24 + '%' : undefined,
              animationDuration: 3.4 - v * 0.029 + 's',
            }}
          >
            <div />
            <b />
            <b />
            <i />
            <i />
            <i />
          </div>
        )
      case 'bloom':
        return (
          <>
            <div className="floor" />
            <div
              className="ring"
              style={{
                filter:
                  'brightness(' +
                  (0.66 + v * 0.008) +
                  ') drop-shadow(0 0 ' +
                  v * 0.06 +
                  'px #d261ff) drop-shadow(0 0 ' +
                  v * 0.23 +
                  'px #b112ff)',
              }}
            />
            <div className="reflection" style={{ opacity: v / 100 }} />
          </>
        )
      case 'parallax':
        return <Mountains value={v} />
      case 'mesh':
        return <div className="silk" style={{ filter: 'hue-rotate(' + (v - 50) * 3 + 'deg)' }} />
      case 'dof':
        return (
          <>
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <i
                key={i}
                style={{
                  filter: 'blur(' + Math.abs([39, 52, 100, 89, 0, 13, 87][i] - v) * 0.14 + 'px)',
                }}
              />
            ))}
          </>
        )
      case 'wire':
        if (live)
          return (
            <Suspense fallback={<Diagram mode={id} v={v} />}>
              <Wire v={v} fallback={<Diagram mode={id} v={v} />} />
            </Suspense>
          )
        return <Diagram mode={id} v={v} />
      case 'particles':
      case 'bezier':
        return <Diagram mode={id} v={v} />
      case 'tabs':
        return (
          <div className="tabset">
            <div>
              {['概览', '活动', '成员'].map((t, i) => (
                <span key={i} className={Math.round(v / 50) == i ? 'sel' : ''}>
                  {t}
                </span>
              ))}
            </div>
            <p>{['项目概览', '最近活动', '项目成员'][Math.round(v / 50)]}</p>
            <i />
          </div>
        )
      case 'progress':
        return (
          <div className="meter">
            {v === 100 ? '上传完成' : '正在上传'} <span>{v}%</span>
            <div>
              <i style={{ width: v + '%' }} />
            </div>
          </div>
        )
      case 'typewriter':
        return <strong style={{ animationDuration: 6 - v * 0.05 + 's' }}>Hello, world!</strong>
      case 'shadow':
        return (
          <div
            style={{
              transform: 'translateY(' + -v * 0.18 + '%)',
              boxShadow: '0 ' + v * 0.33 + 'px ' + (v * 0.57 + 2) + 'px #36476a59',
            }}
          >
            <Layers />
          </div>
        )
      case 'noise':
        return (
          <svg width="100%" height="100%" style={{ opacity: v * 0.009 }}>
            <filter id="grain">
              <feTurbulence
                type="fractalNoise"
                baseFrequency=".86"
                numOctaves="3"
                stitchTiles="stitch"
              />
            </filter>
            <rect width="100%" height="100%" filter="url(#grain)" />
          </svg>
        )
      case 'split':
        return (
          <b style={{ textShadow: v * 0.04 + 'px 1px #fe005b, -' + v * 0.04 + 'px -1px cyan' }}>
            CHROMA
          </b>
        )
      default:
        return (
          <div className="glyph">
            <Icon size="48%" strokeWidth={1.6} />
          </div>
        )
    }
  }
  return (
    <div
      aria-hidden="true"
      className={'preview p-' + id + (live ? ' live' : '') + (paused ? ' paused' : '')}
    >
      {draw()}
    </div>
  )
}
