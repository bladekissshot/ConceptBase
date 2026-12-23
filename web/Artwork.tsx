import { useEffect, useRef } from 'react'

// Project a trefoil tube onto a small canvas. A depth buffer resolves crossings
// while the lighting palette keeps the illustration independent of WebGL.
let knotPixels: ImageData | undefined
function Knot() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext('2d')!,
      n = canvas.width
    if (knotPixels) {
      ctx.putImageData(knotPixels, 0, 0)
      return
    }
    const data = ctx.createImageData(n, n),
      z = new Float32Array(n * n).fill(-1e3)
    const front = new Int16Array(n * n).fill(-1)
    const point = (t: number) => {
      let a = t + 0.36,
        r = 2 + 0.91 * Math.cos(3 * t)
      return [r * Math.sin(2 * a), -r * Math.cos(2 * a), 1.22 * Math.sin(3 * t)]
    }
    const scale = n / 7.9,
      rad = 0.76 * scale
    const steps = 960
    for (let i = 0; i < steps; i++) {
      let t = (i * Math.PI * 2) / steps,
        [x, y, h] = point(t)
      let cx = n * 0.5 + x * scale,
        cy = n * 0.475 + y * scale
      for (let v = Math.floor(cy - rad); v <= cy + rad; v++)
        for (let u = Math.floor(cx - rad); u <= cx + rad; u++) {
          let nx = (u - cx) / rad,
            ny = (v - cy) / rad,
            nz2 = 1 - nx * nx - ny * ny
          if (nz2 < 0) continue
          let nz = Math.sqrt(nz2),
            depth = h + 0.76 * nz,
            k = v * n + u
          if (z[k] >= depth) continue
          z[k] = depth
          front[k] = i
        }
    }
    // Shade only the visible surface, once per pixel.
    for (let k = 0; k < n * n; k++) {
      if (front[k] < 0) continue
      const t = (front[k] * Math.PI * 2) / steps,
        [x, y, h] = point(t)
      const nx = ((k % n) - n * 0.5 - x * scale) / rad,
        ny = (Math.floor(k / n) - n * 0.475 - y * scale) / rad,
        nz = (z[k] - h) / 0.76
      let l = Math.max(0, nz * 0.68 - ny * 0.65 - nx * 0.32)
      let a = Math.max(0, nz * 0.6 - ny * 0.72 + nx * 0.35)
      let rim = (1 - nz) ** 2
      let shine =
        115 * l ** 18 +
        110 * a ** 16 +
        145 * rim +
        55 * Math.max(0, nx * 0.58 + ny * 0.74 + nz * 0.29) ** 12
      let warm = (1 + Math.sin(3 * t + nx * 1.6 + ny * 1.4)) / 2
      let light = 0.8 + 0.17 * h + 0.15 * nz
      data.data[k * 4] = (98 + 50 * l + 73 * warm) * light + shine
      data.data[k * 4 + 1] = (84 + 46 * l + 48 * (1 - warm)) * light + shine
      data.data[k * 4 + 2] = (239 + 16 * l) * Math.min(1, light + 0.2) + shine
      data.data[k * 4 + 3] = 255
    }
    knotPixels = data
    ctx.putImageData(data, 0, 0)
  }, [])
  return <canvas width="456" height="456" ref={ref} />
}

function Blocks() {
  return (
    <svg viewBox="0 0 300 260" fill="none">
      <defs>
        {['#9fa5ff #644aec #5135db', '#cfeaff #88bcff #8463ff', '#fcfcff #e3ddff #999bff'].map(
          (a, i) => (
            <linearGradient id={'slab' + i} key={i} x1="0%" y1="12%" x2="92%" y2="84%">
              {a.split(' ').map((c, j) => (
                <stop key={j} offset={j / 2} stopColor={c} />
              ))}
            </linearGradient>
          ),
        )}
        <linearGradient id="edge">
          <stop stopColor="#e4eaff" />
          <stop offset=".22" stopColor="#abafff" />
          <stop offset=".48" stopColor="#f9ffff" />
          <stop offset=".54" stopColor="#ada5ff" />
          <stop offset=".94" stopColor="#7764ef" />
          <stop offset="1" stopColor="#eeeaff" />
        </linearGradient>
        <filter id="haze" x="-40%" y="-50%" width="180%" height="200%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
        <path
          id="face"
          d="M55 107 Q45 101 56 94 L144 47 Q153 42 165 48 L241 88 Q254 95 242 102 L154 150 Q144 155 134 150Z"
        />
      </defs>
      <g transform="rotate(-8 150 130)">
        <use
          href="#face"
          transform="translate(0 98)"
          fill="#8e7af0"
          opacity=".32"
          filter="url(#haze)"
        />
        {[0, 1, 2].map((i) => (
          <g key={i} transform={'translate(0 ' + (68 - i * 41) + ')'}>
            <path
              d="M51 101 L51 113 Q51 117 57 121 L134 164 Q144 169 154 164 L242 116 Q248 113 248 109 L248 95 L151 86Z"
              fill={i === 0 ? '#5635db' : 'url(#edge)'}
              opacity=".91"
              stroke="#fff"
            />
            <use
              href="#face"
              fill={'url(#slab' + i + ')'}
              stroke="white"
              strokeWidth="1.5"
              opacity={i === 2 ? 0.87 : 1}
            />
            {i < 2 && (
              <use
                href="#face"
                transform="translate(21 -3) scale(.86)"
                fill="#4c2ade"
                opacity=".65"
                filter="url(#haze)"
              />
            )}
            {i === 2 && (
              <>
                <path
                  d="m75 97 76-41q4-2 10 1l60 32"
                  stroke="#fff"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                />
                <path d="m62 112 72 40" stroke="white" strokeWidth="1.2" />
              </>
            )}
          </g>
        ))}
      </g>
    </svg>
  )
}
export function Artwork() {
  return (
    <div className="art" aria-hidden="true">
      <div className="left">
        <Blocks />
        <i className="orb" />
        <i className="spark" />
      </div>
      <div className="right">
        <Knot />
        <i className="orb" />
        <i className="spark" />
      </div>
    </div>
  )
}
