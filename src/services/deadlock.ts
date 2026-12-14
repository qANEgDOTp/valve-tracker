import { request } from './native'

export type Game = 'dota' | 'deadlock'

export interface DeadlockMatch {
  match_id: number
  hero_id: number | null
  start_time: number | null
  match_duration_s: number | null
  player_kills: number | null
  player_deaths: number | null
  player_assists: number | null
  player_match_outcome: number | null
}

export interface DeadlockSnapshot {
  matches: DeadlockMatch[] | null
  saved: number | null
  profile: { name: string | null; avatar: string | null } | null
  heroes: { id: number; name: string }[]
  warnings: string[]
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
