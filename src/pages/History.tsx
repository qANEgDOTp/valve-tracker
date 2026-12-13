import { useState } from 'react'
import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { MatchList } from '../components/Matches'
import { useTracker } from '../state/Tracker'
import { modes } from '../data/ru'
import { gamesLabel } from '../utils/format'
import type { Match } from '../types/tracker'

const size = 12
export default function History({ hero, open }: { hero?: string; open: (match: Match) => void }) {
  const { matches } = useTracker()
  const [query, setQuery] = useState(hero ?? '')
  const [outcome, setOutcome] = useState('')
  const [mode, setMode] = useState('')
  const [page, setPage] = useState(0)
  const filtered = matches.filter(game =>
    game.hero.name.toLowerCase().includes(query.trim().toLowerCase()) &&
    (!outcome || game.won === (outcome === 'win')) && (!mode || game.mode === mode))
  const pages = Math.ceil(filtered.length / size)
  function clear() {
    setPage(0)
    setQuery('')
    setOutcome('')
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
      <select aria-label="Режим" value={mode} onChange={e => setMode(e.target.value)}>
        <option value="">Все режимы</option>
        {Object.entries(modes).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
      </select>
      <button className="link" onClick={clear}>Сбросить</button>
    </div>
    <MatchList rows={filtered.slice(page * size, (page + 1) * size)} open={open} />
    {pages ? <div className="pager">
      <span className="mr-auto">{gamesLabel(filtered.length)}</span>
      <button className="icon-button" aria-label="Назад" disabled={!page} onClick={() => setPage(page - 1)}><ChevronLeft size={18} /></button>
      {page + 1} из {pages}
      <button className="icon-button" aria-label="Далее" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}><ChevronRight size={18} /></button>
    </div> : <p className="empty">По этим фильтрам матчей нет.</p>}
  </section>
}
