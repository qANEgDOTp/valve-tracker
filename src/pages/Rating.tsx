import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useTracker } from '../state/Tracker'
import { date, number } from '../utils/format'

export default function Rating() {
  const { ratings } = useTracker()
  if (!ratings.length) return <p>Нет записей MMR</p>
  const player = { mmr: ratings.at(-1)!.value }
  const values = ratings.map(p => p.value)
  return <>
    <section className="panel padded">
      <h2>Рейтинг MMR</h2>
      <p className="text-muted mt-2">Пример ручных записей. Ввод и правка рейтинга появятся в полной версии.</p>
      <div className="samples">
        <div><p>Текущий</p><strong>{number(player.mmr)}</strong></div>
        <div><p>Максимум</p><strong>{number(Math.max(...values))}</strong></div>
        <div><p>Минимум</p><strong>{number(Math.min(...values))}</strong></div>
        <div><p>Изменение</p><strong className="text-win">+{player.mmr - values[0]!}</strong></div>
      </div>
      <div className="chart rating-chart">
        <ResponsiveContainer height="100%" width="100%" minWidth={0}>
          <AreaChart data={ratings} margin={{ top: 15, right: 25, bottom: 5 }}>
            <CartesianGrid vertical={false} stroke="#344456" strokeDasharray="4 4" />
            <XAxis dataKey="time" tickFormatter={date} tick={{ fill: '#a2b6ce' }} tickMargin={8} axisLine={false} tickLine={false} />
            <YAxis domain={['auto', 'auto']} tick={{ fill: '#a2b6ce' }} axisLine={false} tickLine={false} />
            <Tooltip labelFormatter={value => date(Number(value))} contentStyle={{ backgroundColor: '#162435', borderRadius: '6px', borderColor: '#334a60' }} />
            <Area name="MMR" dataKey="value" type="monotone" stroke="#6ac4ff" fill="#268ce73d" strokeWidth={3} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  </>
}
