import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as api from '../services/native'
import * as demo from '../data/demo'
import { heroStats, summarize } from '../utils/stats'
import type { Account, Match, Rating } from '../types/tracker'
import { resetArtwork } from '../components/Artwork'

const sample: Account = {
  id: 0, name: demo.player.name, avatar: demo.player.avatar, tier: 64, synced: null,
  interval: 0, days: 0, goal: null, complete: true,
}
const demoRatings: Rating[] = demo.ratings.map((r, i) => ({ ...r, id: i+1 }))
function useStore() {
  const [profiles, setProfiles] = useState<Account[]>([])
  const [current, setCurrent] = useState(sample)
  const [matches, setMatches] = useState<Match[]>(demo.matches)
  const [ratings, setRatings] = useState<Rating[]>(demoRatings)
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [ready, setReady] = useState(!api.desktop)
  const serial = useRef(0)
  const running = useRef(false)
  const rows = useMemo(() => heroStats(matches), [matches])
  const total = useMemo(() => summarize(matches), [matches])
  const busy = progress !== null

  async function select(id: number) {
    const turn = ++serial.current
    try {
      const list = api.desktop ? await api.accounts() : []
      const account = list.find(a => a.id === id) ?? sample
      const games = account.id ? await api.history(account.id) : demo.matches
      const mmr = account.id ? [] : demoRatings
      if (turn !== serial.current) return
      setProfiles(list)
      setCurrent(account)
      setMatches(games)
      setRatings(mmr)
      localStorage.setItem('tracker.account', String(account.id))
    } catch (e) { setError(String(e)) }
    finally { if (turn === serial.current) setReady(true) }
  }

  useEffect(() => {
    void select(Number(localStorage.getItem('tracker.account')))
    return () => { serial.current++ }
  }, [])

  async function sync(id = current.id) {
    if (!id || running.current) return
    running.current = true
    setProgress(0)
    setError('')
    try {
      await api.update(id, n => { if (running.current) setProgress(n) })
    } catch (e) { setError(String(e)) }
    finally {
      try {
        const available = await api.accounts()
        await select(available.some(a => a.id === id) ? id : current.id)
      } catch (e) { setError(String(e)) }
      running.current = false
      setProgress(null)
    }
  }
  async function clear() {
    if (!current.id || running.current) return
    try {
      await api.request('clear', {id: current.id})
      resetArtwork()
      await select(current.id)
      setError('')
    } catch (e) { setError(String(e)) }
  }
  return { profiles, current, matches, rows, total, ratings, progress, busy, error, ready, setError,
    sync, clear, select, cancel: () => api.request('cancel').catch(e => setError(String(e))) }
}
const Store = createContext<ReturnType<typeof useStore> | null>(null)
export function Tracker({ children }: {children: ReactNode}) {
  return <Store.Provider value={useStore()}>{children}</Store.Provider>
}
export function useTracker() {
  const state = useContext(Store)
  if (!state) throw new Error('Tracker context missing')
  return state
}
