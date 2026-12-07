import { useMemo, useState } from 'react'
import {
  ArrowRight, BookOpen, ChefHat, ChevronDown, CircleHelp, Cloud, Cookie, Flame, Hand,
  LockKeyhole, Milk, Moon, Network, Orbit, Package, PanelsTopLeft, School, Store, Sun, Wheat, Wind, Zap,
} from 'lucide-react'
import { formatAmount, quantities, RESALE_PERCENT, tradeQuote, upgradePrice, zero } from '../game/economy'
import type { Quantity, Side } from '../game/economy'
import { isBuildingUnlocked, isUpgradeUnlocked, ownership, production, unlockAt } from '../game/engine'
import type { Game } from '../game/engine'
import { buildings, upgradeGroups } from '../game/registry'
import type { Building, BuildingId } from '../game/registry'

const workshopIcons = {
  'prep-bench': Hand, 'hearth-oven': Flame, 'flour-mill': Wheat, 'sugar-works': Zap,
  'mixing-room': ChefHat, 'butter-dairy': Milk, 'baking-school': School, 'spice-house': Store,
  'delivery-fleet': Package, 'test-kitchen': ChefHat, 'market-hall': Store, 'midnight-shift': Moon,
  'thermal-foundry': Flame, 'solar-bakery': Sun, 'harvest-coop': Wheat, 'spiral-line': Wind,
  'recipe-network': Network, 'sky-kitchen': Cloud, 'orbit-oven': Orbit, 'golden-colony': PanelsTopLeft,
}

interface WorkshopProps {
  game: Game
  disabled: boolean
  onTrade: (id: BuildingId, side: Side, quantity: Quantity) => boolean
}

function WorkshopRow({ building, game, side, quantity, disabled, onTrade }: WorkshopProps & { building: Building; side: Side; quantity: Quantity }) {
  const owned = ownership(game, building.id)
  const unlocked = isBuildingUnlocked(game, building)
  const rate = production(game).perUnit.get(building.id) ?? zero
  const quote = tradeQuote(building, owned, game.balance, side, quantity)
  const Icon = workshopIcons[building.id]
  const actionName = (side === 'buy' ? 'Buy ' : 'Sell ') + building.name
  const quoteLabel = quote.amount.isZero() ? '—' : formatAmount(quote.amount)

  return (
    <li className={'workshop-item' + (unlocked ? '' : ' locked')}>
      <div className="workshop-row">
        <div className={'workshop-icon ' + building.tone} aria-hidden="true"><Icon size={21} strokeWidth={1.7} /></div>
        <div className="workshop-title">
          <h3>{building.name}</h3>
          <p>{unlocked ? '+' + formatAmount(rate) + ' / sec each' : 'Unlocks at ' + formatAmount(unlockAt(building)) + ' baked'}</p>
        </div>
        {unlocked ? (
          <button className="trade-button" type="button" aria-label={actionName}
            disabled={disabled || !quote.allowed}
            title={quote.amount.isZero() ? undefined : quote.count + ' units · ' + quote.amount.toFormat() + ' cookies'}
            onClick={() => onTrade(building.id, side, quantity)}>
            <span><Cookie size={14} /> {quoteLabel}</span>
            {quantity !== 1 && quote.count > 0 && <small>×{quote.count}</small>}
          </button>
        ) : (
          <div className="lock-icon" aria-label="Locked"><LockKeyhole size={17} /></div>
        )}
      </div>
      <details className="workshop-info">
        <summary aria-label={building.name + ' details'}>
          <CircleHelp size={14} aria-hidden="true" /> <span>{owned} owned</span>
        </summary>
        <div className="detail-content">
          <p>{building.description}</p>
          <p>{formatAmount(rate.times(owned))} cookies per second from your {owned} {owned === 1 ? 'unit' : 'units'}.</p>
          {unlocked && quote.amount.gt(0) && <p>{actionName}, {quote.count} {quote.count === 1 ? 'unit' : 'units'}, {quote.amount.toFormat()} cookies.</p>}
        </div>
      </details>
    </li>
  )
}

export function Workshop({ game, disabled, onTrade }: WorkshopProps) {
  const [side, setSide] = useState<Side>('buy')
  const [quantity, setQuantity] = useState<Quantity>(1)
  const [expanded, setExpanded] = useState(false)
  const visible = expanded ? buildings : buildings.filter((building, index) => index < 4 || isBuildingUnlocked(game, building))

  return (
    <section className="paper-panel workspace" id="workshop" aria-labelledby="workshop-heading">
      <div className="panel-heading">
        <div className="panel-emblem"><Store size={21} strokeWidth={1.7} /></div>
        <div><h2 id="workshop-heading" tabIndex={-1}>Workshop</h2><p>Put your bakery to work.</p></div>
      </div>
      <div className="workshop-controls" aria-label="Trade controls">
        <div className="segments" role="group" aria-label="Transaction type">
          <button type="button" aria-pressed={side === 'buy'} onClick={() => setSide('buy')}>Buy</button>
          <button type="button" aria-pressed={side === 'sell'} onClick={() => setSide('sell')}>Sell</button>
        </div>
        <div className="segments quantity" role="group" aria-label="Transaction quantity">
          {quantities.map((unit) => (
            <button type="button" key={unit} aria-pressed={quantity === unit} onClick={() => setQuantity(unit)}>{unit === 'max' ? 'Max' : '×' + unit}</button>
          ))}
        </div>
      </div>
      {side === 'sell' && <p className="trade-hint">Sell your latest units at {RESALE_PERCENT}% of their listed price.</p>}
      <ul className="workshop-list">
        {visible.map((building) => <WorkshopRow key={building.id} {...{ building, game, side, quantity, disabled, onTrade }} />)}
      </ul>
      {visible.length < buildings.length || expanded ? (
        <button className="text-button view-catalog" type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Show available workshops' : 'View all workshops'} <ChevronDown size={16} />
        </button>
      ) : null}
    </section>
  )
}

export function Recipes({ game, disabled, onLearn }: { game: Game; disabled: boolean; onLearn: (id: string) => boolean }) {
  const [expanded, setExpanded] = useState(false)
  const { buildings: owned, upgrades } = game
  const available = useMemo(() => {
    const inventory = { buildings: owned, upgrades }
    const learned = new Set(upgrades)
    const potential = upgradeGroups.flatMap((group) => {
      const pending = group.filter((upgrade) => !learned.has(upgrade.id))
      const open = pending.filter((upgrade) => isUpgradeUnlocked(inventory, upgrade))
      if (open.length) return open
      return ownership(inventory, group[0].building) > 0 || group[0].building === 'prep-bench' ? pending.slice(0, 1) : []
    })
    return potential.sort((first, second) =>
      Number(isUpgradeUnlocked(inventory, second)) - Number(isUpgradeUnlocked(inventory, first)) ||
      (upgradePrice(first).comparedTo(upgradePrice(second)) ?? 0))
  }, [owned, upgrades])
  const items = expanded ? available : available.slice(0, 3)

  return (
    <section className="paper-panel recipes" aria-labelledby="recipes-heading">
      <div className="panel-heading">
        <div className="panel-emblem recipe-emblem"><BookOpen size={22} strokeWidth={1.7} /></div>
        <div><h2 id="recipes-heading">Recipe upgrades</h2><p>Better techniques, bigger batches.</p></div>
      </div>
      <ul className="recipe-list">
        {items.map((upgrade) => {
          const unlocked = isUpgradeUnlocked(game, upgrade)
          const workshop = buildings.find(({ id }) => id === upgrade.building)
          const cost = upgradePrice(upgrade)
          return (
            <li className="recipe-row" key={upgrade.id}>
              <div>
                <h3>{upgrade.name}</h3>
                <p>{upgrade.description}</p>
                {!unlocked && <small><LockKeyhole size={12} /> Requires {upgrade.owned} × {workshop?.name}{upgrade.effect === 'amplify' ? ' and Shared Stations' : ''}</small>}
              </div>
              {unlocked && (
                <button className="trade-button" type="button" aria-label={'Learn ' + upgrade.name}
                  title={cost.toFormat() + ' cookies'} disabled={disabled || game.balance.lt(cost)} onClick={() => onLearn(upgrade.id)}>
                  <span><Cookie size={14} /> {formatAmount(cost)}</span>
                </button>
              )}
            </li>
          )
        })}
      </ul>
      {available.length > 3 && <button type="button" className="text-button view-catalog" onClick={() => setExpanded(!expanded)}>
        {expanded ? 'Show fewer recipes' : 'View available recipes'} <ArrowRight size={15} />
      </button>}
      {!items.length && <p className="trade-hint">{upgrades.length ? 'Buy more workshops to discover new recipes.' : 'Your next recipe will appear here.'}</p>}
    </section>
  )
}
