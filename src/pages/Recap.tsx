import { useMemo, useState } from 'react'
import { ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, Clock3, Flame, Gamepad2, Trophy } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useTracker } from '../state/Tracker'
import { Artwork } from '../components/Artwork'
import { date, duration, gamesLabel, kda, matchDate, number, percent, winsLabel, lossesLabel } from '../utils/format'
import { modeLabel } from '../services/opendota'
import { matchTime, periodBounds, recapActivity, recapMatches, recapSummary, shiftPeriod, type RecapPeriod, type RecapScope } from '../utils/recap'
import { summarize } from '../utils/stats'
import type { Match } from '../types/tracker'
import '../styles/recap.css'

const periods = { year: 'Год', month: 'Месяц', week: 'Неделя' } as const
const scopes: Record<RecapScope, string> = {
  all: 'Все режимы', ranked: 'Рейтинг', allpick: 'All Pick', other: 'Остальные игры', opendota: 'OpenDota',
}
const monthName = new Intl.DateTimeFormat('ru-RU', { month: 'long' })
const monthShort = new Intl.DateTimeFormat('ru-RU', { month: 'short' })
const fullDate = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })
const monthYear = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' })
const weekday = new Intl.DateTimeFormat('ru-RU', { weekday: 'short' })
const localDate = (time: number) => {
  const d = new Date(time)
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2,'0')).join('-')
}
const hours = (seconds: number) => number(Math.floor(seconds / 3600)) + ' ч ' + number(Math.floor(seconds % 3600 / 60)) + ' мин'
const signed = (value: number, format: (n: number) => string = number) =>
  (value > 0 ? '+' : value < 0 ? '−' : '') + format(Math.abs(value))

function periodLabel(period: RecapPeriod, start: number, end: number) {
  if (period === 'year') return new Date(start).getFullYear() + ' год'
  if (period === 'month') return monthYear.format(start)
  return fullDate.format(start) + ' — ' + fullDate.format(end - 1)
}

export default function Recap({open}: {open: (match: Match) => void}) {
  const {history, current, busy, sync} = useTracker()
  const now = Date.now()
  const [period, setPeriod] = useState<RecapPeriod>('year')
  const [anchors, setAnchors] = useState<Record<RecapPeriod, number>>(() => ({year: now, month: now, week: now}))
  const [scope, setScope] = useState<RecapScope>('all')
  const [start,end] = periodBounds(period, anchors[period])
  const currentStart = periodBounds(period, now)[0]
  const activeDate = new Date(start)
  const present = new Date(now)
  const firstYear = history.reduce((min, match) => Number.isFinite(match.time) && match.time > 0 ? Math.min(min, new Date(match.time).getFullYear() || min) : min, 2011)
  const earliest = periodBounds(period, new Date(firstYear,0,1).getTime())[0]
  const years = Array.from({length: present.getFullYear() - firstYear + 1}, (_, i) => present.getFullYear() - i)
  const setAnchor = (value: number) => setAnchors(previous => ({...previous, [period]: Math.min(value, now)}))
  const games = useMemo(() => recapMatches(history, scope, start, end), [history, scope, start, end])
  const stats = useMemo(() => recapSummary(games), [games])
  const chart = useMemo(() => recapActivity(games, period, start, end, now), [games, period, start, end, now])
  const favorite = stats.heroes[0]
  const activeMonth = period === 'year' ? chart.reduce<typeof chart[number] | undefined>((best, point) =>
    point.count > (best?.count ?? 0) ? point : best, undefined) : undefined
  const unknown = stats.count - stats.victories - stats.losses
  const label = periodLabel(period,start,end)
  const previous = period === 'month' ? recapMatches(history, scope, shiftPeriod('month',start,-1),start) : []
  const before = summarize(previous), beforeTime = matchTime(previous)
  const axisLabel = (time: number) => period === 'year' ? monthShort.format(time).replace('.','') :
    period === 'week' ? weekday.format(time) : String(new Date(time).getDate())
  const maxMonth = activeDate.getFullYear() === present.getFullYear() ? present.getMonth() : 11

  return <>
    <section className="panel padded recap-controls" aria-label="Период и режим">
      <div className="section-head">
        <div><h2>Итоги Dota 2</h2><p className="text-muted recap-caption">По доступным матчам · {scopes[scope]}</p></div>
        <div className="segmented" role="group" aria-label="Период итогов">
          {(Object.keys(periods) as RecapPeriod[]).map(key => <button key={key} type="button" aria-pressed={period===key} onClick={()=>setPeriod(key)}>{periods[key]}</button>)}
        </div>
      </div>
      <div className="recap-filter-row">
        <div className="recap-period-picker">
          <button type="button" className="icon-button" aria-label="Предыдущий период" disabled={start<=earliest} onClick={()=>setAnchor(shiftPeriod(period,start,-1))}><ChevronLeft size={20}/></button>
          {period === 'week' ? <input aria-label="Дата недели" type="date" value={localDate(start)} min={localDate(earliest)} max={localDate(now)}
            onChange={e=>{if(e.target.value){const [y,m,d]=e.target.value.split('-').map(Number);setAnchor(new Date(y!,m!-1,d!).getTime())}}}/> :
            <>
              {period === 'month' && <select aria-label="Месяц" value={activeDate.getMonth()} onChange={e=>setAnchor(new Date(activeDate.getFullYear(),Number(e.target.value),1).getTime())}>
                {Array.from({length:maxMonth+1},(_,m)=><option key={m} value={m}>{monthName.format(new Date(2020,m,1))}</option>)}
              </select>}
              <select aria-label="Год" value={activeDate.getFullYear()} onChange={e=>{
                const y=Number(e.target.value), m=period==='month' ? Math.min(activeDate.getMonth(),y===present.getFullYear()?present.getMonth():11) : 0
                setAnchor(new Date(y,m,1).getTime())
              }}>{years.map(y=><option key={y}>{y}</option>)}</select>
            </>}
          <button type="button" className="icon-button" aria-label="Следующий период" disabled={start>=currentStart} onClick={()=>setAnchor(shiftPeriod(period,start,1))}><ChevronRight size={20}/></button>
        </div>
        <label className="recap-scope"><span className="text-muted">Тип матчей</span>
          <select value={scope} onChange={e=>setScope(e.target.value as RecapScope)}>{Object.entries(scopes).map(([key,title])=><option key={key} value={key}>{title}</option>)}</select>
        </label>
      </div>
      <p className="text-muted recap-caption">{label} · даты начала матчей по местному времени</p>
      {(!current.complete || current.days > 0) && <p className="text-muted recap-caption">История может быть неполной{current.days > 0 ? ' · хранение '+current.days+' дней' : ''}. <button type="button" className="link" disabled={busy} onClick={()=>void sync()}>Обновить историю</button></p>}
      {scope === 'opendota' && <p className="text-muted recap-caption">Отбор OpenDota · игры дольше 6 минут с известным исходом, без турбо и событий.</p>}
    </section>
    {!games.length ? <section className="panel padded"><h2>Нет матчей за этот период</h2><p className="text-muted mt-2">Выберите другой период или тип матчей. Итоги строятся по сохранённой истории OpenDota.</p></section> : <>
      <section className="panel padded recap-overview" aria-label="Основная статистика">
        <div className="recap-hours">
          <span className="recap-label"><Clock3 size={19}/> Время в матчах</span>
          <strong>{stats.time.count ? hours(stats.time.seconds) : '—'}</strong>
          <span className="text-muted">{stats.time.count < stats.count ? 'Длительность известна для '+stats.time.count+' из '+stats.count+' матчей' : gamesLabel(stats.count)}</span>
        </div>
        <div className="recap-favorite">
          {favorite && <Artwork asset={'heroes:'+favorite.hero.id}/>}
          <div><span className="text-muted">Любимый герой</span><h2>{favorite?.hero.name ?? 'Нет данных'}</h2>{favorite && <p className="text-muted">{gamesLabel(favorite.count)} · {percent(favorite.rate)}</p>}</div>
        </div>
        <div className="recap-numbers">
          {[['Матчи',number(stats.count)],['Победы',number(stats.victories),'text-win'],['Поражения',number(stats.losses),'text-loss'],['Винрейт',percent(stats.rate)]].map(([title,value,tone])=>
            <div key={title}><span className="text-muted">{title}</span><strong className={tone}>{value}</strong></div>)}
        </div>
        {unknown>0 && <p className="text-muted recap-unknown">{gamesLabel(unknown)} без известного исхода; винрейт по {gamesLabel(stats.count-unknown)}.</p>}
      </section>
      <div className="recap-highlights">
        <article className="panel padded recap-highlight"><Gamepad2 size={20}/><div><span className="text-muted">Любимый режим</span><h2>{stats.favoriteMode ? modeLabel(stats.favoriteMode[0]) : 'Нет данных'}</h2>{stats.favoriteMode && <p className="text-muted">{gamesLabel(stats.favoriteMode[1])}</p>}</div></article>
        <article className="panel padded recap-highlight"><Flame size={20}/><div><span className="text-muted">Самая длинная серия побед</span><h2>{stats.victories+stats.losses ? winsLabel(stats.streak.length) : 'Нет данных'}</h2></div></article>
        {activeMonth && <article className="panel padded recap-highlight"><CalendarDays size={20}/><div><span className="text-muted">Самый активный месяц</span><h2>{monthName.format(activeMonth.time)}</h2><p className="text-muted">{gamesLabel(activeMonth.count)}</p></div></article>}
      </div>
      {period==='month' && <section className="panel padded"><h2>К предыдущему месяцу</h2>
        {!previous.length ? <p className="text-muted mt-2">Нет доступных матчей за предыдущий месяц.</p> :
          <div className="recap-comparison">
            <div><span className="text-muted">Матчи</span><strong>{signed(stats.count-before.count)}</strong></div>
            <div><span className="text-muted">Винрейт</span><strong>{Number.isFinite(stats.rate-before.rate) ? signed(stats.rate-before.rate,n=>n.toFixed(1).replace('.',','))+' п. п.' : '—'}</strong></div>
            <div><span className="text-muted">Время в матчах</span><strong>{stats.time.count===stats.count && beforeTime.count===before.count ? signed(stats.time.seconds-beforeTime.seconds,hours) : '—'}</strong></div>
          </div>}
      </section>}
      <div className="recap-board">
        <section className="panel padded">
          <h2>Активность {period==='year' ? 'по месяцам' : 'по дням'}</h2>
          <div className="recap-chart">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={chart} margin={{top:12,right:6,left:0,bottom:3}}>
                <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4"/>
                <XAxis dataKey="time" tickFormatter={axisLabel} tick={{fill:'var(--color-muted)',fontSize:12}} minTickGap={15} axisLine={false} tickLine={false}/>
                <YAxis allowDecimals={false} width={36} tick={{fill:'var(--color-muted)',fontSize:12}} axisLine={false} tickLine={false}/>
                <Tooltip cursor={{fill:'var(--winter-hover)'}} isAnimationActive={false} content={({active,label})=>{
                  const point=chart.find(x=>x.time===Number(label))
                  return active&&point?<div className="chart-tip"><strong>{period==='year'?monthYear.format(point.time):date(point.time)}</strong><p>{gamesLabel(point.count)}</p><p><span className="text-win">{winsLabel(point.wins)}</span> · <span className="text-loss">{lossesLabel(point.losses)}</span></p></div>:null
                }}/>
                <Bar dataKey="count" name="Матчи" fill="var(--color-accent)" maxBarSize={38} isAnimationActive={false}/>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="panel padded recap-heroes"><h2>Топ-3 героя</h2>
          {!stats.heroes.length && <p className="text-muted mt-2">Нет данных</p>}
          {stats.heroes.map(row=><div className="recap-hero-row" key={row.hero.id}>
            <Artwork asset={'heroes:'+row.hero.id}/><div><strong>{row.hero.name}</strong><p className="text-muted">{gamesLabel(row.count)}</p></div><strong className={row.rate>=50?'text-win':Number.isFinite(row.rate)?'text-loss':'text-muted'}>{percent(row.rate)}</strong>
          </div>)}
        </section>
      </div>
      <section className="panel padded">
        <h2 className="recap-record-title"><Trophy size={20}/> Личные рекорды</h2>
        <div className="record-cards recap-records">{stats.records.map(({label,best,value,count})=><article key={label} className="panel padded record-card">
          <h3>{label}</h3><strong>{!best?'—':label==='Самая длинная игра'?duration(value):label==='Лучший KDA'?kda(value):number(value)}</strong>
          {best ? <button type="button" className="portrait link" onClick={()=>open(best)}><Artwork asset={'heroes:'+best.hero.id}/><span>{best.hero.name}<small>{matchDate(best.time)}</small></span><ArrowUpRight size={16}/></button> : <p className="text-muted">Нет данных</p>}
          {count < stats.count && <small>Данные в {count} из {stats.count} матчей</small>}
        </article>)}</div>
      </section>
    </>}
  </>
}
