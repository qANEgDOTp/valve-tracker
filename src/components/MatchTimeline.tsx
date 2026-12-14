import { useMemo, useState } from 'react'
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Artwork } from './Artwork'
import { heroFor, items, type Raw } from '../services/opendota'
import { number } from '../utils/format'

const metrics = { gold_t: 'Заработанное золото', xp_t: 'Полученный опыт', lh_t: 'Добитые крипы' }
type Metric = keyof typeof metrics
const colors = ['#79c9ff', '#75ddae', '#f7be72', '#c4a4ff']
const itemByKey = new Map([...items.values()].map(item => [item.id, item]))
const list = (value: unknown): unknown[] => Array.isArray(value) ? value : []
const arrayObjects = (value: unknown) => list(value).filter((item): item is Raw => !!item && typeof item === 'object')
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const clock = (seconds: number) => {
  const time = Math.abs(Math.trunc(seconds))
  return (seconds < 0 ? '−' : '') + Math.floor(time / 60) + ':' + String(time % 60).padStart(2, '0')
}

function snapshots(player: Raw, metric: Metric) {
  const values = list(player[metric])
  const times = list(player.times)
  return times.flatMap((time, index) => {
    const value = values[index]
    return finite(time) && time >= 0 ? [{ time, value: finite(value) && value >= 0 ? value : null }] : []
  }).sort((a, b) => a.time - b.time)
}

function ItemEvents({ player, time }: { player: Raw; time: number }) {
  const events = [
    ...arrayObjects(player.purchase_log).map(event => ({ time: event.time, key: event.key, neutral: false })),
    ...arrayObjects(player.neutral_item_history).map(event => ({ time: event.time, key: event.item_neutral, neutral: true })),
  ].flatMap(e => finite(e.time) && typeof e.key === 'string' ? [{ ...e, time: e.time, key: e.key }] : [])
  const visible = events.filter(e => e.time <= time).sort((a,b) => a.time - b.time)
  if (!visible.length) return <p className="text-muted">{events.length ? 'К этому времени событий нет.' : 'Журнал предметов недоступен.'}</p>
  return <ul className="timeline-items" aria-label="События с предметами">
    {visible.map((event, i) => {
      const item = itemByKey.get(event.key)
      return <li key={i}>
        <time>{clock(event.time)}</time>
        {item && <Artwork asset={'items:' + item.id} />}
        <span>{item?.name ?? event.key}{event.neutral ? ' · нейтральный предмет' : ''}</span>
      </li>
    })}
  </ul>
}

export function MatchTimeline({ players, selected, duration }: { players: Raw[]; selected: number[]; duration: number }) {
  const [time, setTime] = useState(0)
  const [metric, setMetric] = useState<Metric>('gold_t')
  const max = finite(duration) && duration > 0 ? Math.floor(duration) : 0
  const position = Math.min(time, max)
  const series = useMemo(() => selected.map(index => ({
    index, player: players[index]!,
    stats: (Object.keys(metrics) as Metric[]).map(key => snapshots(players[index]!, key)),
  })), [players, selected])
  const metricIndex = Object.keys(metrics).indexOf(metric)
  const points = useMemo(() => {
    const rows = new Map<number, Record<string, number | null>>()
    for (const { index, stats } of series) {
      for (const sample of stats[metricIndex]!) {
        if (sample.time > max) continue
        const row = rows.get(sample.time) ?? { time: sample.time }
        row['p' + index] = sample.value
        rows.set(sample.time, row)
      }
    }
    return [...rows.entries()].sort(([a],[b]) => a-b).map(([, row]) => row)
  }, [series, metricIndex, max])
  const hasChart = points.some(row => series.some(({ index }) => row['p' + index] != null))
  return <section className="panel padded match-timeline">
    <div className="section-head"><h3>Временная шкала</h3><strong>{clock(position)} / {max ? clock(max) : '—'}</strong></div>
    <input type="range" aria-label="Время матча" aria-valuetext={clock(position)} min={0} max={max} value={position} disabled={!max}
      onChange={e => setTime(Number(e.target.value))} />
    <div className="timeline-markers">
      {[...new Set([0,600,900,1200,max].filter(mark => mark <= max))].map(mark =>
        <button type="button" className="link" key={mark} onClick={() => setTime(mark)}>{clock(mark)}</button>)}
    </div>
    <div className="timeline-markers my-3" aria-label="Показатель графика">
      {(Object.entries(metrics) as [Metric,string][]).map(([key,label]) =>
        <button type="button" className="link" key={key} aria-pressed={metric === key} onClick={() => setMetric(key)}>{label}</button>)}
    </div>
    {hasChart ? <div className="timeline-chart">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <LineChart data={points} margin={{ top: 8, right: 15, left: 8, bottom: 3 }}>
          <CartesianGrid vertical={false} stroke="#32343a" strokeDasharray="4 4" />
          <XAxis dataKey="time" type="number" domain={[0,max]} tickFormatter={clock} stroke="#a9b1bd" />
          <YAxis stroke="#a9b1bd" width={66} tickFormatter={number} />
          <Tooltip labelFormatter={value => clock(Number(value))} contentStyle={{background:'#171a20',borderColor:'#353943'}} />
          <ReferenceLine x={position} stroke="#b9c8db" />
          {series.map(({ index, player },i) => <Line key={index} dataKey={'p' + index} name={heroFor(player.hero_id).name}
            type="stepAfter" strokeWidth={2} stroke={colors[i]} dot={false} isAnimationActive={false} />)}
        </LineChart>
      </ResponsiveContainer>
    </div> : <p className="text-muted mb-3">Для выбранных игроков нет замеров этого показателя. OpenDota может ещё не разобрать матч.</p>}
    <div className="timeline-players">
      {series.map(({ index, player, stats },i) => {
        const hero = heroFor(player.hero_id)
        return <article className="panel padded" key={index}>
          <h3 className="portrait" style={{color: colors[i]}}><Artwork asset={'heroes:' + hero.id} />{hero.name}</h3>
          <dl className="timeline-stats">
            {Object.values(metrics).map((name, j) => {
              const sample = stats[j]!.filter(point => point.time <= position).at(-1)
              return <div key={name}><dt>{name}</dt>
                <dd>{sample?.value != null ? number(sample.value) : '—'}
                  {sample?.value != null && <small> · замер {clock(sample.time)}</small>}
                </dd></div>
            })}
          </dl>
          <h4>События с предметами</h4>
          <ItemEvents player={player} time={position} />
        </article>
      })}
    </div>
  </section>
}
