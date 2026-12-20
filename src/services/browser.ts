import type { Account, Match, MatchView, Rating } from '../types/tracker'
import type { DeadlockDetail, DeadlockHero, DeadlockMatch, DeadlockSnapshot } from './deadlock'
import { fromApi, type Raw } from './opendota'
import { avatarHash, json, object, optionalNumber, optionalString, positiveId, rows } from './webApi'
import { change, list, read, remove, removePrefix, write } from './webStorage'

export const desktop = false
export const web = true
export const desktopWindow: ReturnType<typeof import('@tauri-apps/api/window').getCurrentWindow> | null = null

interface SavedAccount { profile: Account; matches: Raw[]; ratings: Rating[] }
type DeadlockArchive = Omit<DeadlockSnapshot, 'heroes' | 'warnings'>
type Cache<T> = { value: T; saved: number }
const seconds = () => Math.floor(Date.now()/1000)
const accountKey = (id: number) => 'account:' + id
const deadlockKey = (id: number) => 'deadlock:' + id
const emptyAccount = (id: number): SavedAccount => ({
  profile: { id, name: 'Account ID ' + id, avatar: null, tier: null, synced: null, interval: 0, days: 0, goal: null, complete: false },
  matches: [], ratings: [],
})
const getAccount = (id: number) => read<SavedAccount>(accountKey(id))
function editAccount(id: number, update: (account: SavedAccount) => SavedAccount) {
  return change<SavedAccount>(accountKey(id), previous => update(previous ?? emptyAccount(id)))
}
function merge<T extends { match_id: unknown; start_time: unknown }>(old: T[], fresh: T[]) {
  const matches = new Map<number, T>()
  for (const match of [...old, ...fresh]) {
    if (!positiveId(match.match_id)) continue
    const previous = matches.get(match.match_id)
    const present = Object.fromEntries(Object.entries(match).filter(([,value]) => value !== null && value !== undefined))
    matches.set(match.match_id, previous ? { ...previous, ...present } as T : match)
  }
  return [...matches.values()].sort((a,b) => (optionalNumber(b.start_time) ?? 0) - (optionalNumber(a.start_time) ?? 0)
    || Number(b.match_id) - Number(a.match_id))
}
function retention(matches: Raw[], days: number) {
  return days ? matches.filter(match => (optionalNumber(match.start_time) ?? 0) >= seconds()-days*86400) : matches
}

export async function accounts(): Promise<Account[]> {
  return (await list<SavedAccount>('account:')).map(value => value.profile)
}
export async function history(id: number): Promise<Match[]> {
  return ((await getAccount(id))?.matches ?? []).map(fromApi)
}

const fields = 'duration game_mode lobby_type hero_id start_time kills deaths assists gold_per_min xp_per_min last_hits hero_damage heroes item_0 item_1 item_2 item_3 item_4 item_5'
const projection = fields.split(' ').map(field => '&project='+field).join('')
let updating: AbortController | undefined
export async function update(id: number, onProgress: (n: number) => void, full = false) {
  if (updating) throw new Error('Обновление уже выполняется.')
  const controller = updating = new AbortController()
  try {
    const initial = await editAccount(id, account => account)
    const input = object(await json('dota', 'players/'+id, controller.signal))
    const profile = object(input.profile)
    await editAccount(id, account => ({ ...account, profile: { ...account.profile,
      name: optionalString(profile.personaname) ?? account.profile.name,
      avatar: avatarHash(profile.avatarfull) ?? account.profile.avatar,
      tier: optionalNumber(input.rank_tier),
    }}))
    const previousHead = initial.matches[0]?.match_id
    const batch = 300
    let offset = 0
    let previousEnd: unknown
    const maxPages = 6
    for (let pageNumber=0; pageNumber<maxPages; pageNumber++) {
      const response = rows(await json('dota', 'players/'+id+'/matches?limit='+batch+'&offset='+offset+'&significant=0'+projection, controller.signal))
      if (controller.signal.aborted) throw new Error('Обновление остановлено.')
      const page = response.filter(match => positiveId(match.match_id)) as (Raw & { match_id: number; start_time: unknown })[]
      if (response.length && (!page.length || page.at(-1)?.match_id === previousEnd)) throw new Error('OpenDota повторил или не распознал страницу истории.')
      previousEnd = page.at(-1)?.match_id
      const overlap = previousHead !== undefined && page.some(match => match.match_id === previousHead)
      const cutoff = initial.profile.days > 0 && page.length > 0 &&
        (optionalNumber(page.at(-1)?.start_time) ?? 0) < seconds()-initial.profile.days*86400
      const finished = response.length < batch || cutoff || (!full && overlap && initial.profile.complete)
      const saved = await editAccount(id, account => ({ ...account,
        matches: retention(merge(account.matches as (Raw & {match_id: unknown; start_time: unknown})[], page), account.profile.days),
        profile: { ...account.profile, synced: seconds(), complete: finished },
      }))
      onProgress(saved.matches.length)
      if (finished) break
      offset += page.length
      if (!full && overlap && !initial.profile.complete) offset = Math.max(offset, saved.matches.length-batch)
    }
  } finally {
    updating = undefined
  }
}

async function dotaDetail(id: number, mid: number, refresh: boolean) {
  const account = await getAccount(id)
  if (!account?.matches.some(match => match.match_id === mid)) throw new Error('Матч отсутствует в сохранённой истории.')
  const key = 'dota-detail:'+id+':'+mid
  const cached = await read<Raw>(key)
  if (cached && !refresh) return cached
  const match = object(await json('dota', 'matches/'+mid))
  if (match.match_id !== mid || !Array.isArray(match.players) || !match.players.length) throw new Error('Составы команд недоступны.')
  const fields = 'account_id hero_id player_slot kills deaths assists gold_per_min xp_per_min last_hits denies level hero_damage hero_healing net_worth item_0 item_1 item_2 item_3 item_4 item_5 party_id party_size personaname'
  const roster: (Raw & {purchases: string[] | null})[] = rows(match.players).map(player => {
    const purchases = Array.isArray(player.purchase_log)
      ? rows(player.purchase_log).map(item=>item.key).filter((key):key is string=>typeof key==='string') : null
    return { ...Object.fromEntries(fields.split(' ').map(field => [field, player[field]])), purchases }
  })
  const purchases = roster.find(player => player.account_id === id)?.purchases ?? null
  const detail = { players: roster, purchases, radiant: optionalNumber(match.radiant_score), dire: optionalNumber(match.dire_score) }
  await write(key, detail)
  if (purchases) await editAccount(id, account => ({...account, matches:account.matches.map(row=>row.match_id===mid?{...row,purchases}:row)}))
  return detail
}

function deadlockMatch(raw: Raw): DeadlockMatch {
  const fields = 'hero_id start_time match_duration_s player_kills player_deaths player_assists player_match_outcome game_mode match_mode last_hits denies net_worth'
  return { match_id: Number(raw.match_id), ...Object.fromEntries(fields.split(' ').map(field=>[field,optionalNumber(raw[field])])),
    player_match_outcome:positiveId(raw.player_match_outcome)?raw.player_match_outcome:null } as DeadlockMatch
}
async function deadlockSnapshot(id: number, refresh: boolean): Promise<DeadlockSnapshot> {
  let archive = await read<DeadlockArchive>(deadlockKey(id)) ?? {matches:null,saved:null,profile:null}
  const warnings: string[] = []
  if (refresh || archive.saved === null || seconds()-archive.saved >= 300) {
    try {
      const source = rows(await json('deadlock', 'players/'+id+'/match-history'))
      const valid = source.filter(row=>row.account_id===id && positiveId(row.match_id)).map(deadlockMatch)
      if (source.length && !valid.length) throw new Error('Ответ истории Deadlock не соответствует аккаунту.')
      archive = await change<DeadlockArchive>(deadlockKey(id), previous => ({
        ...(previous ?? archive), matches: merge(previous?.matches ?? [], valid), saved:seconds(),
      }))
    } catch (error) { warnings.push(String(error)) }
  }
  const profileCache = await read<Cache<DeadlockArchive['profile']>>('deadlock-profile:'+id)
  if (!profileCache || seconds()-profileCache.saved >= 86400 || (refresh&&!profileCache.value)) {
    try {
      const player = rows(await json('deadlock', 'players/steam?account_ids='+id)).find(row=>row.account_id===id)
      const profile = player ? {name:optionalString(player.personaname),avatar:avatarHash(player.avatarfull)} : null
      await write('deadlock-profile:'+id,{value:profile,saved:seconds()})
      if (profile) archive = await change<DeadlockArchive>(deadlockKey(id), previous=>({...(previous??archive),profile}))
    } catch (error) { warnings.push(String(error)) }
  } else if (!archive.profile) archive.profile = profileCache.value
  let catalog = await read<Cache<DeadlockHero[]>>('deadlock-heroes')
  if (archive.matches?.length && (!catalog || seconds()-catalog.saved >= 7*86400)) {
    try {
      const heroes = rows(await json('deadlock', 'assets/heroes?language=english'))
        .filter(hero=>positiveId(hero.id)&&typeof hero.name==='string')
        .map(hero=>({id:Number(hero.id),name:String(hero.name),images:object(hero.images) as DeadlockHero['images']}))
      if (heroes.length) catalog = await write('deadlock-heroes',{value:heroes,saved:seconds()})
    } catch (error) { warnings.push(String(error)) }
  }
  return {...archive, heroes:catalog?.value ?? [], warnings:[...new Set(warnings)]}
}
async function deadlockDetail(id: number, mid: number): Promise<DeadlockDetail> {
  const archive = await read<DeadlockArchive>(deadlockKey(id))
  if (!archive?.matches?.some(match=>match.match_id===mid)) throw new Error('Матч отсутствует в сохранённой истории.')
  const key = 'deadlock-detail:'+id+':'+mid
  const saved = await read<DeadlockDetail>(key)
  if (saved) return saved
  const match = rows(await json('deadlock', 'matches/metadata?match_ids='+mid+'&limit=1&include_player_info=true&include_player_kda=true'))
    .find(row=>row.match_id===mid)
  if (!match || !Array.isArray(match.players) || !match.players.length) throw new Error('Составы команд недоступны.')
  return write<DeadlockDetail>(key,{
    match_id:mid, winning_team:optionalString(match.winning_team), not_scored:typeof match.not_scored==='boolean'?match.not_scored:null,
    players:rows(match.players).map(player=>({
      account_id:optionalNumber(player.account_id),hero_id:optionalNumber(player.hero_id),team:optionalString(player.team),
      kills:optionalNumber(player.kills),deaths:optionalNumber(player.deaths),assists:optionalNumber(player.assists),
      net_worth:optionalNumber(player.net_worth),last_hits:optionalNumber(player.last_hits),
    })),
  })
}

function image(key: string) {
  const [kind,part] = key.split(':')
  if (!part || !/^[a-z0-9_]{1,64}$/i.test(part)) throw new Error('Нет изображения.')
  const cdn = 'https://cdn.steamstatic.com/apps/dota2'
  if (kind==='avatar'&&/^[a-f0-9]{40}$/i.test(part)) return 'https://avatars.steamstatic.com/'+part+'_full.jpg'
  if (kind==='heroes'||kind==='items') return cdn+'/images/dota_react/'+kind+'/'+part+'.png'
  if (kind==='render') return cdn+'/videos/dota_react/heroes/renders/'+part+'.png'
  if (kind==='rank'&&/^[1-8]$/.test(part)) return 'https://raw.githubusercontent.com/odota/web/master/public/assets/images/dota2/rank_icons/rank_icon_'+part+'.png'
  throw new Error('Нет изображения.')
}

async function exportCsv(id: number, group: MatchView) {
  const matches = (await history(id)).filter(match=>group==='opendota'?match.significant:match.group===group)
  const escape = (value: unknown) => '"'+String(typeof value === 'number' && !Number.isFinite(value) ? '' : value??'').replaceAll('"','""')+'"'
  const csv = ['match_id,hero,date,result,kills,deaths,assists,gpm,xpm,last_hits',
    ...matches.map(match=>[match.id,match.hero.name,match.time ? new Date(match.time).toISOString() : '',match.won,match.kills,match.deaths,match.assists,match.gpm,match.xpm,match.creeps].map(escape).join(','))].join('\r\n')
  const url = URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}))
  const name = 'ValveTracker-'+id+'-'+group+'-'+seconds()+'.csv'
  const anchor = document.createElement('a')
  anchor.href=url;anchor.download=name;anchor.click()
  setTimeout(()=>URL.revokeObjectURL(url),10000)
  return name
}

async function dispatch(name: string, args: Record<string, unknown>) {
  const id = Number(args.id)
  switch(name) {
    case 'accounts': return accounts()
    case 'image': return image(String(args.key))
    case 'cancel': updating?.abort(); return
    case 'history': return JSON.stringify((await getAccount(id))?.matches??[])
    case 'ratings': return (await getAccount(id))?.ratings??[]
    case 'edit_rating': return (await editAccount(id, account=>{
      const value=Number(args.value)
      if (!Number.isInteger(value)||value<0||value>50000) throw new Error('Неверное значение MMR.')
      const ratings = args.record==null ? [...account.ratings,{id:Math.max(0,...account.ratings.map(record=>record.id))+1,time:Date.now(),value}]
        : account.ratings.map(record=>record.id===args.record?{...record,value}:record)
      return {...account,ratings}
    })).ratings
    case 'goal': return editAccount(id, account=>({...account,profile:{...account.profile,goal:optionalNumber(args.value)}}))
    case 'settings': return editAccount(id,account=>({...account,matches:retention(account.matches,Number(args.days)),
      profile:{...account.profile,days:Number(args.days),interval:Number(args.interval),complete:false}}))
    case 'clear':
      await editAccount(id,account=>({...account,matches:[],profile:{...account.profile,complete:false,synced:null}}))
      await removePrefix('dota-detail:'+id+':')
      await remove(deadlockKey(id))
      await removePrefix('deadlock-detail:'+id+':')
      return
    case 'detail': return dotaDetail(id,Number(args.mid),Boolean(args.refresh))
    case 'deadlock_snapshot': return deadlockSnapshot(id,Boolean(args.refresh))
    case 'deadlock_match': return deadlockDetail(id,Number(args.mid))
    case 'export_csv': return exportCsv(id,args.group as MatchView)
    default: throw new Error('Эта функция доступна в приложении Windows.')
  }
}
export async function request<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  return await dispatch(name,args) as T
}
