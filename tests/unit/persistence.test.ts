import { describe, expect, test } from 'vitest'
import { Decimal } from '../../src/game/economy'
import { bake, newGame, production } from '../../src/game/engine'
import { BACKUP_KEY, decodeSave, encodeSave, LEGACY_KEYS, loadGame, MAX_SAVE_LENGTH, migrateLegacy, SAVE_KEY, writeSlot } from '../../src/game/persistence'

function memory() {
  const map = new Map<string, string>()
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => { map.set(key, value) },
    removeItem: (key: string) => { map.delete(key) },
  }
}

describe('save format', () => {
  test('round trips arbitrary precision balance, statistics, settings and inventory', () => {
    const game = newGame()
    game.balance = new Decimal('1e90').plus('0.012345678901234567890123456789')
    game.stats.baked = game.balance.plus(8)
    game.buildings = { 'prep-bench': 14 }
    game.upgrades = ['prep-bench-1']
    game.settings = { sound: false, volume: 31, motion: 'reduced', graphics: 'low' }
    const decoded = decodeSave(encodeSave(game, 123, 'round-trip'))
    expect(decoded.game.balance.eq(game.balance)).toBe(true)
    expect(decoded.game.stats.baked.eq(game.stats.baked)).toBe(true)
    expect(decoded.game.settings).toEqual(game.settings)
    expect(production(decoded.game).perClick.toString()).toBe('2')
    expect(decoded.game.buildings).toEqual(game.buildings)
    expect(decoded.savedAt).toBe(123)
  })

  test('rejects unsupported versions, oversized data, bad totals and unknown identifiers', () => {
    const raw = encodeSave(newGame(), 123, 'bad')
    expect(() => decodeSave(raw.replace('"version":1', '"version":99'))).toThrow(/unsupported/)
    expect(() => decodeSave('x'.repeat(MAX_SAVE_LENGTH + 1))).toThrow(/large/)
    expect(() => decodeSave(raw.replace('"balance":"0"', '"balance":"-10"'))).toThrow(/invalid/)
    expect(() => decodeSave(raw.replace('"buildings":{}', '"buildings":{"unicorn":1}'))).toThrow(/unknown/)
    expect(() => decodeSave(raw.replace('"upgrades":[]', '"upgrades":["prep-bench-1","prep-bench-1"]'))).toThrow(/identifier/)
    expect(() => decodeSave(raw.replace('"clicks":"0"', '"clicks":"0.25"'))).toThrow(/count/)
  })

  test('migrates stable building and upgrade identities while recomputing production', () => {
    const storage = memory()
    storage.setItem('cookies_count', '900719925474099312345.125')
    storage.setItem('cookies_per_second', '99999999999')
    storage.setItem('upgrades', JSON.stringify([{ boughtCount: 7, value: 800 }, { boughtCount: 2 }]))
    storage.setItem('multipliers', JSON.stringify(Array.from({ length: 16 }, (_, index) => ({ bought: index === 0 || index === 15 }))))
    const migrated = migrateLegacy(storage)
    expect(migrated?.damaged).toBe(false)
    expect(migrated?.game.upgrades).toEqual(['prep-bench-1', 'hearth-oven-1'])
    expect(migrated?.game.balance.toFixed()).toBe('900719925474099312345.125')
    expect(migrated && production(migrated.game).total.toString()).toBe('5.4')
    storage.setItem('multipliers', '{bad')
    expect(migrateLegacy(storage)?.damaged).toBe(true)
    expect(migrateLegacy(storage)?.game.buildings['prep-bench']).toBe(7)
  })

  test('corruption recovers a valid previous revision, with explicit confirmation required', () => {
    const storage = memory()
    const raw = encodeSave(bake(newGame()), 100, 'backup')
    storage.setItem(SAVE_KEY, 'broken')
    storage.setItem(BACKUP_KEY, raw)
    const load = loadGame(storage, 100)
    expect(load.blocked && load.recoverable).toBe(true)
    expect(load.game.balance.toString()).toBe('1')
    expect(load.raw).toBe('broken')
    storage.setItem(BACKUP_KEY, 'also broken')
    expect(loadGame(storage, 100).game.balance.isZero()).toBe(true)
    expect(loadGame(storage, 100).recoverable).toBeUndefined()
  })

  test('loads away earnings once against the last persisted revision', () => {
    const storage = memory()
    const game = newGame()
    game.buildings = { 'hearth-oven': 1 }
    const first = encodeSave(game, 1000, 'first')
    storage.setItem(SAVE_KEY, first)
    const loaded = loadGame(storage, 11_000)
    expect(loaded.offline.toString()).toBe('10')
    expect(writeSlot(storage, first, encodeSave(loaded.game, 11_000, 'next'))).toBe(true)
    expect(loadGame(storage, 11_000).offline.isZero()).toBe(true)
  })

  test('a reset clears backup and legacy state and rejects stale writes or externally deleted bases', () => {
    const storage = memory()
    const raw = encodeSave(bake(newGame()), 100, 'old')
    storage.setItem(SAVE_KEY, raw)
    storage.setItem(BACKUP_KEY, raw)
    for (const key of LEGACY_KEYS) storage.setItem(key, '1')
    const reset = encodeSave(newGame(), 101, 'reset', true)
    expect(writeSlot(storage, raw, reset, true)).toBe(true)
    expect(writeSlot(storage, raw, raw)).toBe(false)
    expect(storage.getItem(BACKUP_KEY)).toBeNull()
    expect(LEGACY_KEYS.every((key) => storage.getItem(key) === null)).toBe(true)
    expect(loadGame(storage, 101).game.balance.isZero()).toBe(true)
    storage.removeItem(SAVE_KEY)
    expect(writeSlot(storage, reset, raw)).toBe(false)
  })
})
