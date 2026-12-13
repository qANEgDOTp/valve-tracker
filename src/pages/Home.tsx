import { useState } from 'react'
import { ArrowRight, ChevronRight, Star } from 'lucide-react'
import { matches, player } from '../data/demo'
import { bySuccess, heroStats } from '../utils/stats'
import { gamesLabel, number, percent } from '../utils/format'
import type { Navigate } from '../types/tracker'
import { MatchList } from '../components/Matches'
import { Trend, type TrendProps } from '../components/Trend'
import { Metrics } from '../components/Metrics'

const frequent = heroStats(matches)
const successful = bySuccess(frequent)

function Profile({ navigate }: { navigate: Navigate }) {
  return <section className="profile panel" aria-label="Профиль игрока">
    <img src={player.avatar} className="avatar" alt="Аватар Kuro" />
    <div className="identity">
      <h2>{player.name}</h2>
      <div className="rank">
        <img src="/profile/rank_icon_6.png" alt="" />
        <span>{player.rank}</span>
        <i />
        <button title="Ручная запись MMR · Открыть рейтинг" onClick={() => navigate('rating')}>
          {number(player.mmr)} <span>MMR</span>
        </button>
      </div>
    </div>
    <button className="favorite" title="Открыть любимого героя" onClick={() => navigate('heroes', player.favorite)}>
      <Star size={14} fill="currentColor" /> {player.favorite} <ChevronRight size={15} />
    </button>
  </section>
}

function TopHeroes({ navigate }: { navigate: Navigate }) {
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
      {(best ? successful : frequent).slice(0, 4).map(({ hero, count, rate }) =>
        <button key={hero.id} className="hero-row" onClick={() => navigate('heroes', hero.name)}>
          <img alt="" src={'/heroes/' + hero.id + '.png'} loading="lazy" />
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
  return <>
    <Profile navigate={navigate} />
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
      <MatchList rows={matches.slice(0, 5)} open={trend.open} />
    </section>
  </>
}
