import { Activity, BadgeCheck, BookOpen, Cookie, Flame, Hand, LockKeyhole, Medal, Store, Timer, Wallet } from 'lucide-react'
import { formatAmount } from '../game/economy'
import { achievements, production } from '../game/engine'
import type { Game } from '../game/engine'

function duration(ms: number) {
  const minutes = Math.floor(ms / 60_000)
  if (minutes < 1) return Math.floor(ms / 1000) + 's'
  if (minutes < 60) return minutes + 'm'
  return Math.floor(minutes / 60) + 'h ' + minutes % 60 + 'm'
}

export function Journal({ game }: { game: Game }) {
  const rate = production(game)
  const { stats } = game
  const statistics = [
    { icon: Cookie, label: 'Cookies baked', value: formatAmount(stats.baked), exact: stats.baked.toFormat() },
    { icon: Activity, label: 'Cookies per second', value: formatAmount(rate.total), exact: rate.total.toFormat() },
    { icon: Hand, label: 'Baked by hand', value: formatAmount(stats.handmade), exact: stats.handmade.toFormat() },
    { icon: Flame, label: 'Baked by workshops', value: formatAmount(stats.passive), exact: stats.passive.toFormat() },
    { icon: Timer, label: 'Baked while away', value: formatAmount(stats.offline), exact: stats.offline.toFormat() },
    { icon: Wallet, label: 'Cookies spent', value: formatAmount(stats.spent), exact: stats.spent.toFormat() },
    { icon: Hand, label: 'Hand bakes', value: formatAmount(stats.clicks, 0), exact: stats.clicks.toFormat() },
    { icon: Store, label: 'Workshops owned', value: rate.workshops.toLocaleString() },
    { icon: Store, label: 'Workshops purchased', value: formatAmount(stats.purchased, 0), exact: stats.purchased.toFormat() },
    { icon: Store, label: 'Workshops sold', value: formatAmount(stats.sold, 0), exact: stats.sold.toFormat() },
    { icon: BookOpen, label: 'Recipes learned', value: game.upgrades.length.toLocaleString() },
    { icon: Timer, label: 'Time in the bakery', value: duration(stats.activeMs) },
  ]

  return (
    <div className="journal-grid">
      <section className="paper-panel journal-panel" aria-labelledby="milestone-heading">
        <div className="panel-heading">
          <div className="panel-emblem"><Medal size={22} /></div>
          <div><h2 id="milestone-heading">Achievements</h2><p>{game.achievements.length} of {achievements.length} earned</p></div>
        </div>
        <ul className="achievement-list">
          {achievements.map(({ id, name, description }) => {
            const earned = game.achievements.includes(id)
            return (
              <li key={id} className={earned ? 'earned' : ''}>
                <span className="achievement-icon">{earned ? <BadgeCheck size={21} /> : <LockKeyhole size={18} />}</span>
                <div><h3>{name}</h3><p>{description}</p></div>
                <span className="achievement-state">{earned ? 'Earned' : 'Locked'}</span>
              </li>
            )
          })}
        </ul>
      </section>
      <section className="paper-panel journal-panel" aria-labelledby="stats-heading">
        <div className="panel-heading">
          <div className="panel-emblem recipe-emblem"><Activity size={22} /></div>
          <div><h2 id="stats-heading">Bakery statistics</h2><p>Every batch, accounted for.</p></div>
        </div>
        <dl className="stat-grid">
          {statistics.map(({ icon: Icon, label, value, exact }) => (
            <div className="stat-card" key={label}>
              <dt><Icon size={15} /> {label}</dt><dd title={exact}>{value}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  )
}
