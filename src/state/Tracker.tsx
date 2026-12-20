import { createContext, useContext, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as api from '../services/native'
import * as demo from '../data/demo'
import { heroStats, splitHistory, summarize } from '../utils/stats'
import type { Account, Match, MatchView, Rating } from '../types/tracker'
import { resetArtwork } from '../components/Artwork'

const sample: Account = {
  id: 0, name: demo.player.name, avatar: demo.player.avatar, tier: 64, synced: null,
  interval: 0, days: 0, goal: null, complete: true,
}
const demoRatings: Rating[] = demo.ratings.map((r, i) => ({ ...r, id: i+1 }))
const blank: Account = { id:0, name:'Выберите аккаунт', avatar:null, tier:null, synced:null, interval:0, days:0, goal:null, complete:true }
const initialAccount = api.web ? blank : sample
const initialHistory = api.web ? [] : demo.matches
const initialRatings = api.web ? [] : demoRatings
function useStore() {
  const [profiles, setProfiles] = useState<Account[]>([])
  const [current, setCurrent] = useState(initialAccount)
  const [history, setHistory] = useState<Match[]>(initialHistory)
  const [group, setGroup] = useState<MatchView>('ranked')
  const groups = useMemo(() => splitHistory(history), [history])
  const matches = groups[group]
  const referenceTime = current.id || api.web ? Date.now() : demo.matches[0]!.time
  function chooseGroup(value: MatchView) {
    setGroup(value)
    localStorage.setItem('tracker.group.' + current.id, value)
  }
  const [ratings, setRatings] = useState<Rating[]>(initialRatings)
  const [progress, setProgress] = useState<number | null>(null)
  const [scanning, setScanning] = useState(false)
  const [error, setError] = useState('')
  const [ready, setReady] = useState(!api.desktop && !api.web)
  const serial = useRef(0)
  const running = useRef(false)
  const rows = useMemo(() => heroStats(matches), [matches])
  const total = useMemo(() => summarize(matches), [matches])
  const busy = progress !== null

  async function select(id: number) {
    const turn = ++serial.current
    try {
      const list = api.desktop || api.web ? await api.accounts() : []
      const account = list.find(a => a.id === id) ?? initialAccount
      const games = account.id ? await api.history(account.id) : initialHistory
      const mmr = account.id ? await api.request<Rating[]>('ratings', { id: account.id }) : initialRatings
      if (turn !== serial.current) return
      setProfiles(list)
      setCurrent(account)
      setHistory(games)
      const preferred = localStorage.getItem('tracker.group.' + account.id)
      setGroup(preferred === 'allpick' || preferred === 'other' || preferred === 'opendota' ? preferred : 'ranked')
      setRatings(mmr)
      localStorage.setItem('tracker.account', String(account.id))
    } catch (e) { setError(String(e)) }
    finally { if (turn === serial.current) setReady(true) }
  }

  useEffect(() => {
    void select(Number(localStorage.getItem('tracker.account')))
    return () => { serial.current++ }
  }, [])

  async function sync(id = current.id, full = false) {
    if (!id || running.current) return
    running.current = true
    setScanning(full)
    setProgress(0)
    setError('')
    try {
      await api.update(id, n => { if (running.current) setProgress(n) }, full)
    } catch (e) { setError(String(e)) }
    finally {
      try {
        const available = await api.accounts()
        await select(available.some(a => a.id === id) ? id : current.id)
      } catch (e) { setError(String(e)) }
      running.current = false
      setProgress(null)
      setScanning(false)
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
  const notePurchases = useCallback((account: number, mid: number, purchases: string[]) => {
    if (account === current.id) setHistory(previous => previous.map(m => m.id === mid ? {...m, purchases} : m))
  }, [current.id])
  async function saveRating(value: number, record: number | null) {
    if (!current.id) {
      setRatings(old => record == null ? [...old, {id:old.length+1,time:Date.now(),value}] :
        old.map(r => r.id === record ? {...r,value} : r))
    } else {
      const result = await api.request<Rating[]>('edit_rating',{id:current.id,record,value})
      if (String(current.id) === localStorage.getItem('tracker.account')) setRatings(result)
    }
  }
  async function saveGoal(value: number | null) {
    if (current.id) await api.request('goal',{id:current.id,value})
    setCurrent(old => old.id === current.id ? {...old,goal:value} : old)
  }
  useEffect(() => {
    if (!current.id || !current.interval || busy) return
    const timer = window.setInterval(() => {
      if (navigator.onLine && !running.current) void sync(current.id)
    }, current.interval * 60000)
    return () => clearInterval(timer)
  }, [current.id,current.interval,busy])
  return { saveGoal, saveRating, notePurchases, profiles, current, matches, rows, total, ratings, progress, scanning, busy, error, ready, setError,
    sync, clear, select, group, groups, history, chooseGroup, historyCount: history.length, referenceTime,
    cancel: () => api.request('cancel').catch(e => setError(String(e))) }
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
