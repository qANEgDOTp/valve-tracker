import type { Page } from '../types/tracker'

export const labels: Record<Page, string> = {
  home: 'Главная', matches: 'История матчей', heroes: 'Герои',
  analytics: 'Аналитика', rating: 'Рейтинг', settings: 'Настройки',
}
export const modes = { ranked: 'Рейтинговый', normal: 'Обычный', turbo: 'Турбо' }
export const locale = 'ru-RU'
