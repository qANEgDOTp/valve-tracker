import { useEffect, useState } from 'react'
import { UsersRound } from 'lucide-react'
import { useTracker } from '../state/Tracker'
import type { Match } from '../types/tracker'
import { type Raw, items, equipment, heroFor, numeric } from '../services/opendota'
import { request } from '../services/native'
import { number } from '../utils/format'
import { Artwork } from './Artwork'
import { MatchTimeline } from './MatchTimeline'
import { partyStatus, side } from '../utils/party'

interface Detail { players: Raw[]; radiant: number | null; dire: number | null; purchases: string[] | null; warning?: string }
const loading = new Map<string,Promise<Detail>>()
function teams(id: number, mid: number, refresh: boolean) {
  const key = id + '/' + mid
  const result = loading.get(key) ?? request<Detail>('detail', {id,mid,refresh}).finally(()=>loading.delete(key))
  loading.set(key,result)
  return result
}
export function Items({ ids }: { ids?: number[] }) {
  return <span className="items">{ids?.length ? ids.map((code,i) => {
    const item = items.get(code)
    return item ? <Artwork key={i} asset={'items:' + item.id} title={item.name} alt={item.name} /> :
      <small key={i} title={'Предмет №' + code}>?</small>
  }) : '—'}</span>
}

export function Teams({ match }: { match: Match }) {
  const { current, notePurchases } = useTracker()
  const [detail, setDetail] = useState<Detail>()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(true)
  const [attempt, setAttempt] = useState(0)
  const [picked, setPicked] = useState<number[]>([])
  const [comparing, setComparing] = useState(false)
  useEffect(()=>{
    let active = true
    setPending(true)
    setError('')
    teams(current.id,match.id,attempt > 0).then(data => {
      if (!active) return
      setDetail(data)
      if (data.purchases) notePurchases(current.id,match.id,data.purchases)
    }, e => { if (active) setError(String(e)) }).finally(() => { if (active) setPending(false) })
    return () => { active = false }
  },[current.id,match.id,notePurchases,attempt])
  const ownerIndex = detail?.players.findIndex(player => player.account_id === current.id) ?? -1
  const owner = detail?.players[ownerIndex]
  const selected = picked.filter(index => detail?.players[index])
  if (!selected.length) selected.push(Math.max(0, ownerIndex))
  function pick(index: number) {
    if (!comparing) setPicked([index])
    else if (selected.includes(index)) {
      if (selected.length > 1) setPicked(selected.filter(value => value !== index))
    } else if (selected.length < 4) setPicked([...selected, index])
  }
  return <div className="my-4">
    <div className="timeline-markers mb-4">
      <span>Твои итоговые предметы</span><Items ids={match.items} />
      <button type="button" className="link" disabled={pending} onClick={() => setAttempt(value => value + 1)}>
        {pending ? 'Загрузка…' : 'Обновить данные матча'}
      </button>
    </div>
    {(error || detail?.warning) && <p className="text-muted mb-3" role="status">{error || detail?.warning}</p>}
    {detail && <>
      <div className="timeline-markers mb-3">
        <button type="button" className="link" aria-pressed={comparing} onClick={() => {
          if (comparing) setPicked(selected.slice(0,1))
          setComparing(!comparing)
        }}>{comparing ? 'Сравнение · ' + selected.length + '/4' : 'Сравнить игроков'}</button>
        <span className="text-muted">{comparing ? 'Выбери от 2 до 4 героев в обеих командах' : 'Нажми на героя в составе, чтобы посмотреть его показатели'}</span>
      </div>
      <MatchTimeline players={detail.players} selected={selected} duration={match.duration} />
      {['Силы Света','Силы Тьмы','Сторона неизвестна'].map((label,index) => {
        const members = detail.players.filter(p => {
          return (side(p.player_slot) ?? 2) === index
        })
        if (!members.length && index===2) return null
        const score = [detail.radiant,detail.dire][index]
        return <section key={label} className="my-5">
          <h3 className={index===0 ? 'text-win' : index===1 ? 'text-loss' : ''}>{label} {score != null && ' · ' + score}</h3>
          {!members.length ? <p>Нет данных</p> : <div className="scroll-table">
            <table>
              <thead><tr>{['Герой','Ур.','K / D / A','GPM','XPM','Крипы','Ценность','Урон','Лечение','Предметы'].map(s=><th key={s}>{s}</th>)}</tr></thead>
              <tbody>{members.map(p => {
                const hero=heroFor(p.hero_id)
                const stat=(key:string) => number(numeric(p[key]))
                const i = detail.players.indexOf(p)
                const active = selected.includes(i)
                const status = partyStatus(owner,p,detail.players)
                return <tr className={active ? 'self' : ''} key={i}>
                  <td><button type="button" className="portrait match-player" aria-pressed={active}
                    disabled={comparing && !active && selected.length >= 4} onClick={() => pick(i)}>
                    <Artwork asset={'heroes:'+hero.id} />
                    <span>{hero.name}<small>{String(p.personaname || 'Игрок скрыт')}
                      {status === 'party' && <span className="party-icon" title="В твоей пати" aria-label="В твоей пати"><UsersRound size={15} /></span>}
                      {status === 'unknown' && p !== owner && (!owner || side(p.player_slot) === side(owner.player_slot)) &&
                        <span className="party-icon text-muted" title="Пати не определена">?</span>}
                    </small></span></button></td>
                  <td>{stat('level')}</td><td>{['kills','deaths','assists'].map(stat).join(' / ')}</td>
                  {['gold_per_min','xp_per_min','last_hits','net_worth','hero_damage','hero_healing'].map(k=><td key={k}>{stat(k)}</td>)}
                  <td><Items ids={equipment(p)} /></td>
                </tr>
              })}</tbody>
            </table>
          </div>}
        </section>
      })}
    </>}
  </div>
}
