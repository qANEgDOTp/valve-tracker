import type { Page, Theme } from '../types/tracker'

export const labels: Record<Page, string> = {
  home: 'Главная', matches: 'История матчей', heroes: 'Герои',
  matchups: 'Матчапы', teammates: 'Тиммейты', analytics: 'Аналитика', recap: 'Итоги', rating: 'Рейтинг MMR', settings: 'Настройки',
}
export const themeLabels: Record<Theme, string> = {
  winter: 'Winter 2021',
  dark: 'Тёмная',
  aero: 'Frutiger Aero',
  terminal: 'Terminal 2000',
}
export const modes: Record<string, string> = {
  ranked:'Рейтинговый', allpick:'All Pick', normal:'Обычный', turbo:'Турбо', 0:'—', 2:'Captains Mode', 3:'Random Draft',
  4:'Single Draft', 5:'All Random', 6:'Введение', 7:'Diretide', 8:'Reverse Captains', 9:'Greeviling',
  10:'Обучение', 11:'Mid Only', 12:'Least Played', 13:'Limited Heroes', 14:'Compendium', 15:'Пользовательский',
  16:'Captains Draft', 17:'Баланс', 18:'Ability Draft', 19:'Событие', 20:'Death Match', 21:'1 на 1', 24:'Мутация', 25:'Тренеры',
}
export const locale = 'ru-RU'
