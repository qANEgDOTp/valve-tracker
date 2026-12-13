import { Trend, type TrendProps } from '../components/Trend'
import { useTracker } from '../state/Tracker'
import { summarize } from '../utils/stats'
import { gamesLabel, kda, number, percent } from '../utils/format'

export default function Analytics(props: TrendProps) {
  const { matches } = useTracker()
  return <>
    <section className="panel padded">
      <h2>Винрейт за последние матчи</h2>
      <div className="samples">
        {[10,20,50,100].map(count => {
          const row = summarize(matches.slice(0, count))
          return <div key={count}><p>{gamesLabel(count)}</p>
            <strong>{percent(row.rate)}</strong>
            <span>{kda(row.kda)} KDA · {number(row.gpm)} GPM</span>
          </div>
        })}
      </div>
    </section>
    <Trend {...props} />
  </>
}
