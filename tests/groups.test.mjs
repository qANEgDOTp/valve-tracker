import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import catalog from '../src/data/catalog.json' with { type: 'json' }
import { fromApi } from '../src/services/opendota.ts'
import { heroStats, splitHistory, streak, summarize } from '../src/utils/stats.ts'
import { percent } from '../src/utils/format.ts'

function game(id, lobby, mode, won = true, overrides = {}) {
  return fromApi({ match_id:id, hero_id:1, player_slot:0, radiant_win:won, duration:1500,
    lobby_type:lobby, game_mode:mode, ...overrides })
}

test('Одинаковый режим All Draft разделяется по типу лобби. События не обрывают рейтинговую серию', () => {
  const rows = [
    game(9,7,22), game(8,12,19,false), game(7,0,22,false), game(6,7,22),
    game(5,0,1), game(4,6,2), game(3,5,3), game(2,7,23), game(1,undefined,22),
  ]
  const {ranked, allpick, other} = splitHistory(rows)
  assert.deepEqual(ranked.map(m=>m.id), [9,6,4,3])
  assert.deepEqual(allpick.map(m=>m.id), [7,5])
  assert.deepEqual(other.map(m=>m.id), [8,2,1])
  assert.equal(streak(ranked).count,4)
  assert.equal(summarize(ranked).rate,100)
  assert.equal(game(1,12,22).mode,'19')
  assert.equal(game(1,7,19).group,'other')
})

test('Сводка OpenDota отдельно от непересекающихся категорий и исключает три победы в турбо', () => {
  const data = [
    ...Array.from({length:122},(_,i)=>game(i,7,22,i<64)),
    ...Array.from({length:34},(_,i)=>game(122+i,0,22,i<11)),
    game(156,0,4), game(157,0,23), game(158,0,23), game(159,0,23),
  ]
  const groups = splitHistory(data)
  assert.equal(heroStats(data)[0].count,160)
  assert.equal(groups.ranked.length,122)
  assert.equal(groups.allpick.length,34)
  assert.equal(groups.other.length,4)
  const summary = heroStats(groups.opendota)[0]
  assert.equal(summary.count,157)
  assert.equal(summary.victories,76)
  assert.equal(percent(summary.rate),'48,4%')
})

test('Фильтр OpenDota учитывает продолжительность, типы лобби и режимов, а также известный исход',()=>{
  const rows = [game(1,0,22,false,{duration:360}),game(2,0,22,false,{duration:361}),
    game(3,7,22,null),game(4,12,22),game(5,0,23),game(6,0,18),game(7,0,4),game(8,0,19)]
  assert.deepEqual(splitHistory(rows).opendota.map(m=>m.id),[2,7])
})

test('Каждому герою из справочника соответствует локальный PNG',()=>{
  const heroes=Object.values(catalog.heroes)
  assert.ok(heroes.length>=128)
  for(const [key] of heroes) {
    const content=readFileSync(new URL('../public/heroes/'+key+'.png',import.meta.url))
    assert.equal(content.subarray(0,8).toString('hex'),'89504e470d0a1a0a',key)
    assert.ok(content.readUInt32BE(16)>=100 && content.readUInt32BE(20)>=60,key)
  }
})
