import { useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, Download, Shield, Swords } from 'lucide-react'
import { Artwork } from '../components/Artwork'
import { MatchList } from '../components/Matches'
import { useTracker } from '../state/Tracker'
import { modeLabel } from '../services/opendota'
import { matchupRows } from '../utils/personalStats'
import { kda, number, percent } from '../utils/format'
import type { Match } from '../types/tracker'

const pageSize = 12
export default function Matchups({ open }: { open: (match: Match) => void }) {
  const { history, current, group, sync, busy, referenceTime } = useTracker()
  const [team, setTeam] = useState<'allies'|'enemies'>('enemies')
  const [hero, setHero] = useState('')
  const [mode, setMode] = useState('')
  const [days, setDays] = useState(0)
  const [order, setOrder] = useState('matches')
  const [selected, setSelected] = useState('')
  const [page, setPage] = useState(0)
  const [pairPage, setPairPage] = useState(0)
  const scope = useMemo(() => history.filter(game=>group === 'opendota' ? game.significant : game.group === group), [history,group])
  const heroes = useMemo(() => [...new Map(scope.filter(m=>m.hero.id).map(m=>[m.hero.id,m.hero])).values()]
    .sort((a,b)=>a.name.localeCompare(b.name)), [scope])
  const modes = useMemo(() => [...new Set(scope.map(m=>m.mode))], [scope])
  const available = useMemo(() => scope.filter(m=>
    (!hero || hero === m.hero.id) && (!mode || mode === m.mode) &&
    (!days || m.time >= referenceTime-days*86400000)), [scope,hero,mode,days,referenceTime])
  const stats = useMemo(() => matchupRows(available,team), [available,team])
  const rows = [...stats.rows].sort((a,b)=>{
    if (order === 'matches') return b.games.length-a.games.length || a.hero.name.localeCompare(b.hero.name)
    if (!Number.isFinite(a.rate)) return Number.isFinite(b.rate) ? 1 : b.games.length-a.games.length
    if (!Number.isFinite(b.rate)) return -1
    return (order === 'best' ? b.rate-a.rate : a.rate-b.rate) || b.games.length-a.games.length
  })
  const ranked = stats.rows.filter(row=>row.wins+row.losses >= 20).sort((a,b)=>b.rate-a.rate)
  const pair = rows.find(row=>row.hero.id === selected)
  const visiblePage = Math.min(page,Math.max(0,Math.ceil(rows.length/pageSize)-1))
  const visiblePair = Math.min(pairPage, Math.max(0,Math.ceil((pair?.games.length ?? 0)/pageSize)-1))
  const reset = () => { setPage(0); setSelected(''); setPairPage(0) }
  const choose = (id: string) => { setSelected(id); setPairPage(0) }
  return <>
    <section className="panel padded">
      <div className="section-head">
        <div className="segmented">
          <button type="button" aria-pressed={team==='enemies'} onClick={()=>{setTeam('enemies');reset()}}><Swords size={16}/> Противники</button>
          <button type="button" aria-pressed={team==='allies'} onClick={()=>{setTeam('allies');reset()}}><Shield size={16}/> Союзники</button>
        </div>
        {current.id > 0 && <button type="button" className="link" disabled={busy} onClick={()=>void sync(current.id,true)}>
          <Download size={17}/> Дозагрузить составы
        </button>}
      </div>
      <div className="matchup-filters">
        <label>Твой герой<select value={hero} onChange={e=>{setHero(e.target.value);reset()}}>
          <option value="">Все герои</option>{heroes.map(h=><option key={h.id} value={h.id}>{h.name}</option>)}
        </select></label>
        <label>Режим<select value={mode} onChange={e=>{setMode(e.target.value);reset()}}>
          <option value="">Все в группе</option>{modes.map(m=><option key={m} value={m}>{modeLabel(m)}</option>)}
        </select></label>
        <label>Период<select value={days} onChange={e=>{setDays(Number(e.target.value));reset()}}>
          <option value={0}>Всё время</option>{[7,30,90,365].map(n=><option key={n} value={n}>{n} дней</option>)}
        </select></label>
        <label>Сортировка<select value={order} onChange={e=>{setOrder(e.target.value);setPage(0)}}>
          <option value="matches">По числу матчей</option><option value="best">Винрейт ↓</option><option value="worst">Винрейт ↑</option>
        </select></label>
      </div>
      <p className="text-muted">Доступны герои {team==='enemies'?'соперников':'союзников'} в {number(stats.covered)} из {number(stats.total)} матчей по фильтрам.</p>
    </section>
    {pair ? <section className="panel">
      <div className="panel-top">
        <h2>{team==='enemies'?'Матчи против':'Матчи вместе с'} {pair.hero.name} · {number(pair.games.length)}</h2>
        <button type="button" className="link" onClick={()=>choose('')}><ArrowLeft size={16}/> К списку</button>
      </div>
      <MatchList rows={pair.games.slice(visiblePair*pageSize,(visiblePair+1)*pageSize)} open={open} />
      <Pagination page={visiblePair} length={pair.games.length} change={setPairPage} />
    </section> : <>
      {ranked.length >= 2 && <div className="matchup-highlights">
        {([['Лучший винрейт',ranked[0]!],['Худший винрейт',ranked.at(-1)!]] as const).map(([label, row])=>{
          return <button type="button" className="panel padded" key={label} onClick={()=>choose(row.hero.id)}>
            <span>{label}</span><strong>{row.hero.name} · {percent(row.rate)}</strong>
            <small>{number(row.wins+row.losses)} матчей с известным исходом</small>
          </button>
        })}
      </div>}
      {rows.length ? <section className="panel scroll-table"><table>
        <thead><tr>{['Герой','Матчи','Победы','Поражения','Винрейт','Твой средний KDA'].map(label=><th key={label}>{label}</th>)}</tr></thead>
        <tbody>{rows.slice(visiblePage*pageSize,(visiblePage+1)*pageSize).map(row=><tr key={row.hero.id}>
          <td><button type="button" className="portrait link" onClick={()=>choose(row.hero.id)}><Artwork asset={'heroes:'+row.hero.id} />
            {row.hero.name}<ArrowRight size={14}/></button></td>
          <td>{number(row.games.length)}</td><td>{number(row.wins)}</td><td>{number(row.losses)}</td>
          <td title={number(row.wins+row.losses)+' известных исходов'}>{percent(row.rate)}</td><td>{kda(row.kda)}</td>
        </tr>)}</tbody>
      </table><Pagination page={visiblePage} length={rows.length} change={setPage} /></section> :
        <p className="panel empty">{current.id ? 'Нет подходящих составов. Попробуй изменить фильтры или дозагрузить историю.' : 'Подключи аккаунт, чтобы посмотреть матчапы.'}</p>}
    </>}
  </>
}

function Pagination({page,length,change}:{page:number;length:number;change:(page:number)=>void}) {
  if (length <= pageSize) return null
  return <div className="pager">
    <button type="button" className="link" disabled={page===0} onClick={()=>change(page-1)}>Назад</button>
    <span>Страница {page+1} из {Math.ceil(length/pageSize)}</span>
    <button type="button" className="link" disabled={(page+1)*pageSize>=length} onClick={()=>change(page+1)}>Далее</button>
  </div>
}
