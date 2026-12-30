export type Pad = 'steer' | 'gas' | 'brake' | 'reverse' | 'handbrake'

interface Contact {
  element: HTMLElement
  pad: Pad
  startY: number
  left: number
  width: number
}

// Each pointer owns one control. Steering can slide through neutral while
// another finger holds the accelerator. DOM state changes only on touch events.
export class TouchDrive {
  private contacts = new Map<number, Contact>()
  steering = 0
  boosted = false

  down(id: number, pad: Pad, element: HTMLElement, x: number, y: number) {
    if (this.held(pad)) return
    const { left, width } = element.getBoundingClientRect()
    element.setPointerCapture(id)
    this.contacts.set(id, { pad, element, left, width, startY: y })
    element.dataset.held = 'true'
    this.move(id, x, y)
  }

  move(id: number, x: number, y: number) {
    const contact = this.contacts.get(id)
    if (!contact) return
    const { pad, element, left, width, startY } = contact
    if (pad === 'steer') {
      const u = (x - left) / width - 0.5
      this.steering = Math.sign(u) * Math.min(1, Math.max(0, Math.abs(u) - 0.055) / 0.31)
      element.style.setProperty('--turn', this.steering.toFixed(3))
    } else if (pad === 'gas') {
      this.boosted = startY - y > 32
      element.dataset.boost = String(this.boosted)
    }
  }

  up(id: number) {
    const contact = this.contacts.get(id)
    if (!contact) return
    const { element, pad } = contact
    this.contacts.delete(id)
    if (pad === 'steer') this.steering = 0
    if (pad === 'gas') this.boosted = false
    element.style.removeProperty('--turn')
    delete element.dataset.held
    delete element.dataset.boost
    if (element.hasPointerCapture(id)) element.releasePointerCapture(id)
  }

  held(pad: Pad) {
    for (const contact of this.contacts.values()) if (contact.pad === pad) return true
    return false
  }

  clear() {
    for (const id of this.contacts.keys()) this.up(id)
  }
}
