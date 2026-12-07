import { describe, expect, test } from 'vitest'
import { costOf, Decimal, formatAmount, MAX_OWNED, OFFLINE_CAP_MS, tradeQuote, upgradePrice } from '../../src/game/economy'
import { advance, bake, isBuildingUnlocked, isUpgradeUnlocked, learn, newGame, production, trade } from '../../src/game/engine'
import { buildings, upgradeById, upgrades } from '../../src/game/registry'

const prep = buildings[0]
const oven = buildings[1]
const steadyHands = upgrades[0]

function funded(balance = '1e300') {
  const game = newGame()
  game.balance = new Decimal(balance)
  game.stats.baked = game.balance
  return game
}

describe('economy', () => {
  test('prices rounded per unit compound at 15% and split trades sum exactly', () => {
    expect(Array.from({ length: 12 }, (_, index) => costOf(prep, index, 1).toString()))
      .toEqual(['15', '17', '20', '23', '26', '30', '35', '40', '46', '53', '61', '70'])
    expect(costOf(prep, 0, 10).toString()).toBe('305')
    expect(costOf(prep, 300, 100).eq(costOf(prep, 300, 10).plus(costOf(prep, 310, 90)))).toBe(true)
  })

  test('max quantity buys exactly what the balance permits', () => {
    const balance = costOf(oven, 300, 100)
    expect(tradeQuote(oven, 300, balance, 'buy', 'max').count).toBe(100)
    expect(tradeQuote(oven, 300, balance.minus('0.001'), 'buy', 'max').count).toBe(99)
    expect(tradeQuote(prep, 0, new Decimal('14.999'), 'buy', 'max').count).toBe(0)
    expect(tradeQuote(prep, MAX_OWNED, balance, 'buy', 'max').allowed).toBe(false)
    expect(tradeQuote(prep, 0, new Decimal('1e300'), 'buy', 'max').count).toBe(MAX_OWNED)
  })

  test('buy 100 and max sell debit and refund against the same price range', () => {
    const game = funded('1e30')
    const bought = trade(game, prep.id, 'buy', 100)
    const sold = trade(bought, prep.id, 'sell', 'max')
    expect(bought.balance.eq(game.balance.minus(costOf(prep, 0, 100)))).toBe(true)
    expect(sold.balance.eq(bought.balance.plus(costOf(prep, 0, 100).times('0.25')))).toBe(true)
    expect(sold.buildings[prep.id]).toBe(0)
    expect(sold.stats.sold.toString()).toBe('100')
    expect(production(sold).total.isZero()).toBe(true)
  })

  test('sell uses the most recently priced units and leaves all invalid operations untouched', () => {
    const game = trade(trade(funded(), prep.id, 'buy', 10), prep.id, 'buy', 1)
    const partial = trade(game, prep.id, 'sell', 1)
    expect(partial.balance.minus(game.balance).toString()).toBe('15.25')
    expect(trade(partial, prep.id, 'sell', 100)).toBe(partial)
    expect(trade(game, prep.id, 'sell', -1 as 1)).toBe(game)
    const empty = newGame()
    expect(trade(empty, prep.id, 'buy', 1)).toBe(empty)
    expect(trade(empty, prep.id, 'sell', 'max')).toBe(empty)
  })

  test('retains small exact transactions even at a balance of 10^300', () => {
    const game = funded()
    const bought = trade(game, prep.id, 'buy', 1)
    expect(game.balance.minus(bought.balance).toString()).toBe('15')
    expect(bake(bought).balance.minus(bought.balance).toString()).toBe('1')
    expect(formatAmount(bought.balance)).toMatch(/e\+300$/)
  })
})

describe('progression', () => {
  test('workshop visibility depends on lifetime bakes, not deposits from sales', () => {
    const game = funded('10000')
    const mill = buildings[2]
    game.stats.baked = new Decimal(384)
    expect(isBuildingUnlocked(game, mill)).toBe(false)
    expect(trade(game, mill.id, 'buy', 1)).toBe(game)
    game.stats.baked = new Decimal(385)
    expect(isBuildingUnlocked(game, mill)).toBe(true)
    expect(trade(game, mill.id, 'buy', 1).buildings[mill.id]).toBe(1)
  })

  test('only prep upgrades affect hand bakes and repeat purchases are ignored', () => {
    const game = funded()
    expect(learn(game, steadyHands.id)).toBe(game)
    const prepBought = trade(game, prep.id, 'buy', 1)
    const upgraded = learn(prepBought, steadyHands.id)
    expect(upgraded.balance.eq(prepBought.balance.minus(upgradePrice(steadyHands)))).toBe(true)
    expect(production(upgraded).perClick.toString()).toBe('2')
    expect(production(upgraded).total.toString()).toBe('0.2')
    expect(learn(upgraded, steadyHands.id)).toBe(upgraded)
    const withOven = learn(trade(upgraded, oven.id, 'buy', 1), 'hearth-oven-1')
    expect(production(withOven).perClick.toString()).toBe('2')
    expect(production(withOven).total.toString()).toBe('2.2')
  })

  test('synergy and its amplifier are derived from live non-prep ownership', () => {
    const game = funded()
    game.buildings = { [prep.id]: 100, [oven.id]: 1 }
    const amplifier = upgradeById.get('prep-bench-5')!
    expect(isUpgradeUnlocked(game, amplifier)).toBe(false)
    const synergized = learn(game, 'prep-bench-4')
    expect(production(synergized).total.toString()).toBe('21')
    const amplified = learn(synergized, amplifier.id)
    expect(production(amplified).perClick.toString()).toBe('1.5')
    expect(production(amplified).total.toString()).toBe('61')
    const sold = trade(amplified, oven.id, 'sell', 1)
    expect(production(sold).perClick.toString()).toBe('1')
    expect(production(sold).total.toString()).toBe('10')
  })

  test('achievements are permanent and a sale never increases cookies baked', () => {
    const game = bake(trade(funded('1000'), prep.id, 'buy', 10))
    const sold = trade(game, prep.id, 'sell', 'max')
    expect(sold.achievements).toContain('full-counter')
    expect(sold.achievements).toContain('first-batch')
    expect(sold.stats.baked.eq(game.stats.baked)).toBe(true)
  })

  test('irregular ticks partition exactly and away progress caps at eight hours', () => {
    const game = trade(funded('15'), prep.id, 'buy', 1)
    const tick = advance(advance(game, 331), 1330)
    expect(tick.balance.eq(advance(game, 1661).balance)).toBe(true)
    expect(tick.stats.activeMs).toBe(1661)
    const away = advance(game, OFFLINE_CAP_MS * 5, true)
    expect(away.balance.toString()).toBe('2880')
    expect(away.stats.offline.toString()).toBe('2880')
    expect(away.stats.activeMs).toBe(0)
    expect(advance(game, -1800, true)).toBe(game)
  })
})
