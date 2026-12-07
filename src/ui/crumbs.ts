const MAX_CRUMBS = 36

export class Crumbs {
  private readonly nodes: HTMLElement[] = []
  private next = 0
  private previous = 0

  burst(layer: HTMLElement, label: string, quality: 'full' | 'low') {
    const now = performance.now()
    if (now - this.previous < (quality === 'full' ? 34 : 85)) return
    this.previous = now
    const crumbs = quality === 'full' ? 4 : 0

    for (let index = 0; index <= crumbs; index += 1) {
      let node = this.nodes[this.next]
      if (!node) {
        node = document.createElement('span')
        this.nodes[this.next] = node
        layer.append(node)
      }
      this.next = (this.next + 1) % MAX_CRUMBS
      node.getAnimations().forEach((animation) => animation.cancel())
      node.className = index ? 'crumb' : 'crumb-label'
      node.textContent = index ? '' : '+' + label
      const dx = index ? (Math.random() - 0.5) * 230 : (Math.random() - 0.5) * 62
      const dy = index ? -40 - Math.random() * 100 : -147
      node.animate([
        { transform: 'translate(-50%, -50%) scale(.75)', opacity: 0 },
        { transform: 'translate(calc(-50% + ' + dx * 0.4 + 'px), ' + dy * 0.34 + 'px) scale(1)', opacity: 1, offset: 0.23 },
        { transform: 'translate(calc(-50% + ' + dx + 'px), ' + dy + 'px) scale(.8)', opacity: 0 },
      ], { duration: index ? 420 : 680, easing: 'cubic-bezier(.18,.58,.26,1)' })
    }
  }

  clear() {
    for (const node of this.nodes) {
      node.getAnimations().forEach((animation) => animation.cancel())
      node.remove()
    }
    this.nodes.length = 0
    this.next = 0
  }
}
