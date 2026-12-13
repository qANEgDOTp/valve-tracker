import type { HeroStats, Match } from '../types/tracker.ts'

export const ratio = (m: Match) => (m.kills + m.assists) / Math.max(1, m.deaths)
export const victories = (games: Match[]) => games.filter(m => m.won).length
export const rate = (games: Match[]) => games.length ? victories(games) / games.length * 100 : 0
export const mean = (games: Match[], get: (game: Match) => number) =>
  games.length ? games.reduce((sum, m) => sum + get(m), 0) / games.length : 0

export function summarize(games: Match[]) {
  return {
    count: games.length,
    victories: victories(games),
    rate: rate(games),
    kda: mean(games, ratio),
    gpm: mean(games, m => m.gpm),
    xpm: mean(games, m => m.xpm),
  }
}

export function streak(games: Match[]) {
  const won = games[0]?.won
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
  return rows.filter(row => row.count >= 20).sort((a, b) => b.rate - a.rate || b.count - a.count)
}

// Матчи приходят от нового к старому. На графике время идёт слева направо.
export function series(games: Match[], count: number) {
  return games.slice(0, count).map((game, index) => {
    const window = games.slice(index, index + 10)
    return { game, value: rate(window), window: window.length }
  }).reverse()
}
