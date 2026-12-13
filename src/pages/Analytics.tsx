import { Trend, type TrendProps } from '../components/Trend'
import { matches } from '../data/demo'
import { summarize } from '../utils/stats'
import { gamesLabel, kda, number, percent } from '../utils/format'

export default function Analytics(props: TrendProps) {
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
