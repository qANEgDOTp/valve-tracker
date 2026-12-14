import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fromApi } from '../src/services/opendota.ts'
import { matchupRows, personalRecords } from '../src/utils/personalStats.ts'

const lineup = {0:{hero_id:2}, 128:{hero_id:1}, 129:{hero_id:3}, 130:{hero_id:3}}
const fixture = (id, changes = {}) => fromApi({
  match_id:id, start_time:1700000000+id, player_slot:128, radiant_win:false, hero_id:1,
  kills:8, deaths:0, assists:4, duration:1800, heroes:lineup, ...changes,
})

test('Матчапы проверяют сторону и считают героя один раз на матч',()=>{
  const win = fixture(1)
  const unknown = fixture(2,{radiant_win:null,kills:null})
  const invalid = fixture(3,{player_slot:0})
  const ally = matchupRows([win,win,unknown,invalid],'allies')
  const enemy = matchupRows([win,unknown,invalid],'enemies')
  assert.equal(ally.total,3)
  assert.equal(ally.covered,2)
  assert.equal(ally.rows[0].games.length,2)
  assert.equal(ally.rows[0].wins,1)
  assert.equal(ally.rows[0].rate,100)
  assert.equal(ally.rows[0].kda,12)
  assert.equal(enemy.rows[0].hero.id,'axe')
  assert.equal(fixture(4,{heroes:null,cached_heroes:lineup}).lineup.allies.length,2)
})

test('Рекорды игнорируют пропуски и разрывают серию при неизвестном исходе',()=>{
  const matches = [fixture(6,{kills:3}),fixture(5,{hero_damage:43000}),fixture(4,{radiant_win:null}),
    fixture(3,{hero_damage:null}),fixture(2,{duration:3600}),fixture(1,{kills:11,deaths:0,assists:10})]
  const { records, streak } = personalRecords(matches)
  const get = label => records.find(row=>row.label===label)
  assert.equal(get('Урон по героям').count,1)
  assert.equal(get('Урон по героям').best.id,5)
  assert.equal(get('Лучший KDA').value,21)
  assert.equal(get('Самая длинная игра').best.id,2)
  assert.deepEqual(streak.map(match=>match.id),[3,2,1])
})
