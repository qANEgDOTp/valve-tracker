import { Coins, Crosshair, Flame, Swords, Target, Zap } from 'lucide-react'
import { matches } from '../data/demo'
import { kda, lossesLabel, number, percent, winsLabel } from '../utils/format'
import { mean, ratio, streak, summarize } from '../utils/stats'
import type { Match } from '../types/tracker'

const total = summarize(matches)
const run = streak(matches)
const details = [
  { label: 'Средний KDA', id: 'kda', Icon: Crosshair, tone: '#72bbff', get: ratio, value: kda(total.kda) },
  { label: 'Средний GPM', id: 'gpm', Icon: Coins, tone: '#e9bc66', get: (m: Match) => m.gpm, value: number(total.gpm) },
  { label: 'Средний XPM', id: 'xpm', Icon: Zap, tone: '#a89afa', get: (m: Match) => m.xpm, value: number(total.xpm) },
] as const

function sparkPath(get: (m: Match) => number) {
  const data = Array.from({ length: 13 }, (_, i) => mean(matches.slice(i * 5, i * 5 + 5), get)).reverse()
  const low = Math.min(...data)
  const range = Math.max(...data) - low || 1
  return data.map((value, i) => (i ? 'L' : 'M') + i * 6 + ',' + (28 - 23 * (value - low) / range).toFixed(1)).join(' ')
}
const metrics = details.map(item => ({ ...item, line: sparkPath(item.get) }))

export function Metrics() {
  return <section className="metrics" aria-label="Общие показатели">
    <div className="panel metric total">
      <span><Swords />Всего матчей</span>
      <div><strong>{number(total.count)}</strong>
        <div className="winloss" title={winsLabel(total.victories) + ', ' + lossesLabel(total.count - total.victories)}>
          <b className="text-win">{total.victories} В</b><b className="text-loss">{total.count - total.victories} П</b>
        </div>
      </div>
    </div>
    <div className="panel metric">
      <span><Target className="text-win" />Винрейт</span>
      <div><strong>{percent(total.rate)}</strong>
        <svg viewBox="0 0 40 40" className="win-donut" aria-hidden="true">
          <circle cx="20" cy="20" r="16" fill="none" stroke="#cc6876" strokeWidth="5" />
          <circle cx="20" cy="20" r="16" pathLength="100" strokeDasharray={total.rate + ' 100'}
            transform="rotate(-90 20 20)" fill="none" stroke="#60cda2" strokeWidth="5" />
        </svg>
      </div>
    </div>
    {metrics.map(({ label, id, Icon, tone, line, value }) => <div key={id} className="panel metric">
      <span><Icon color={tone} />{label}</span>
      <div><strong>{value}</strong>
        <svg viewBox="0 0 72 36" preserveAspectRatio="none" className="spark" role="img" aria-label={label + ' по группам из 5 последних игр, всего 65 матчей'}>
          <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={tone} stopOpacity=".28" /><stop offset="100%" stopColor={tone} stopOpacity="0" />
          </linearGradient></defs>
          <path d={line + 'V36H0Z'} fill={'url(#' + id + ')'} />
          <path d={line} fill="none" stroke={tone} strokeWidth="1.8" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
    </div>)}
    <div className="panel metric">
      <span><Flame color="#f69a61" />Текущая серия</span>
      <div><strong className={run.won ? 'text-win' : 'text-loss'}>{run.won ? winsLabel(run.count) : lossesLabel(run.count)}</strong></div>
    </div>
  </section>
}
