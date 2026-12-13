import { useEffect, useState } from 'react'
import { useTracker } from '../state/Tracker'
import type { Match } from '../types/tracker'
import { type Raw, items, equipment, heroFor, numeric } from '../services/opendota'
import { request } from '../services/native'
import { number } from '../utils/format'
import { Artwork } from './Artwork'

interface Detail { players: Raw[]; radiant: number | null; dire: number | null; purchases: string[] | null }
const loading = new Map<string,Promise<Detail>>()
function teams(id: number, mid: number) {
  const key = id + '/' + mid
  const result = loading.get(key) ?? request<Detail>('detail', {id,mid}).finally(()=>loading.delete(key))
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
  useEffect(()=>{
    let active = true
    teams(current.id,match.id).then(data => {
      if (!active) return
      setDetail(data)
      if (data.purchases) notePurchases(current.id,match.id,data.purchases)
    }, e => { if (active) setError(String(e)) })
    return () => { active = false }
  },[current.id,match.id,notePurchases])
  return <div className="my-4">
    <div className="flex gap-4 items-center mb-4">Предметы <Items ids={match.items} /></div>
    {!detail ? <p className="text-muted">{error || 'Загрузка составов…'}</p> : <>
      {['Силы Света','Силы Тьмы','Сторона неизвестна'].map((label,index) => {
        const members = detail.players.filter(p => {
          const slot = numeric(p.player_slot)
          return (slot < 128 ? 0 : slot < 256 ? 1 : 2) === index
        })
        if (!members.length && index===2) return null
        const score = [detail.radiant,detail.dire][index]
        return <section key={label} className="my-5">
          <h3 className={index===0 ? 'text-win' : index===1 ? 'text-loss' : ''}>{label} {score != null && ' · ' + score}</h3>
          {!members.length ? <p>Нет данных</p> : <div className="scroll-table">
            <table>
              <thead><tr>{['Герой','Ур.','K / D / A','GPM','XPM','Крипы','Ценность','Урон','Лечение','Предметы'].map(s=><th key={s}>{s}</th>)}</tr></thead>
              <tbody>{members.map((p,i) => {
                const hero=heroFor(p.hero_id)
                const stat=(key:string) => number(numeric(p[key]))
                return <tr className={p.account_id===current.id ? 'self' : ''} key={i}>
                  <td><div className="portrait"><Artwork asset={'heroes:'+hero.id} />
                    <div>{hero.name}<small>{String(p.personaname || 'Игрок скрыт')}</small></div></div></td>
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
