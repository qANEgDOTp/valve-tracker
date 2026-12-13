import { lazy, Suspense, useRef, useState } from 'react'
import { Chrome } from './components/Chrome'
import { Modal } from './components/Modal'
import { MatchInfo } from './components/Matches'
import { labels } from './data/ru'
import Home from './pages/Home'
import type { Match, Navigate, Page, WindowSize } from './types/tracker'
import './styles/shell.css'
import './styles/dashboard.css'
import './styles/pages.css'

const History = lazy(() => import('./pages/History'))
const Heroes = lazy(() => import('./pages/Heroes'))
const Analytics = lazy(() => import('./pages/Analytics'))
const Rating = lazy(() => import('./pages/Rating'))
const Settings = lazy(() => import('./pages/Settings'))

export default function App() {
  const [page, setPage] = useState<Page>('home')
  const [period, setPeriod] = useState<WindowSize>(20)
  const [hero, setHero] = useState<string>()
  const [match, setMatch] = useState<Match>()
  const [compact, setCompact] = useState(false)
  const content = useRef<HTMLElement>(null)
  const navigate: Navigate = (next, selected) => {
    setPage(next)
    setHero(selected)
    setMatch(undefined)
    content.current?.scrollTo(0, 0)
  }
  const trend = { period, setPeriod, open: setMatch }
  return (
    <Chrome {...{ page, navigate, compact, setCompact }}>
      <main ref={content} aria-label={labels[page]} tabIndex={-1}>
        <div className="content">
          <Suspense fallback={<p role="status">Открываем раздел…</p>}>
            {page === 'home' && <Home {...trend} navigate={navigate} />}
            {page === 'matches' && <History key={hero} hero={hero} open={setMatch} />}
            {page === 'heroes' && <Heroes navigate={navigate} selected={hero} />}
            {page === 'analytics' && <Analytics {...trend} />}
            {page === 'rating' && <Rating />}
            {page === 'settings' && <Settings compact={compact} setCompact={setCompact} />}
          </Suspense>
        </div>
      </main>
      {match && <Modal title="Детали матча" close={() => setMatch(undefined)}>
        <MatchInfo match={match} navigate={navigate} />
      </Modal>}
    </Chrome>
  )
}
