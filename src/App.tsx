import { useTracker } from './state/Tracker'
import { X } from 'lucide-react'
import './styles/live.css'
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Chrome } from './components/Chrome'
import { Modal } from './components/Modal'
import { MatchInfo } from './components/Matches'
import { labels, themeLabels } from './data/ru'
import Home from './pages/Home'
import type { Match, Navigate, Page, Theme, WindowSize } from './types/tracker'
import './styles/shell.css'
import './styles/dashboard.css'
import './styles/pages.css'
import './styles/winter.css'
import './styles/deadlock.css'
import { Deadlock } from './pages/Deadlock'
import { useDeadlock } from './state/Deadlock'
import type { DeadlockPage, Game } from './services/deadlock'
import { web } from './services/native'
import './styles/web.css'
import './styles/retro.css'

const History = lazy(() => import('./pages/History'))
const Heroes = lazy(() => import('./pages/Heroes'))
const Teammates = lazy(() => import('./pages/Teammates'))
const Matchups = lazy(() => import('./pages/Matchups'))
const Analytics = lazy(() => import('./pages/Analytics'))
const Recap = lazy(() => import('./pages/Recap'))
const Rating = lazy(() => import('./pages/Rating'))
const Settings = lazy(() => import('./pages/Settings'))
const webPages: Page[] = ['home','matches','heroes','analytics','recap','rating','settings']
const deadlockPages: DeadlockPage[] = ['home','matches','heroes','analytics']
function webRoute() {
  const [,game,page] = location.hash.split('/')
  if (game === 'deadlock' && deadlockPages.includes(page as DeadlockPage)) return {game, page: page as DeadlockPage} as const
  if (game === 'dota' && webPages.includes(page as Page)) return {game, page: page as Page} as const
}

export default function App() {
  const { current, progress, scanning, cancel, error, setError, ready, matches, group, historyCount, groups, chooseGroup } = useTracker()
  const [page, setPage] = useState<Page>(()=>web && webRoute()?.game === 'dota' ? webRoute()!.page : 'home')
  const [deadlockPage, setDeadlockPage] = useState<DeadlockPage>(()=>web && webRoute()?.game === 'deadlock' ? webRoute()!.page as DeadlockPage : 'home')
  const [game, setGame] = useState<Game>(()=> (web ? webRoute()?.game : undefined) ?? (localStorage.getItem('tracker.game')==='deadlock'?'deadlock':'dota'))
  const isDeadlock = game === 'deadlock'
  const deadlock = useDeadlock(isDeadlock && ready, current.id)
  const [period, setPeriod] = useState<WindowSize>(20)
  const [hero, setHero] = useState<string>()
  const [match, setMatch] = useState<Match>()
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = web ? localStorage.getItem('tracker.theme') : null
    return saved && Object.prototype.hasOwnProperty.call(themeLabels, saved) ? saved as Theme : 'winter'
  })
  useLayoutEffect(() => {
    if (!web) return
    const root = document.documentElement
    root.dataset.theme = theme
    localStorage.setItem('tracker.theme', theme)
    const background = getComputedStyle(root).getPropertyValue('--winter-background').trim()
    document.body.style.backgroundColor = background
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', background)
  }, [theme])
  const [compact, setCompact] = useState(() => web ? localStorage.getItem('tracker.compact') === '1' : localStorage.getItem('tracker.compact') !== '0')
  useEffect(() => { localStorage.setItem('tracker.compact', compact ? '1' : '0') }, [compact])
  useEffect(() => { setMatch(undefined); setHero(undefined) }, [current.id])
  const content = useRef<HTMLElement>(null)
  useEffect(()=>{
    if (!web) return
    function changed() {
      const route=webRoute()
      if (!route) return
      setGame(route.game)
      if (route.game==='deadlock') setDeadlockPage(route.page)
      else setPage(route.page)
      setMatch(undefined)
      setHero(undefined)
      content.current?.scrollTo(0,0)
    }
    window.addEventListener('hashchange',changed)
    return ()=>window.removeEventListener('hashchange',changed)
  },[])
  useEffect(()=>{
    if (!web) return
    const hash='#/'+game+'/'+(isDeadlock?deadlockPage:page)
    if (location.hash!==hash) history.replaceState(null,'',hash)
    localStorage.setItem('tracker.game',game)
  },[game,page,deadlockPage,isDeadlock])
  function chooseGame(value: Game) {
    if (value === game) return
    localStorage.setItem('tracker.game',value)
    setMatch(undefined)
    setGame(value)
    content.current?.scrollTo(0,0)
  }
  useEffect(() => {
    setMatch(undefined)
    if (page !== 'settings') content.current?.scrollTo(0, 0)
  }, [group, page])
  const navigate: Navigate = (next, selected) => {
    setPage(next)
    setHero(selected)
    setMatch(undefined)
    content.current?.scrollTo(0, 0)
  }
  function navigateDeadlock(next: DeadlockPage) {
    setDeadlockPage(next)
    content.current?.scrollTo(0,0)
  }
  const fallback = groups.ranked.length ? 'ranked' : groups.allpick.length ? 'allpick' : 'other'
  const trend = { period, setPeriod, open: setMatch }
  return (
    <Chrome {...{ page, navigate, compact, setCompact, game, chooseGame }} deadlock={{ ...deadlock,
      saved:deadlock.data?.saved, page:deadlockPage, navigate:navigateDeadlock }}>
      <main ref={content} aria-label={isDeadlock ? 'Deadlock · '+labels[deadlockPage] : labels[page]} tabIndex={-1}>
        <div className="content" key={current.id}>
          {isDeadlock ? !ready ? <p role="status">Загрузка аккаунтов…</p> :
            <Deadlock id={current.id} {...deadlock} page={deadlockPage} navigate={navigateDeadlock}
              connect={()=>{chooseGame('dota');navigate('settings')}}/> : <>
          {progress !== null && <div className="notice" role="status"><span>{progress ? (scanning ? 'Проверено матчей · ' : 'Сохранено во всех режимах · ') + progress : 'Подключение к OpenDota…'}</span><button className="link" onClick={cancel}>Остановить</button></div>}
          {error && <div className="notice warning" role="alert">{error}<button aria-label="Скрыть" onClick={() => setError('')}><X size={17} /></button></div>}
          {ready && current.id > 0 && !current.complete && historyCount > 0 && !error && progress === null &&
            <div className="notice">Сохранена часть истории. Обновите статистику для продолжения загрузки.</div>}
          {group === 'opendota' && !['settings','rating','teammates','recap'].includes(page) &&
            <div className="notice site-note">По правилам OpenDota · матчи из разных групп дольше 6 минут с известным исходом. Турбо и события исключены.</div>}
          {!ready ? <p>Загрузка локальных данных…</p> :
           web && !current.id && page!=='settings' ?
             <section className="panel padded"><h2>Подключите Steam-аккаунт</h2><p className="text-muted my-3">Введите Account ID или SteamID64, чтобы загрузить свою открытую историю.</p><button className="primary" onClick={()=>navigate('settings')}>Подключить аккаунт</button></section> :
           web && !historyCount && !['settings','rating','recap'].includes(page) ?
             <section className="panel padded"><h2>Нет данных о матчах</h2><p className="text-muted my-3">Обновите статистику или проверьте доступность истории в OpenDota.</p><button className="link" onClick={()=>navigate('settings')}>Настройки аккаунта</button></section> :
           !matches.length && historyCount > 0 && !['settings','rating','teammates','matchups','analytics','recap'].includes(page) ?
             <section className="panel padded">
               <h2>{group === 'ranked' ? 'Рейтинговых матчей пока нет' : 'В этой группе пока нет матчей'}</h2>
               <p className="text-muted my-3">В сохранённой истории есть игры другой группы.</p>
               <button className="link" onClick={() => chooseGroup(fallback)}>
                 {fallback === 'ranked' ? 'Показать рейтинговые матчи' : fallback === 'allpick' ? 'Показать All Pick' : 'Показать остальные игры'}
               </button>
             </section> :
           !historyCount && !['settings','rating','teammates','matchups','analytics','recap'].includes(page) ?
             <section className="panel padded"><h2>Сохранённых матчей нет</h2><p className="text-muted my-3">Обновите историю или проверьте доступность статистики в Dota 2.</p><button className="link" onClick={() => navigate('settings')}>Настройки аккаунта</button></section> :
          <Suspense fallback={<p role="status">Открываем раздел…</p>}>
            {page === 'home' && <Home {...trend} navigate={navigate} />}
            {page === 'matches' && <History key={hero} hero={hero} open={setMatch} />}
            {page === 'heroes' && <Heroes open={setMatch} navigate={navigate} selected={hero} />}
            {page === 'teammates' && <Teammates open={setMatch} />}
            {page === 'matchups' && <Matchups key={group} open={setMatch} />}
            {page === 'analytics' && <Analytics open={setMatch} />}
            {web && page === 'recap' && <Recap open={setMatch} />}
            {page === 'rating' && <Rating />}
            {page === 'settings' && <Settings compact={compact} setCompact={setCompact} theme={theme} setTheme={setTheme} />}
          </Suspense>}
          </>}
        </div>
      </main>
      {!isDeadlock && match && <Modal wide={!!current.id} title={current.id ? 'Матч №' + match.id : 'Детали матча'} close={() => setMatch(undefined)}>
        <MatchInfo match={match} navigate={navigate} />
      </Modal>}
    </Chrome>
  )
}
