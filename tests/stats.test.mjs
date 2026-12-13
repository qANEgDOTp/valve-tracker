import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { matches, heroes, player, ratings } from '../src/data/demo.ts'
import { streak, summarize, bySuccess, heroStats, series, rate, ratio, victories } from '../src/utils/stats.ts'

test('Демоматчи уникальны, упорядочены и используют локальные изображения', () => {
  assert.equal(new Set(matches.map(m => m.id)).size, matches.length)
  assert.ok(matches.every((m,i) => !i || m.time < matches[i-1].time))
  assert.ok(heroes.every(h => existsSync('public/heroes/' + h.id + '.png')))
  assert.ok(existsSync('public' + player.avatar))
  assert.equal(ratings.at(-1).value, player.mmr)
})

test('Сумма побед и матчей по героям совпадает с общей статистикой', () => {
  const all = summarize(matches)
  const rows = heroStats(matches)
  assert.equal(rows.reduce((total,row) => total + row.count, 0), all.count)
  assert.equal(rows.reduce((total,row) => total + row.victories, 0), all.victories)
  assert.equal(rows[0].hero.name, player.favorite)
  assert.deepEqual(streak(matches), { won: true, count: 4 })
})

test('График идёт от старых игр к новым, каждая точка учитывает только 10 предшествующих результатов с текущим', () => {
  for (const count of [10,20,50,100]) {
    const points = series(matches, count)
    assert.equal(points.length, count)
    assert.equal(points.at(-1).game, matches[0])
    assert.equal(victories(points.map(p => p.game)), victories(matches.slice(0, count)))
    for (const [i,point] of points.entries()) {
      const index = count - i - 1
      assert.equal(point.value, rate(matches.slice(index, index+10)))
    }
  }
})

test('Случайная победа не выводит героя на первое место', () => {
  const rows = [{ count: 1, victories: 1, losses: 0, rate: 100 },{ count: 20, victories: 12, losses: 8, rate: 60 },{ count: 100, victories: 61, losses: 39, rate: 61 }]
  assert.deepEqual(bySuccess(rows), [rows[2],rows[1]])
})

test('При нуле смертей KDA конечен, пустая выборка не даёт ложные 0%', () => {
  assert.equal(ratio({ kills: 5, deaths: 0, assists: 8 }), 13)
  assert.equal(ratio({ kills: 4, deaths: 4, assists: 6 }), 2.5)
  assert.ok(Number.isNaN(summarize([]).rate))
  assert.deepEqual(series([],10), [])
  assert.equal(streak([]).count, 0)
})
