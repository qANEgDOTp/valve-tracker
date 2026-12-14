import type { DeadlockHero, DeadlockMatch } from '../services/deadlock.ts'
import { duration, hour, matchDate, number } from './format.ts'

export type HeroMap = ReadonlyMap<number,DeadlockHero>
export type OpenMatch = (match:DeadlockMatch)=>void
export const valid = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0
export const matchDuration = (seconds: number | null) => valid(seconds) && seconds>0 ? duration(seconds) : '—'
export const show = (value: number | null) => valid(value) ? number(value) : '—'
export const ratio = (m:DeadlockMatch) =>
  valid(m.player_kills) && valid(m.player_deaths) && valid(m.player_assists)
    ? (m.player_kills+m.player_assists)/Math.max(1,m.player_deaths) : null
export const score = (m:DeadlockMatch) => [m.player_kills,m.player_deaths,m.player_assists].map(show).join(' / ')
export const when = (m:DeadlockMatch, withClock = false) =>
  m.start_time ? matchDate(m.start_time*1000)+(withClock?' · '+hour(m.start_time*1000):'') : '—'
export const heroName = (id:number|null,heroes:HeroMap) =>
  id!=null && id>0 ? heroes.get(id)?.name ?? 'Герой №'+id : 'Герой неизвестен'

export function outcome(value: number | null) {
  if (value===1) return {label:'Победа',kind:'won'} as const
  if (value===2) return {label:'Поражение',kind:'lost'} as const
  if (value===3 || value===4) return {label:'Штраф',kind:'neutral'} as const
  if (value===5) return {label:'Не засчитан',kind:'neutral'} as const
  return {label:'Исход не определён',kind:'neutral'} as const
}

const matchModes: Record<number,string> = {
  1:'Обычный матч',2:'Закрытое лобби',3:'Против ботов',4:'Рейтинг',5:'Тестовый матч',
  6:'Обучение',7:'Лаборатория героев',8:'Калибровка',
}
export function mode(m:DeadlockMatch) {
  if (m.game_mode===4) return 'Уличная драка'
  if (m.game_mode===3) return 'Песочница'
  const label = m.match_mode ? matchModes[m.match_mode] : undefined
  return label ?? (m.game_mode===1 ? 'Стандартный режим' : 'Режим неизвестен')
}

type Metric = (game:DeadlockMatch)=>number|null
export function average(rows: readonly DeadlockMatch[], field: Metric) {
  let sum=0, count=0
  for (const match of rows) {
    const value=field(match)
    if (valid(value)) {sum+=value;count++}
  }
  return count ? sum/count : null
}
export function summarize(rows:readonly DeadlockMatch[]) {
  let wins=0, losses=0
  for (const match of rows) {
    if (match.player_match_outcome===1) wins++
    if (match.player_match_outcome===2) losses++
  }
  const scored=wins+losses
  return {
    count:rows.length,wins,losses,scored,unknown:rows.length-scored,rate:scored ? wins*100/scored : null,
    kda:average(rows,ratio), kills:average(rows,m=>m.player_kills),
    deaths:average(rows,m=>m.player_deaths), assists:average(rows,m=>m.player_assists),
  }
}

export function heroesByMatch(rows:readonly DeadlockMatch[]) {
  const groups=new Map<number,DeadlockMatch[]>()
  for (const match of rows) {
    if (!match.hero_id) continue
    const group=groups.get(match.hero_id)
    if (group) group.push(match)
    else groups.set(match.hero_id,[match])
  }
  return [...groups].map(([id,games])=>({id,games,...summarize(games)}))
    .sort((a,b)=>b.count-a.count || a.id-b.id)
}

export function trend(rows:readonly DeadlockMatch[], limit:number) {
  return rows.slice(0,limit).reverse().map((match,i,window)=>{
    const {rate,scored}=summarize(window.slice(Math.max(0,i-9),i+1))
    return {match, point:i+1, rate, scored}
  })
}

const definitions: {title:string; get:Metric; type?:'time'|'decimal'}[] = [
  {title:'Убийства',get:m=>m.player_kills},{title:'Помощь',get:m=>m.player_assists},
  {title:'Добивания',get:m=>m.last_hits},{title:'Денаи',get:m=>m.denies},
  {title:'Ценность героя',get:m=>m.net_worth},{title:'Длительность',get:m=>valid(m.match_duration_s)&&m.match_duration_s>0?m.match_duration_s:null,type:'time'},
  {title:'Лучший KDA',get:ratio,type:'decimal'},
]
export function records(rows: readonly DeadlockMatch[]) {
  return definitions.map(({title,get,type})=>{
    let top:DeadlockMatch|undefined, best:number|null=null
    for (const match of rows) {
      const value=get(match)
      if (valid(value)&&(best==null||value>best)) {best=value;top=match}
    }
    return {title,match:top,value:best,type}
  })
}

export function longestWinStreak(rows: readonly DeadlockMatch[]) {
  let run=0,best=0
  for(const match of rows){
    run=match.player_match_outcome===1?run+1:0
    best=Math.max(best,run)
  }
  return best
}
