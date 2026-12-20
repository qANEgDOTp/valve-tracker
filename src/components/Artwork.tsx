import { useEffect, useRef, useState } from 'react'
import { request, web } from '../services/native'
import catalog from '../data/catalog.json' with { type: 'json' }

const local = new Set(Object.values(catalog.heroes).map(entry => entry[0]))
const cache = new Map<string, string>()
const pending = new Map<string, Promise<string>>()
const queue: Array<() => void> = []
const assetPath = (path: string) => import.meta.env.BASE_URL + path.replace(/^\//,'')
let active = 0
export function resetArtwork() { cache.clear() }
function source(key: string) {
  const [type, id] = key.split(':')
  if (key.startsWith('/')) return assetPath(key)
  if (type === 'heroes' && id && local.has(id)) return assetPath('heroes/' + id + '.png')
  if (key === 'rank:6') return assetPath('profile/rank_icon_6.png')
  return cache.get(key)
}
function load(key: string) {
  const existing = pending.get(key)
  if (existing) return existing
  const promise = new Promise<string>((resolve, reject) => {
    function run() {
      active++
      request<string>('image', { key }).then(data => {
        if (data.length < 350000) {
          if (cache.size >= 96) cache.delete(cache.keys().next().value!)
          cache.set(key, data)
        }
        resolve(data)
      }, reject).finally(() => { pending.delete(key); active--; queue.shift()?.() })
    }
    if (active >= 3) queue.push(run)
    else run()
  })
  pending.set(key, promise)
  return promise
}

export function Artwork({ asset, alt = '', className, title }: {
  asset: string; alt?: string; className?: string; title?: string
}) {
  const ref = useRef<HTMLImageElement>(null)
  const [loaded, setLoaded] = useState<{key: string; data: string}>()
  const [displayed, setDisplayed] = useState<string>()
  const src = loaded?.key === asset ? loaded.data : source(asset)
  useEffect(() => {
    if (src || !ref.current || asset.endsWith(':') || asset.includes(':unknown_') || !asset) return
    let mounted = true
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return
      observer.disconnect()
      load(asset).then(data => { if (mounted) setLoaded({key: asset, data}) }).catch(() => {})
    }, { rootMargin: '60px' })
    observer.observe(ref.current)
    return () => { mounted = false; observer.disconnect() }
  }, [asset,src])
  return <img ref={ref} className={className} src={src || assetPath('mark.svg')} alt={alt} title={title}
    onLoad={web && src ? event=>{
      if (event.currentTarget.currentSrc===new URL(src,document.baseURI).href) setDisplayed(src)
    } : undefined}
    onError={web ? ()=>setDisplayed(undefined) : undefined}
    referrerPolicy={web ? 'no-referrer' : undefined}
    data-pending={!src || (web && displayed!==src) || undefined} loading="lazy" draggable={false} />
}
