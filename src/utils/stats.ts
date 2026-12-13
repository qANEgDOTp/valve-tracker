import type { HeroStats, Match, MatchView } from '../types/tracker.ts'

export function splitHistory(history: Match[]): Record<MatchView, Match[]> {
  const groups: Record<MatchView, Match[]> = { ranked: [], allpick: [], other: [], opendota: [] }
  for (const match of history) {
    groups[match.group].push(match)
    if (match.significant) groups.opendota.push(match)
  }
  return groups
}

export const ratio = (m: Match) => (m.kills + m.assists) / Math.max(1, m.deaths)
export const victories = (games: Match[]) => games.filter(m => m.won).length
export const losses = (games: Match[]) => games.filter(m => m.won === false).length
export const rate = (games: Match[]) => {
  const w = victories(games), known = w + losses(games)
  return known ? w / known * 100 : NaN
}
export const mean = (games: Match[], get: (game: Match) => number) =>
  {
    let sum = 0, count = 0
    for (const m of games) {
      const n = get(m)
      if (Number.isFinite(n)) { sum += n; count++ }
    }
    return count ? sum / count : NaN
  }

export function summarize(games: Match[]) {
  return {
    count: games.length,
    victories: victories(games),
    losses: losses(games),
    rate: rate(games),
    kda: mean(games, ratio),
    gpm: mean(games, m => m.gpm),
    xpm: mean(games, m => m.xpm),
  }
}

export function streak(games: Match[]) {
  const won = games[0]?.won
  if (won == null) return { won: null, count: 0 }
  const end = games.findIndex(game => game.won !== won)
  return { won, count: end < 0 ? games.length : end }
}

export function heroStats(games: Match[]): HeroStats[] {
  const groups = new Map<string, Match[]>()
  for (const game of games) {
    const key = game.hero.id
    const group = groups.get(key)
    if (group) group.push(game)
    else groups.set(key, [game])
  }
  return [...groups.values()].map(group => ({ hero: group[0]!.hero, ...summarize(group) }))
    .sort((a, b) => b.count - a.count)
}

export function bySuccess(rows: HeroStats[]) {
  return rows.filter(row => row.victories + row.losses >= 20).sort((a, b) => b.rate - a.rate || b.count - a.count)
}

// Матчи приходят от нового к старому. На графике время идёт слева направо.
export function series(games: Match[], count: number) {
  return games.slice(0, count).map((game, index) => {
    const window = games.slice(index, index + 10)
    return { game, value: rate(window), window: window.length }
  }).reverse()
}
