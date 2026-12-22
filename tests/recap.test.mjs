import test from 'node:test'
import assert from 'node:assert/strict'
import { periodBounds, shiftPeriod, recapMatches, recapActivity, recapSummary } from '../src/utils/recap.ts'

const local = (y,m,d,h=0) => new Date(y,m-1,d,h).getTime()
const match = (id,time,extra={}) => ({
  id,time,hero:{id:'axe',name:'Axe'},won:true,group:'ranked',mode:'ranked',significant:true,
  duration:2400,kills:5,deaths:2,assists:8,gpm:550,xpm:750,creeps:200,...extra,
})

test('calendar periods use local boundaries, including leap February and cross-year Monday weeks',()=>{
  assert.deepEqual(periodBounds('year',local(2024,6,10)),[local(2024,1,1),local(2025,1,1)])
  assert.deepEqual(periodBounds('month',local(2024,2,29)),[local(2024,2,1),local(2024,3,1)])
  assert.deepEqual(periodBounds('week',local(2025,1,1)),[local(2024,12,30),local(2025,1,6)])
  assert.equal(shiftPeriod('month',local(2025,1,31),-1),local(2024,12,1))
  assert.equal(shiftPeriod('week',local(2024,3,31),1),local(2024,4,1))
})

test('scope, period and duplicates are respected; unknown outcomes and durations stay unknown',()=>{
  const start=local(2024,2,1), end=local(2024,3,1)
  const a=match(1,start)
  const games=[a,a,match(2,local(2024,2,4),{won:null,duration:NaN,mode:'turbo',group:'other',significant:false}),
    match(3,end-1,{won:false,group:'allpick',mode:'allpick'}),match(4,end),match(5,start-1)]
  const all=recapMatches(games,'all',start,end), stats=recapSummary(all)
  assert.deepEqual(all.map(x=>x.id),[1,2,3])
  assert.equal(stats.count,3)
  assert.equal(stats.victories,1)
  assert.equal(stats.losses,1)
  assert.equal(stats.rate,50)
  assert.deepEqual(stats.time,{seconds:4800,count:2})
  assert.equal(stats.streak.length,1)
  assert.equal(stats.heroes[0].count,3)
  assert.deepEqual(recapMatches(games,'ranked',start,end).map(x=>x.id),[1])
  assert.deepEqual(recapMatches(games,'opendota',start,end).map(x=>x.id),[1,3])
  const chart=recapActivity(all,'month',start,end,end)
  assert.equal(chart.length,29)
  assert.equal(chart.reduce((sum,x)=>sum+x.count,0),3)
  assert.equal(chart.at(-1).losses,1)
})

test('100 forty-minute games sum to 66 hours 40 minutes; records stay in selected period',()=>{
  const start=local(2025,1,1),end=local(2026,1,1)
  const history=Array.from({length:100},(_,i)=>match(i+1,start+i*1000,{hero:i<60?{id:'axe',name:'Axe'}:{id:'pudge',name:'Pudge'},kills:i}))
  history.push(match(400,end,{kills:9999}))
  const stats=recapSummary(recapMatches(history,'all',start,end))
  assert.equal(stats.time.seconds,240000)
  assert.equal(stats.heroes[0].hero.id,'axe')
  assert.equal(stats.records.find(x=>x.label==='Убийства').value,99)
  assert.equal(stats.streak.length,100)
  assert.deepEqual(stats.favoriteMode,['ranked',100])
})

