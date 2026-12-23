import { useState, useLayoutEffect, useEffect, useRef } from 'react'
import {
  Bookmark,
  Layers,
  X,
  Sparkles,
  Copy,
  Check,
  ArrowUpRight,
  Play,
  Pause,
  RotateCcw,
} from 'lucide-react'
import { type Group, type Concept, type Example, GroupIcon, cls, useApi, go } from './library'
import { Preview } from './Preview'
function Demo({ ex }: { ex: Example }) {
  const [v, set] = useState(50),
    [paused, toggle] = useState(false)
  const motion = ['particles', 'skeleton', 'typewriter'].includes(ex.content)
  if (ex.type === 'text') return <div className="story">{ex.content}</div>
  if (ex.type === 'link')
    return (
      <a href={ex.content} rel="noreferrer" target="_blank">
        打开演示 <ArrowUpRight size={16} />
      </a>
    )
  if (ex.type === 'image')
    return <img className="exampleImg" src={ex.content} alt={ex.title || '示例'} />
  return (
    <>
      <Preview id={ex.content} v={v} live paused={paused} />
      {ex.content !== 'static' && (
        <div className="range">
          <label htmlFor="value">{ex.title}</label>
          <input
            id="value"
            type="range"
            min={0}
            max={100}
            step={ex.content === 'tabs' ? 50 : 1}
            value={v}
            onChange={(e) => set(+e.target.value)}
          />
          <output>{v}</output>
          {motion && (
            <button title={paused ? '播放' : '暂停'} onClick={() => toggle(!paused)}>
              {paused ? <Play /> : <Pause />}
            </button>
          )}
          <button
            title="重置"
            onClick={() => {
              set(50)
              toggle(false)
            }}
          >
            <RotateCcw />
          </button>
        </div>
      )}
    </>
  )
}
function Prompt({ ex }: { ex: Example }) {
  const [copied, set] = useState('')
  useEffect(() => {
    if (!copied) return
    let t = setTimeout(() => set(''), 2400)
    return () => clearTimeout(t)
  }, [copied])
  return ex.prompt ? (
    <div className="prompt">
      <div className="line">
        <b>
          <Sparkles size={17} /> AI 需求描述 {ex.model}
        </b>
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(ex.prompt!)
              set('已复制')
            } catch {
              set('请手动选择文字')
            }
          }}
        >
          {copied === '已复制' ? <Check /> : <Copy />}
          {copied || '复制提示词'}
        </button>
      </div>
      <p>{ex.prompt}</p>
    </div>
  ) : null
}
export function Detail({
  id,
  groups,
  close,
  save,
  saved,
}: {
  id: string
  groups: Group[]
  close: () => void
  save: () => void
  saved: boolean
}) {
  const { data: c, error } = useApi<Concept>('concepts/' + id)
  const dlg = useRef<HTMLDialogElement>(null)
  const [idx, set] = useState(0)
  useLayoutEffect(() => {
    const d = dlg.current!
    d.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = ''
      d.close()
    }
  }, [])
  const examples = c?.examples || [],
    ex = examples[idx]
  return (
    <dialog
      ref={dlg}
      className="detail"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === dlg.current) close()
      }}
    >
      <article>
        <div className="line modalhead">
          <span>
            <Layers size={17} />
            概念详情
          </span>
          <div>
            <button title={saved ? '取消收藏' : '收藏'} onClick={save} className={cls(saved)}>
              <Bookmark fill={saved ? 'currentColor' : 'none'} />
            </button>
            <button title="关闭" onClick={close}>
              <X />
            </button>
          </div>
        </div>
        {c ? (
          <div className="detailBody">
            <h2>
              {c.name} <small>{c.aliases?.join(' · ')}</small>
            </h2>
            <p>{c.summary}</p>
            {c.description && <p>{c.description}</p>}
            {ex && (
              <section className="example">
                <div className="line demohead">
                  <b>
                    {ex.type === 'demo' && ex.content !== 'static'
                      ? '交互演示'
                      : ex.title || '示例'}
                  </b>
                  {examples.length > 1 && (
                    <div>
                      {examples.map((e, i) => (
                        <button key={i} className={cls(idx === i)} onClick={() => set(i)}>
                          {e.title || '示例 ' + (i + 1)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <Demo key={idx} ex={ex} />
                <Prompt key={'prompt' + idx} ex={ex} />
              </section>
            )}
            {c.groups.length > 0 && (
              <div className="members">
                {groups
                  .filter((g) => c.groups.includes(g.id))
                  .map((g) => (
                    <button className="chip" key={g.id} onClick={() => go({ group: g.id })}>
                      <GroupIcon g={g} />
                      {g.name}
                    </button>
                  ))}
              </div>
            )}
          </div>
        ) : (
          <p className="notice">{error || '读取中…'}</p>
        )}
      </article>
    </dialog>
  )
}
