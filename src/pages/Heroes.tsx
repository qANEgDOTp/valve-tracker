import { useState } from 'react'
import { Search, ArrowRight, ArrowLeft } from 'lucide-react'
import { useTracker } from '../state/Tracker'
import { Artwork } from '../components/Artwork'
import { bySuccess } from '../utils/stats'
import { gamesLabel, percent, kda, number } from '../utils/format'
import type { Navigate } from '../types/tracker'


export default function Heroes({ navigate, selected }: { navigate: Navigate; selected?: string }) {
  const { rows } = useTracker()
  const [query, setQuery] = useState('')
  const [order, setOrder] = useState('games')
  const chosen = rows.find(row => row.hero.name === selected)
  if (chosen) return <section className="panel padded">
    <button className="link mb-6" onClick={() => navigate('heroes')}><ArrowLeft />Все герои</button>
    <div className="hero-detail">
      <Artwork asset={'heroes:' + chosen.hero.id} />
      <div className="grow">
        <h2>{chosen.hero.name}</h2>
        <dl className="details-grid my-5">
          {Object.entries({ 'Матчи': number(chosen.count), 'Победы': chosen.victories, 'Винрейт': percent(chosen.rate),
            KDA: kda(chosen.kda), GPM: number(chosen.gpm), XPM: number(chosen.xpm) })
            .map(([title, value]) => <div key={title}><dt>{title}</dt><dd>{value}</dd></div>)}
        </dl>
        <button className="link" onClick={() => navigate('matches', selected)}>История матчей <ArrowRight /></button>
      </div>
    </div>
  </section>
  const ordered = order === 'rate' ? bySuccess(rows) : rows
  const results = ordered.filter(row => row.hero.name.toLowerCase().includes(query.toLowerCase().trim()))
  return <>
    <div className="panel filters">
      <label className="search"><Search size={17} />
        <input type="search" aria-label="Поиск героя" placeholder="Поиск героя" value={query} onChange={e => setQuery(e.target.value)} />
      </label>
      <select aria-label="Сортировка" value={order} onChange={e => setOrder(e.target.value)}>
        <option value="games">По числу матчей</option><option value="rate">По винрейту · от 20 матчей</option>
      </select>
    </div>
    <div className="gallery">
      {results.map(({ hero, count, rate, kda: avg }) =>
        <button className="panel tile" key={hero.id} onClick={() => navigate('heroes', hero.name)}>
          <Artwork asset={'heroes:' + hero.id} />
          <div className="p-4">
            <div className="flex items-center justify-between gap-2 mb-2"><strong>{hero.name}</strong>
              <b className={rate >= 50 ? 'text-win' : 'text-loss'}>{percent(rate)}</b></div>
            <p className="text-muted">{gamesLabel(count)} · {kda(avg)} KDA</p>
          </div>
        </button>)}
    </div>
    {!results.length && <p className="empty">Героев с таким именем нет.</p>}
  </>
}
