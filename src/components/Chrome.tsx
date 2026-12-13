import { useEffect, useState, type MouseEvent, type ReactNode } from 'react'
import { isTauri } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import {
  ChartNoAxesCombined, ChevronDown, CircleHelp, CloudOff, Copy, FlaskConical,
  History, LayoutGrid, Minus, PanelLeftClose, PanelLeftOpen, RefreshCw, Settings,
  Square, Swords, Trophy, X,
} from 'lucide-react'
import { labels } from '../data/ru'
import { player } from '../data/demo'
import type { Page, Navigate } from '../types/tracker'
import { Modal } from './Modal'

const links = { home: LayoutGrid, matches: History, heroes: Swords, analytics: ChartNoAxesCombined, rating: Trophy, settings: Settings }
const desktop = isTauri() ? getCurrentWindow() : null

function drag(event: MouseEvent) {
  if (!desktop || event.button !== 0 || (event.target as Element).closest('button')) return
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
  children: ReactNode
}
export function Chrome({ page, navigate, compact, setCompact, children }: Props) {
  const [account, setAccount] = useState(false)
  const [popup, setPopup] = useState<'sync' | 'about'>()
  const toggle = compact ? 'Развернуть меню' : 'Свернуть меню'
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
  return <div className={compact ? 'shell compact' : 'shell'}>
    <aside>
      <div className="brand" onMouseDown={drag}>
        <img width="36" height="38" src="/mark.svg" alt="" draggable="false" />
        <span>Dota <b>Tracker</b></span>
      </div>
      <nav aria-label="Основное меню">
        {(Object.keys(links) as Page[]).map(key => {
          const Icon = links[key]
          return <button key={key} className={'nav-link nav-' + key}
            aria-current={page === key ? 'page' : undefined} title={labels[key]} aria-label={labels[key]}
            onClick={() => navigate(key)}>
            <Icon size={20} /><span>{labels[key]}</span>
          </button>
        })}
      </nav>
      <button className="about" onClick={() => setPopup('about')} aria-label="О приложении" title="О приложении">
        <CircleHelp size={17} /><span>О приложении</span><small>v0.1.0</small>
      </button>
    </aside>
    <header onMouseDown={drag}>
      <button className="icon-button" aria-label={toggle} title={toggle} onClick={() => setCompact(!compact)}>
        {compact ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
      </button>
      <h1>{labels[page]}</h1>
      <button className="demo-tag" onClick={() => setPopup('about')}><FlaskConical size={14} />Демоданные</button>
      <div className="spacer" />
      <div className="sync-state" title="Синхронизация отключена"><CloudOff size={16} /><span>Синхронизация отключена</span></div>
      <button className="refresh" title="Обновить статистику" aria-label="Обновить" onClick={() => setPopup('sync')}>
        <RefreshCw size={16} /><span>Обновить</span>
      </button>
      <div className="account">
        <button className="user" onClick={() => setAccount(!account)} aria-expanded={account} aria-label="Меню профиля">
          <img src={player.avatar} alt="" /><span>{player.name}</span><ChevronDown size={15} />
        </button>
        {account && <div className="popover panel">
          <strong>{player.name}</strong><p>Демонстрационный профиль</p>
          <button className="link" onClick={() => { setAccount(false); navigate('settings') }}>Настройки профиля</button>
        </div>}
      </div>
      <WindowControls />
    </header>
    {children}
    {popup && <Modal title={popup === 'sync' ? 'Обновление статистики' : 'Dota Tracker'} close={() => setPopup(undefined)}>
      <p className="mb-3 text-main">Открыт демонстрационный профиль {player.name}.</p>
      {popup === 'sync' ?
        <p>Синхронизация отключена. В этой версии доступны только примеры матчей. Запросы в OpenDota не отправляются.</p> :
        <p>Это неофициальное приложение для просмотра статистики Dota 2. Все матчи, показатели и записи MMR вымышлены. Приложение не связано с Valve.</p>}
      <div className="flex justify-end mt-6"><button className="primary" onClick={() => setPopup(undefined)}>Понятно</button></div>
    </Modal>}
  </div>
}
