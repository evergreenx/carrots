import { logoMarkup } from './logo.js'

const FAR_TEXT = { ok: '✓', bad: '!' }

export function LinkStrip () {
  const el = document.createElement('div')
  el.className = 'strip'
  el.dataset.state = 'idle'
  el.innerHTML = `
    <div class="strip__node">${logoMarkup(26)}</div>
    <div class="strip__line"></div>
    <div class="strip__node strip__node--far"></div>`
  return el
}

// state: idle | working | ok | bad
export function setLinkState (el, state) {
  el.dataset.state = state
  el.querySelector('.strip__node--far').textContent = FAR_TEXT[state] ?? ''
}