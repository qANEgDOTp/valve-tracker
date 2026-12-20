import { useMemo } from 'react'
import { Info } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useTracker } from '../state/Tracker'
import type { WindowSize, Match } from '../types/tracker'
import { date, gamesLabel, hour, lossesLabel, percent, winsLabel } from '../utils/format'
import { series, victories, losses, rate } from '../utils/stats'

export type TrendProps = {
  games?: Match[]
  period: WindowSize
  setPeriod: (count: WindowSize) => void
  open: (m: Match) => void
}
const options = [10, 20, 50, 100] as const
const tip = 'Точка показывает долю побед за 10 игр, включая этот матч. Полоски внизу открывают детали матчей.'

export function Trend({ games, period, setPeriod, open }: TrendProps) {
  const { matches: history } = useTracker()
  const matches = games || history
  const points = useMemo(() => series(matches, period), [period, matches])
  const selected = matches.slice(0, period)
  const wins = victories(selected)
  const unknown = selected.length - wins - losses(selected)
  const labels = points.map((p,i) => ({ ...p, value: Number.isFinite(p.value) ? p.value : null, x:i, label:date(p.game.time) }))
  const tickCount = Math.min(points.length, period === 10 ? 5 : 6)
  const ticks = Array.from({ length: tickCount }, (_, i) => Math.round(i * (points.length - 1) / Math.max(1,tickCount - 1)))
  return <section className="panel trend">
    <div className="panel-top">
      <h2>Результаты матчей</h2>
      <div role="group" aria-label="Последние матчи" className="segmented">
        {options.map(count => <button key={count} onClick={() => setPeriod(count)}
          aria-label={gamesLabel(count)} aria-pressed={period === count}>{count}</button>)}
      </div>
    </div>
    <div className="trend-info">
      <strong>{percent(rate(selected))}</strong>
      <span className="text-win">{winsLabel(wins)}</span><span className="text-loss">{lossesLabel(losses(selected))}</span>
      {unknown>0 && <span className="text-muted" title="Исход неизвестен">? {unknown}</span>}
      <span className="key" title={tip} tabIndex={0} aria-label={tip}><i />Винрейт за {gamesLabel(Math.min(10,matches.length))} <Info size={14} /></span>
    </div>
    <div className="chart">
      <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 500, height: 160 }}>
        <AreaChart data={labels} margin={{ top: 10, bottom: 0, left: 1, right: 27 }}>
          <defs>
            <linearGradient id="fill-rate" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-accent)" stopOpacity={0.16} />
              <stop offset="100%" stopColor="var(--color-accent)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4" />
          <XAxis type="number" dataKey="x" domain={[0, Math.max(1,points.length - 1)]} ticks={ticks} interval={0}
            axisLine={false} tickLine={false} tick={{ fill: 'var(--color-muted)', fontSize: 13 }} tickMargin={10} height={28}
            tickFormatter={i => labels[Number(i)]?.label ?? ''} />
          <YAxis axisLine={false} tickLine={false} tick={{ fill: 'var(--color-muted)', fontSize: 13 }} width={57} tickMargin={7} ticks={[0,25,50,75,100]}
            domain={[0,100]} tickFormatter={n => n + '%'} />
          <Tooltip isAnimationActive={false} cursor={{ stroke: 'var(--winter-control-border)', strokeDasharray: '4 4' }}
            content={({ active, payload }) => {
              const p = payload?.[0]?.payload as typeof labels[number] | undefined
              if (!active || !p) return null
              return <div className="chart-tip">
                <strong>{p.label}, {hour(p.game.time)} · {p.game.hero.name}</strong>
                <p className={p.game.won ? 'text-win' : 'text-loss'}>{p.game.won === null ? 'Нет исхода' : p.game.won ? 'Победа' : 'Поражение'}</p>
                <p>Винрейт за {gamesLabel(p.window)} · {percent(p.value ?? NaN)}</p>
              </div>
            }} />
          <Area type="monotone" dataKey="value" stroke="var(--color-accent)" strokeWidth={2.6} fill="url(#fill-rate)"
            dot={period <= 20 ? { fill: 'var(--color-accent)', stroke: 'var(--winter-card)', strokeWidth: 1.3, r: 3.3 } : false}
            activeDot={{ r: 5 }} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
    <div className="outcomes" role="group" aria-label="Исходы от старых к новым">
      {points.map(({ game }) => {
        const label = [date(game.time), hour(game.time), game.hero.name, game.won === null ? 'Нет исхода' : game.won ? 'Победа' : 'Поражение'].join(' · ')
        return <button key={game.id} aria-label={label} title={label} onClick={() => open(game)}
          className={game.won === null ? 'unknown' : game.won ? 'win' : 'loss'} />
      })}
    </div>
  </section>
}
