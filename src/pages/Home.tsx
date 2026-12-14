import { useState } from 'react'
import { ArrowRight, ChevronRight, Star, Trophy } from 'lucide-react'
import { useTracker } from '../state/Tracker'
import { modeLabel, rankName } from '../services/opendota'
import { Artwork } from '../components/Artwork'
import { bySuccess } from '../utils/stats'
import { duration, gamesLabel, matchDate, number, percent } from '../utils/format'
import type { Navigate } from '../types/tracker'
import { Trend, type TrendProps } from '../components/Trend'
import { Metrics } from '../components/Metrics'

function Profile({ navigate }: { navigate: Navigate }) {
  const { current: player, rows } = useTracker()
  const favorite = rows[0]!.hero
  return <section className={'profile panel ' + (favorite.id === 'juggernaut' ? 'jugg' : 'other')} aria-label="Профиль игрока">
    {favorite.id !== 'juggernaut' && <>
      <Artwork className="backdrop" asset={'heroes:' + favorite.id} />
      <Artwork className="render" asset={'render:' + favorite.id} />
    </>}
    <Artwork asset={player.id ? 'avatar:' + (player.avatar || '') : player.avatar!} className="avatar" alt={'Аватар ' + player.name} />
    <div className="identity">
      <h2 title={player.name}>{player.name}</h2>
      <div className="rank">
        {player.tier && player.tier >= 10 ? <Artwork asset={'rank:' + Math.floor(player.tier / 10)} /> : null}
        <span>{rankName(player.tier)}</span>
      </div>
    </div>
    <button className="favorite" title="Открыть любимого героя" onClick={() => navigate('heroes', favorite.name)}>
      <Star size={14} fill="currentColor" /> {favorite.name} <ChevronRight size={15} />
    </button>
  </section>
}

function RatingCard({ navigate }: { navigate: Navigate }) {
  const { current, ratings } = useTracker()
  const mmr = ratings.at(-1)?.value
  const goal = current.goal
  const remaining = goal && mmr != null ? Math.max(0,goal-mmr) : null
  return <section className="panel winter-rating">
    <div><h2><Trophy size={18}/> Рейтинг MMR</h2><p className="text-muted">Ручные записи</p></div>
    <strong>{mmr == null ? '—' : number(mmr)} <small>MMR</small></strong>
    {goal && mmr != null ?
      <div className="winter-goal">
        <div><span>Цель · {number(goal)}</span><span>{remaining ? 'Осталось ' + number(remaining) : 'Цель достигнута'}</span></div>
        <progress aria-label="Прогресс к цели MMR" max={goal} value={Math.min(mmr,goal)} />
      </div> :
      <p className="text-muted">{goal ? 'Цель · '+number(goal)+' MMR' : mmr == null ? 'Добавь первую запись в рейтинге' : 'Личная цель пока не задана'}</p>}
    <button type="button" className="link" onClick={()=>navigate('rating')}>{mmr == null ? 'Записать MMR' : 'Открыть рейтинг'} <ArrowRight size={16}/></button>
  </section>
}

function TopHeroes({ navigate }: { navigate: Navigate }) {
  const { rows: frequent } = useTracker()
  const successful = bySuccess(frequent)
  const [best, setBest] = useState(false)
  return <section className="panel top-heroes">
    <div className="panel-top"><h2>Мои герои</h2>
      <button className="link" onClick={() => navigate('heroes')}>Все герои <ArrowRight /></button>
    </div>
    <div className="tabs">
      <button aria-pressed={!best} onClick={() => setBest(false)}>Частые</button>
      <button aria-pressed={best} onClick={() => setBest(true)}>Успешные</button>
      {best && <small>от 20 матчей</small>}
    </div>
    <div className="top-list">
      {best && !successful.length && <p className="empty">Пока нет героев с 20 известными результатами.</p>}
      {(best ? successful : frequent).slice(0, 4).map(({ hero, count, rate }) =>
        <button key={hero.id} className="hero-row" onClick={() => navigate('heroes', hero.name)}>
          <Artwork asset={'heroes:' + hero.id} />
          <div><strong>{hero.name}</strong><p>{gamesLabel(count)}</p></div>
          <div className={'rate ' + (rate >= 50 ? 'text-win' : 'text-loss')}>
            {percent(rate)}
            <span><i style={{ width: rate + '%' }} /></span>
          </div>
        </button>)}
    </div>
  </section>
}

export default function Home({ navigate, ...trend }: TrendProps & { navigate: Navigate }) {
  const { matches } = useTracker()
  return <>
    <div className="winter-intro"><Profile navigate={navigate} /><RatingCard navigate={navigate}/></div>
    <Metrics />
    <div className="board">
      <Trend {...trend} />
      <TopHeroes navigate={navigate} />
    </div>
    <section className="panel">
      <div className="panel-top">
        <h2>Последние матчи</h2>
        <button className="link" onClick={() => navigate('matches')}>Все матчи <ArrowRight /></button>
      </div>
      <div className="winter-recent">
        {matches.slice(0,5).map(match=><button type="button" className="winter-match-tile" key={match.id} onClick={()=>trend.open(match)}>
          <Artwork asset={'heroes:'+match.hero.id}/>
          <div className="winter-match-body">
            <div><strong>{match.hero.name}</strong><small>{matchDate(match.time)} · {duration(match.duration)}</small></div>
            <span className={match.won == null ? 'text-muted' : match.won ? 'text-win' : 'text-loss'}>
              {match.won == null ? 'Исход неизвестен' : match.won ? 'Победа' : 'Поражение'}
            </span>
            <small>{number(match.kills)} / {number(match.deaths)} / {number(match.assists)} · {modeLabel(match.mode)}</small>
          </div>
        </button>)}
      </div>
    </section>
  </>
}
