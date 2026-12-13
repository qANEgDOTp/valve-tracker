import { useState } from 'react'
import { ArrowRight, ChevronRight, Star } from 'lucide-react'
import { useTracker } from '../state/Tracker'
import { rankName } from '../services/opendota'
import { Artwork } from '../components/Artwork'
import { bySuccess } from '../utils/stats'
import { gamesLabel, number, percent } from '../utils/format'
import type { Navigate } from '../types/tracker'
import { MatchList } from '../components/Matches'
import { Trend, type TrendProps } from '../components/Trend'
import { Metrics } from '../components/Metrics'

function Profile({ navigate }: { navigate: Navigate }) {
  const { current: player, rows, ratings } = useTracker()
  const favorite = rows[0]!.hero
  const mmr = ratings.at(-1)?.value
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
        <i />
        <button title="Ручная запись MMR · Открыть рейтинг" onClick={() => navigate('rating')}>
          {mmr == null ? 'Ввести' : number(mmr)} <span>MMR</span>
        </button>
      </div>
    </div>
    <button className="favorite" title="Открыть любимого героя" onClick={() => navigate('heroes', favorite.name)}>
      <Star size={14} fill="currentColor" /> {favorite.name} <ChevronRight size={15} />
    </button>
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
