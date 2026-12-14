import { test } from 'node:test'
import assert from 'node:assert/strict'
import { partyStatus } from '../src/utils/party.ts'

test('ID 0 подтверждает пати только для согласованного состава', () => {
  const owner = { player_slot: 0, party_id: 0, party_size: 2 }
  const partner = { player_slot: 1, party_id: 0, party_size: 2 }
  const enemy = { player_slot: 128, party_id: 0, party_size: 2 }
  const other = { player_slot: 2, party_id: 1, party_size: 1 }
  assert.equal(partyStatus(owner, partner, [owner, partner, other]), 'party')
  assert.equal(partyStatus(owner, other, [owner, partner, other]), 'separate')
  assert.equal(partyStatus(owner, partner, [owner, partner, enemy]), 'unknown')
  assert.equal(partyStatus(owner, enemy, [owner, enemy]), 'unknown')
  assert.equal(partyStatus(owner, partner, [owner]), 'unknown')
  assert.equal(partyStatus(owner, partner, [owner, {...partner,party_id: null}]), 'unknown')
})
