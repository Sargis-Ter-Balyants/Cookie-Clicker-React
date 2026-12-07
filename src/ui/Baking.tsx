import { useEffect, useRef, useState } from 'react'
import type { MouseEvent, PointerEvent } from 'react'
import { ArrowUpRight, Cookie, Flame, Hand, Timer } from 'lucide-react'
import { Decimal, formatAmount } from '../game/economy'
import type { Amount } from '../game/economy'
import { production } from '../game/engine'
import type { Game } from '../game/engine'
import { asset } from './art'
import { Crumbs } from './crumbs'

interface Props {
  game: Game
  disabled: boolean
  reduced: boolean
  onBake: () => Amount | null
  onWorkshop: () => void
}

export function Baking({ game, disabled, reduced, onBake, onWorkshop }: Props) {
  const effects = useRef<HTMLDivElement>(null)
  const [particles] = useState(() => new Crumbs())
  const pointer = useRef({ id: -1, held: false, timer: 0, interval: 0 })
  const currentBake = useRef<() => void>(() => undefined)
  const rates = production(game)
  const graphics = reduced ? 'off' : game.settings.graphics

  function stopHold() {
    clearTimeout(pointer.current.timer)
    clearInterval(pointer.current.interval)
    pointer.current.id = -1
  }

  useEffect(() => {
    return () => particles.clear()
  }, [graphics, particles])

  useEffect(() => {
    window.addEventListener('blur', stopHold)
    document.addEventListener('visibilitychange', stopHold)
    return () => {
      stopHold()
      window.removeEventListener('blur', stopHold)
      document.removeEventListener('visibilitychange', stopHold)
    }
  }, [])

  function activate() {
    const gained = onBake()
    if (gained && effects.current && graphics !== 'off') {
      particles.burst(effects.current, formatAmount(gained), graphics)
    }
  }

  useEffect(() => { currentBake.current = activate })
  useEffect(() => { if (disabled) stopHold() }, [disabled])

  function pointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (disabled || event.button !== 0 || !event.isPrimary) return
    stopHold()
    pointer.current = { id: event.pointerId, held: false, interval: 0, timer: 0 }
    event.currentTarget.setPointerCapture(event.pointerId)
    pointer.current.timer = window.setTimeout(() => {
      pointer.current.held = true
      currentBake.current()
      pointer.current.interval = window.setInterval(() => currentBake.current(), 175)
    }, 435)
  }

  function release(event: PointerEvent<HTMLButtonElement>) {
    if (pointer.current.id === event.pointerId) stopHold()
  }

  function click(event: MouseEvent<HTMLButtonElement>) {
    if (event.detail !== 0 && pointer.current.held) {
      pointer.current.held = false
      return
    }
    activate()
  }

  return (
    <section className="oven-panel" aria-labelledby="cookie-heading">
      <div className="oven-top">
        <div className="oven-status"><Flame size={15} /> Oven warm</div>
        <span className="oven-rate"><Timer size={15} /> {formatAmount(rates.total)} / sec</span>
      </div>
      <div className="oven-score">
        <h2 id="cookie-heading"><output data-testid="balance" aria-live="off" title={game.balance.toFormat()}>{formatAmount(game.balance.integerValue(Decimal.ROUND_FLOOR), 1)}</output></h2>
        <p>cookies on the counter</p>
      </div>
      <div className="oven-stage">
        <span className="spark spark-one" aria-hidden="true">✦</span>
        <span className="spark spark-two" aria-hidden="true">✧</span>
        <span className="spark spark-three" aria-hidden="true">✦</span>
        <span className="spark spark-four" aria-hidden="true">✧</span>
        <div className="cookie-rings" aria-hidden="true" />
        <button className="cookie-button" type="button" aria-label="Bake a cookie" disabled={disabled}
          onPointerDown={pointerDown} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
          onContextMenu={(event) => event.preventDefault()} onClick={click}>
          <img src={asset('chocolate-cookie.webp')} alt="" width="768" height="768" fetchPriority="high" draggable={false} />
        </button>
        <div className="crumb-layer" aria-hidden="true" ref={effects} />
      </div>
      <div className="oven-action">
        <strong><Hand size={16} /> Press the cookie to bake</strong>
        <span>+{formatAmount(rates.perClick)} per press</span>
      </div>
      <div className="oven-bottom">
        <span><Cookie size={15} /> {formatAmount(game.stats.handmade, 0)} baked by hand</span>
        <button type="button" onClick={onWorkshop}>Workshop <ArrowUpRight size={15} /></button>
      </div>
    </section>
  )
}
