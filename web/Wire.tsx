import { useEffect, useRef, useState, ReactNode } from 'react'
import * as THREE from 'three'

export default function Wire({ v, fallback }: { v: number; fallback: ReactNode }) {
  const el = useRef<HTMLCanvasElement>(null)
  const render = useRef<((n: number) => void) | null>(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    const canvas = el.current!
    if (!canvas.getContext('webgl2')) {
      setError(true)
      return
    }
    const renderer = new THREE.WebGLRenderer({ alpha: true, canvas, antialias: true })
    renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 50)
    camera.position.z = 5.5
    const scene = new THREE.Scene()
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(1.25, 0.46, 16, 36),
      new THREE.MeshBasicMaterial({ color: 0x83ffec, wireframe: true }),
    )
    scene.add(mesh)
    const draw = () => renderer.render(scene, camera)
    render.current = (n) => {
      mesh.rotation.set(0.84, (n - 50) * 0.053, 0.4)
      draw()
    }
    const resize = new ResizeObserver(() => {
      camera.aspect = canvas.clientWidth / canvas.clientHeight
      camera.updateProjectionMatrix()
      renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
      draw()
    })
    resize.observe(canvas)
    return () => {
      resize.disconnect()
      mesh.geometry.dispose()
      mesh.material.dispose()
      renderer.dispose()
      render.current = null
    }
  }, [])
  useEffect(() => render.current?.(v), [v])
  return error ? (
    <>
      <div style={{ transform: 'rotate(' + (v - 50) * 1.8 + 'deg)', width: '90%', height: '90%' }}>
        {fallback}
      </div>
      <small style={{ position: 'absolute', bottom: 6, color: 'white' }}>
        WebGL 不可用 · 平面预览
      </small>
    </>
  ) : (
    <canvas ref={el} style={{ width: '100%', height: '100%' }} />
  )
}
