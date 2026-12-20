import { useState } from 'react'
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useTracker } from '../state/Tracker'
import { date, gamesLabel, kda, lossesLabel, number, percent, winsLabel } from '../utils/format'
import { bySuccess, heroStats, summarize } from '../utils/stats'
import { byDuration, consistency, daily, longest, periods } from '../utils/analysis'
import type { Match } from '../types/tracker'
import { Artwork } from '../components/Artwork'
import { PersonalRecords } from '../components/PersonalRecords'

const metrics = {rate:'Матчи и винрейт',kda:'KDA',gpm:'GPM',xpm:'XPM'}
type Metric = keyof typeof metrics
type DailyStats = ReturnType<typeof daily>[number]

function metricValue(field: Metric, value: number | null) {
  if (value === null) return 'Нет данных'
  return field === 'rate' ? percent(value) : field === 'kda' ? kda(value) : number(value)
}

function DailyTooltip({ day, field }: { day: DailyStats; field: Metric }) {
  const unknown = day.count - day.victories - day.losses
  return <div className="chart-tip">
    <strong>{date(day.time)}</strong>
    <p>Сыграно {gamesLabel(day.count)}</p>
    <p>{field === 'rate' ? 'Винрейт' : metrics[field]} · <b>{metricValue(field, day[field])}</b></p>
    {day.count > 0 && <p className="flex gap-3 mt-1">
      <span className="text-win">{winsLabel(day.victories)}</span>
      <span className="text-loss">{lossesLabel(day.losses)}</span>
      {unknown > 0 && <span className="text-muted">{unknown} без исхода</span>}
    </p>}
  </div>
}
export function Durations({ games }: { games: Match[] }) {
  return <section className="panel padded">
    <h2>Винрейт по длительности</h2>
    <div className="samples">{byDuration(games).map(row=><div key={row.label}>
      <p>{row.label}</p><strong>{percent(row.rate)}</strong><span>{gamesLabel(row.count)}</span>
    </div>)}</div>
  </section>
}
export default function Analytics({open}:{open:(match:Match)=>void}) {
  const { matches,referenceTime:now }=useTracker()
  const [days,setDays]=useState(30)
  const [field,setField]=useState<Metric>('rate')
  const [records,setRecords]=useState(false)
  const [games,previous]=periods(matches,days,now)
  const row=summarize(games), before=summarize(previous)
  const delta=row.rate-before.rate
  const best=bySuccess(heroStats(games))
  const stdev=consistency(games)
  const chart=daily(games,days,now)
  const combined=field==='rate'
  const quality = Number.isFinite(delta) && row.victories+row.losses>=5 && before.victories+before.losses>=5
  return <>
    <div className="segmented analytics-tabs" aria-label="Раздел аналитики">
      <button type="button" aria-pressed={!records} onClick={()=>setRecords(false)}>Обзор</button>
      <button type="button" aria-pressed={records} onClick={()=>setRecords(true)}>Личные рекорды</button>
    </div>
    {records ? <PersonalRecords open={open}/> : <>
    <section className="panel padded">
      <div className="section-head">
        <h2>Сравнение периодов</h2>
        <div className="segmented">{[7,30,90].map(n=><button aria-pressed={days===n} key={n} onClick={()=>setDays(n)}>{n} дней</button>)}</div>
      </div>
      <p className="mt-3 text-muted">Последние {days} дней и предыдущие {days} дней по загруженной истории</p>
      <div className="samples">{[
        ['Матчи',number(row.count),number(before.count)],['Винрейт',percent(row.rate),percent(before.rate)],
        ['Средний KDA',kda(row.kda),kda(before.kda)],['GPM / XPM',number(row.gpm)+' / '+number(row.xpm),number(before.gpm)+' / '+number(before.xpm)]
      ].map(([name,now,old])=><div key={name}><p>{name}</p><strong>{now}</strong><span>Ранее · {old}</span></div>)}</div>
      <p className="mt-5">{quality ? Math.abs(delta)<0.05 ? 'Винрейт почти не изменился.' :
        'Винрейт ' + (delta>0?'вырос':'снизился')+' на '+Math.abs(delta).toFixed(1).replace('.',',')+' п. п.' :
        'Для сравнения винрейта нужно хотя бы по 5 игр с известным исходом в каждом периоде.'}</p>
      <p className="text-muted mt-2">Самая длинная серия побед · {longest(games,true)}. Серия поражений · {longest(games,false)}.</p>
      <p className="text-muted mt-2">{Number.isFinite(stdev) ? 'Коэффициент вариации KDA · '+percent(stdev)+'. Чем он меньше, тем стабильнее KDA.' : 'Пока мало данных для оценки стабильности KDA.'}</p>
    </section>
    <section className="panel padded">
      <div className="section-head"><h2>Показатели по дням</h2>
        <div className="segmented">{(Object.keys(metrics) as Metric[]).map(key=><button aria-pressed={field===key} key={key} onClick={()=>setField(key)}>{metrics[key]}</button>)}</div>
      </div>
      {combined && <div className="daily-chart-legend">
        <span><i className="daily-legend-bar"/>Матчи · левая шкала</span>
        <span><i className="daily-legend-line"/>Винрейт · правая шкала</span>
      </div>}
      <p className="text-muted daily-chart-note">Наведи на график, чтобы увидеть количество матчей и результаты за день.</p>
      <div className="chart daily-chart">
        <ResponsiveContainer height="100%" width="100%" minWidth={0}>
          <ComposedChart data={chart} margin={{top:8,right:12,bottom:5,left:2}} barCategoryGap="25%">
            <CartesianGrid yAxisId="metric" vertical={false} stroke="var(--border)" strokeDasharray="4 4"/>
            <XAxis dataKey="time" tickFormatter={date} tick={{fill:'var(--color-muted)'}} minTickGap={24} tickMargin={10} axisLine={false} tickLine={false}/>
            <YAxis yAxisId="metric" tick={{fill:'var(--color-muted)'}} axisLine={false} tickLine={false}
              width={52} tickMargin={7} allowDecimals={field==='kda'}
              domain={[0,'auto']}/>
            {combined && <YAxis yAxisId="winrate" orientation="right" domain={[0,100]} ticks={[0,25,50,75,100]}
              width={49} tickMargin={7} axisLine={false} tickLine={false}
              tick={{fill:'var(--winter-blue)'}} tickFormatter={value=>value+'%'}/>}
            <Tooltip filterNull={false} cursor={{fill:'var(--winter-hover)',opacity:.6}} isAnimationActive={false}
              content={({active,label})=>{
                const day=chart.find(point=>point.time===Number(label))
                return active&&day?<DailyTooltip day={day} field={field}/>:null
              }}/>
            <Bar yAxisId="metric" name={combined?'Матчи':metrics[field]} dataKey={combined?'count':field}
              fill="var(--color-accent)" radius={[3,3,0,0]}
              maxBarSize={34} minPointSize={value=>value===0&&!combined?3:0} isAnimationActive={false}/>
            {combined && <Line yAxisId="winrate" name="Винрейт" dataKey="rate" type="linear"
              stroke="var(--winter-blue)" strokeWidth={2} dot={{r:3,fill:'var(--winter-blue)'}}
              activeDot={{r:5}} connectNulls={false} isAnimationActive={false}/>}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </section>
    <Durations games={games}/>
    <section className="panel padded">
      <h2>Успешные герои за период</h2>
      <p className="text-muted my-3">От 20 матчей с известным результатом на герое</p>
      {best.length ? best.slice(0,6).map(r=><div className="record" key={r.hero.id}>
        <span className="portrait"><Artwork asset={'heroes:'+r.hero.id} />{r.hero.name}</span>
        <span>{gamesLabel(r.count)}</span><span>{kda(r.kda)} KDA</span><strong>{percent(r.rate)}</strong>
      </div>) : <p>Ни один герой пока не набрал достаточно матчей.</p>}
    </section>
    </>}
  </>
}
