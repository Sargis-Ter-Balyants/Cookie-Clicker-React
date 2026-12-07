import { Decimal, OFFLINE_CAP_MS, one, tradeQuote, upgradePrice, zero } from './economy'
import type { Amount, Quantity, Side } from './economy'
import { buildingById, buildings, upgradeById } from './registry'
import type { Building, BuildingId, Upgrade } from './registry'

export interface Preferences {
  sound: boolean
  volume: number
  motion: 'system' | 'reduced'
  graphics: 'full' | 'low' | 'off'
}

export interface Game {
  balance: Amount
  buildings: Partial<Record<BuildingId, number>>
  upgrades: readonly string[]
  achievements: readonly string[]
  settings: Preferences
  stats: {
    baked: Amount
    handmade: Amount
    passive: Amount
    offline: Amount
    spent: Amount
    clicks: Amount
    purchased: Amount
    sold: Amount
    activeMs: number
  }
}

export const defaultSettings: Preferences = { sound: true, volume: 45, motion: 'system', graphics: 'full' }

export function newGame(): Game {
  return {
    balance: zero, buildings: {}, upgrades: [], achievements: [], settings: { ...defaultSettings },
    stats: { baked: zero, handmade: zero, passive: zero, offline: zero, spent: zero, clicks: zero, purchased: zero, sold: zero, activeMs: 0 },
  }
}

export function ownership(game: Pick<Game, 'buildings'>, id: BuildingId) {
  return game.buildings[id] ?? 0
}

interface Production {
  total: Amount
  perClick: Amount
  perUnit: ReadonlyMap<BuildingId, Amount>
  workshops: number
}

const productionCache = new WeakMap<Game['buildings'], { upgrades: Game['upgrades']; rates: Production }>()

export function production(game: Game): Production {
  const cached = productionCache.get(game.buildings)
  if (cached?.upgrades === game.upgrades) return cached.rates

  const multipliers = new Map<BuildingId, Amount>()
  let synergy = zero
  let amplifier = one
  for (const id of game.upgrades) {
    const upgrade = upgradeById.get(id)
    if (!upgrade) continue
    if (upgrade.effect === 'synergy') synergy = new Decimal(upgrade.factor)
    if (upgrade.effect === 'amplify') amplifier = amplifier.times(upgrade.factor)
    if (upgrade.effect === 'double') {
      multipliers.set(upgrade.building, (multipliers.get(upgrade.building) ?? one).times(upgrade.factor))
    }
  }

  const workshops = buildings.reduce((total, building) => total + ownership(game, building.id), 0)
  const helperBonus = synergy.times(amplifier).times(workshops - ownership(game, 'prep-bench'))
  const perClick = (multipliers.get('prep-bench') ?? one).plus(helperBonus)
  const perUnit = new Map<BuildingId, Amount>()
  let total = zero
  for (const building of buildings) {
    const base = new Decimal(building.rate).times(multipliers.get(building.id) ?? one)
    const rate = building.id === 'prep-bench' ? base.plus(helperBonus) : base
    perUnit.set(building.id, rate)
    if (ownership(game, building.id)) total = total.plus(rate.times(ownership(game, building.id)))
  }
  const rates = { total, perClick, perUnit, workshops }
  productionCache.set(game.buildings, { upgrades: game.upgrades, rates })
  return rates
}

export const achievements = [
  { id: 'first-batch', name: 'First Batch', description: 'Bake your first cookie by hand.', check: (game: Game) => game.stats.clicks.gte(1) },
  { id: 'helping-hand', name: 'A Helping Hand', description: 'Own your first workshop.', check: (game: Game) => production(game).workshops >= 1 },
  { id: 'cookie-tin', name: 'The Cookie Tin', description: 'Bake 100 cookies in total.', check: (game: Game) => game.stats.baked.gte(100) },
  { id: 'recipe-tested', name: 'Recipe Tested', description: 'Learn your first recipe upgrade.', check: (game: Game) => game.upgrades.length >= 1 },
  { id: 'full-counter', name: 'A Full Counter', description: 'Own 10 workshops at once.', check: (game: Game) => production(game).workshops >= 10 },
  { id: 'rush-hour', name: 'Rush Hour', description: 'Reach 100 cookies per second.', check: (game: Game) => production(game).total.gte(100) },
  { id: 'overnight', name: 'Before Sunrise', description: 'Earn 1,000 cookies while away.', check: (game: Game) => game.stats.offline.gte(1000) },
  { id: 'local-legend', name: 'Local Legend', description: 'Bake one million cookies in total.', check: (game: Game) => game.stats.baked.gte('1e6') },
  { id: 'all-hours', name: 'Around the Clock', description: 'Own one of every workshop.', check: (game: Game) => buildings.every(({ id }) => ownership(game, id) > 0) },
  { id: 'sweet-empire', name: 'Sweet Empire', description: 'Bake one quadrillion cookies in total.', check: (game: Game) => game.stats.baked.gte('1e15') },
] as const

export function recordAchievements(game: Game): Game {
  if (game.achievements.length === achievements.length) return game
  const earned = achievements.filter(({ id, check }) => !game.achievements.includes(id) && check(game))
  return earned.length ? { ...game, achievements: [...game.achievements, ...earned.map(({ id }) => id)] } : game
}

export function unlockAt(building: Building): Amount {
  if (building.id === 'prep-bench' || building.id === 'hearth-oven') return zero
  return new Decimal(building.price).times('0.35').integerValue(Decimal.ROUND_CEIL)
}

export function isBuildingUnlocked(game: Game, building: Building): boolean {
  return ownership(game, building.id) > 0 || game.stats.baked.gte(unlockAt(building))
}

export function isUpgradeUnlocked(game: Pick<Game, 'buildings' | 'upgrades'>, upgrade: Upgrade): boolean {
  return ownership(game, upgrade.building) >= upgrade.owned &&
    (upgrade.effect !== 'amplify' || game.upgrades.includes('prep-bench-4'))
}

export function bake(game: Game): Game {
  const amount = production(game).perClick
  return recordAchievements({
    ...game, balance: game.balance.plus(amount),
    stats: {
      ...game.stats, baked: game.stats.baked.plus(amount), handmade: game.stats.handmade.plus(amount),
      clicks: game.stats.clicks.plus(one),
    },
  })
}

export function advance(game: Game, elapsedMs: number, away = false): Game {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 1) return game
  const elapsed = Math.min(Math.floor(elapsedMs), away ? OFFLINE_CAP_MS : Number.MAX_SAFE_INTEGER)
  const earned = production(game).total.times(elapsed).shiftedBy(-3)
  if (away && earned.isZero()) return game
  return recordAchievements({
    ...game, balance: game.balance.plus(earned),
    stats: {
      ...game.stats, baked: game.stats.baked.plus(earned), passive: game.stats.passive.plus(earned),
      offline: away ? game.stats.offline.plus(earned) : game.stats.offline,
      activeMs: away ? game.stats.activeMs : Math.min(Number.MAX_SAFE_INTEGER, game.stats.activeMs + elapsed),
    },
  })
}

export function trade(game: Game, id: BuildingId, side: Side, quantity: Quantity): Game {
  const building = buildingById.get(id)
  if (!building || !isBuildingUnlocked(game, building)) return game
  if (side !== 'buy' && side !== 'sell') return game
  if (quantity !== 'max' && quantity !== 1 && quantity !== 10 && quantity !== 100) return game
  const owned = ownership(game, id)
  const quote = tradeQuote(building, owned, game.balance, side, quantity)
  if (!quote.allowed) return game
  const buying = side === 'buy'
  return recordAchievements({
    ...game,
    balance: buying ? game.balance.minus(quote.amount) : game.balance.plus(quote.amount),
    buildings: { ...game.buildings, [id]: owned + (buying ? quote.count : -quote.count) },
    stats: buying
      ? { ...game.stats, spent: game.stats.spent.plus(quote.amount), purchased: game.stats.purchased.plus(quote.count) }
      : { ...game.stats, sold: game.stats.sold.plus(quote.count) },
  })
}

export function learn(game: Game, id: string): Game {
  const upgrade = upgradeById.get(id)
  if (!upgrade || game.upgrades.includes(id) || !isUpgradeUnlocked(game, upgrade)) return game
  const cost = upgradePrice(upgrade)
  if (game.balance.lt(cost)) return game
  return recordAchievements({
    ...game, balance: game.balance.minus(cost), upgrades: [...game.upgrades, id],
    stats: { ...game.stats, spent: game.stats.spent.plus(cost) },
  })
}
