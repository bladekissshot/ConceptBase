import { useEffect, useState } from 'react'
import {
  Layers,
  Code2,
  Palette,
  Box,
  Gamepad2,
  Server,
  PenTool,
  PanelsTopLeft,
  Loader,
  Sparkles,
  FolderOpen,
} from 'lucide-react'
export type Group = { id: string; name: string; count: number; icon: string; description: string }
export type Brief = { id: string; name: string; english: string; summary: string; type: string }
export type Example = {
  type: 'demo' | 'text' | 'image' | 'link'
  title?: string
  content: string
  prompt?: string
  model?: string
}
export type Concept = {
  id: string
  name: string
  summary: string
  description?: string
  aliases?: string[]
  examples?: Example[]
  groups: string[]
}
export type Page = { items: Brief[]; count: number; size: number; matching?: string[] }
const icons: Record<string, typeof Layers> = {
  layers: Layers,
  code: Code2,
  palette: Palette,
  box: Box,
  game: Gamepad2,
  server: Server,
  pen: PenTool,
  layout: PanelsTopLeft,
  loader: Loader,
  sparkles: Sparkles,
}
export function GroupIcon({ g, size = 17 }: { g: { icon: string }; size?: number }) {
  const Icon = Object.hasOwn(icons, g.icon) ? icons[g.icon] : FolderOpen
  return <Icon size={size} />
}
export const cls = (a: boolean) => (a ? 'active' : '')
export function useLocal<T>(key: string, initial: T) {
  const [value, set] = useState<T>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? 'null') ?? initial
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {}
  }, [key, value])
  return [value, set] as const
}
export async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  const r = await fetch('/api/' + path, { signal })
  if (!r.ok) throw new Error(r.status === 404 ? '找不到这篇词条' : '读取本地数据库失败')
  return r.json()
}
export function useApi<T>(path: string) {
  const [res, set] = useState<{ path: string; data?: T; error?: string }>({ path: '' })
  useEffect(() => {
    if (!path) return
    const abort = new AbortController()
    get<T>(path, abort.signal)
      .then((data) => {
        if (!abort.signal.aborted) set({ path, data })
      })
      .catch((e) => {
        if (!abort.signal.aborted) set({ path, error: e.message })
      })
    return () => abort.abort()
  }, [path])
  return res.path === path ? res : { path }
}
export type Route = {
  view?: string
  group?: string
  filters?: string
  q?: string
  id?: string
  page?: string
  flat?: string
  sort?: string
}
export const readRoute = (): Route =>
  Object.fromEntries(new URLSearchParams(location.hash.slice(1)))
export function go(route: Route, replace = false) {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(route)) if (v) p.set(k, v)
  history.replaceState({ ...history.state, y: scrollY }, '')
  const depth = history.state?.depth || 0
  history[replace ? 'replaceState' : 'pushState'](
    { depth: depth + (replace ? 0 : 1), y: route.id ? scrollY : 0 },
    '',
    '#' + p,
  )
  dispatchEvent(new Event('navigate-app'))
}
export const back = (fallback: Route) =>
  history.state?.depth ? history.back() : go(fallback, true)
