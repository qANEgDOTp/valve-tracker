import type { Raw } from '../services/opendota'

export function side(slot: unknown) {
  if (typeof slot !== 'number' || !Number.isInteger(slot) || slot < 0 || slot > 255) return undefined
  return slot < 128 ? 0 : 1
}

function confirmedGroup(player: Raw, roster: Raw[]) {
  const team = side(player.player_slot)
  if (team === undefined) return undefined
  if (player.party_size === 1) return [player]
  const id = player.party_id
  const size = player.party_size
  if ((typeof id !== 'number' && typeof id !== 'string') || id === '' ||
      typeof size !== 'number' || !Number.isInteger(size) || size < 2 || size > 5) return undefined
  const sameId = roster.filter(p => p.party_id === id)
  return sameId.length === size && new Set(sameId.map(p => p.player_slot)).size === size &&
    sameId.every(p => side(p.player_slot) === team && p.party_size === size) ? sameId : undefined
}

export function partyStatus(owner: Raw | undefined, player: Raw, roster: Raw[]) {
  if (!owner || owner === player || side(owner.player_slot) === undefined ||
      side(owner.player_slot) !== side(player.player_slot)) return 'unknown'
  const ownerGroup = confirmedGroup(owner, roster)
  if (ownerGroup?.includes(player)) return 'party'
  return ownerGroup || confirmedGroup(player, roster) ? 'separate' : 'unknown'
}
