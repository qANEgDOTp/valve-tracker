import { useMemo, useState } from 'react'
import { Search, ArrowRight, ArrowLeft, LayoutGrid, List, Scale } from 'lucide-react'
import { useTracker } from '../state/Tracker'
import { Artwork } from '../components/Artwork'
import { bySuccess, mean, rate } from '../utils/stats'
import { date, duration, gamesLabel, kda, number, percent } from '../utils/format'
import type { HeroStats, Match, Navigate, WindowSize } from '../types/tracker'
import { MatchList } from '../components/Matches'
import { Trend } from '../components/Trend'
import { Durations } from './Analytics'
import { items } from '../services/opendota'
import { day } from '../utils/analysis'

type Open = (m:Match) => void
const itemNames = new Map([...items.values()].map(v=>[v.id,v.name]))
function Overview({row, games}:{row:HeroStats; games:Match[]}) {
  return <dl className="details-grid my-4">
    {Object.entries({'Матчи':number(row.count),'Победы / поражения':row.victories+' / '+row.losses,'Винрейт':percent(row.rate),
      KDA:kda(row.kda),GPM:number(row.gpm),XPM:number(row.xpm),'Последняя игра':date(games[0]!.time),
      'Среднее время':duration(Math.round(mean(games,m=>m.duration)))}).map(([name,value])=>
        <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
  </dl>
}
function HeroPage({row,navigate,open}:{row:HeroStats;navigate:Navigate;open:Open}) {
  const {matches,referenceTime:now}=useTracker()
  const [period,setPeriod]=useState<WindowSize>(20)
  const games=useMemo(()=>matches.filter(m=>m.hero.id===row.hero.id),[matches,row])
  const logs=games.filter(m=>m.purchases?.length)
  const counts=new Map<string,number>()
  for(const game of logs) for(const key of new Set(game.purchases)) counts.set(key,(counts.get(key) || 0)+1)
  const common=[...counts].sort((a,b)=>b[1]-a[1]).slice(0,6)
  return <>
    <section className="panel padded">
      <button className="link mb-5" onClick={()=>navigate('heroes')}><ArrowLeft/>Все герои</button>
      <div className="hero-detail">
        <Artwork asset={'heroes:'+row.hero.id}/>
        <div className="grow">
          <h2>{row.hero.name}</h2>
          <Overview row={row} games={games}/>
          <button className="link" onClick={()=>navigate('matches',row.hero.name)}>История матчей <ArrowRight/></button>
        </div>
      </div>
    </section>
    <section className="panel padded">
      <h2>Винрейт за период</h2>
      <div className="samples">{[7,30,90,0].map(n=>{
        const part=n ? games.filter(m=>m.time >= now-n*day) : games
        return <div key={n}><p>{n ? n+' дней' : 'Всё время'}</p><strong>{percent(rate(part))}</strong><span>{gamesLabel(part.length)}</span></div>
      })}</div>
    </section>
    <Trend games={games} period={period} setPeriod={setPeriod} open={open}/>
    <Durations games={games}/>
    <section className="panel padded">
      <h2>Частые покупки</h2>
      <p className="text-muted mt-2">{logs.length ? 'По загруженным журналам покупок · '+gamesLabel(logs.length) :
        'Нет журналов покупок. Они загружаются при открытии матча, если OpenDota разобрал его запись.'}</p>
      <div className="purchases">{common.map(([key,n])=><div key={key}>
        <Artwork asset={'items:'+key}/><span>{itemNames.get(key)||key}</span><b>{n}</b>
      </div>)}</div>
    </section>
    <section className="panel"><div className="panel-top"><h2>Последние матчи</h2>
      <button className="link" onClick={()=>navigate('matches',row.hero.name)}>Все матчи <ArrowRight/></button></div>
      <MatchList rows={games.slice(0,5)} open={open}/></section>
  </>
}
function Compare({rows}:{rows:HeroStats[]}) {
  const {matches}=useTracker()
  const [ids,setIds]=useState([rows[0]!.hero.id,rows[1]!.hero.id])
  const first=rows.find(r=>r.hero.id===ids[0]) ?? rows.find(r=>r.hero.id!==ids[1])!
  const second=rows.find(r=>r.hero.id===ids[1]) ?? rows.find(r=>r!==first)!
  const pair=[first,second]
  return <section className="panel padded">
    <h2>Сравнение за всё время</h2>
    <div className="compare">{pair.map((row,i)=><div key={i}>
      <select aria-label={'Герой '+(i+1)} value={row.hero.id} onChange={e=>{
        setIds(pair.map((p,j)=>i===j?e.target.value:p.hero.id))
      }}>{rows.map(r=><option key={r.hero.id} value={r.hero.id} disabled={pair[1-i]===r}>{r.hero.name}</option>)}</select>
      <Artwork asset={'heroes:'+row.hero.id} />
      <Overview row={row} games={matches.filter(m=>m.hero.id===row.hero.id)}/>
    </div>)}</div>
  </section>
}

export default function Heroes({navigate,selected,open}:{navigate:Navigate;selected?:string;open:Open}) {
  const { rows, matches } = useTracker()
  const [query,setQuery]=useState('')
  const [order,setOrder]=useState('games')
  const [table,setTable]=useState(false)
  const [minimum,setMinimum]=useState(0)
  const [compare,setCompare]=useState(false)
  const [tableSort,setTableSort]=useState('count')
  const [tableDirection,setTableDirection]=useState<'asc'|'desc'>('desc')
  const chosen=rows.find(r=>r.hero.name===selected)
  const last=useMemo(()=>{
    const result=new Map<string,number>()
    for(const m of matches) if(!result.has(m.hero.id)) result.set(m.hero.id,m.time)
    return result
  },[matches])
  if(chosen) return <HeroPage row={chosen} navigate={navigate} open={open}/>
  if(selected) return <section className="panel padded">
    <button className="link mb-5" onClick={()=>navigate('heroes')}><ArrowLeft/>Все герои</button>
    <h2>{selected}</h2>
    <p className="text-muted mt-3">В выбранной группе нет матчей на этом герое.</p>
  </section>
  const ordered=order==='rate' ? bySuccess(rows) : order==='kda' ? [...rows].sort((a,b)=>(b.kda||0)-(a.kda||0)) : rows
  const results=ordered.filter(r=>r.count>=minimum && r.hero.name.toLowerCase().includes(query.toLowerCase().trim()))
  const tableRows=[...results].sort((a,b)=>{
    const value=(row: HeroStats) => tableSort==='hero' ? row.hero.name.toLocaleLowerCase() :
      tableSort==='last' ? (last.get(row.hero.id) ?? 0) : row[tableSort as keyof HeroStats] as number
    const left=value(a), right=value(b)
    const result=typeof left==='string' ? left.localeCompare(right as string,'ru') :
      (Number.isNaN(left) ? -1 : Number.isNaN(right as number) ? 1 : left-(right as number))
    return (tableDirection==='asc' ? 1 : -1)*result || a.hero.name.localeCompare(b.hero.name,'ru')
  })
  function sortTable(key: string) {
    if (tableSort===key) setTableDirection(direction=>direction==='asc'?'desc':'asc')
    else { setTableSort(key); setTableDirection(key==='hero'?'asc':'desc') }
  }
  const headers=[['hero','Герой'],['count','Матчи'],['victories','В'],['losses','П'],['rate','Винрейт'],['kda','KDA'],['gpm','GPM'],['xpm','XPM'],['last','Посл. игра']] as const
  return <>
    <div className="panel filters">
      <label className="search"><Search size={17}/>
        <input type="search" aria-label="Поиск героя" placeholder="Поиск героя" value={query} onChange={e=>setQuery(e.target.value)}/>
      </label>
      <select aria-label="Сортировка" value={order} onChange={e=>setOrder(e.target.value)}>
        <option value="games">По числу матчей</option><option value="rate">По винрейту · от 20 матчей</option><option value="kda">По KDA</option>
      </select>
      <select aria-label="Минимум матчей" value={minimum} onChange={e=>setMinimum(Number(e.target.value))}>
        <option value="0">Все герои</option>{[10,20,50,100].map(n=><option key={n} value={n}>От {n} матчей</option>)}
      </select>
      <div className="segmented">
        <button aria-label="Карточки" aria-pressed={!table} onClick={()=>setTable(false)}><LayoutGrid size={16}/></button>
        <button aria-label="Таблица" aria-pressed={table} onClick={()=>setTable(true)}><List size={18}/></button>
      </div>
      <button className="link ml-auto" disabled={rows.length<2} onClick={()=>setCompare(!compare)}><Scale/>{compare?'Скрыть сравнение':'Сравнить'}</button>
    </div>
    {compare && rows.length>=2 && <Compare rows={rows}/>}
    {table ? <div className="panel scroll-table"><table>
      <thead><tr>{headers.map(([key,name])=><th key={key} aria-sort={tableSort===key ? tableDirection==='asc'?'ascending':'descending' : 'none'}>
        <button className="table-sort" onClick={()=>sortTable(key)} title="Изменить порядок сортировки">{name}<span aria-hidden="true">{tableSort===key ? tableDirection==='asc'?' ↑':' ↓' : ' ↕'}</span></button>
      </th>)}</tr></thead>
      <tbody>{tableRows.map(r=><tr key={r.hero.id}>
        <td><button className="portrait" onClick={()=>navigate('heroes',r.hero.name)}>
          <Artwork asset={'heroes:'+r.hero.id}/>{r.hero.name}</button></td>
        {[r.count,r.victories,r.losses,percent(r.rate),kda(r.kda),number(r.gpm),number(r.xpm),date(last.get(r.hero.id)!)].map((v,i)=><td key={i}>{v}</td>)}
      </tr>)}</tbody>
    </table></div> : <div className="gallery">
      {results.map(r=><button className="panel tile" key={r.hero.id} onClick={()=>navigate('heroes',r.hero.name)}>
        <Artwork asset={'heroes:'+r.hero.id}/>
        <div className="p-4"><div className="flex items-center justify-between gap-2 mb-2"><strong>{r.hero.name}</strong>
          <b className={r.rate>=50?'text-win':'text-loss'}>{percent(r.rate)}</b></div>
          <p className="text-muted">{gamesLabel(r.count)} · {kda(r.kda)} KDA</p>
        </div>
      </button>)}
    </div>}
    {!results.length && <p className="empty">Героев по этим фильтрам нет.</p>}
  </>
}
