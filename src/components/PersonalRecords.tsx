import { useMemo } from 'react'
import { ArrowUpRight, Trophy } from 'lucide-react'
import { useTracker } from '../state/Tracker'
import { personalRecords } from '../utils/personalStats'
import { duration, kda, matchDate, number } from '../utils/format'
import type { Match } from '../types/tracker'
import { Artwork } from './Artwork'

export function PersonalRecords({open}:{open:(match:Match)=>void}) {
  const {history,current,sync,busy} = useTracker()
  const {records,streak,total} = useMemo(()=>personalRecords(history),[history])
  const start = streak.at(-1)
  const finish = streak[0]
  return <section className="panel padded">
    <div className="section-head"><h2>Личные рекорды</h2>
      {current.id > 0 && (records.find(r=>r.label==='Урон по героям')?.count ?? 0) < total &&
        <button type="button" className="link" disabled={busy} onClick={()=>void sync(current.id,true)}>Дозагрузить показатели</button>}
    </div>
    <p className="text-muted my-3">{number(total)} сохранённых матчей · все режимы</p>
    <div className="record-cards">
      {records.map(({label,best,value,count})=><article key={label} className="panel padded record-card">
        <h3>{label}</h3>
        <strong>{!best?'—':label==='Самая длинная игра'?duration(value):label==='Лучший KDA'?kda(value):number(value)}</strong>
        {best ? <button type="button" className="portrait link" onClick={()=>open(best)}>
          <Artwork asset={'heroes:'+best.hero.id} /><span>{best.hero.name}<small>{matchDate(best.time)}</small></span><ArrowUpRight size={16}/>
        </button> : <p className="text-muted">Нет данных</p>}
        {label==='Лучший KDA' && best?.deaths===0 && <small>Без смертей</small>}
        {label==='Урон по героям' && <small>Данные в {number(count)} из {number(total)} матчей</small>}
      </article>)}
      <article className="panel padded record-card">
        <h3><Trophy size={17}/> Самая длинная серия побед</h3>
        <strong>{start ? number(streak.length) : '—'}</strong>
        {start && finish ? <details>
          <summary>{matchDate(start.time)} — {matchDate(finish.time)}</summary>
          <ul>{[...streak].reverse().map(match=><li key={match.id}>
            <button type="button" className="link" onClick={()=>open(match)}>{match.hero.name} · {matchDate(match.time)}</button>
          </li>)}</ul>
        </details> : <p className="text-muted">Нет подтверждённых побед</p>}
      </article>
    </div>
  </section>
}
