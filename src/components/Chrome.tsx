import { MatchGroups } from './MatchGroups'
import { UsersRound, Shield, UserRound } from 'lucide-react'
import { useEffect, useState, type MouseEvent, type ReactNode } from 'react'
import { desktopWindow, web } from '../services/native'
import {
  CalendarDays, ChartNoAxesCombined, ChevronDown, CircleHelp, CloudOff, Copy, FlaskConical,
  History, LayoutGrid, Minus, PanelLeftClose, PanelLeftOpen, RefreshCw, Settings,
  Square, Swords, Trophy, X,
} from 'lucide-react'
import { labels } from '../data/ru'
import { useTracker } from '../state/Tracker'
import { Artwork } from './Artwork'
import { date, hour } from '../utils/format'
import type { Page, Navigate } from '../types/tracker'
import { Modal } from './Modal'
import { GameSwitcher } from './GameSwitcher'
import type { DeadlockPage, Game } from '../services/deadlock'

const links = { home: LayoutGrid, matches: History, heroes: Shield, matchups: Swords, teammates: UsersRound, analytics: ChartNoAxesCombined, recap: CalendarDays, rating: Trophy, settings: Settings }
const deadlockLinks: readonly DeadlockPage[] = ['home','matches','heroes','analytics']
const webLinks: Page[] = ['home','matches','heroes','analytics','recap','rating','settings']
const mobileLabels: Partial<Record<Page,string>> = { matches: 'Матчи', analytics: 'Анализ', settings: 'Настр.' }
const desktop = desktopWindow

function drag(event: MouseEvent) {
  if (!desktop || event.button !== 0 || (event.target as Element).closest('button, select')) return
  if (event.detail === 2) void desktop.toggleMaximize()
  else void desktop.startDragging()
}

function WindowControls() {
  const [maximized, setMaximized] = useState(false)
  useEffect(() => {
    if (!desktop) return
    const update = () => void desktop.isMaximized().then(setMaximized)
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])
  if (!desktop) return null
  return <div className="window-buttons">
    <button aria-label="Свернуть окно" onClick={() => desktop.minimize()}><Minus size={15} /></button>
    <button aria-label={maximized ? 'Восстановить окно' : 'Развернуть окно'} onClick={() => desktop.toggleMaximize()}>
      {maximized ? <Copy size={13} /> : <Square size={13} />}
    </button>
    <button aria-label="Закрыть окно" onClick={() => desktop.close()}><X size={17} /></button>
  </div>
}

interface Props {
  page: Page
  navigate: Navigate
  compact: boolean
  setCompact: (compact: boolean) => void
  game: Game
  chooseGame: (game: Game) => void
  deadlock: { busy: boolean; saved?: number | null; refresh: () => void; page: DeadlockPage; navigate: (page: DeadlockPage) => void }
  children: ReactNode
}
export function Chrome({ page, navigate, compact, setCompact, game, chooseGame, deadlock, children }: Props) {
  const { current: player, busy, sync, profiles, select, setError } = useTracker()
  const isDeadlock = game === 'deadlock'
  const updating = isDeadlock ? deadlock.busy : busy
  const synced = isDeadlock ? deadlock.saved : player.synced
  const status = updating ? 'Синхронизация…' : synced ? 'Обновлено ' + date(synced * 1000) + ', ' + hour(synced * 1000) : 'Нет синхронизации'
  const [account, setAccount] = useState(false)
  const [popup, setPopup] = useState<'about'>()
  const toggle = compact ? 'Развернуть меню' : 'Свернуть меню'
  function openSettings() {
    chooseGame('dota')
    navigate('settings')
  }
  useEffect(() => {
    if (!account) return
    const outside = (event: Event) => { if (!(event.target as Element).closest('.account')) setAccount(false) }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setAccount(false) }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [account])
  return <div className={'shell'+(compact?' compact':'')+(web?' web':'')}>
    <aside>
      <div className="brand" onMouseDown={drag}>
        <img width="36" height="38" src={import.meta.env.BASE_URL+'mark.svg'} alt="" draggable="false" />
        <span>Valve <b>Tracker</b></span>
      </div>
      <GameSwitcher game={game} choose={chooseGame} />
      <nav aria-label="Основное меню">
        {(isDeadlock ? deadlockLinks : web ? webLinks : (Object.keys(links) as Page[]).filter(key => key !== 'recap')).map(key => {
          const Icon = links[key]
          const short = web && !isDeadlock ? mobileLabels[key] : undefined
          return <button key={key} className={'nav-link nav-' + key}
            aria-current={(isDeadlock ? deadlock.page : page) === key ? 'page' : undefined} title={labels[key]} aria-label={labels[key]}
            onClick={() => { if (isDeadlock) deadlock.navigate(key as DeadlockPage); else navigate(key) }}>
            <Icon size={20} /><span className={short ? "nav-desktop-label" : undefined}>{labels[key]}</span>{short && <span className="nav-mobile-label" aria-hidden="true">{short}</span>}
          </button>
        })}
        {web && isDeadlock && <button className="nav-link nav-settings" aria-label="Настройки" title="Настройки" onClick={openSettings}><Settings size={20}/><span>Настройки</span></button>}
      </nav>
      <button className="about" onClick={() => setPopup('about')} aria-label="О приложении" title="О приложении">
        <CircleHelp size={17} /><span>О приложении</span><small>v0.8.4</small>
      </button>
    </aside>
    <header onMouseDown={drag}>
      <button className="icon-button" aria-label={toggle} title={toggle} onClick={() => setCompact(!compact)}>
        {compact ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
      </button>
      <h1>{isDeadlock ? (deadlock.page === 'home' ? 'Deadlock' : labels[deadlock.page]) : labels[page]}</h1>
      {!web && !isDeadlock && !player.id && <button className="demo-tag" aria-label="Демоданные" title="Демоданные" onClick={() => setPopup('about')}><FlaskConical size={14} /><span>Демоданные</span></button>}
      {!isDeadlock && page !== 'rating' && page !== 'settings' && page !== 'teammates' && page !== 'recap' && <MatchGroups />}
      <div className="spacer" />
      <div className="sync-state" title={status}>{synced ? <i className="online-dot" /> : <CloudOff size={16} />}<span>{status}</span></div>
      <button className="refresh" disabled={updating} aria-label={player.id ? 'Обновить' : 'Добавить аккаунт'} title={player.id ? 'Обновить статистику' : 'Добавить аккаунт'} onClick={() => {
        if (!player.id) openSettings()
        else if (isDeadlock) deadlock.refresh()
        else void sync()
      }}>
        {player.id ? <RefreshCw size={16} /> : <span className="plus-icon">+</span>}<span>{player.id ? 'Обновить' : 'Добавить аккаунт'}</span>
      </button>
      {web && <div className="web-mobile-game"><GameSwitcher game={game} choose={chooseGame}/></div>}
      <div className="account" title={status}>
        <button className="user" onClick={() => setAccount(!account)} aria-expanded={account} aria-label="Меню профиля">
          {(web || isDeadlock) && !player.id ? <UserRound size={21}/> : <Artwork asset={player.id ? "avatar:" + (player.avatar || "") : player.avatar!} />}
          <span>{isDeadlock && !player.id ? 'Выбрать аккаунт' : player.name}</span><ChevronDown size={15} />
        </button>
        {account && <div className="popover panel">
          <strong>{(web || isDeadlock) && !player.id ? 'Steam-аккаунты' : player.name}</strong><p>{player.id ? 'ID ' + player.id : web || isDeadlock ? 'Выбери подключённый аккаунт' : 'Демонстрационный профиль'}</p>
          {(web || isDeadlock ? profiles : [...profiles, {id: 0, name:'Демопрофиль'}]).filter(p => p.id !== player.id).map(p =>
            <button key={p.id} disabled={busy} className="account-row" onClick={() => {
              setAccount(false); setError(''); void select(p.id)
              if (isDeadlock) deadlock.navigate('home'); else navigate('home')
            }}>{p.name} {p.id || ''}</button>)}
          <button className="link" onClick={() => { setAccount(false); openSettings() }}>Настройки профиля</button>
        </div>}
      </div>
      <WindowControls />
    </header>
    {children}
    {popup && <Modal title="Valve Tracker" close={() => setPopup(undefined)}>
      <p className="mb-3 text-main">Valve Tracker · 0.8.4</p>
      <p className="mb-3">Данные Deadlock загружаются через Deadlock API.</p>
      <p className="mb-3">В «Рейтинг» входят только рейтинговые матчи. Обычный All Pick вынесен отдельно. В «Остальных играх» доступны события, турбо и прочие режимы. «OpenDota» объединяет подходящие матчи из разных групп по правилам сайта.</p>
      <p>Независимое приложение для статистики Dota 2 и Deadlock. Данные Dota 2 поступают из OpenDota. Рейтинг MMR вводится вручную. Приложение не связано с Valve.</p>
      {!web && !isDeadlock && !player.id && <p className="mt-4">Сейчас открыт пример. Все показатели и матчи вымышлены.</p>}
      <div className="flex justify-end mt-6"><button className="primary" onClick={() => setPopup(undefined)}>Понятно</button></div>
    </Modal>}
  </div>
}
