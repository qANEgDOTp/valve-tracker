import { Gamepad2, Trophy, Swords, ChartNoAxesCombined } from 'lucide-react'
import { useTracker } from '../state/Tracker'
import { gamesLabel, number } from '../utils/format'

const options = [
  { key: 'ranked', title: 'Рейтинг', label: 'Рейтинговые матчи', Icon: Trophy },
  { key: 'allpick', title: 'All Pick', label: 'All Pick', Icon: Swords },
  { key: 'other', title: 'Остальные игры', label: 'Остальные игры', Icon: Gamepad2 },
  { key: 'opendota', title: 'OpenDota', label: 'OpenDota', Icon: ChartNoAxesCombined },
] as const
const hints = {
  ranked: 'Только рейтинговые лобби',
  allpick: 'Обычный All Pick без рейтинга',
  other: 'Турбо, события и прочие режимы',
  opendota: 'Сводка по правилам OpenDota из сохранённых матчей разных групп',
}

export function MatchGroups() {
  const { group, groups, chooseGroup } = useTracker()
  return <div className="match-groups" role="group" aria-label="Тип матчей">
    {options.map(({ key, title, label, Icon }) => {
      const count = groups[key].length
      return <button type="button" key={key} aria-label={label} aria-pressed={group === key}
        title={hints[key] + ' · ' + gamesLabel(count)} onClick={() => chooseGroup(key)}>
        <Icon size={16} />{title}<small>{number(count)}</small>
      </button>
    })}
  </div>
}
