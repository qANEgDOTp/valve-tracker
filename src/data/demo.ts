import type { Hero, Match } from '../types/tracker.ts'

export const player = {
  name: 'Kuro',
  avatar: '/profile/kuro.webp',
  rank: 'Властелин IV',
  mmr: 4320,
  favorite: 'Juggernaut',
}
export const heroes: Hero[] = [
  { id: 'juggernaut', name: 'Juggernaut' },
  { id: 'phantom_assassin', name: 'Phantom Assassin' },
  { id: 'invoker', name: 'Invoker' },
  { id: 'nevermore', name: 'Shadow Fiend' },
  { id: 'antimage', name: 'Anti-Mage' },
  { id: 'pudge', name: 'Pudge' },
  { id: 'faceless_void', name: 'Faceless Void' },
  { id: 'drow_ranger', name: 'Drow Ranger' },
  { id: 'axe', name: 'Axe' },
  { id: 'void_spirit', name: 'Void Spirit' },
  { id: 'lina', name: 'Lina' },
  { id: 'crystal_maiden', name: 'Crystal Maiden' },
]

// Детерминированный пример. При перезапуске и без сети виден тот же набор.
function createMatches(): Match[] {
  let seed = 717
  const pick = (max: number) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return Math.floor((seed / 2 ** 32) * max)
  }
  const picks = [0, 1, 2, 3, 4, 0, 6, 8, 0, 1, 3, 5]
  const outcomes = '111100101101001111101011000001'
  const weights = [22, 17, 14, 11, 9, 8, 6, 5, 4, 2, 1, 1]
  const chances = [60, 56, 53, 51, 49, 50, 62, 44, 52, 55, 50, 40]
  let time = Date.UTC(2026, 11, 12, 19, 42)
  return Array.from({ length: 1248 }, (_, i) => {
    let roll = pick(100)
    const index = picks[i] ?? weights.findIndex(w => (roll -= w) < 0)
    const won = i < outcomes.length ? outcomes[i] === '1' : pick(100) < chances[index]!
    if (i) time -= (i % 2 === 1 ? 63 + pick(48) : 1220 + pick(430)) * 60000
    const modeRoll = pick(10)
    const mode = i % 43 === 5 ? '19' : i === 2 || modeRoll === 9 ? 'allpick' : modeRoll === 8 ? 'turbo' : 'ranked'
    return {
      id: 1248 - i, time, hero: heroes[index]!, won, mode,
      group: mode === 'ranked' || mode === 'allpick' ? mode : 'other',
      significant: mode === 'ranked' || mode === 'allpick',
      duration: mode === 'turbo' ? 930 + pick(820) : 1520 + pick(1580),
      kills: won ? 6 + pick(14) : 2 + pick(10),
      deaths: won ? 2 + pick(6) : 4 + pick(9),
      assists: 3 + pick(15),
      gpm: (won ? 510 : 392) + pick(219),
      xpm: (won ? 625 : 480) + pick(235),
      creeps: 118 + pick(270),
    }
  })
}

export const matches = createMatches()
export const ratings = [4090, 4120, 4110, 4170, 4140, 4200, 4230, 4190, 4250, 4290, 4260, player.mmr]
  .map((value, i) => ({ time: Date.UTC(2026, 11, i + 1, 18), value }))
