import { advance, bake, isBuildingUnlocked, isUpgradeUnlocked, learn, newGame, ownership, production, trade } from '../src/game/engine'
import type { Game } from '../src/game/engine'
import { costOf, Decimal, formatAmount, MAX_OWNED, upgradePrice, zero } from '../src/game/economy'
import type { Amount } from '../src/game/economy'
import { buildings, upgrades } from '../src/game/registry'

function invest(game: Game, remainingSeconds: number, clicksPerSecond: number): Game {
  const before = production(game)
  let score = zero
  let choice = game
  function consider(next: Game, price: Amount) {
    if (next === game) return
    const after = production(next)
    const gain = after.total.minus(before.total).plus(after.perClick.minus(before.perClick).times(clicksPerSecond))
    if (gain.times(remainingSeconds).lte(price)) return
    const candidate = gain.dividedBy(price)
    if (candidate.gt(score)) {
      score = candidate
      choice = next
    }
  }
  for (const building of buildings) {
    if (isBuildingUnlocked(game, building) && ownership(game, building.id) < MAX_OWNED) {
      const price = costOf(building, ownership(game, building.id), 1)
      if (price.lte(game.balance)) consider(trade(game, building.id, 'buy', 1), price)
    }
  }
  for (const upgrade of upgrades) {
    if (isUpgradeUnlocked(game, upgrade) && !game.upgrades.includes(upgrade.id)) {
      const price = upgradePrice(upgrade)
      if (price.lte(game.balance)) consider(learn(game, upgrade.id), price)
    }
  }
  return choice
}

function report(label: string, game: Game) {
  const workers = buildings.filter(({ id }) => ownership(game, id)).map(({ id, name }) => name + ' ×' + ownership(game, id))
  return { point: label, baked: formatAmount(game.stats.baked), perSecond: formatAmount(production(game).total), recipes: game.upgrades.length, workshops: workers.join(', ') }
}

let game = newGame()
const checkpoints = []
for (let second = 1; second <= 1200; second += 1) {
  game = advance(game, 1000)
  for (let press = 0; press < 3; press += 1) game = bake(game)
  if (second < 1150) game = invest(game, Math.min(3600, 1350 - second), 3)
  if ([60, 300, 600, 1200].includes(second)) checkpoints.push(report(second / 60 + ' min', game))
}
console.table(checkpoints)
const returns = []
let finalTierVisit = 0
for (let visit = 1; visit <= 84; visit += 1) {
  game = advance(game, 24 * 60 * 60 * 1000, true)
  for (let step = 0; step < 55; step += 1) game = invest(game, 7 * 8 * 3600, 0)
  if (!finalTierVisit && ownership(game, 'golden-colony')) finalTierVisit = visit
  if ([1, 7, 14, 28, 42, 56, 70, 84].includes(visit)) returns.push(report('Visit ' + visit, game))
}
console.table(returns)
console.log(finalTierVisit ? 'First Golden Colony purchased on visit ' + finalTierVisit + '.' : 'Golden Colony was out of reach during the simulation.')

console.table(buildings.map(({ name, price, rate }) => ({
  tier: name, basePrice: formatAmount(new Decimal(price)), perSecond: formatAmount(new Decimal(rate)),
  soloPaybackHours: new Decimal(price).dividedBy(rate).dividedBy(3600).toFixed(2),
})))
