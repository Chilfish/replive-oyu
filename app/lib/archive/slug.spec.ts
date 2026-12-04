import { describe, expect, it } from 'vitest'
import type { Oshi, Room, User } from './schema'
import { createArchiveSlugs, roomSlug } from './slug'

const ROOM_ID = 'd155d9fe-6de3-4fcc-b2af-17eee11e65e4'

const owner240y: User = { id: 'u1', username: '240y_k', oshiId: 'o1' }

const room = (patch: Partial<Room> & Pick<Room, 'id'>): Room => ({
  ownerUserId: 'u1',
  messageCount: 0,
  ...patch,
})

const core = {
  users: [owner240y, { id: 'u2', username: 'kanon_takao', oshiId: 'o2' }],
  oshis: [{ id: 'o1' } as Oshi, { id: 'o2' } as Oshi],
  rooms: [room({ id: ROOM_ID, owner: owner240y })],
}

describe('roomSlug', () => {
  it('roomSlug_ownerUsername_returnsUsername', () => {
    expect(roomSlug(room({ id: ROOM_ID, owner: owner240y }))).toBe('240y_k')
  })

  it('roomSlug_missingOwner_fallsBackToId', () => {
    expect(roomSlug(room({ id: ROOM_ID }))).toBe(ROOM_ID)
  })

  it('roomSlug_unsafeUsername_fallsBackToId', () => {
    expect(roomSlug(room({ id: ROOM_ID, owner: { id: 'u1', username: 'a b/c' } }))).toBe(ROOM_ID)
  })
})

describe('createArchiveSlugs', () => {
  it('findRoom_username_returnsRoom', () => {
    expect(createArchiveSlugs(core).findRoom('240y_k')?.id).toBe(ROOM_ID)
  })

  it('findRoom_legacyUuid_stillResolves', () => {
    expect(createArchiveSlugs(core).findRoom(ROOM_ID)?.id).toBe(ROOM_ID)
  })

  it('findRoom_unknownSegment_returnsNull', () => {
    expect(createArchiveSlugs(core).findRoom('nobody')).toBeNull()
  })

  it('findOshi_username_returnsOshi', () => {
    expect(createArchiveSlugs(core).findOshi('240y_k')?.id).toBe('o1')
  })

  it('findOshi_legacyUuid_stillResolves', () => {
    expect(createArchiveSlugs(core).findOshi('o2')?.id).toBe('o2')
  })

  it('oshi_username_mapsToSlug', () => {
    expect(createArchiveSlugs(core).oshi({ id: 'o1' })).toBe('240y_k')
  })

  it('oshi_usernameMissing_fallsBackToId', () => {
    expect(createArchiveSlugs(core).oshi({ id: 'o3' })).toBe('o3')
  })

  it('ownerOshi_room_returnsOwnerOshiSlug', () => {
    expect(createArchiveSlugs(core).ownerOshi(core.rooms[0])).toBe('240y_k')
  })

  it('ownerOshi_noOwnerOshi_returnsNull', () => {
    expect(createArchiveSlugs(core).ownerOshi(room({ id: 'x', owner: { id: 'u3' } }))).toBeNull()
  })
})
