type Cue = 'bake' | 'purchase' | 'milestone'

const tones: Record<Cue, [number, number, number]> = {
  bake: [295, 190, 0.075],
  purchase: [440, 660, 0.16],
  milestone: [520, 780, 0.23],
}

export class BakeryAudio {
  private context: AudioContext | null = null
  private lastBake = -Infinity
  private voices = 0

  play(cue: Cue, volume: number) {
    if (volume === 0 || this.voices >= 8 || (cue === 'bake' && performance.now() - this.lastBake < 55)) return
    try {
      const context = this.context ??= new AudioContext()
      if (context.state !== 'running') void context.resume().catch(() => undefined)
      if (cue === 'bake') this.lastBake = performance.now()
      const [start, end, length] = tones[cue]
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      const time = context.currentTime
      oscillator.type = 'sine'
      oscillator.frequency.setValueAtTime(start, time)
      oscillator.frequency.exponentialRampToValueAtTime(end, time + length)
      gain.gain.setValueAtTime(0.001, time)
      gain.gain.exponentialRampToValueAtTime(volume * 0.0016, time + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.001, time + length)
      oscillator.connect(gain)
      gain.connect(context.destination)
      oscillator.start(time)
      oscillator.stop(time + length)
      this.voices += 1
      oscillator.onended = () => {
        oscillator.disconnect()
        gain.disconnect()
        if (this.context === context) this.voices -= 1
      }
    } catch { /* The bakery is playable with audio unavailable. */ }
  }

  dispose() {
    const context = this.context
    this.context = null
    this.voices = 0
    if (context) void context.close().catch(() => undefined)
  }
}
