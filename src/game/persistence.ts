import { Decimal, MAX_OWNED, zero } from './economy'
import type { Amount } from './economy'
import { advance, newGame, recordAchievements, achievements } from './engine'
import type { Game, Preferences } from './engine'
import { buildings, upgrades, upgradeById } from './registry'

export const SAVE_KEY = 'emberwhisk:save'
export const BACKUP_KEY = 'emberwhisk:backup'
export const LEGACY_KEYS = ['cookies_count', 'cookies_per_second', 'cookies_per_click', 'multiplier', 'upgrades', 'multipliers'] as const
export const SAVE_VERSION = 1
export const MAX_SAVE_LENGTH = 64 * 1024

const amountFields = ['baked', 'handmade', 'passive', 'offline', 'spent', 'clicks', 'purchased', 'sold'] as const

export interface Save {
  game: Game
  savedAt: number
  reset: boolean
}

export type StorageAccess = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

function dictionary(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected a save object.')
  return value as Record<string, unknown>
}

function amount(value: unknown): Amount {
  if (typeof value !== 'string' || value.length > 1024 || !/^\d+(?:\.\d+)?(?:e[+-]?\d{1,4})?$/i.test(value)) {
    throw new Error('A cookie total is invalid.')
  }
  const parsed = new Decimal(value)
  if (!parsed.isFinite() || parsed.lt(0) || Math.abs(parsed.e ?? 0) > 400) throw new Error('A cookie total is out of range.')
  return parsed
}

function safeInteger(value: unknown, cap = Number.MAX_SAFE_INTEGER): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value > cap) {
    throw new Error('A number is out of range.')
  }
  return value
}

function identifierList(value: unknown, known: ReadonlySet<string>): string[] {
  if (!Array.isArray(value) || value.length > known.size) throw new Error('An item list is invalid.')
  const ids = new Set<string>()
  for (const id of value) {
    if (typeof id !== 'string' || !known.has(id) || ids.has(id)) throw new Error('An item identifier is invalid.')
    ids.add(id)
  }
  return [...ids]
}

const achievementIds = new Set<string>(achievements.map(({ id }) => id))
const upgradeIds = new Set(upgradeById.keys())

function settingsFrom(value: unknown): Preferences {
  const settings = dictionary(value)
  const { sound, volume, motion, graphics } = settings
  if (typeof sound !== 'boolean' || (motion !== 'system' && motion !== 'reduced') ||
      (graphics !== 'full' && graphics !== 'low' && graphics !== 'off')) throw new Error('The settings are invalid.')
  return { sound, volume: safeInteger(volume, 100), motion, graphics }
}

export function encodeSave(game: Game, savedAt: number, revision: string, reset = false): string {
  const stats = { ...Object.fromEntries(amountFields.map((field) => [field, game.stats[field].toString()])), activeMs: game.stats.activeMs }
  return JSON.stringify({ version: SAVE_VERSION, savedAt, revision, reset, game: { ...game, balance: game.balance.toString(), stats } })
}

export function decodeSave(raw: string): Save {
  if (raw.length > MAX_SAVE_LENGTH) throw new Error('This file is too large for a bakery save.')
  const root = dictionary(JSON.parse(raw))
  if (root.version !== SAVE_VERSION) throw new Error('This bakery save uses an unsupported version.')
  if (typeof root.revision !== 'string' || root.revision.length < 1 || root.revision.length > 128 || typeof root.reset !== 'boolean') {
    throw new Error('The save header is invalid.')
  }
  const details = dictionary(root.game)
  const savedBuildings = dictionary(details.buildings)
  const owned: Game['buildings'] = {}
  for (const { id } of buildings) {
    if (Object.hasOwn(savedBuildings, id)) owned[id] = safeInteger(savedBuildings[id], MAX_OWNED)
  }
  if (Object.keys(savedBuildings).length !== Object.keys(owned).length) throw new Error('A workshop is unknown.')
  const stats = dictionary(details.stats)
  const game = newGame()
  game.balance = amount(details.balance)
  game.buildings = owned
  game.upgrades = identifierList(details.upgrades, upgradeIds)
  game.achievements = identifierList(details.achievements, achievementIds)
  game.settings = settingsFrom(details.settings)
  for (const field of amountFields) game.stats[field] = amount(stats[field])
  if (![game.stats.clicks, game.stats.purchased, game.stats.sold].every((count) => count.isInteger())) {
    throw new Error('A transaction count is invalid.')
  }
  game.stats.activeMs = safeInteger(stats.activeMs)
  return { savedAt: safeInteger(root.savedAt), game: recordAchievements(game), reset: root.reset }
}

function legacyArray(raw: string | null, cap: number): { items: unknown[]; damaged: boolean } {
  if (raw === null) return { items: [], damaged: false }
  try {
    const parsed: unknown = JSON.parse(raw)
    if (Array.isArray(parsed)) return { items: parsed.slice(0, cap), damaged: false }
  } catch { /* Recover the other legacy fields independently. */ }
  return { items: [], damaged: true }
}

export function migrateLegacy(storage: StorageAccess): { game: Game; damaged: boolean } | null {
  const [balance, , , , oldBuildings, oldUpgrades] = LEGACY_KEYS.map((key) => storage.getItem(key))
  if (balance === null && oldBuildings === null && oldUpgrades === null) return null
  const game = newGame()
  const buildingData = legacyArray(oldBuildings, buildings.length)
  const upgradeData = legacyArray(oldUpgrades, upgrades.length)
  let damaged = buildingData.damaged || upgradeData.damaged
  try { if (balance !== null) game.balance = amount(balance) } catch { damaged = true }

  // The old format saved arrays in registry order, without identifiers.
  buildingData.items.forEach((entry, index) => {
    try { game.buildings[buildings[index].id] = safeInteger(dictionary(entry).boughtCount, MAX_OWNED) }
    catch { damaged = true }
  })
  game.upgrades = upgradeData.items.flatMap((entry, index) => {
    try { if (dictionary(entry).bought === true) return [upgrades[index].id] } catch { damaged = true }
    return []
  })
  game.stats.baked = game.balance
  return { game: recordAchievements(game), damaged }
}

export interface LoadedGame {
  raw: string | null
  game: Game
  offline: Amount
  notice: string
  blocked: boolean
  recoverable?: boolean
  migrated: boolean
}

export function loadGame(storage: StorageAccess, now: number): LoadedGame {
  const empty: LoadedGame = { raw: null, game: newGame(), offline: zero, notice: '', blocked: false, migrated: false }
  try {
    const raw = storage.getItem(SAVE_KEY)
    if (raw === null) {
      const legacy = migrateLegacy(storage)
      return legacy ? {
        ...empty, game: legacy.game, migrated: true,
        notice: legacy.damaged ? 'Recovered the readable parts of your old bakery.' : 'Your previous bakery has moved in.',
      } : empty
    }
    try {
      const save = decodeSave(raw)
      const game = advance(save.game, now - save.savedAt, true)
      return { ...empty, raw, game, offline: game.stats.offline.minus(save.game.stats.offline) }
    } catch {
      const backup = storage.getItem(BACKUP_KEY)
      if (backup !== null) {
        try {
          const save = decodeSave(backup)
          return { ...empty, raw, game: save.game, blocked: true, recoverable: true, notice: 'The latest save is unreadable. A backup is open. Use Save now to keep it.' }
        } catch { /* Leave the stored copies available for recovery. */ }
      }
      return { ...empty, raw, blocked: true, notice: 'The saved bakery could not be opened. Import a backup or confirm a reset in Settings.' }
    }
  } catch {
    return { ...empty, blocked: true, notice: 'Browser storage is unavailable. Export a copy to keep your progress.' }
  }
}

/** Call under the browser's save lock when available. The raw revision also detects external deletes. */
export function writeSlot(storage: StorageAccess, expected: string | null, raw: string, reset = false): boolean {
  if (storage.getItem(SAVE_KEY) !== expected) return false
  if (reset) {
    storage.removeItem(BACKUP_KEY)
    for (const key of LEGACY_KEYS) storage.removeItem(key)
  } else if (expected !== null) {
    let valid = false
    try { valid = !decodeSave(expected).reset } catch { /* A corrupt primary is never promoted to backup. */ }
    if (valid) {
      try { storage.setItem(BACKUP_KEY, expected) } catch { /* A full backup slot should not prevent the primary write. */ }
    }
  }
  storage.setItem(SAVE_KEY, raw)
  if (!reset) {
    for (const key of LEGACY_KEYS) {
      try { storage.removeItem(key) } catch { /* The current save takes precedence over all legacy keys. */ }
    }
  }
  return true
}
