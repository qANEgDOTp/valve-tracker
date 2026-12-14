import { request } from './native'

export type Game = 'dota' | 'deadlock'
export type DeadlockPage = 'home' | 'matches' | 'heroes' | 'analytics'

export interface DeadlockMatch {
  match_id: number
  hero_id: number | null
  start_time: number | null
  match_duration_s: number | null
  player_kills: number | null
  player_deaths: number | null
  player_assists: number | null
  player_match_outcome: number | null
  game_mode: number | null
  match_mode: number | null
  last_hits: number | null
  denies: number | null
  net_worth: number | null
}

export interface DeadlockHero {
  id: number
  name: string
  images?: {
    icon_image_small_webp?: string | null
    icon_hero_card_webp?: string | null
    top_bar_vertical_image_webp?: string | null
    background_image_webp?: string | null
  } | null
}

export interface DeadlockSnapshot {
  matches: DeadlockMatch[] | null
  saved: number | null
  profile: { name: string | null; avatar: string | null } | null
  heroes: DeadlockHero[]
  warnings: string[]
}

export interface DeadlockDetail {
  match_id: number
  winning_team: string | null
  not_scored: boolean | null
  players: {
    account_id: number | null; hero_id: number | null; team: string | null
    kills: number | null; deaths: number | null; assists: number | null
    net_worth: number | null; last_hits: number | null
  }[]
}

const pending = new Map<number, Promise<DeadlockSnapshot>>()
export function loadDeadlock(id: number, refresh: boolean) {
  const existing = pending.get(id)
  if (existing) return existing
  const task = request<DeadlockSnapshot>('deadlock_snapshot',{id,refresh})
    .finally(()=>pending.delete(id))
  pending.set(id,task)
  return task
}

export function loadDeadlockMatch(id: number, mid: number) {
  return request<DeadlockDetail>('deadlock_match',{id,mid})
}
