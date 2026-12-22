import type { Match, MatchView } from '../types/tracker.ts'
import { heroStats, summarize } from './stats.ts'
import { personalRecords } from './personalStats.ts'

export type RecapPeriod = 'year' | 'month' | 'week'
export type RecapScope = 'all' | MatchView

export function periodBounds(period: RecapPeriod, anchor: number) {
  const date = new Date(anchor)
  const y = date.getFullYear(), m = date.getMonth(), d = date.getDate()
  if (period === 'year') return [new Date(y, 0, 1).getTime(), new Date(y + 1, 0, 1).getTime()] as const
  if (period === 'month') return [new Date(y, m, 1).getTime(), new Date(y, m + 1, 1).getTime()] as const
  const monday = d - (date.getDay() + 6) % 7
  return [new Date(y, m, monday).getTime(), new Date(y, m, monday + 7).getTime()] as const
}

export function shiftPeriod(period: RecapPeriod, anchor: number, offset: number) {
  const start = new Date(periodBounds(period, anchor)[0])
  if (period === 'year') start.setFullYear(start.getFullYear() + offset)
  else if (period === 'month') start.setMonth(start.getMonth() + offset)
  else start.setDate(start.getDate() + offset * 7)
  return start.getTime()
}

export function recapMatches(history: Match[], scope: RecapScope, start: number, end: number) {
  return [...new Map(history.map(match => [match.id, match])).values()]
    .filter(match => Number.isFinite(match.time) && match.time > 0 && match.time >= start && match.time < end &&
      (scope === 'all' || (scope === 'opendota' ? match.significant : match.group === scope)))
    .sort((a, b) => a.time - b.time || a.id - b.id)
}

export function recapActivity(games: Match[], period: RecapPeriod, start: number, end: number, now: number) {
  const counts = new Map<number, { time: number; count: number; wins: number; losses: number }>()
  const cursor = new Date(start)
  while (cursor.getTime() < end && cursor.getTime() <= now) {
    const time = cursor.getTime()
    counts.set(time, { time, count: 0, wins: 0, losses: 0 })
    if (period === 'year') cursor.setMonth(cursor.getMonth() + 1)
    else cursor.setDate(cursor.getDate() + 1)
  }
  for (const match of games) {
    const date = new Date(match.time)
    date.setHours(0, 0, 0, 0)
    if (period === 'year') date.setDate(1)
    const bucket = counts.get(date.getTime())
    if (!bucket) continue
    bucket.count++
    if (match.won === true) bucket.wins++
    else if (match.won === false) bucket.losses++
  }
  return [...counts.values()]
}

export function matchTime(games: Match[]) {
  const known = games.filter(match => Number.isFinite(match.duration) && match.duration >= 0)
  return { seconds: known.reduce((sum, match) => sum + match.duration, 0), count: known.length }
}

export function recapSummary(games: Match[]) {
  const modes = new Map<string, number>()
  for (const match of games) {
    if (match.mode && match.mode !== '0') modes.set(match.mode, (modes.get(match.mode) ?? 0) + 1)
  }
  return {
    ...summarize(games),
    time: matchTime(games),
    heroes: heroStats(games.filter(match => match.hero.id && !match.hero.id.startsWith('unknown_'))).slice(0, 3),
    favoriteMode: [...modes.entries()].sort((a,b) => b[1] - a[1])[0],
    ...personalRecords(games),
  }
}
