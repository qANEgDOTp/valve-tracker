import type { Match } from '../types/tracker.ts'
import { mean, ratio, summarize } from './stats.ts'

export const day = 86400000
export function periods(games: Match[], days: number, now: number) {
  const d = new Date(now)
  const start = new Date(d.getFullYear(),d.getMonth(),d.getDate()-days+1).getTime()
  const prior = new Date(d.getFullYear(),d.getMonth(),d.getDate()-days*2+1).getTime()
  return [games.filter(m=>m.time >= start && m.time <= now),
    games.filter(m=>m.time >= prior && m.time < start)] as const
}
export function byDuration(games: Match[]) {
  return ['До 30 мин','30–39 мин','40–49 мин','От 50 мин'].map((label,i) => ({
    label, ...summarize(games.filter(m=>m.duration >= [0,1800,2400,3000][i]! && m.duration < [1800,2400,3000,Infinity][i]!))
  }))
}
export function consistency(games: Match[]) {
  const avg = mean(games,ratio)
  const sample = games.filter(m=>Number.isFinite(ratio(m)))
  if (sample.length < 5 || avg <= 0) return NaN
  return Math.sqrt(mean(sample,m=>(ratio(m)-avg)**2))/avg*100
}
export function longest(games: Match[], won: boolean) {
  let best = 0, run = 0
  for (const game of games) {
    run = game.won === won ? run+1 : 0
    best = Math.max(best,run)
  }
  return best
}
export function daily(games: Match[], days: number, now: number) {
  const ref=new Date(now)
  const midnight=new Date(ref.getFullYear(),ref.getMonth(),ref.getDate()-days+1)
  const data = new Map<number,Match[]>()
  for(let i=0;i<days;i++) {
    const t = new Date(midnight)
    t.setDate(t.getDate()+i)
    data.set(t.getTime(),[])
  }
  for(const m of games) {
    const t = new Date(m.time)
    data.get(t.setHours(0,0,0,0))?.push(m)
  }
  const val=(v:number)=>Number.isFinite(v)?Number(v.toFixed(2)):null
  return [...data].map(([time,group])=>{
    const stats = summarize(group)
    return {
      time,count:stats.count,victories:stats.victories,losses:stats.losses,
      rate:val(stats.rate),kda:val(stats.kda),gpm:val(stats.gpm),xpm:val(stats.xpm),
    }
  })
}
