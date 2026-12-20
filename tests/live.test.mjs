import {test} from 'node:test'
import assert from 'node:assert/strict'
import {accountID, fromApi, rankName} from '../src/services/opendota.ts'
import {matches} from '../src/data/demo.ts'
import {rate,mean,heroStats,streak,bySuccess} from '../src/utils/stats.ts'
import {periods,daily,byDuration,longest,consistency} from '../src/utils/analysis.ts'
import {number,percent} from '../src/utils/format.ts'

test('SteamID64 конвертируется без округления',()=>{
  assert.equal(accountID('76561198047011640'),86745912)
  assert.equal(accountID(' 86745912 '),86745912)
  for(const id of ['-4','0','012','76561197960265728','4294967295','4.5','76561198047011640&'])assert.equal(accountID(id),null)
  assert.equal(rankName(64),'Властелин IV')
})
test('Стороны, оборудование и неизвестный исход',()=>{
  const radiant=fromApi({hero_id:1,radiant_win:true,player_slot:0,item_0:2,item_1:0,game_mode:23})
  const dire=fromApi({radiant_win:true,player_slot:128,gold_per_min:525})
  const empty=fromApi({})
  assert.equal(radiant.hero.name,'Anti-Mage')
  assert.equal(radiant.mode,'turbo')
  assert.deepEqual(radiant.items,[2])
  assert.equal(dire.won,false)
  assert.equal(empty.won,null)
  assert.equal(rate([radiant,dire,empty]),50)
  assert.equal(mean([radiant,dire,empty],m=>m.gpm),525)
  assert.equal(streak([empty,dire]).count,0)
  assert.equal(percent(rate([empty])),'—')
  assert.equal(number(empty.creeps),'—')
})
test('Сравнение календарных периодов без пересечений и пустые дни',()=>{
  const now=matches[0].time
  const [current,prev]=periods(matches,30,now)
  assert.ok(current.every(m=>!prev.includes(m)))
  const days=daily(current,30,now)
  assert.equal(days.length,30)
  assert.equal(days.reduce((a,g)=>a+g.count,0),current.length)
  assert.equal(days.reduce((a,g)=>a+g.victories,0),current.filter(m=>m.won===true).length)
  assert.equal(days.reduce((a,g)=>a+g.losses,0),current.filter(m=>m.won===false).length)
  const emptyDay=daily([],7,now)[0]
  assert.equal(emptyDay.rate,null)
  assert.equal(emptyDay.count,0)
  assert.equal(longest(matches.slice(0,10),true),4)
  assert.equal(byDuration(current).reduce((a,g)=>a+g.count,0),current.length)
  assert.equal(consistency(Array(6).fill(matches[0])),0)
})
test('Сводка на 20 000 матчей',()=>{
  const list=Array.from({length:20000},(_,i)=>matches[i%matches.length])
  const rows=heroStats(list)
  assert.equal(rows.reduce((a,r)=>a+r.count,0),list.length)
  assert.ok(bySuccess(rows).every(r=>r.victories+r.losses>=20))
})
