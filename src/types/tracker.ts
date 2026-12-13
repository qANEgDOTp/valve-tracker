export type Page = 'home' | 'matches' | 'heroes' | 'analytics' | 'rating' | 'settings'
export type Navigate = (page: Page, hero?: string) => void
export type WindowSize = 10 | 20 | 50 | 100
export interface Hero {
  id: string
  name: string
}
export interface Match {
  id: number
  hero: Hero
  won: boolean
  time: number
  duration: number
  mode: 'ranked' | 'normal' | 'turbo'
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
  rate: number
  kda: number
  gpm: number
  xpm: number
}
