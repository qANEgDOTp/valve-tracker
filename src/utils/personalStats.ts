import type { Hero, Match } from '../types/tracker.ts'
import { ratio } from './stats.ts'

export function matchupRows(games: Match[], team: 'allies' | 'enemies') {
  const rows = new Map<string,{ hero: Hero; games: Match[]; wins: number; losses: number; sum: number; samples: number }>()
  const seen = new Set<number>()
  let covered = 0
  for (const game of games) {
    if (seen.has(game.id)) continue
    seen.add(game.id)
    const heroes = game.lineup?.[team]
    if (!heroes?.length) continue
    covered++
    const kda = ratio(game)
    for (const hero of new Map(heroes.map(hero=>[hero.id,hero])).values()) {
      const row = rows.get(hero.id) ?? {hero,games:[],wins:0,losses:0,sum:0,samples:0}
      row.games.push(game)
      if (game.won === true) row.wins++
      if (game.won === false) row.losses++
      if (Number.isFinite(kda)) { row.sum += kda; row.samples++ }
      rows.set(hero.id,row)
    }
  }
  return { covered, total: seen.size, rows: [...rows.values()].map(row => ({
    ...row, rate: 100 * row.wins / (row.wins + row.losses), kda: row.sum / row.samples,
  })) }
}

export const recordFields = [
  ['Убийства', (m: Match) => m.kills],
  ['Добитые крипы', (m: Match) => m.creeps],
  ['Золото в минуту', (m: Match) => m.gpm],
  ['Опыт в минуту', (m: Match) => m.xpm],
  ['Ассисты', (m: Match) => m.assists],
  ['Урон по героям', (m: Match) => m.damage ?? NaN],
  ['Самая длинная игра', (m: Match) => m.duration],
  ['Лучший KDA', ratio],
] as const

export function personalRecords(games: Match[]) {
  const ordered = [...new Map(games.map(game=>[game.id,game])).values()]
    .sort((a,b)=>b.time-a.time || b.id-a.id)
  const records = recordFields.map(([label, get]) => {
    let best: Match | undefined
    let value = -Infinity, count = 0
    for (const game of ordered) {
      const num = get(game)
      if (!Number.isFinite(num)) continue
      count++
      if (num > value) { best = game; value = num }
    }
    return { label, best, value, count }
  })
  let current: Match[] = [], streak: Match[] = []
  for (const game of ordered) {
    if (game.won !== true) { current = []; continue }
    current.push(game)
    if (current.length > streak.length) streak = current
  }
  return { records, streak, total: ordered.length }
}
