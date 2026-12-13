import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { MatchList } from '../components/Matches'
import { useTracker } from '../state/Tracker'
import { modeLabel } from '../services/opendota'
import { useMemo } from 'react'
import { gamesLabel } from '../utils/format'
import type { Match } from '../types/tracker'

const size = 12
export default function History({ hero, open }: { hero?: string; open: (match: Match) => void }) {
  const { matches, referenceTime, group } = useTracker()
  const [query, setQuery] = useState(hero ?? '')
  const [outcome, setOutcome] = useState('')
  const [mode, setMode] = useState('')
  const [page, setPage] = useState(0)
  const [days, setDays] = useState(0)
  const [sort, setSort] = useState('recent')
  const available = useMemo(() => [...new Set(matches.map(m => m.mode))], [matches])
  useEffect(() => { setMode(''); setPage(0) }, [group])
  const cutoff = referenceTime - days*86400000
  const filtered = matches.filter(game =>
    game.hero.name.toLowerCase().includes(query.trim().toLowerCase()) &&
    (!outcome || game.won === (outcome === 'win')) && (!mode || game.mode === mode) && (!days || game.time >= cutoff))
  if (sort === 'oldest') filtered.reverse()
  if (sort === 'duration') filtered.sort((a,b) => (b.duration || 0) - (a.duration || 0))
  if (sort === 'kills') filtered.sort((a,b) => (b.kills || 0) - (a.kills || 0))
  const pages = Math.ceil(filtered.length / size)
  const active = Math.max(0,Math.min(page,pages-1))
  function clear() {
    setPage(0)
    setQuery('')
    setOutcome('')
    setDays(0)
    setSort('recent')
    setMode('')
  }
  return <section className="panel">
    <div className="filters" onChange={() => setPage(0)}>
      <label className="search"><Search size={17} />
        <input type="search" aria-label="Поиск по герою" placeholder="Поиск по герою" value={query} onChange={e => setQuery(e.target.value)} />
      </label>
      <select aria-label="Результат" value={outcome} onChange={e => setOutcome(e.target.value)}>
        <option value="">Все результаты</option><option value="win">Победы</option><option value="loss">Поражения</option>
      </select>
      {available.length > 1 && <select aria-label="Режим" value={mode} onChange={e => setMode(e.target.value)}>
        <option value="">Все режимы</option>
        {available.map(key => <option value={key} key={key}>{modeLabel(key)}</option>)}
      </select>}
      <select aria-label="Период" value={days} onChange={e=>setDays(Number(e.target.value))}>
        <option value="0">Всё время</option>{[7,30,90,365].map(d=><option key={d} value={d}>{d} дней</option>)}
      </select>
      <select aria-label="Сортировка" value={sort} onChange={e=>setSort(e.target.value)}>
        <option value="recent">Сначала новые</option><option value="oldest">Сначала старые</option>
        <option value="duration">По длительности</option><option value="kills">По убийствам</option>
      </select>
      <button className="link" onClick={clear}>Сбросить</button>
    </div>
    <MatchList extended rows={filtered.slice(active * size, (active + 1) * size)} open={open} />
    {pages ? <div className="pager">
      <span className="mr-auto">{gamesLabel(filtered.length)}</span>
      <button className="icon-button" aria-label="Назад" disabled={!active} onClick={() => setPage(active - 1)}><ChevronLeft size={18} /></button>
      {active + 1} из {pages}
      <button className="icon-button" aria-label="Далее" disabled={active + 1 >= pages} onClick={() => setPage(active + 1)}><ChevronRight size={18} /></button>
    </div> : <p className="empty">По этим фильтрам матчей нет.</p>}
  </section>
}
