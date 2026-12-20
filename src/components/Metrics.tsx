import { Coins, Crosshair, Flame, Swords, Target, Zap } from 'lucide-react'
import { useTracker } from '../state/Tracker'
import { kda, lossesLabel, number, percent, winsLabel } from '../utils/format'
import { mean, ratio, streak } from '../utils/stats'
import type { Match } from '../types/tracker'

function sparkPath(matches: Match[], get: (m: Match) => number) {
  const data = Array.from({ length: 13 }, (_, i) => mean(matches.slice(i * 5, i * 5 + 5), get)).reverse().filter(Number.isFinite)
  if (data.length < 2) return ''
  const low = Math.min(...data)
  const range = Math.max(...data) - low || 1
  return data.map((value, i) => (i ? 'L' : 'M') + i * 72 / (data.length-1) + ',' + (28 - 23 * (value - low) / range).toFixed(1)).join(' ')
}

export function Metrics() {
  const { matches, total } = useTracker()
  const run = streak(matches)
  const details = [
  { label: 'Средний KDA', id: 'kda', Icon: Crosshair, tone: 'var(--winter-blue)', get: ratio, value: kda(total.kda) },
  { label: 'Средний GPM', id: 'gpm', Icon: Coins, tone: 'var(--winter-gold)', get: (m: Match) => m.gpm, value: number(total.gpm) },
  { label: 'Средний XPM', id: 'xpm', Icon: Zap, tone: 'var(--color-accent)', get: (m: Match) => m.xpm, value: number(total.xpm) },
] as const
  const metrics = details.map(item => ({ ...item, line: sparkPath(matches, item.get) }))
  return <section className="panel metrics" aria-label="Общие показатели">
    <div className="metric total">
      <span><Swords />Всего матчей</span>
      <div><strong>{number(total.count)}</strong>
        <div className="winloss" title={winsLabel(total.victories) + ', ' + lossesLabel(total.losses)}>
          <b className="text-win">{number(total.victories)} В</b><b className="text-loss">{number(total.losses)} П</b>
        </div>
      </div>
    </div>
    <div className="metric">
      <span><Target className="text-win" />Винрейт</span>
      <div><strong>{percent(total.rate)}</strong>
        {Number.isFinite(total.rate) && <svg viewBox="0 0 40 40" className="win-donut" aria-hidden="true">
          <circle cx="20" cy="20" r="16" fill="none" stroke="var(--winter-track)" strokeWidth="4" />
          <circle cx="20" cy="20" r="16" pathLength="100" strokeDasharray={total.rate + ' 100'}
            transform="rotate(-90 20 20)" fill="none" stroke="var(--color-accent)" strokeWidth="4" strokeLinecap="round" />
        </svg>}
      </div>
    </div>
    {metrics.map(({ label, id, Icon, tone, line, value }) => <div key={id} className="metric">
      <span><Icon color={tone} />{label}</span>
      <div><strong>{value}</strong>
        {line && <svg viewBox="0 0 72 36" preserveAspectRatio="none" className="spark" role="img" aria-label={label + ' по группам из 5 последних игр, до 65 матчей'}>
          <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={tone} stopOpacity=".28" /><stop offset="100%" stopColor={tone} stopOpacity="0" />
          </linearGradient></defs>
          <path d={line + 'V36H0Z'} fill={'url(#' + id + ')'} />
          <path d={line} fill="none" stroke={tone} strokeWidth="1.8" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>}
      </div>
    </div>)}
    <div className="metric">
      <span><Flame color="var(--winter-orange)" />Текущая серия</span>
      <div><strong className={run.won ? 'text-win' : 'text-loss'}>{run.won == null ? "—" : run.won ? winsLabel(run.count) : lossesLabel(run.count)}</strong></div>
    </div>
  </section>
}
