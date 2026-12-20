import { Items, Teams } from './Teams'
import { useTracker } from '../state/Tracker'
import { ArrowRight, ChevronRight } from 'lucide-react'
import { modeLabel } from '../services/opendota'
import { Artwork } from './Artwork'
import { number } from '../utils/format'
import { date, duration, hour, kda, matchDate } from '../utils/format'
import { ratio } from '../utils/stats'
import type { Match, Navigate } from '../types/tracker'
import { web } from '../services/native'

function Result({ won }: { won: boolean | null }) {
  if (won == null) return <span>—</span>
  return <span className={won ? 'result won' : 'result lost'}>{won ? 'Победа' : 'Поражение'}</span>
}
function Score({ game }: { game: Match }) {
  return <span className="score">{number(game.kills)} <i>/</i> {number(game.deaths)} <i>/</i> {number(game.assists)}</span>
}

export function MatchList({ rows, open, extended }: { extended?: boolean; rows: Match[]; open: (m: Match) => void }) {
  return <>
    <div className={extended ? "match-table extended" : "match-table"}>
    <div className="match-row columns" aria-hidden="true">
      <span>Герой</span><span>Результат</span><span>K / D / A</span><span>KDA</span>
      <span>GPM</span><span>XPM</span><span>Время</span><span>Режим</span><span>Дата</span>{extended && <><span>Крипы</span><span>Предметы</span></>}
    </div>
    {rows.map(m => <button key={m.id} className="match-row match" onClick={() => open(m)}>
      <span className="portrait"><Artwork asset={'heroes:' + m.hero.id} />{m.hero.name}</span>
      <span><Result won={m.won} /></span><Score game={m} />
      <span>{kda(ratio(m))}</span><span>{number(m.gpm)}</span><span>{number(m.xpm)}</span>
      <span>{duration(m.duration)}</span><span title={modeLabel(m.mode)}>{modeLabel(m.mode)}</span>
      <span>{matchDate(m.time)}, {hour(m.time)}</span>
      {extended && <><span>{number(m.creeps)}</span><Items ids={m.items} /></>}
      <ChevronRight size={16} />
    </button>)}
    </div>
    {web && <div className="mobile-match-list">
      {rows.map(m=><button key={m.id} type="button" className="mobile-match-card" onClick={()=>open(m)}>
        <div className="mobile-match-head"><span className="portrait"><Artwork asset={'heroes:'+m.hero.id}/>{m.hero.name}</span><Result won={m.won}/></div>
        <span className="text-muted">{matchDate(m.time)} · {hour(m.time)} · {modeLabel(m.mode)}</span>
        <dl className="mobile-match-stats">
          <div><dt>K / D / A</dt><dd><Score game={m}/></dd></div>
          <div><dt>Время</dt><dd>{duration(m.duration)}</dd></div>
          <div><dt>KDA</dt><dd>{kda(ratio(m))}</dd></div>
          <div><dt>GPM / XPM</dt><dd>{number(m.gpm)} / {number(m.xpm)}</dd></div>
        </dl>
        {extended && <div className="mobile-match-items"><span>Крипы · {number(m.creeps)}</span><Items ids={m.items}/></div>}
      </button>)}
    </div>}
  </>
}

export function MatchInfo({ match: m, navigate }: { match: Match; navigate: Navigate }) {
  const {current} = useTracker()
  return <>
    <div className="flex gap-4 items-center mb-5">
      <Artwork className="w-24 rounded-md" asset={'heroes:' + m.hero.id} />
      <div className="grow"><h3>{m.hero.name}</h3><p>{date(m.time)} {m.time ? new Date(m.time).getFullYear() : ''} · {hour(m.time)}</p></div>
      <Result won={m.won} />
    </div>
    <dl className="details-grid">
      {Object.entries({ 'Режим': modeLabel(m.mode), 'Время': duration(m.duration), 'Крипы': number(m.creeps),
        'K / D / A': <Score game={m} />, KDA: kda(ratio(m)), 'GPM / XPM': number(m.gpm) + ' / ' + number(m.xpm),
      }).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
    {current.id ? <Teams key={m.id} match={m} /> : <p className="my-5">Демоматч. Данные о предметах и составах команд недоступны.</p>}
    <button className="link" onClick={() => navigate('matches', m.hero.name)}>Другие матчи на герое <ArrowRight size={15} /></button>
  </>
}
