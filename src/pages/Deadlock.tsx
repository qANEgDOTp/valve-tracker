import { Crosshair, UserRound } from 'lucide-react'
import { Artwork } from '../components/Artwork'
import { duration, hour, matchDate, number, percent } from '../utils/format'
import type { DeadlockSnapshot } from '../services/deadlock'

type Props = { id:number; busy:boolean; data?:DeadlockSnapshot; error?:string; connect:()=>void }
const show = (value: number | null | undefined) => value == null ? '—' : number(value)

export function Deadlock({id,busy,data,error,connect}:Props) {
  if (!id) return <section className="panel padded">
    <h2>Steam-аккаунт для Deadlock</h2>
    <p className="my-3 text-muted">Выбери подключённый аккаунт в меню профиля или добавь его в настройках.</p>
    <button type="button" className="link" onClick={connect}>Подключить аккаунт</button>
  </section>
  if (busy && !data) return <p role="status">Загрузка Deadlock…</p>
  const history = data?.matches
  const wins = history?.filter(match=>match.player_match_outcome===1).length ?? 0
  const losses = history?.filter(match=>match.player_match_outcome===2).length ?? 0
  const scored = wins+losses
  const names = new Map(data?.heroes.map(hero=>[hero.id,hero.name]))
  const warning = [...new Set([error,...(data?.warnings ?? [])].filter(Boolean))]
  return <>
    {warning.length > 0 && <div className="notice warning" role="status">
      <div>{warning.map(message=><p key={message}>{message}</p>)}
        {data?.saved && <p>Показана сохранённая история.</p>}
      </div>
    </div>}
    <section className="panel padded">
      <div className="deadlock-profile">
        {data?.profile?.avatar ? <Artwork asset={'avatar:'+data.profile.avatar} /> : <UserRound size={38} aria-hidden="true"/>}
        <div><h2>{data?.profile?.name ?? 'Профиль Steam недоступен'}</h2>
          {data?.profile?.name && <p className="text-muted">Профиль Steam</p>}</div>
      </div>
      {history != null && <>
        <dl className="samples deadlock-summary">
          <div><dt>Доступные матчи</dt><dd><strong>{number(history.length)}</strong></dd></div>
          <div><dt>Винрейт</dt><dd><strong>{scored ? percent(100*wins/scored) : '—'}</strong></dd></div>
          <div><dt>Победы / поражения</dt><dd><strong>{number(wins)} / {number(losses)}</strong></dd></div>
        </dl>
        <p className="text-muted mt-3">Винрейт по {number(scored)} матчам с засчитанным результатом. Deadlock API может хранить часть сыгранных матчей.</p>
      </>}
    </section>
    <section className="panel">
      <div className="panel-top"><h2>Последние матчи Deadlock</h2></div>
      {!history?.length ? <p className="empty">{history ? 'Deadlock API не вернул матчей для этого аккаунта.' : 'История Deadlock недоступна.'}</p> :
        <div className="scroll-table"><table>
          <thead><tr>{['Матч','Герой','Результат','Дата','Длительность','У / С / А'].map(label=><th key={label}>{label}</th>)}</tr></thead>
          <tbody>{history.slice(0,10).map(match=>{
            const outcome = match.player_match_outcome
            const result = outcome===1?'Победа':outcome===2?'Поражение':
              outcome===3||outcome===4?'Штраф':outcome===0||outcome===5?'Не засчитан':'—'
            const timestamp = match.start_time ? match.start_time * 1000 : 0
            return <tr key={match.match_id}>
              <td>№{match.match_id}</td>
              <td><span className="portrait"><Crosshair size={15} aria-hidden="true"/>
                {match.hero_id ? names.get(match.hero_id) ?? 'Герой №'+match.hero_id : '—'}</span></td>
              <td><span className={outcome===1?'result won':outcome===2?'result lost':'text-muted'}>{result}</span></td>
              <td>{timestamp ? matchDate(timestamp)+' · '+hour(timestamp) : '—'}</td>
              <td>{match.match_duration_s == null ? '—' : duration(match.match_duration_s)}</td>
              <td>{[match.player_kills,match.player_deaths,match.player_assists].map(show).join(' / ')}</td>
            </tr>
          })}</tbody>
        </table></div>}
    </section>
  </>
}
