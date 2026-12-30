import type { Chatter } from '../gameplay/characters/chatter'

// A single non-interactive overlay, reused for every local in the world.
export function displaySpeech(el: HTMLElement, speech: Chatter, visible: boolean) {
  if (!visible) {
    if (!el.hidden) el.hidden = true
    return
  }
  if (el.hidden) el.hidden = false
  if (el.textContent !== speech.text) el.textContent = speech.text
  el.style.setProperty('--speaker-x', speech.left.toFixed(2)+'%')
  const edge = window.innerWidth * Math.min(speech.left, 100 - speech.left)/100
  const tail = Math.max(0,116-edge) * (speech.left < 50 ? -1 : 1)
  el.style.setProperty('--tail', tail.toFixed(1)+'px')
  el.style.setProperty('--speaker-y', speech.top.toFixed(2)+'%')
}
