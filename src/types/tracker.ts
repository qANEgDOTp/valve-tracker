export type Page = 'home' | 'matches' | 'heroes' | 'matchups' | 'teammates' | 'analytics' | 'recap' | 'rating' | 'settings'
export type Navigate = (page: Page, hero?: string) => void
export type WindowSize = 10 | 20 | 50 | 100
export type Theme = 'winter' | 'dark' | 'aero' | 'terminal'
export type MatchGroup = 'ranked' | 'allpick' | 'other'
export type MatchView = MatchGroup | 'opendota'
export interface Hero {
  id: string
  name: string
}
export interface Match {
  id: number
  hero: Hero
  won: boolean | null
  time: number
  duration: number
  mode: string
  group: MatchGroup
  significant: boolean
  items?: number[]
  purchases?: string[]
  damage?: number
  lineup?: { allies: Hero[]; enemies: Hero[] }
  kills: number
  deaths: number
  assists: number
  gpm: number
  xpm: number
  creeps: number
}
export interface HeroStats {
  hero: Hero
  count: number
  victories: number
  losses: number
  rate: number
  kda: number
  gpm: number
  xpm: number
}

export interface Account {
  id: number
  name: string
  avatar: string | null
  tier: number | null
  synced: number | null
  days: number
  interval: number
  goal: number | null
  complete: boolean
}
export interface Rating { id: number; time: number; value: number }
