import { useId, useMemo, useState } from 'react'
import { Crosshair } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { gamesLabel, kda, number, percent } from '../../utils/format'
import { heroName, outcome, summarize, trend, when, type HeroMap, type OpenMatch } from '../../utils/deadlock'
import type { DeadlockMatch } from '../../services/deadlock'

export const showRate = (rate:number|null) => rate==null?'—':percent(rate)
export const showKda = (value:number|null) => value==null?'—':kda(value)
export const showAverage = (value:number|null) => value==null?'—':new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1}).format(value)

function asset(url: string | null | undefined) {
  return url && /^https:\/\/assets-bucket\.deadlock-api\.com\/assets-api-res\/images\/heroes\/[a-z0-9_/-]+\.webp$/i.test(url) ? url : undefined
}

export function HeroArt({id,heroes,kind='small'}:{id:number|null;heroes:HeroMap;kind?:'small'|'card'}) {
  const images=id ? heroes.get(id)?.images : undefined
  const src=kind==='card' ? asset(images?.icon_hero_card_webp) ?? asset(images?.top_bar_vertical_image_webp)
    : asset(images?.icon_image_small_webp) ?? asset(images?.icon_hero_card_webp)
  return <span className={'dl-art dl-art-'+kind} aria-hidden="true">
    <Crosshair size={kind==='card'?32:16}/>
    {src && <img key={src} alt="" src={src} loading="lazy" referrerPolicy="no-referrer"
      onError={event=>{event.currentTarget.hidden=true}} />}
  </span>
}

export function HeroBackdrop({id,heroes}:{id:number;heroes:HeroMap}) {
  const src=asset(heroes.get(id)?.images?.background_image_webp)
  return src ? <img className="dl-backdrop" src={src} alt="" referrerPolicy="no-referrer"
    onError={event=>{event.currentTarget.hidden=true}} /> : null
}

export function Result({match}:{match:DeadlockMatch}) {
  const value=outcome(match.player_match_outcome)
  return <span className={'result result-'+value.kind+' '+value.kind}>{value.label}</span>
}

export function StatRing({rate}:{rate:number|null}) {
  return <div className="dl-ring" style={{background:rate==null?undefined:
    'conic-gradient(var(--color-accent) '+rate+'%, var(--winter-track) 0)'}}>
    <strong>{showRate(rate)}</strong>
  </div>
}

export function Stat({title,value,note}:{title:string;value:string;note?:string}) {
  return <div className="dl-stat"><p>{title}</p><strong>{value}</strong>{note && <small>{note}</small>}</div>
}

const windows=[10,20,50]
export function ResultsChart({rows,heroes,open}:{rows:readonly DeadlockMatch[];heroes:HeroMap;open:OpenMatch}) {
  const [limit,setLimit]=useState(20)
  const gradient=useId()
  const points=useMemo(()=>trend(rows,limit),[rows,limit])
  const scoped=summarize(points.map(point=>point.match))
  return <section className="panel padded dl-results">
    <div className="section-head">
      <h2>Результаты матчей</h2>
      <div className="segmented" aria-label="Количество матчей">
        {windows.map(n=><button type="button" key={n} aria-pressed={limit===n} onClick={()=>setLimit(n)}>{n}</button>)}
      </div>
    </div>
    {points.length ? <>
      <p className="text-muted my-3">{gamesLabel(scoped.count)} · {showRate(scoped.rate)} · {number(scoped.scored)} с засчитанным исходом</p>
      {scoped.scored ? <div className="dl-graph">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <AreaChart data={points} margin={{left:2,right:14,top:10,bottom:4}} aria-label="Винрейт за последние 10 матчей">
            <defs><linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="var(--color-accent)" stopOpacity=".16"/><stop offset="100%" stopColor="var(--color-accent)" stopOpacity="0"/></linearGradient></defs>
            <CartesianGrid stroke="var(--border)" strokeDasharray="4 4" vertical={false}/>
            <XAxis dataKey="point" tickFormatter={index=>{const point=points[Number(index)-1];return point?when(point.match):''}}
              stroke="var(--color-muted)" minTickGap={26} tickLine={false}/>
            <YAxis domain={[0,100]} ticks={[0,25,50,75,100]} width={44} tickFormatter={n=>n+'%'} stroke="var(--color-muted)" tickLine={false}/>
            <Tooltip labelFormatter={index=>{const point=points[Number(index)-1];return point?'№'+point.match.match_id+' · '+when(point.match):''}}
              formatter={value=>[showRate(Number(value)), 'Винрейт']}
              contentStyle={{background:'var(--winter-sidebar)', border:'1px solid var(--winter-control-border)',borderRadius:9}}/>
            <Area type="linear" dataKey="rate" stroke="var(--color-accent)" strokeWidth={2.3} fill={'url(#'+gradient+')'}
              dot={{r:2.5,fill:'var(--color-accent)'}} isAnimationActive={false}/>
          </AreaChart>
        </ResponsiveContainer>
      </div> : <p className="empty">Нет данных для графика винрейта.</p>}
      <p className="text-muted dl-chart-note">Каждая точка учитывает до 10 последних матчей. Выбери полоску, чтобы открыть матч.</p>
      <div className="dl-outcomes">
        {points.map(({match})=>{
          const result=outcome(match.player_match_outcome)
          const text=heroName(match.hero_id,heroes)+' · '+result.label+' · '+when(match)+' · №'+match.match_id
          return <button type="button" key={match.match_id} className={result.kind}
            title={text} aria-label={text} onClick={()=>open(match)}/>
        })}
      </div>
    </> : <p className="empty">Нет данных о матчах за этот период.</p>}
  </section>
}
