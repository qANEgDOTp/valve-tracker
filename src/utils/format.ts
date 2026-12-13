import { locale } from '../data/ru.ts'

const integer = new Intl.NumberFormat(locale, { useGrouping: 'always', maximumFractionDigits: 0 })
const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 })
const double = new Intl.NumberFormat(locale, { maximumFractionDigits: 2, minimumFractionDigits: 2 })
const calendar = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' })
const clock = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' })
const forms = new Intl.PluralRules(locale)

export const number = (value: number) => Number.isFinite(value) ? integer.format(value) : '—'
export const percent = (value: number) => Number.isFinite(value) ? decimal.format(value) + '%' : '—'
export const kda = (value: number) => Number.isFinite(value) ? double.format(value) : '—'
export const date = (time: number) => time ? calendar.format(time).replace('.', '') : '—'
export const hour = (time: number) => time ? clock.format(time) : '—'
export const duration = (seconds: number) => !Number.isFinite(seconds) ? '—' : Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
export const plural = (n: number, one: string, few: string, many: string) =>
  forms.select(n) === 'one' ? one : forms.select(n) === 'few' ? few : many
export const gamesLabel = (n: number) => number(n) + ' ' + plural(n, 'матч', 'матча', 'матчей')
export const winsLabel = (n: number) => number(n) + ' ' + plural(n, 'победа', 'победы', 'побед')
export const lossesLabel = (n: number) => number(n) + ' ' + plural(n, 'поражение', 'поражения', 'поражений')

const fullDate = new Intl.DateTimeFormat(locale, { year: '2-digit', month: '2-digit', day: '2-digit' })
export const matchDate = (time:number) => time ? (new Date(time).getFullYear() === new Date().getFullYear() ? date(time) : fullDate.format(time)) : '—'
