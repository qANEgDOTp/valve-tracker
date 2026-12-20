import { useEffect, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { Modal } from '../Modal'
import { HeroArt, Result } from './Shared'
import { heroName, matchDuration, mode, score, show, when, type HeroMap, type OpenMatch } from '../../utils/deadlock'
import { loadDeadlockMatch, type DeadlockDetail, type DeadlockMatch } from '../../services/deadlock'
import { web } from '../../services/native'

export function DeadlockMatches({rows,heroes,open}:{rows:readonly DeadlockMatch[];heroes:HeroMap;open:OpenMatch}) {
  if (!rows.length) return <p className="empty">Нет матчей по этим условиям.</p>
  return <><div className="scroll-table dl-match-table"><table>
    <thead><tr>{['Герой','Результат','Режим','Дата','Длительность','У / С / А','Ценность'].map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
    <tbody>{rows.map(match=><tr key={match.match_id} onClick={()=>open(match)}>
      <td><button type="button" className="dl-table-hero link" onClick={event=>{event.stopPropagation();open(match)}}>
        <HeroArt id={match.hero_id} heroes={heroes}/><span><strong>{heroName(match.hero_id,heroes)}</strong><small>№{match.match_id}</small></span>
      </button></td>
      <td><Result match={match}/></td><td>{mode(match)}</td><td>{when(match,true)}</td><td>{matchDuration(match.match_duration_s)}</td>
      <td>{score(match)}</td><td>{show(match.net_worth)}</td>
    </tr>)}</tbody>
  </table></div>
  {web && <div className="mobile-match-list">
    {rows.map(match=><button key={match.match_id} type="button" className="mobile-match-card" onClick={()=>open(match)}>
      <div className="mobile-match-head"><span className="portrait"><HeroArt id={match.hero_id} heroes={heroes}/>{heroName(match.hero_id,heroes)}</span><Result match={match}/></div>
      <span className="text-muted">{when(match,true)} · {mode(match)}</span>
      <dl className="mobile-match-stats">
        <div><dt>У / С / А</dt><dd>{score(match)}</dd></div>
        <div><dt>Длительность</dt><dd>{matchDuration(match.match_duration_s)}</dd></div>
        <div><dt>Ценность</dt><dd>{show(match.net_worth)}</dd></div>
        <div><dt>Матч</dt><dd>№{match.match_id}</dd></div>
      </dl>
    </button>)}
  </div>}
  </>
}

const teamNames = {Team0:'Команда 1',Team1:'Команда 2'}
export function DeadlockMatchDialog({id,match,heroes,close}:{id:number;match:DeadlockMatch;heroes:HeroMap;close:()=>void}) {
  const [detail,setDetail]=useState<DeadlockDetail>()
  const [error,setError]=useState('')
  const [attempt,setAttempt]=useState(0)
  useEffect(()=>{
    let active=true
    setError('')
    loadDeadlockMatch(id,match.match_id).then(value=>{if(active)setDetail(value)},reason=>{if(active)setError(String(reason))})
    return ()=>{active=false}
  },[id,match.match_id,attempt])
  const summary=[['У / С / А',score(match)],['Длительность',matchDuration(match.match_duration_s)],
    ['Ценность',show(match.net_worth)],['Добивания',show(match.last_hits)],['Денаи',show(match.denies)]]
  const squads=detail ? [
    ...Object.entries(teamNames).map(([key,label])=>({key,label,players:detail.players.filter(player=>player.team===key)})),
    {key:'unknown',label:'Команда неизвестна',players:detail.players.filter(player=>player.team!=='Team0'&&player.team!=='Team1')},
  ] : []
  return <Modal wide title={'Матч №'+match.match_id} close={close}>
    <div className="dl-detail-title">
      <HeroArt id={match.hero_id} heroes={heroes}/>
      <div><h3>{heroName(match.hero_id,heroes)}</h3><p className="text-muted">{when(match,true)} · {mode(match)}</p></div>
      <Result match={match}/>
    </div>
    <dl className="details-grid my-4">{summary.map(([label,value])=>
      <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    {error ? <div className="notice warning"><span>{error}</span>
      <button type="button" className="link" onClick={()=>setAttempt(n=>n+1)}>Повторить</button></div>
      : !detail ? <p className="text-muted" role="status">Загрузка составов…</p>
      : squads.filter(squad=>squad.players.length).map(squad=><section key={squad.key} className="my-5">
        <h3>{squad.label}{detail.winning_team===squad.key && detail.not_scored===false?' · выиграла':''}</h3>
        <div className="scroll-table"><table>
          <thead><tr>{['Герой','У / С / А','Ценность','Добивания'].map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{squad.players.map((player,index)=><tr className={player.account_id===id?'self':undefined} key={index}>
            <td><span className="portrait"><HeroArt id={player.hero_id} heroes={heroes}/>
              {heroName(player.hero_id,heroes)}{player.account_id===id&&<small>Ты</small>}</span></td>
            <td>{[player.kills,player.deaths,player.assists].map(show).join(' / ')}</td>
            <td>{show(player.net_worth)}</td><td>{show(player.last_hits)}</td>
          </tr>)}</tbody>
        </table></div>
      </section>)}
    <small className="text-muted inline-flex items-center gap-2"><ExternalLink size={13}/> Источник · Deadlock API</small>
  </Modal>
}
