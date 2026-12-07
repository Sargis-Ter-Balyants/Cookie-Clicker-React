import { useEffect, useRef, useState } from 'react'
import { Download, HardDrive, Save, SlidersHorizontal, Trash2, Upload, Volume2, X } from 'lucide-react'
import type { Preferences } from '../game/engine'
import { MAX_SAVE_LENGTH } from '../game/persistence'

interface Props {
  open: boolean
  settings: Preferences
  unavailable: boolean
  onClose: () => void
  onSettings: (patch: Partial<Preferences>) => void
  onSave: () => Promise<void>
  onExport: () => string
  onImport: (text: string) => Promise<boolean>
  onReset: () => Promise<boolean>
  onError: (message: string) => void
  notice: string
}

export function Settings({ open, settings, unavailable, onClose, onSettings, onSave, onExport, onImport, onReset, onError, notice }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const [confirmation, setConfirmation] = useState<'reset' | 'import' | null>(null)
  const [importText, setImportText] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const element = dialog.current
    if (open && !element?.open) element?.showModal()
    if (!open && element?.open) element.close()
  }, [open])

  function dismiss() {
    setConfirmation(null)
    setImportText('')
    onClose()
  }

  function download() {
    const data = new Blob([onExport()], { type: 'application/json' })
    const url = URL.createObjectURL(data)
    const link = document.createElement('a')
    link.href = url
    link.download = 'emberwhisk-bakery.json'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function pick(selected: File | undefined) {
    if (!selected) return
    if (selected.size > MAX_SAVE_LENGTH) {
      onError('This file is too large for a bakery save.')
      return
    }
    try {
      setImportText(await selected.text())
      setConfirmation('import')
    } catch {
      onError('This file could not be read.')
    }
  }

  async function confirm() {
    setBusy(true)
    try {
      const success = await (confirmation === 'reset' ? onReset() : onImport(importText))
      if (success) dismiss()
      else setConfirmation(null)
      setImportText('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog className="settings-dialog" ref={dialog} aria-labelledby="settings-title" onClose={dismiss}>
      <div className="dialog-heading">
        <div className="panel-emblem"><SlidersHorizontal size={21} /></div>
        <h2 id="settings-title">Bakery settings</h2>
        <button type="button" className="icon-button close-button" aria-label="Close settings" onClick={dismiss}><X size={21} /></button>
      </div>
      {notice && <p className="dialog-notice" role="status">{notice}</p>}
      {confirmation ? (
        <div className="confirmation">
          <h3>{confirmation === 'reset' ? 'Reset this bakery?' : 'Replace this bakery?'}</h3>
          <p>{confirmation === 'reset' ? 'This clears your cookies, workshops, recipes, achievements, and settings on this device. Export a copy to keep them.' : 'The selected file will replace the bakery currently saved on this device.'}</p>
          <div className="dialog-actions">
            <button className="secondary-button" type="button" disabled={busy} onClick={() => { setConfirmation(null); setImportText('') }}>Cancel</button>
            <button className="danger-button" type="button" disabled={busy || unavailable} onClick={() => void confirm()}>
              {confirmation === 'reset' ? 'Reset bakery' : 'Import and replace'}
            </button>
          </div>
        </div>
      ) : (
        <div className="settings-body">
          <fieldset disabled={unavailable}>
            <legend><Volume2 size={17} /> Sound</legend>
            <label className="setting-row">Bake and purchase sounds
              <input type="checkbox" checked={settings.sound} onChange={(event) => onSettings({ sound: event.target.checked })} />
            </label>
            <label className="setting-row volume-row">Volume
              <input type="range" min={0} max={100} value={settings.volume} disabled={!settings.sound}
                onChange={(event) => onSettings({ volume: event.target.valueAsNumber })} />
              <output>{settings.volume}%</output>
            </label>
          </fieldset>
          <fieldset disabled={unavailable}>
            <legend><SlidersHorizontal size={16} /> Display</legend>
            <label className="setting-row">Motion
              <select value={settings.motion} onChange={(event) => onSettings({ motion: event.target.value === 'reduced' ? 'reduced' : 'system' })}>
                <option value="system">Follow system</option><option value="reduced">Reduce motion</option>
              </select>
            </label>
            <label className="setting-row">Graphics quality
              <select value={settings.graphics} onChange={(event) => {
                const value = event.target.value
                onSettings({ graphics: value === 'off' || value === 'low' ? value : 'full' })
              }}>
                <option value="full">Full effects</option><option value="low">Low effects</option><option value="off">Effects off</option>
              </select>
            </label>
          </fieldset>
          <fieldset>
            <legend><HardDrive size={17} /> Save management</legend>
            <p>Your bakery saves on this browser. Workshops produce for up to 8 hours while you’re away.</p>
            <div className="save-actions">
              <button className="secondary-button" type="button" disabled={unavailable} onClick={() => void onSave()}><Save size={16} /> Save now</button>
              <button className="secondary-button" type="button" onClick={download}><Download size={16} /> Export save</button>
              <button className="secondary-button" type="button" disabled={unavailable} onClick={() => file.current?.click()}><Upload size={16} /> Import save</button>
              <button className="secondary-button danger-link" type="button" disabled={unavailable} onClick={() => setConfirmation('reset')}><Trash2 size={16} /> Reset game</button>
            </div>
            <input ref={file} type="file" accept=".json,application/json" aria-label="Bakery save file" hidden
              onChange={(event) => { void pick(event.target.files?.[0]); event.target.value = '' }} />
          </fieldset>
        </div>
      )}
    </dialog>
  )
}
