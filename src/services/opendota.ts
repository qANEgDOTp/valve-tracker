import catalog from '../data/catalog.json' with { type: 'json' }
import rules from '../data/match-groups.json' with { type: 'json' }
import type { Match, Hero, MatchGroup } from '../types/tracker.ts'
import { modes } from '../data/ru.ts'

export type Raw = Record<string, unknown>
const heroes = new Map<number, Hero>(Object.entries(catalog.heroes).map(([key, pair]) =>
  [Number(key), { id: pair[0]!, name: pair[1]! }]))
export const items = new Map(Object.entries(catalog.items).map(([key, pair]) =>
  [Number(key), { id: pair[0]!, name: pair[1]! }]))
export const numeric = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : NaN
export function accountID(raw: string) {
  const text = raw.trim()
  if (!/^[1-9]\d{0,16}$/.test(text)) return null
  const id = BigInt(text) - (text.length === 17 ? 76561197960265728n : 0n)
  return id > 0n && id < 4294967295n ? Number(id) : null
}
export function heroFor(id: unknown): Hero {
  const code = numeric(id)
  return heroes.get(code) ?? { id: code ? 'unknown_' + code : '', name: code ? 'Герой №' + code : 'Неизвестный герой' }
}
// All Draft (22) встречается в обеих очередях. Группу определяет лобби.
export function matchGroup(m: Raw): MatchGroup {
  if (m.lobby_type === 0 && rules.allPickModes.includes(numeric(m.game_mode))) return 'allpick'
  return rules.rankedLobbies.includes(numeric(m.lobby_type)) &&
    !rules.excludedModes.includes(numeric(m.game_mode)) ? 'ranked' : 'other'
}
// Условия OpenDota для профиля по умолчанию, применяются к уже загруженной истории.
export function isSignificant(m: Raw) {
  return rules.balancedModes.includes(numeric(m.game_mode)) &&
    rules.balancedLobbies.includes(numeric(m.lobby_type)) &&
    typeof m.radiant_win === 'boolean' && numeric(m.duration) > rules.minDurationExclusive
}
export function gameMode(m: Raw, group = matchGroup(m)): string {
  const mode = numeric(m.game_mode)
  if (m.lobby_type === 12 && ![7, 9, 24].includes(mode)) return '19'
  if (group === 'allpick') return 'allpick'
  if (mode === 23) return 'turbo'
  if (group === 'ranked' && [1,22].includes(mode)) return 'ranked'
  if (mode === 22 || mode === 1) return 'normal'
  return Number.isFinite(mode) ? String(mode) : '0'
}
export function modeLabel(key: string) {
  return modes[key] || 'Режим №' + key
}
export function equipment(m: Raw): number[] {
  return Array.from({length: 6}, (_, i) => numeric(m['item_' + i])).filter(x => x > 0)
}
export function fromApi(m: Raw): Match {
  const slot = numeric(m.player_slot)
  const group = matchGroup(m)
  return {
    id: numeric(m.match_id), hero: heroFor(m.hero_id),
    won: typeof m.radiant_win === 'boolean' && slot < 256 ? (slot < 128) === m.radiant_win : null,
    time: (numeric(m.start_time) || 0) * 1000, duration: numeric(m.duration), mode: gameMode(m,group), group,
    significant: isSignificant(m),
    kills: numeric(m.kills), deaths: numeric(m.deaths), assists: numeric(m.assists),
    gpm: numeric(m.gold_per_min), xpm: numeric(m.xp_per_min), creeps: numeric(m.last_hits),
    items: equipment(m), purchases: Array.isArray(m.purchases) ? m.purchases.filter(x => typeof x === 'string') : undefined,
  }
}
export function rankName(tier: number | null) {
  const names = ['', 'Рекрут', 'Страж', 'Рыцарь', 'Герой', 'Легенда', 'Властелин', 'Божество', 'Титан']
  const stars = ['', 'I', 'II', 'III', 'IV', 'V']
  if (!tier || tier < 10 || tier > 85) return 'Ранг неизвестен'
  return [names[Math.floor(tier/10)], stars[tier % 10]].filter(Boolean).join(' ')
}
