import { useMemo, useState } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight, Crosshair, Search, UserRound } from 'lucide-react'
import { Artwork } from '../components/Artwork'
import { DeadlockMatchDialog, DeadlockMatches } from '../components/deadlock/Matches'
import { HeroArt, HeroBackdrop, Result, ResultsChart, showAverage, showKda, showRate, Stat, StatRing } from '../components/deadlock/Shared'
import type { DeadlockMatch, DeadlockPage, DeadlockSnapshot } from '../services/deadlock'
import { heroName, heroesByMatch, longestWinStreak, matchDuration, mode, outcome, records, score, show, summarize, when, type HeroMap, type OpenMatch } from '../utils/deadlock'
import { gamesLabel, lossesLabel, number, winsLabel } from '../utils/format'

type Props = { id:number; busy:boolean; data?:DeadlockSnapshot; error?:string; connect:()=>void; page:DeadlockPage; navigate:(page:DeadlockPage)=>void }
type SectionProps = { rows:readonly DeadlockMatch[]; heroes:HeroMap; open:OpenMatch }
type HeroStats = ReturnType<typeof heroesByMatch>
const empty:readonly DeadlockMatch[]=[]
const pageSize=15
const heroSort={
  count: (a:HeroStats[number], b:HeroStats[number])=>b.count-a.count,
  rate: (a:HeroStats[number], b:HeroStats[number])=>(b.rate??-1)-(a.rate??-1) || b.count-a.count,
  kda: (a:HeroStats[number], b:HeroStats[number])=>(b.kda??-1)-(a.kda??-1) || b.count-a.count,
}

export function Deadlock({id,busy,data,error,connect,page,navigate}:Props) {
  const rows=data?.matches??empty
  const heroes=useMemo(()=>new Map(data?.heroes.map(hero=>[hero.id,hero])),[data?.heroes])
  const [match,setMatch]=useState<DeadlockMatch>()
  const [selected,setSelected]=useState<number>()
  const [historyHero,setHistoryHero]=useState<number>()
  const props={rows,heroes,open:setMatch}

  if (!id) return <section className="panel padded">
    <h2>Steam-аккаунт для Deadlock</h2>
    <p className="my-3 text-muted">Выбери подключённый аккаунт в меню профиля или добавь его в настройках.</p>
    <button type="button" className="link" onClick={connect}>Подключить аккаунт</button>
  </section>
  if (busy&&!data) return <p role="status">Загрузка Deadlock…</p>
  const warnings=[...new Set([error,...(data?.warnings??[])].filter(Boolean))]
  function goToHistory(heroId?:number) {
    setHistoryHero(heroId)
    navigate('matches')
  }
  return <>
    {warnings.length>0 && <div className="notice warning" role="status">
      <div>{warnings.map(message=><p key={message}>{message}</p>)}
        {data?.saved && <p>Показана сохранённая история.</p>}
      </div>
    </div>}
    <p className="dl-coverage text-muted">
      Статистика по доступной истории Deadlock API{data?.matches ? ' · '+gamesLabel(rows.length) : ' · Нет данных'}.
      Часть сыгранных матчей может отсутствовать.
    </p>
    {page==='home' && <Overview {...props} profile={data?.profile} viewHistory={()=>goToHistory()}
      viewHeroes={heroId=>{setSelected(heroId);navigate('heroes')}}/>}
    {page==='matches' && <History key={historyHero??'all'} {...props} initialHero={historyHero}/>}
    {page==='heroes' && <Heroes {...props} selected={selected} select={setSelected} viewHistory={goToHistory}/>}
    {page==='analytics' && <Analytics {...props}/>}
    {match && <DeadlockMatchDialog key={match.match_id} id={id} match={match} heroes={heroes} close={()=>setMatch(undefined)}/>}
  </>
}

function Overview({rows,heroes,open,profile,viewHistory,viewHeroes}:SectionProps & {
  profile?:DeadlockSnapshot['profile']; viewHistory:()=>void; viewHeroes:(id?:number)=>void
}) {
  const stats=useMemo(()=>summarize(rows),[rows])
  const popular=useMemo(()=>heroesByMatch(rows).slice(0,4),[rows])
  const favorite=popular[0]
  const missing=rows.length?'—':'Нет данных'
  return <>
    <div className="dl-intro">
      <section className="panel dl-profile">
        {favorite && <div className="dl-profile-art"><HeroBackdrop id={favorite.id} heroes={heroes}/><HeroArt id={favorite.id} heroes={heroes} kind="card"/></div>}
        <div className="dl-identity">
          {profile?.avatar ? <Artwork asset={'avatar:'+profile.avatar}/> : <UserRound size={44} aria-hidden="true"/>}
          <div><p>Deadlock</p><h2>{profile?.name??'Профиль Steam'}</h2>
            {!profile?.name && <small>Нет данных профиля</small>}</div>
        </div>
        {favorite && <button type="button" className="dl-featured link" onClick={()=>viewHeroes(favorite.id)}>
          <Crosshair size={15}/>{heroName(favorite.id,heroes)}<ChevronRight size={15}/>
        </button>}
      </section>
      <section className="panel padded dl-results-summary">
        <div><h2>Винрейт</h2><p>{stats.scored?gamesLabel(stats.scored)+' с засчитанным исходом':'Нет засчитанных матчей'}</p>
          {stats.unknown>0&&<small>{number(stats.unknown)} без засчитанного исхода</small>}</div>
        <StatRing rate={stats.rate}/>
      </section>
    </div>
    <section className="panel dl-stats" aria-label="Общие показатели">
      <Stat title="Доступные матчи" value={rows.length?number(stats.count):missing}/>
      <Stat title="Победы / поражения" value={rows.length?number(stats.wins)+' / '+number(stats.losses):missing}/>
      <Stat title="Средний KDA" value={stats.kda==null?missing:showKda(stats.kda)}/>
      <Stat title="Средние убийства" value={stats.kills==null?missing:showAverage(stats.kills)}/>
      <Stat title="Средняя помощь" value={stats.assists==null?missing:showAverage(stats.assists)}/>
    </section>
    <div className="dl-board">
      <ResultsChart {...{rows,heroes,open}}/>
      <section className="panel padded">
        <div className="section-head"><h2>Популярные герои</h2>
          <button type="button" className="link" onClick={()=>viewHeroes()}>Все герои <ArrowRight size={15}/></button></div>
        <div className="dl-popular">
          {popular.length ? popular.map(hero=><button type="button" key={hero.id} onClick={()=>viewHeroes(hero.id)}>
            <HeroArt id={hero.id} heroes={heroes}/>
            <span><strong>{heroName(hero.id,heroes)}</strong><small>{gamesLabel(hero.count)}</small></span>
            <b className={hero.rate==null?'text-muted':hero.rate>=50?'dl-positive':'dl-negative'}>{showRate(hero.rate)}</b>
          </button>) : <p className="empty">Нет данных о сыгранных героях.</p>}
        </div>
      </section>
    </div>
    <section className="panel padded">
      <div className="section-head"><h2>Последние матчи</h2>
        <button type="button" className="link" onClick={viewHistory}>Вся история <ArrowRight size={15}/></button></div>
      {rows.length ? <div className="dl-recent">
        {rows.slice(0,5).map(match=><button type="button" key={match.match_id} onClick={()=>open(match)}>
          <HeroArt id={match.hero_id} heroes={heroes} kind="card"/>
          <strong>{heroName(match.hero_id,heroes)}</strong><Result match={match}/>
          <small>{when(match)} · {score(match)}</small>
        </button>)}
      </div> : <p className="empty">Нет данных о матчах.</p>}
    </section>
  </>
}

function History({rows,heroes,open,initialHero}:SectionProps & {initialHero?:number}) {
  const [query,setQuery]=useState(initialHero ? heroName(initialHero,heroes) : '')
  const [result,setResult]=useState('all')
  const [queue,setQueue]=useState('')
  const [ascending,setAscending]=useState(false)
  const [index,setIndex]=useState(0)
  const modes=useMemo(()=>[...new Set(rows.map(mode))].sort((a,b)=>a.localeCompare(b,'ru')),[rows])
  const filtered=useMemo(()=>{
    const search=query.trim().toLocaleLowerCase().replace(/^№\s*/,'')
    const list=rows.filter(match=>
      (!search || String(match.match_id).includes(search) || heroName(match.hero_id,heroes).toLocaleLowerCase().includes(search))
      && (result==='all'||outcome(match.player_match_outcome).kind===result)
      && (!queue||mode(match)===queue))
    return ascending?list.reverse():list
  },[rows,query,heroes,result,queue,ascending])
  const pages=Math.max(1,Math.ceil(filtered.length/pageSize))
  const current=Math.min(index,pages-1)
  return <section className="panel">
    <div className="panel-top"><h2>История матчей</h2><span className="text-muted">{gamesLabel(filtered.length)} из {number(rows.length)}</span></div>
    <div className="dl-filters">
      <label className="dl-search"><Search size={17}/><input type="search" aria-label="Найти матч" placeholder="Герой или ID матча" value={query}
        onChange={event=>{setQuery(event.target.value);setIndex(0)}}/></label>
      <select aria-label="Результат матча" value={result} onChange={event=>{setResult(event.target.value);setIndex(0)}}>
        <option value="all">Все результаты</option><option value="won">Победы</option><option value="lost">Поражения</option>
        <option value="neutral">Без засчитанного исхода</option>
      </select>
      <select aria-label="Режим матча" value={queue} onChange={event=>{setQueue(event.target.value);setIndex(0)}}>
        <option value="">Все режимы</option>{modes.map(label=><option key={label}>{label}</option>)}
      </select>
      <select aria-label="Порядок матчей" value={Number(ascending)} onChange={event=>{setAscending(event.target.value==='1');setIndex(0)}}>
        <option value={0}>Сначала новые</option><option value={1}>Сначала старые</option>
      </select>
    </div>
    {rows.length ? <DeadlockMatches {...{heroes,open}} rows={filtered.slice(current*pageSize,(current+1)*pageSize)}/>
      : <p className="empty">Нет данных о матчах.</p>}
    {pages>1&&<div className="dl-pagination">
      <button type="button" className="icon-button" aria-label="Предыдущая страница" disabled={!current} onClick={()=>setIndex(current-1)}><ChevronLeft size={18}/></button>
      <span aria-live="polite">{current+1} / {pages}</span>
      <button type="button" className="icon-button" aria-label="Следующая страница" disabled={current+1===pages} onClick={()=>setIndex(current+1)}><ChevronRight size={18}/></button>
    </div>}
  </section>
}

function Heroes({rows,heroes,open,selected,select,viewHistory}:SectionProps & {
  selected?:number; select:(id?:number)=>void; viewHistory:(id:number)=>void
}) {
  const [query,setQuery]=useState('')
  const [sort,setSort]=useState<keyof typeof heroSort>('count')
  const grouped=useMemo(()=>heroesByMatch(rows),[rows])
  const list=useMemo(()=>grouped.filter(hero=>heroName(hero.id,heroes).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
    .sort(heroSort[sort]),[grouped,heroes,query,sort])
  const active=grouped.find(hero=>hero.id===selected)
  return <>
    {active && <section className="panel padded">
      <div className="section-head">
        <div className="dl-detail-title"><HeroArt id={active.id} heroes={heroes}/><h2>{heroName(active.id,heroes)}</h2></div>
        <button type="button" className="link" onClick={()=>select(undefined)}>Ко всем героям</button>
      </div>
      <dl className="details-grid my-4">
        <div><dt>Матчи</dt><dd>{number(active.count)}</dd></div>
        <div><dt>Винрейт</dt><dd>{showRate(active.rate)}</dd></div>
        <div><dt>Победы / поражения</dt><dd>{active.wins} / {active.losses}</dd></div>
        <div><dt>Средний KDA</dt><dd>{showKda(active.kda)}</dd></div>
        <div><dt>Средние У / С / А</dt><dd>{[active.kills,active.deaths,active.assists].map(showAverage).join(' / ')}</dd></div>
      </dl>
      <p className="text-muted my-3">{number(active.scored)} с засчитанным исходом · {number(active.unknown)} без засчитанного исхода</p>
      <DeadlockMatches rows={active.games.slice(0,5)} {...{heroes,open}}/>
      <button type="button" className="link mt-3" onClick={()=>viewHistory(active.id)}>Все матчи за героя <ArrowRight size={15}/></button>
    </section>}
    <section className="panel padded">
      <div className="section-head"><h2>Сыгранные герои</h2><span className="text-muted">{number(list.length)} из {number(grouped.length)}</span></div>
      <div className="dl-filters dl-hero-filters">
        <label className="dl-search"><Search size={17}/><input type="search" aria-label="Поиск героя" placeholder="Поиск героя" value={query} onChange={event=>setQuery(event.target.value)}/></label>
        <select aria-label="Сортировка героев" value={sort} onChange={event=>setSort(event.target.value as keyof typeof heroSort)}>
          <option value="count">По числу матчей</option><option value="rate">По винрейту</option><option value="kda">По KDA</option>
        </select>
      </div>
      {list.length ? <div className="dl-heroes">
        {list.map(hero=><button type="button" key={hero.id} aria-pressed={selected===hero.id} onClick={()=>{select(hero.id);document.querySelector('main')?.scrollTo(0,0)}}>
          <HeroArt id={hero.id} heroes={heroes} kind="card"/>
          <strong>{heroName(hero.id,heroes)}</strong>
          <span>{gamesLabel(hero.count)} <b>{showRate(hero.rate)}</b></span>
          <small>{winsLabel(hero.wins)} · {lossesLabel(hero.losses)}</small>
        </button>)}
      </div> : <p className="empty">{grouped.length?'Герои не найдены.':'Нет данных о сыгранных героях.'}</p>}
    </section>
  </>
}

function Analytics({rows,heroes,open}:SectionProps) {
  const [days,setDays]=useState(0)
  const period=useMemo(()=>{
    const cutoff=Date.now()/1000-days*86400
    return days ? rows.filter(match=>match.start_time!=null&&match.start_time>=cutoff) : rows
  },[rows,days])
  const stats=summarize(period)
  const byMode=new Map<string,DeadlockMatch[]>()
  for (const match of period) {
    const label=mode(match)
    const group=byMode.get(label)
    if (group) group.push(match)
    else byMode.set(label,[match])
  }
  return <>
    <section className="panel padded">
      <div className="section-head"><h2>Сводка по матчам</h2>
        <select aria-label="Период аналитики" value={days} onChange={event=>setDays(Number(event.target.value))}>
          <option value={0}>Вся история</option><option value={7}>7 дней</option><option value={30}>30 дней</option><option value={90}>90 дней</option>
        </select>
      </div>
      {period.length ? <div className="dl-stats dl-analytics-stats">
        <Stat title="Доступные матчи" value={number(stats.count)}/>
        <Stat title="Без засчитанного исхода" value={number(stats.unknown)}/>
        <Stat title="Винрейт" value={showRate(stats.rate)} note={gamesLabel(stats.scored)+' с результатом'}/>
        <Stat title="Средний KDA" value={showKda(stats.kda)}/>
        <Stat title="Лучшая серия побед" value={stats.scored?number(longestWinStreak(period)):'—'} note="По сохранённым матчам"/>
      </div> : <p className="empty">Нет данных за этот период.</p>}
    </section>
    <div className="dl-board">
      <ResultsChart rows={period} {...{heroes,open}}/>
      <section className="panel padded">
        <h2>Режимы игры</h2>
        {byMode.size ? <div className="dl-modes">{[...byMode].sort((a,b)=>b[1].length-a[1].length).map(([label,matches])=>{
          const group=summarize(matches)
          return <div key={label}><strong>{label}</strong><small>{gamesLabel(group.count)} · {showRate(group.rate)}</small>
            <div aria-hidden="true"><span style={{width:100*group.count/period.length+'%'}}/></div></div>
        })}</div> : <p className="empty">Нет данных за этот период.</p>}
      </section>
    </div>
    <section className="panel padded">
      <div className="section-head"><h2>Личные рекорды</h2><span className="text-muted">{days?days+' дн.':'Вся доступная история'}</span></div>
      <div className="dl-records">{records(period).map(record=><div key={record.title}>
        <span>{record.title}</span><strong>{record.value==null?'Нет данных':record.type==='time' ? matchDuration(record.value) :
          record.type==='decimal' ? showKda(record.value):show(record.value)}</strong>
        {record.match && <button className="link" type="button" onClick={()=>open(record.match!)}>
          {heroName(record.match.hero_id,heroes)} · {when(record.match)} <ChevronRight size={14}/>
        </button>}
      </div>)}</div>
    </section>
  </>
}
