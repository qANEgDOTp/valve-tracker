import { ArrowRight, ChevronRight } from 'lucide-react'
import { modeLabel } from '../services/opendota'
import { Artwork } from './Artwork'
import { number } from '../utils/format'
import { date, duration, hour, kda } from '../utils/format'
import { ratio } from '../utils/stats'
import type { Match, Navigate } from '../types/tracker'

function Result({ won }: { won: boolean | null }) {
  if (won == null) return <span>—</span>
  return <span className={won ? 'result won' : 'result lost'}>{won ? 'Победа' : 'Поражение'}</span>
}
function Score({ game }: { game: Match }) {
  return <span className="score">{game.kills} <i>/</i> {game.deaths} <i>/</i> {game.assists}</span>
}

export function MatchList({ rows, open }: { rows: Match[]; open: (m: Match) => void }) {
  return <div className="match-table">
    <div className="match-row columns" aria-hidden="true">
      <span>Герой</span><span>Результат</span><span>K / D / A</span><span>KDA</span>
      <span>GPM</span><span>XPM</span><span>Время</span><span>Режим</span><span>Дата</span>
    </div>
    {rows.map(m => <button key={m.id} className="match-row match" onClick={() => open(m)}>
      <span className="portrait"><Artwork asset={'heroes:' + m.hero.id} />{m.hero.name}</span>
      <span><Result won={m.won} /></span><Score game={m} />
      <span>{kda(ratio(m))}</span><span>{number(m.gpm)}</span><span>{number(m.xpm)}</span>
      <span>{duration(m.duration)}</span><span>{modeLabel(m.mode)}</span>
      <span>{date(m.time)}, {hour(m.time)}</span>
      <ChevronRight size={16} />
    </button>)}
  </div>
}

export function MatchInfo({ match: m, navigate }: { match: Match; navigate: Navigate }) {
  return <>
    <div className="flex gap-4 items-center mb-5">
      <Artwork className="w-24 rounded-md" asset={'heroes:' + m.hero.id} />
      <div className="grow"><h3>{m.hero.name}</h3><p>{date(m.time)} {new Date(m.time).getFullYear()} · {hour(m.time)}</p></div>
      <Result won={m.won} />
    </div>
    <dl className="details-grid">
      {Object.entries({ 'Режим': modeLabel(m.mode), 'Время': duration(m.duration), 'Крипы': number(m.creeps),
        'K / D / A': <Score game={m} />, KDA: kda(ratio(m)), 'GPM / XPM': number(m.gpm) + ' / ' + number(m.xpm),
      }).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
    <p className="my-5">Данные о предметах и составах команд недоступны.</p>
    <button className="link" onClick={() => navigate('matches', m.hero.name)}>Другие матчи на герое <ArrowRight size={15} /></button>
  </>
}
