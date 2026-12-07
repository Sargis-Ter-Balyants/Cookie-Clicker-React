import { BigNumber } from 'bignumber.js'
import type { Building, BuildingId, Upgrade } from './registry'

export const Decimal = BigNumber.clone({ DECIMAL_PLACES: 30, ROUNDING_MODE: BigNumber.ROUND_HALF_UP })
export type Amount = BigNumber
export const zero = new Decimal(0)
export const one = new Decimal(1)
export const MAX_OWNED = 2048
export const RESALE_PERCENT = 25
export const OFFLINE_CAP_MS = 8 * 60 * 60 * 1000
export const quantities = [1, 10, 100, 'max'] as const
export type Quantity = typeof quantities[number]
export type Side = 'buy' | 'sell'

const growth = new Decimal('1.15')
const priceLists = new Map<BuildingId, { exact: Amount; prefix: Amount[] }>()

/** Each unit is rounded once at its indexed price. Prefix totals keep split and bulk trades equal. */
export function costOf(building: Building, index: number, count: number): Amount {
  if (!Number.isSafeInteger(index) || !Number.isSafeInteger(count) || index < 0 || count < 0 || index + count > MAX_OWNED) {
    throw new RangeError('Building quantity out of range')
  }
  if (count === 0) return zero

  let list = priceLists.get(building.id)
  if (!list) {
    list = { exact: new Decimal(building.price), prefix: [zero] }
    priceLists.set(building.id, list)
  }
  while (list.prefix.length <= index + count) {
    list.prefix.push(list.prefix[list.prefix.length - 1].plus(list.exact.integerValue()))
    list.exact = list.exact.times(growth)
  }
  return list.prefix[index + count].minus(list.prefix[index])
}

function affordableUnits(building: Building, owned: number, balance: Amount): number {
  const remaining = MAX_OWNED - owned
  let low = 0
  let high = Math.min(1, remaining)
  while (high < remaining && costOf(building, owned, high).lte(balance)) {
    low = high
    high = Math.min(high * 2, remaining)
  }
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if (costOf(building, owned, middle).lte(balance)) low = middle
    else high = middle - 1
  }
  return low
}

export function tradeQuote(building: Building, owned: number, balance: Amount, side: Side, quantity: Quantity) {
  const space = side === 'buy' ? MAX_OWNED - owned : owned
  const count = quantity === 'max' ? side === 'buy' ? affordableUnits(building, owned, balance) : owned : quantity
  const valid = count > 0 && count <= space
  if (!valid) return { count, amount: zero, allowed: false }
  const amount = side === 'buy'
    ? costOf(building, owned, count)
    : costOf(building, owned - count, count).times(RESALE_PERCENT).shiftedBy(-2)
  return { count, amount, allowed: side === 'sell' || balance.gte(amount) }
}

const upgradePrices = new WeakMap<Upgrade, Amount>()

export function upgradePrice(upgrade: Upgrade) {
  const known = upgradePrices.get(upgrade)
  if (known) return known
  const cost = new Decimal(upgrade.price)
  const price = upgrade.basePrice ? cost.times(upgrade.basePrice) : cost
  upgradePrices.set(upgrade, price)
  return price
}

export function formatAmount(amount: Amount, places = 2): string {
  if (amount.isZero()) return '0'
  if (amount.lt('0.01')) return amount.toExponential(2)
  const units = ['', 'k', 'm', 'b', 't', 'qa', 'qi']
  const exponent = amount.e ?? 0
  const group = Math.max(0, Math.floor(exponent / 3))
  if (group >= units.length) return amount.toExponential(places)
  const scaled = amount.shiftedBy(-3 * group)
  if (scaled.decimalPlaces(places).gte(1000)) {
    return group + 1 < units.length ? '1' + units[group + 1] : amount.toExponential(places)
  }
  return scaled.decimalPlaces(places).toFormat() + units[group]
}
