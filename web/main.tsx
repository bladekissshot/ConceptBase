import { useState, useLayoutEffect, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Compass,
  Bookmark,
  Library,
  Shuffle,
  Sun,
  Moon,
  Search,
  X,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  SlidersHorizontal,
} from 'lucide-react'
import {
  type Route,
  type Page,
  type Group,
  GroupIcon,
  cls,
  get,
  useApi,
  useLocal,
  readRoute,
  go,
  back,
} from './library'
import { Artwork } from './Artwork'
import { Detail } from './Detail'
import { Preview } from './Preview'
import './app.css'
function Empty({ msg, action, title }: { msg: string; action: () => void; title: string }) {
  return (
    <div className="empty">
      <Search size={30} />
      <h3>{msg}</h3>
      <button className="chip" onClick={action}>
        {title}
      </button>
    </div>
  )
}

function Filters({
  groups,
  selected,
  set,
}: {
  groups: Group[]
  selected: string[]
  set: (ids: string[]) => void
}) {
  const [open, toggle] = useState(false),
    ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const outside = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) toggle(false)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') toggle(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', esc)
    }
  }, [open])
  return (
    <div ref={ref} className="filter">
      <button
        aria-expanded={open}
        className={'filterBtn ' + cls(selected.length > 0)}
        title="筛选"
        onClick={() => toggle(!open)}
      >
        <SlidersHorizontal size={16} />
        <span>筛选{selected.length ? ' ' + selected.length : ''}</span>
      </button>
      {open && (
        <div className="popover">
          <div className="line">
            <b>同时属于</b>
            <button onClick={() => set([])}>清空</button>
          </div>
          <p>包含子集合中的概念</p>
          {groups.map((g) => (
            <label key={g.id}>
              <input
                type="checkbox"
                checked={selected.includes(g.id)}
                onChange={(e) =>
                  set(e.target.checked ? [...selected, g.id] : selected.filter((s) => s !== g.id))
                }
              />
              {g.name}
              <small>{g.count}</small>
            </label>
          ))}
          <button className="done" onClick={() => toggle(false)}>
            完成
          </button>
        </div>
      )}
    </div>
  )
}
function App() {
  const [route, change] = useState(readRoute)
  const { data: menu, error: groupError } = useApi<{
    groups: Group[]
    home: { id: string; name: string; type: string; icon: string }[]
  }>('groups')
  const groups = menu?.groups ?? []
  const [night, setNight] = useLocal('night', false),
    [saved, setSaved] = useLocal<string[]>('saved', []),
    [list, setList] = useLocal('list', false)
  const search = useRef<HTMLInputElement>(null)
  const [term, type] = useState(route.q || '')
  const [randomError, warn] = useState('')
  const [composing, compose] = useState(false)
  const [restoring, restore] = useState<number | null>(null)
  const group = groups.find((g) => g.id === route.group)
  const direct = !!route.group && !route.flat
  const fav = route.view === 'saved',
    library = route.view === 'collections',
    home = !fav && !library && !route.group
  const filters = route.filters?.split(',').filter(Boolean) || []
  const page = Math.max(1, Number(route.page) || 1)
  const req = new URLSearchParams({
    page: String(page),
    q: route.q || '',
    groups: route.group && !direct ? route.group : filters.join(','),
    direct: direct ? route.group! : '',
    sort: route.sort || '',
  })
  if (fav) req.set('ids', saved.join(','))
  const { data, error } = useApi<Page>(library ? '' : 'concepts?' + req)
  const nav = menu?.home ?? []
  const links = [
    ['', '概念图鉴', Compass],
    ['collections', '集合', Library],
    ['saved', '我的收藏', Bookmark],
  ] as const
  const toggleSave = (id: string) => {
    const on = saved.includes(id)
    setSaved(on ? saved.filter((s) => s !== id) : [...saved, id])
    if (fav && on && data?.items.length === 1 && page > 1)
      go({ ...route, page: String(page - 1) }, true)
  }
  const navigateSearch = (value: string, replace = false) => {
    type(value)
    go({ q: value, filters: route.filters }, replace)
  }
  useEffect(() => {
    history.scrollRestoration = 'manual'
    const navigate = () => {
      const r = readRoute()
      change(r)
      type(r.q || '')
      restore(history.state?.y || 0)
    }
    const shortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        const focus = () => {
          search.current?.focus()
          search.current?.select()
        }
        if (!search.current || readRoute().id) {
          go({})
          requestAnimationFrame(focus)
        } else focus()
      }
    }
    addEventListener('popstate', navigate)
    addEventListener('navigate-app', navigate)
    addEventListener('keydown', shortcut)
    return () => {
      removeEventListener('popstate', navigate)
      removeEventListener('navigate-app', navigate)
      removeEventListener('keydown', shortcut)
    }
  }, [])
  useLayoutEffect(() => {
    if (restoring !== null && groups.length && (library || data || error)) {
      window.scrollTo(0, restoring)
      restore(null)
    }
  }, [restoring, groups, library, data, error])
  useEffect(() => {
    if (!home || composing || term === (route.q || '')) return
    const t = setTimeout(() => {
      navigateSearch(term, true)
    }, 260)
    return () => clearTimeout(t)
  }, [term, home, route.q, composing])
  useEffect(() => {
    document.documentElement.classList.toggle('dark', night)
  }, [night])
  async function random() {
    try {
      const { count: n, size } = await get<Page>('concepts')
      if (!n) {
        warn('概念库为空')
        return
      }
      const idx = Math.floor(Math.random() * n),
        r = await get<Page>('concepts?page=' + (Math.floor(idx / size) + 1))
      warn('')
      go({ ...route, id: r.items[idx % r.size].id })
    } catch {
      warn('暂时无法读取概念，请稍后重试')
    }
  }
  const choose = (ids: string[]) => go({ ...route, filters: ids.join(','), page: '' })
  const tiles = (gs: Group[]) => (
    <div className="groupGrid">
      {gs.map((g) => (
        <button className="tile" key={g.id} onClick={() => go({ group: g.id })}>
          <GroupIcon g={g} size={23} />
          <div>
            <b>{g.name}</b>
            <span>{g.description || '浏览集合'}</span>
          </div>
          <small>{g.count} 个概念</small>
        </button>
      ))}
    </div>
  )
  const failure = error || groupError
  return (
    <>
      <header>
        <div className="wrap headerRow">
          <button className="brand" onClick={() => go({})}>
            <img src="/mark.svg" alt="" />
            ConceptBase
          </button>
          <nav>
            {links.map(([key, text, Icon]) => (
              <button
                key={key}
                className={cls(
                  key === 'collections' ? library || !!route.group : key === 'saved' ? fav : home,
                )}
                onClick={() => go({ view: key })}
              >
                <Icon size={17} />
                {text}
              </button>
            ))}
          </nav>
          <div className="actions">
            <button title="随机探索" onClick={random}>
              <Shuffle size={17} />
              <span>随机探索</span>
            </button>
            <i />
            <button title={night ? '浅色模式' : '深色模式'} onClick={() => setNight(!night)}>
              {night ? <Sun /> : <Moon />}
            </button>
            <a
              title="GitHub 仓库"
              href="https://github.com/bladekissshot/ConceptBase"
              target="_blank"
              rel="noreferrer"
            >
              <svg
                viewBox="0 0 24 24"
                width="21"
                height="21"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M12 .8A11.5 11.5 0 0 0 8.4 23.2c.6.1.8-.3.8-.6v-2.2c-3.4.7-4.1-1.4-4.1-1.4-.5-1.4-1.3-1.8-1.3-1.8-1.1-.7.1-.7.1-.7 1.2.1 1.9 1.3 1.9 1.3 1.1 1.9 2.9 1.4 3.5 1.1.1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-6a4.7 4.7 0 0 1 1.2-3.2 4.4 4.4 0 0 1 .1-3.3s1-.3 3.3 1.2a11 11 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.4 1.1.4 2.2.1 3.3a4.7 4.7 0 0 1 1.2 3.2c0 4.7-2.8 5.7-5.5 6 .5.4.8 1.1.8 2.2v3.1c0 .3.2.7.8.6A11.5 11.5 0 0 0 12 .8Z" />
              </svg>
            </a>
          </div>
        </div>
      </header>
      {home && (
        <section className="hero">
          <Artwork />
          <h1>
            你想要的效果，<em>叫什么？</em>
          </h1>
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault()
              navigateSearch(term, true)
            }}
          >
            <Search size={22} />
            <input
              maxLength={128}
              ref={search}
              value={term}
              placeholder="搜索概念、术语，或描述你想要的效果…"
              aria-label="搜索概念"
              onCompositionStart={() => compose(true)}
              onCompositionEnd={(e) => {
                compose(false)
                type(e.currentTarget.value)
              }}
              onChange={(e) => type(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') navigateSearch('', true)
              }}
            />
            {term ? (
              <button type="button" title="清空搜索" onClick={() => navigateSearch('', true)}>
                <X />
              </button>
            ) : (
              <kbd>Ctrl K</kbd>
            )}
          </form>
          <div className="hot">
            热门搜索
            {['玻璃拟态', '骨架屏', '泛光', '视差滚动', '景深'].map((w) => (
              <button key={w} onClick={() => go({ q: w })}>
                {w}
              </button>
            ))}
          </div>
        </section>
      )}
      <main className="wrap">
        {randomError && <p role="alert">{randomError}</p>}
        {home ? (
          <div className="toolbar">
            <div className="categories">
              <button className={cls(!filters.length)} onClick={() => choose([])}>
                <LayoutGrid />
                全部
              </button>
              {nav.map((g) =>
                g.type === 'concept' ? (
                  <button key={'concept-' + g.id} onClick={() => go({ ...route, id: g.id })}>
                    <Compass />
                    {g.name}
                  </button>
                ) : (
                  <button
                    key={g.id}
                    className={cls(filters.includes(g.id))}
                    onClick={() =>
                      choose(filters.length === 1 && filters[0] === g.id ? [] : [g.id])
                    }
                  >
                    <GroupIcon g={g} />
                    {g.name}
                  </button>
                ),
              )}
            </div>
            <div className="control">
              <Filters groups={groups} selected={filters} set={choose} />
              <div className="switch">
                <button title="网格视图" className={cls(!list)} onClick={() => setList(false)}>
                  <LayoutGrid />
                </button>
                <button title="列表视图" className={cls(list)} onClick={() => setList(true)}>
                  <List />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="pageHead">
            {route.group && (
              <button onClick={() => back({ view: 'collections' })}>
                <ChevronLeft />
                返回
              </button>
            )}
            <h1>{library ? '全部集合' : fav ? '我的收藏' : group?.name || '集合'}</h1>
            <p>
              {library
                ? '按主题浏览概念，也可以沿着子集合继续探索。'
                : fav
                  ? '收藏保存在当前浏览器。'
                  : group?.description}
            </p>
            {route.group && (
              <div className="modes">
                {['本层成员', '全部概念'].map((s, i) => (
                  <button
                    key={i}
                    className={cls(direct === !i)}
                    onClick={() => go({ group: route.group, flat: i ? '1' : '' }, true)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {filters.length > 0 &&
          (filters.length > 1 ||
            !nav.find((g) => g.type === 'collection' && g.id === filters[0])) && (
            <div className="activeFilters">
              同时属于
              {filters.map((f) => (
                <button
                  key={f}
                  className="chip"
                  onClick={() => choose(filters.filter((i) => i !== f))}
                >
                  {groups.find((g) => g.id === f)?.name || f}
                  <X size={14} />
                </button>
              ))}
              （含子集合）
            </div>
          )}
        {failure ? (
          <Empty msg="本地服务连接失败" title="重新加载" action={() => location.reload()} />
        ) : library ? (
          tiles(groups)
        ) : !data ? (
          <p className="notice">读取中…</p>
        ) : (
          <>
            {data.matching?.length
              ? tiles(groups.filter((g) => data.matching?.includes(g.id)))
              : null}
            {route.q && (
              <div className="resultLine">
                “{route.q}” 的概念搜索结果 · {data.count}
              </div>
            )}
            {data.items.length === 0 ? (
              <Empty
                msg={
                  fav
                    ? '还没有收藏的概念'
                    : route.group
                      ? '这个集合暂时没有内容'
                      : '没有找到概念，试试更短的描述'
                }
                action={() => go({})}
                title="浏览全部概念"
              />
            ) : (
              <div className={'cards ' + (list ? 'asList' : '')}>
                {data.items.map((item) => {
                  const isGroup = item.type === 'collection',
                    g = groups.find((a) => a.id === item.id)
                  const on = saved.includes(item.id)
                  return (
                    <article className="card" key={item.type + item.id}>
                      <button
                        className="cardLink"
                        onClick={() => go(isGroup ? { group: item.id } : { ...route, id: item.id })}
                      >
                        {isGroup && g ? (
                          <div className="folderPreview">
                            <GroupIcon g={g} size={44} />
                            子集合 · {g.count} 个概念
                          </div>
                        ) : (
                          <Preview id={item.id} />
                        )}
                        <div className="meta">
                          <div>
                            <b>{item.name}</b>
                            <small>{item.english}</small>
                          </div>
                          <p>{item.summary}</p>
                        </div>
                      </button>
                      {!isGroup && (
                        <button
                          className={'save ' + cls(on)}
                          title={on ? '取消收藏' : '收藏'}
                          aria-label={(on ? '取消收藏' : '收藏') + item.name}
                          onClick={() => toggleSave(item.id)}
                        >
                          <Bookmark fill={on ? 'currentColor' : 'none'} />
                        </button>
                      )}
                    </article>
                  )
                })}
              </div>
            )}
            <div className="paginator">
              <span>
                共 {data.count} {direct ? '项' : '个概念'}
              </span>
              {data.count > data.size && (
                <>
                  <button
                    disabled={page === 1}
                    title="上一页"
                    onClick={() => go({ ...route, page: String(page - 1) })}
                  >
                    <ChevronLeft />
                  </button>
                  {page} / {Math.ceil(data.count / data.size)}
                  <button
                    disabled={page * data.size >= data.count}
                    title="下一页"
                    onClick={() => go({ ...route, page: String(page + 1) })}
                  >
                    <ChevronRight />
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </main>
      {route.id && (
        <Detail
          key={route.id}
          id={route.id}
          groups={groups}
          close={() => back({ ...route, id: '' })}
          saved={saved.includes(route.id)}
          save={() => toggleSave(route.id!)}
        />
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
