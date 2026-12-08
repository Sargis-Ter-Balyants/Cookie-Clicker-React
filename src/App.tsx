import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { Activity, ArrowRight, Cookie, Flame, HardDrive, Medal, Settings2, Store, Volume2, VolumeX, Wheat } from 'lucide-react'
import { Decimal, formatAmount } from './game/economy'
import { ownership, production } from './game/engine'
import { buildings, stationery } from './game/registry'
import { useSession } from './game/session'
import { BakeryAudio } from './ui/audio'
import { asset } from './ui/art'
import { Baking } from './ui/Baking'
import { Journal } from './ui/Journal'
import { Settings } from './ui/Settings'
import { Recipes, Workshop } from './ui/Workshop'

const navigation = [
  { id: 'bake', name: 'Bake', icon: Cookie },
  { id: 'workshop', name: 'Workshop', icon: Store },
  { id: 'journal', name: 'Journal', icon: Medal },
] as const

type Screen = typeof navigation[number]['id']

function useSystemMotion() {
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const changed = () => setReduced(media.matches)
    media.addEventListener('change', changed)
    return () => media.removeEventListener('change', changed)
  }, [])
  return reduced
}

export default function App() {
  const [screen, setScreen] = useState<Screen>('bake')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [visibleNotice, setVisibleNotice] = useState(0)
  const leaving = useRef(false)
  const [snapshot, session] = useSession()
  const [audio] = useState(() => new BakeryAudio())
  const { conflict, game, notice, saving } = snapshot
  const systemReduced = useSystemMotion()
  const reduced = game.settings.motion === 'reduced' || systemReduced
  const rates = production(game)
  const disabled = saving || conflict
  const edition = Math.min(5, Math.floor(game.achievements.length / 2))

  useEffect(() => () => audio.dispose(), [audio])

  useEffect(() => {
    if (!notice) return
    if (notice.kind === 'achievement' && game.settings.sound) audio.play('milestone', game.settings.volume)
    const timer = window.setTimeout(() => setVisibleNotice(notice.id), notice.kind === 'error' ? 11_000 : 5400)
    return () => clearTimeout(timer)
  }, [notice, game.settings.sound, game.settings.volume, audio])

  function navigate(destination: Screen) {
    setScreen(destination)
    requestAnimationFrame(() => {
      const wide = window.innerWidth > 760
      const target = document.getElementById(destination === 'workshop' ? 'workshop-heading' : 'page-title')
      if (wide && destination === 'workshop') target?.scrollIntoView({ block: 'nearest' })
      else window.scrollTo(0, 0)
      target?.focus({ preventScroll: true })
    })
  }

  function sound(cue: 'bake' | 'purchase') {
    if (game.settings.sound) audio.play(cue, game.settings.volume)
  }

  async function leaveBakery(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    if (leaving.current) return
    leaving.current = true
    const destination = event.currentTarget.href
    try {
      const saved = await session.saveBeforeLeaving()
      if (saved || window.confirm('Your bakery progress could not be saved. Return to AllMighties anyway?')) {
        window.location.assign(destination)
      }
    } finally {
      leaving.current = false
    }
  }

  return (
    <div className="app" data-reduced={reduced} data-screen={screen}>
      <a className="skip-link" href="#main">Skip to game</a>
      <header className="toolbar">
        <div className="toolbar-inner">
          <button className="brand" type="button" onClick={() => navigate('bake')} aria-label="Emberwhisk home">
            <img src={asset('logo.svg')} alt="" width="42" height="42" />
            <span>Ember<i>whisk</i></span>
          </button>
          <nav className="screen-nav" aria-label="Bakery navigation">
            {navigation.map(({ id, name, icon: Icon }) => (
              <button type="button" key={id} onClick={() => navigate(id)} aria-current={screen === id ? 'page' : undefined}>
                <Icon size={18} strokeWidth={1.8} /><span>{name}</span>
              </button>
            ))}
          </nav>
          <div className="toolbar-actions">
            <a
              className="allmighties-back"
              href="https://www.allmighties.com/"
              aria-label="Back to AllMighties"
              title="Back to AllMighties"
              onClick={leaveBakery}
            ></a>
            <button type="button" className="icon-button sound-button" aria-label="Sound" aria-pressed={game.settings.sound} disabled={conflict}
              onClick={() => session.settings({ sound: !game.settings.sound })}>
              {game.settings.sound ? <Volume2 size={20} /> : <VolumeX size={20} />}
            </button>
            <button type="button" className="icon-button" aria-label="Settings" onClick={() => setSettingsOpen(true)}><Settings2 size={20} /></button>
          </div>
        </div>
      </header>

      <main className="page" id="main">
        <div className="page-heading">
          <div>
            <p className="page-category"><Wheat size={15} /> {screen === 'journal' ? 'PROGRESS & RECORDS' : 'ARTISAN COOKIE BAKERY'}</p>
            <h1 id="page-title" tabIndex={-1}>{screen === 'journal' ? 'Baker’s Journal' : 'The Bakehouse'}</h1>
            <p className="page-description">{screen === 'journal' ? 'See how far your bakery has come.' : 'Bake by hand. Build a bakery.'}</p>
          </div>
          <div className="quick-stats" aria-label="Bakery at a glance">
            <div className="quick-stat"><span className="quick-icon"><Cookie size={19} /></span>
              <div><strong title={game.stats.baked.toFormat()}>{formatAmount(game.stats.baked.integerValue(Decimal.ROUND_FLOOR), 1)}</strong><small>Total baked</small></div>
            </div>
            <div className="quick-stat"><span className="quick-icon green"><Activity size={19} /></span>
              <div><strong>{formatAmount(rates.total)}</strong><small>Per second</small></div>
            </div>
          </div>
        </div>

        {conflict && (
          <div className="conflict-banner" role="alert">
            <span>This bakery changed in another tab. Export your local progress from Settings before loading if you want to keep a copy.</span>
            <button type="button" className="secondary-button" onClick={session.reload}>Load latest bakery <ArrowRight size={16} /></button>
          </div>
        )}

        {screen === 'journal' ? <Journal game={game} /> : (
          <div className="dashboard">
            <div className="bake-column">
              <Baking game={game} disabled={disabled} reduced={reduced} onBake={() => {
                const gained = session.bake()
                if (gained) sound('bake')
                return gained
              }} onWorkshop={() => navigate('workshop')} />
              <section className="bakery-scene" aria-labelledby="scene-heading">
                <img src={asset('bakehouse.webp')} alt="" width="1400" height="467" decoding="async" />
                <div className="scene-copy">
                  <h2 id="scene-heading">Inside the bakery</h2>
                  <p>{stationery[edition]}</p>
                </div>
                <div className="scene-workshops">
                  <Flame size={16} />
                  <span>{rates.workshops.toLocaleString()} {rates.workshops === 1 ? 'workshop' : 'workshops'} running</span>
                </div>
                {rates.workshops > 0 && (
                  <ul className="scene-inventory" aria-label="Active workshops">
                    {buildings.filter(({ id }) => ownership(game, id) > 0).slice(0, 4).map(({ id, name }) => (
                      <li key={id}>{name} ×{ownership(game, id)}</li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
            <div className="work-column">
              <Workshop game={game} disabled={disabled} onTrade={(id, side, quantity) => {
                const changed = session.trade(id, side, quantity)
                if (changed) sound('purchase')
                return changed
              }} />
              <Recipes game={game} disabled={disabled} onLearn={(id) => {
                const changed = session.learn(id)
                if (changed) sound('purchase')
                return changed
              }} />
            </div>
          </div>
        )}
        <footer className="footer">
          <span>Emberwhisk</span>
          <span><HardDrive size={14} /> Progress is saved on this device</span>
        </footer>
      </main>

      <div className="notification-area" role="status" aria-atomic="true">
        {notice && notice.id !== visibleNotice && !settingsOpen && (
          <div className={'notification ' + notice.kind} key={notice.id}>
            {notice.kind === 'achievement' ? <Medal size={18} /> : <Cookie size={18} />}
            <span>{notice.label}</span>
          </div>
        )}
      </div>

      <Settings open={settingsOpen} settings={game.settings} unavailable={disabled} onClose={() => setSettingsOpen(false)}
        onSettings={session.settings} onSave={() => session.persist(true)} onExport={session.exportSave}
        onImport={session.importSave} onReset={session.reset} onError={(message) => session.notify(message, 'error')}
        notice={notice && notice.id !== visibleNotice ? notice.label : ''} />
    </div>
  )
}
