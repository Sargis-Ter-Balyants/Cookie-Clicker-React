import { useEffect, useState, useSyncExternalStore } from 'react'
import { formatAmount } from './economy'
import type { Quantity, Side } from './economy'
import { achievements, advance, bake, learn, newGame, ownership, production, trade } from './engine'
import type { Game, Preferences } from './engine'
import { decodeSave, encodeSave, loadGame, SAVE_KEY, writeSlot } from './persistence'
import type { StorageAccess } from './persistence'
import { buildingById, upgradeById } from './registry'
import type { BuildingId } from './registry'

const AUTOSAVE_MS = 12_000
const TICK_MS = 250
const SAVE_LOCK = SAVE_KEY + ':write'
const revision = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), (part) => part.toString(16)).join('-')
const browserStorage: StorageAccess = {
  getItem: (key) => window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value),
  removeItem: (key) => window.localStorage.removeItem(key),
}

interface Notice {
  id: number
  label: string
  kind: 'status' | 'achievement' | 'error'
}

interface Snapshot {
  game: Game
  conflict: boolean
  saving: boolean
  notice: Notice | null
}

class Session {
  private readonly listeners = new Set<() => void>()
  private game: Game
  private snapshot: Snapshot
  private raw: string | null
  private blocked: boolean
  private recoverable: boolean
  private dirty: boolean
  private conflict = false
  private saving = false
  private writing = false
  private pendingWrite?: Promise<boolean>
  private clock = Date.now()
  private hidden = document.hidden
  private notice: Notice | null = null
  private noticeId = 0
  private frame = 0
  private saveSoon: number | undefined

  constructor() {
    const loaded = loadGame(browserStorage, this.clock)
    this.game = loaded.game
    this.raw = loaded.raw
    this.blocked = loaded.blocked
    this.recoverable = loaded.recoverable ?? false
    this.dirty = loaded.migrated || !loaded.offline.isZero()
    if (loaded.notice) this.notice = { id: ++this.noticeId, label: loaded.notice, kind: loaded.blocked ? 'error' : 'status' }
    if (!loaded.offline.isZero()) this.notice = {
      id: ++this.noticeId, label: 'While you were away, the bakery made ' + formatAmount(loaded.offline) + ' cookies.',
      kind: 'status',
    }
    this.snapshot = { game: this.game, conflict: false, saving: false, notice: this.notice }
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  getSnapshot = () => this.snapshot

  private draw = () => {
    if (this.frame) return
    this.frame = requestAnimationFrame(() => {
      this.frame = 0
      this.snapshot = { game: this.game, conflict: this.conflict, saving: this.saving, notice: this.notice }
      this.listeners.forEach((listener) => listener())
    })
  }

  notify = (label: string, kind: Notice['kind'] = 'status') => {
    this.notice = { id: ++this.noticeId, label, kind }
    this.draw()
  }

  private update(next: Game, dirty: boolean) {
    if (next === this.game) return false
    const earned = next.achievements.slice(this.game.achievements.length)
    this.game = next
    this.dirty ||= dirty || earned.length > 0
    if (earned.length) {
      const names = earned.map((id) => achievements.find((item) => item.id === id)?.name).join(', ')
      this.notify('Achievement earned · ' + names, 'achievement')
    }
    this.draw()
    return true
  }

  private tick = () => {
    const now = Date.now()
    const elapsed = Math.max(0, now - this.clock)
    this.clock = now
    if (!this.hidden && !this.conflict && !this.saving) {
      const away = elapsed >= 30_000
      this.update(advance(this.game, elapsed, away), production(this.game).total.gt(0))
    }
  }

  private visibility = () => {
    if (document.hidden === this.hidden) return
    if (document.hidden) {
      this.tick()
      this.hidden = true
      void this.persist()
      return
    }
    this.hidden = false
    const now = Date.now()
    if (!this.conflict && !this.saving) {
      const previous = this.game.stats.offline
      this.update(advance(this.game, now - this.clock, true), true)
      const earned = this.game.stats.offline.minus(previous)
      if (earned.gt(0)) this.notify('While you were away, the bakery made ' + formatAmount(earned) + ' cookies.')
    }
    this.clock = now
  }

  private changedElsewhere = () => {
    this.conflict = true
    this.notify('This bakery changed in another tab. Load the latest save to resume.', 'error')
  }

  private storageChanged = (event: StorageEvent) => {
    if (event.key !== SAVE_KEY && event.key !== null) return
    try {
      if (browserStorage.getItem(SAVE_KEY) !== this.raw) this.changedElsewhere()
    } catch {
      this.notify('Browser storage is unavailable. Export a copy to keep your progress.', 'error')
    }
  }

  private flush = () => { void this.persist() }

  private keyboardSave = (event: KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault()
      void this.persist(true)
    }
  }

  start = () => {
    this.clock = Date.now()
    this.hidden = document.hidden
    const timer = window.setInterval(() => { if (!this.hidden) this.tick() }, TICK_MS)
    const autosave = window.setInterval(() => { if (!this.hidden) this.flush() }, AUTOSAVE_MS)
    document.addEventListener('visibilitychange', this.visibility)
    window.addEventListener('storage', this.storageChanged)
    window.addEventListener('pagehide', this.flush)
    window.addEventListener('keydown', this.keyboardSave)
    if (this.dirty) this.queueSave()
    return () => {
      clearInterval(timer)
      clearInterval(autosave)
      clearTimeout(this.saveSoon)
      this.saveSoon = undefined
      cancelAnimationFrame(this.frame)
      this.frame = 0
      document.removeEventListener('visibilitychange', this.visibility)
      window.removeEventListener('storage', this.storageChanged)
      window.removeEventListener('pagehide', this.flush)
      window.removeEventListener('keydown', this.keyboardSave)
    }
  }

  private queueSave() {
    if (this.saveSoon !== undefined) return
    this.saveSoon = window.setTimeout(() => {
      this.saveSoon = undefined
      this.flush()
    }, 750)
  }

  private canPlay() { return !this.conflict && !this.saving }

  bake = () => {
    if (!this.canPlay()) return null
    this.tick()
    const gain = production(this.game).perClick
    this.update(bake(this.game), true)
    this.queueSave()
    return gain
  }

  trade = (id: BuildingId, side: Side, quantity: Quantity) => {
    if (!this.canPlay()) return false
    this.tick()
    const previous = this.game
    const next = trade(previous, id, side, quantity)
    if (!this.update(next, true)) return false
    const name = buildingById.get(id)?.name
    const count = Math.abs(ownership(next, id) - ownership(previous, id))
    if (name && previous.achievements === next.achievements) {
      this.notify((side === 'buy' ? 'Purchased ' : 'Sold ') + name + ' ×' + count)
    }
    this.queueSave()
    return true
  }

  learn = (id: string) => {
    if (!this.canPlay()) return false
    this.tick()
    const previous = this.game
    const next = learn(previous, id)
    if (!this.update(next, true)) return false
    const name = upgradeById.get(id)?.name
    if (name && previous.achievements === next.achievements) this.notify('Recipe learned · ' + name)
    this.queueSave()
    return true
  }

  settings = (settings: Partial<Preferences>) => {
    if (!this.canPlay()) return
    this.update({ ...this.game, settings: { ...this.game.settings, ...settings } }, true)
    this.queueSave()
  }

  persist = async (manual = false) => {
    if (this.conflict || this.writing || (!manual && (this.blocked || !this.dirty))) return
    if (this.blocked && !this.recoverable) {
      this.notify('The previous save is unreadable or storage is unavailable. Export, import, or reset in Settings.', 'error')
      return
    }
    if (!this.hidden) this.tick()
    await this.write(undefined, false, manual)
  }

  saveBeforeLeaving = async () => {
    if (!this.hidden) this.tick()
    if (this.pendingWrite && !(await this.pendingWrite.catch(() => false))) return !this.dirty
    if (!this.dirty) return true
    if (this.conflict || this.blocked) return false
    return this.write(undefined, false, false)
  }

  exportSave = () => {
    if (!this.hidden) this.tick()
    return encodeSave(this.game, this.hidden ? this.clock : Date.now(), revision())
  }

  importSave = async (raw: string) => {
    try {
      const save = decodeSave(raw)
      return await this.write(advance(save.game, Date.now() - save.savedAt, true), false, true)
    } catch (error) {
      this.notify(error instanceof Error ? error.message : 'Unable to read this save.', 'error')
      return false
    }
  }

  reset = () => this.write(newGame(), true, true)

  reload = () => {
    if (this.writing) return
    const now = Date.now()
    const loaded = loadGame(browserStorage, now)
    this.game = loaded.game
    this.raw = loaded.raw
    this.blocked = loaded.blocked
    this.recoverable = loaded.recoverable ?? false
    this.dirty = loaded.migrated || !loaded.offline.isZero()
    this.conflict = false
    this.clock = now
    this.notify(loaded.notice || 'Loaded the latest bakery save.', loaded.blocked ? 'error' : 'status')
  }

  private async write(replacement: Game | undefined, reset: boolean, manual: boolean) {
    if (this.writing || this.conflict) return false
    this.writing = true
    this.saving = replacement !== undefined
    if (this.saving) this.draw()
    const commit = () => {
      const now = Date.now()
      const time = this.hidden && !replacement ? this.clock : now
      const game = replacement ?? this.game
      const raw = encodeSave(game, time, revision(), reset)
      if (!writeSlot(browserStorage, this.raw, raw, reset)) {
        this.changedElsewhere()
        return false
      }
      this.game = game
      this.raw = raw
      this.blocked = false
      this.recoverable = false
      this.dirty = false
      if (replacement) this.clock = now
      if (manual) this.notify(reset ? 'The bakery is ready for a fresh start.' : replacement ? 'Bakery save imported.' : 'Bakery saved on this device.')
      return true
    }
    try {
      this.pendingWrite = navigator.locks
        ? navigator.locks.request(SAVE_LOCK, commit)
        : Promise.resolve(commit())
      return await this.pendingWrite
    } catch {
      this.notify('Could not write to browser storage. Export a copy to keep your progress.', 'error')
      return false
    } finally {
      this.pendingWrite = undefined
      this.writing = false
      if (this.saving) {
        this.saving = false
        this.draw()
      }
    }
  }
}

export function useSession() {
  const [session] = useState(() => new Session())
  useEffect(session.start, [session])
  return [useSyncExternalStore(session.subscribe, session.getSnapshot), session] as const
}
