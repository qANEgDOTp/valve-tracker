import { useEffect, useMemo, useState } from 'react'
import { Artwork } from '../components/Artwork'
import { heroFor, type Raw } from '../services/opendota'
import { request } from '../services/native'
import { useTracker } from '../state/Tracker'
import type { Match } from '../types/tracker'
import { matchDate, number, percent } from '../utils/format'
import { partyStatus, side } from '../utils/party'

interface Peer {
  account_id: number
  personaname?: string
  name?: string
  avatarfull?: string
  with_games: number
  with_win: number
  against_games: number
  last_played?: number
}
interface Roster { id: number; players: Raw[] }
interface Listing<T> { rows: T[]; saved: number; warning?: string }
type Status = ReturnType<typeof partyStatus>
const PAGE_SIZE = 30
const nameOf = (p: Peer) => p.personaname || p.name || 'Игрок ' + p.account_id
const longDate = (seconds?: number) => seconds ? new Date(seconds * 1000).toLocaleDateString('ru-RU') : '—'
const statusText: Record<Status,string> = { party: 'В одной пати', separate: 'В разных пати / соло', unknown: 'Пати не определена' }

function PeerName({ peer }: { peer: Peer }) {
  const hash = peer.avatarfull?.match(/\/([a-f0-9]{40})_full\./i)?.[1]
  return <span className="portrait teammate-name">
    {hash && <Artwork asset={'avatar:' + hash} />}
    <span>{nameOf(peer)}</span>
  </span>
}

function LastMatch({ peer, first }: { peer: Peer; first?: Listing<Raw> }) {
  if (first?.rows[0]?.start_time && typeof first.rows[0].start_time === 'number') {
    return <>{longDate(first.rows[0].start_time)}</>
  }
  return <>{peer.against_games === 0 ? longDate(peer.last_played) : 'В профиле'}</>
}

function PeerMatches({ id, peer, local, evidence, open, back, observe }: {
  id: number; peer: Peer; local: Map<number, Match>; evidence: Map<number, Status>
  open: (match: Match) => void; back: () => void; observe: (peer: number, listing: Listing<Raw>) => void
}) {
  const [page, setPage] = useState(0)
  const [result, setResult] = useState<Listing<Raw>>()
  const [first, setFirst] = useState<Listing<Raw>>()
  const [problem, setProblem] = useState('')
  const [profileProblem, setProfileProblem] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(true)
  useEffect(() => {
    let active = true
    setBusy(true)
    setProblem('')
    request<Listing<Raw>>('teammate_matches', { id, peer: peer.account_id, page, refresh: attempt > 0 && page === 0 })
      .then(value => {
        if (!active) return
        setResult(value)
        if (page === 0) {
          setFirst(value)
          observe(peer.account_id, value)
        }
      }, error => { if (active) { setProblem(String(error)); setResult(undefined) } })
      .finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [id,peer.account_id,page,attempt,observe])
  return <section className="panel padded">
    <button type="button" className="link mb-3" onClick={back}>← Все тиммейты</button>
    <h2><PeerName peer={peer} /></h2>
    <p className="text-muted my-2">Account ID {peer.account_id} · Последняя игра в одной команде <LastMatch peer={peer} first={first} /></p>
    <button type="button" className="link" onClick={() => {
      setProfileProblem('')
      request('open_teammate_profile',{ peer:peer.account_id }).catch(error=>setProfileProblem(String(error)))
    }}>Профиль OpenDota ↗</button>
    {profileProblem && <p role="status">{profileProblem}</p>}
    <h3 className="mt-4">Совместные матчи</h3>
    <div className="timeline-markers my-3">
      <button type="button" className="link" disabled={busy} onClick={() => { setPage(0); setAttempt(n=>n+1) }}>Обновить</button>
      <span className="text-muted">Матчи по правилам OpenDota</span>
    </div>
    {(problem || result?.warning) && <p role="status">{problem || result?.warning}</p>}
    {busy ? <p role="status">Загрузка матчей…</p> : result && <>
      {!result.rows.length ? <p>На этой странице нет матчей.</p> : <div className="scroll-table"><table>
        <thead><tr>{['Матч','Дата','Твой герой','Тиммейт','Исход','Пати'].map(label => <th key={label}>{label}</th>)}</tr></thead>
        <tbody>{result.rows.map(row => {
          const mid = Number(row.match_id)
          const match = local.get(mid)
          const team = side(row.player_slot)
          const lineup = row.heroes as Record<string,Raw> | undefined
          const partner = Object.entries(lineup ?? {}).find(([slot,p]) =>
            p && p.account_id === peer.account_id && team !== undefined && side(Number(slot)) === team)?.[1]
          const won = typeof row.radiant_win === 'boolean' && team !== undefined ? row.radiant_win === (team === 0) : null
          const heroes = [heroFor(row.hero_id), heroFor(partner?.hero_id)]
          return <tr key={mid}>
            <td>{match ? <button type="button" className="link" onClick={() => open(match)}>№{mid}</button> : '№' + mid}</td>
            <td>{typeof row.start_time === 'number' ? matchDate(row.start_time * 1000) : '—'}</td>
            {heroes.map((hero,i) => <td key={i}>{hero.id ? <span className="portrait">
              <Artwork asset={'heroes:'+hero.id} />{hero.name}</span> : '—'}</td>)}
            <td>{won === null ? '—' : won ? 'Победа' : 'Поражение'}</td>
            <td>{statusText[evidence.get(mid) ?? 'unknown']}</td>
          </tr>
        })}</tbody>
      </table></div>}
    </>}
    <div className="timeline-markers mt-4">
      <button type="button" className="link" disabled={!page || busy} onClick={() => setPage(p=>p-1)}>Назад</button>
      <span>Страница {page+1}</span>
      <button type="button" className="link" disabled={busy || result?.rows.length !== PAGE_SIZE} onClick={() => setPage(p=>p+1)}>Далее</button>
    </div>
  </section>
}

export default function Teammates({ open }: { open: (match: Match) => void }) {
  const { current, groups } = useTracker()
  const [peers, setPeers] = useState<Listing<Peer>>()
  const [rosters, setRosters] = useState<Roster[]>([])
  const [query, setQuery] = useState('')
  const [onlyParty, setOnlyParty] = useState(false)
  const [chosen, setChosen] = useState<Peer>()
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(!!current.id)
  const [problems, setProblems] = useState<string[]>([])
  const [firstPages, setFirstPages] = useState<Record<number,Listing<Raw>>>({})
  const observe = useMemo(() => (id: number, first: Listing<Raw>) => setFirstPages(old=>({...old,[id]:first})), [])
  const local = useMemo(() => new Map([...groups.ranked,...groups.allpick,...groups.other].map(match=>[match.id,match])), [groups])
  useEffect(() => {
    if (!current.id) return
    let active = true
    setBusy(true)
    setProblems([])
    request<Listing<Peer>>('teammates', { id: current.id, refresh: attempt > 0 })
      .then(value=>{ if (active) setPeers(value) }, error=>{ if (active) setProblems(old=>[...old,String(error)]) })
      .finally(()=>{ if (active) setBusy(false) })
    request<Roster[]>('teammate_rosters', { id: current.id })
      .then(value=>{ if (active) setRosters(value) }, error=>{ if (active) setProblems(old=>[...old,String(error)]) })
    return () => { active = false }
  }, [current.id,attempt])
  const evidence = useMemo(() => {
    const peers = new Map<number, Map<number,Status>>()
    for (const {id,players} of rosters) {
      const owner = players.find(p=>p.account_id === current.id)
      if (!owner || side(owner.player_slot) === undefined) continue
      for (const player of players) {
        const peer = player.account_id
        if (player === owner || typeof peer !== 'number' || peer <= 0 || peer >= 4294967295 ||
            side(player.player_slot) !== side(owner.player_slot)) continue
        const rows = peers.get(peer) ?? new Map()
        rows.set(id,partyStatus(owner,player,players))
        peers.set(peer,rows)
      }
    }
    return peers
  }, [rosters,current.id])
  if (!current.id) return <section className="panel padded"><h2>Тиммейты</h2><p>Подключи аккаунт, чтобы увидеть совместные матчи.</p></section>
  if (chosen) return <PeerMatches key={chosen.account_id} id={current.id} peer={chosen} local={local}
    evidence={evidence.get(chosen.account_id) ?? new Map()} open={open} back={()=>setChosen(undefined)} observe={observe} />
  const rows = (peers?.rows ?? []).filter(p=>p.with_games>0)
    .map(peer=>{
      const known = [...(evidence.get(peer.account_id)?.values() ?? [])]
      return { peer, checked:known.length, party:known.filter(status=>status==='party').length }
    })
    .filter(({peer,party})=>(!onlyParty || party > 0) && nameOf(peer).toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a,b)=>b.peer.with_games-a.peer.with_games)
  return <section className="panel padded">
    <div className="section-head"><h2>Тиммейты</h2>
      <button type="button" className="link" disabled={busy} onClick={()=>setAttempt(n=>n+1)}>{busy ? 'Загрузка…' : 'Обновить'}</button>
    </div>
    <p className="text-muted my-3">Частые тиммейты по правилам OpenDota. Пати проверяются по сохранённым составам.</p>
    {[...problems, peers?.warning].filter(Boolean).map((problem,i)=><p key={i} role="status">{problem}</p>)}
    <div className="timeline-markers mb-4">
      <label className="search"><input type="search" aria-label="Поиск тиммейта" placeholder="Поиск по имени" value={query} onChange={e=>setQuery(e.target.value)} /></label>
      <button type="button" className="link" aria-pressed={onlyParty} onClick={()=>setOnlyParty(!onlyParty)}>Только подтверждённые пати</button>
    </div>
    {rows.length ? <div className="scroll-table"><table>
      <thead><tr>{['Тиммейт','Матчи','Победы','Поражения','Винрейт','Последняя игра вместе','Пати по сохранённым составам'].map(label=><th key={label}>{label}</th>)}</tr></thead>
      <tbody>{rows.map(({peer,party,checked})=><tr key={peer.account_id}>
        <td><button type="button" className="link" onClick={()=>setChosen(peer)}><PeerName peer={peer} /></button></td>
        <td>{number(peer.with_games)}</td><td>{number(peer.with_win)}</td>
        <td>{number(peer.with_games-peer.with_win)}</td><td>{percent(100*peer.with_win/peer.with_games)}</td>
        <td><LastMatch peer={peer} first={firstPages[peer.account_id]} /></td>
        <td>{checked ? party + ' подтверждено из ' + checked + ' составов' : 'Нет сохранённых составов'}</td>
      </tr>)}</tbody>
    </table></div> : !busy && <p>По этим условиям тиммейты не найдены.</p>}
    {peers && <p className="text-muted mt-3">Сводка от {new Date(peers.saved*1000).toLocaleString('ru-RU')}</p>}
  </section>
}
