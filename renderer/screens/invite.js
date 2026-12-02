import { request, on, off } from '../ipc.js'
import { REQ, PUSH } from '../protocol.js'
import { LinkStrip, setLinkState } from '../components/link-strip.js'
import { toast } from '../components/toast.js'

const TTL_MS = 10 * 60 * 1000

const VIEWS = {
  generating: { link: 'idle', title: 'Making your invite…', text: 'This takes a second.' },
  waiting: {
    link: 'working',
    title: 'Waiting for a device…',
    text: 'On your other device, open Carrots and choose Join with an invite. Keep this window open.'
  },
  joined: { link: 'ok', title: 'A device joined', text: 'That device has your stash now' },
  expired: {
    link: 'bad',
    title: 'That invite expired',
    text: 'Invites last 10 minutes. Make a new one.'
  },
  failed: {
    link: 'bad',
    title: "Couldn't make an invite",
    text: 'Something went wrong. Try again.'
  }
}

const formatTime = (ms) => {
  const s = Math.ceil(ms / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function button(label, className, onClick) {
  const el = document.createElement('button')
  el.className = `btn ${className}`.trim()
  el.textContent = label
  el.addEventListener('click', onClick)
  return el
}

export function mountInvite(root, { go }) {
  root.innerHTML = `
    <div class="stage">
      <div data-strip></div>
      <h2 class="stage__heading" data-title></h2>
      <p class="stage__text" data-text></p>
      <div class="ticket" data-ticket hidden>
        <code class="ticket__code" data-code></code>
        <span class="ticket__time" data-time></span>
      </div>
      <div class="ticket__bar" data-bar hidden><div class="ticket__fill" data-fill></div></div>
      <div class="stage__actions" data-actions></div>
    </div>`

  const $ = (sel) => root.querySelector(sel)
  const strip = LinkStrip()
  $('[data-strip]').append(strip)

  let invite = null
  let expiresAt = 0
  let ticker = null
  let current = 'generating'
  let active = true

  function show(name) {
    current = name
    const view = VIEWS[name]
    setLinkState(strip, view.link)
    $('[data-title]').textContent = view.title
    $('[data-text]').textContent = view.text
    $('[data-ticket]').hidden = !(name === 'waiting' || name === 'expired')
    $('[data-ticket]').classList.toggle('ticket--dead', name === 'expired')
    $('[data-bar]').hidden = name !== 'waiting'
    $('[data-actions]').replaceChildren(...buttonsFor(name))
  }

  function buttonsFor(name) {
    if (name === 'generating') return [button('Cancel', '', leave)]
    if (name === 'waiting') {
      return [button('Copy invite', 'btn--primary', copy), button('Cancel', '', leave)]
    }
    if (name === 'joined') return [button('Back to stash', 'btn--primary', () => go('stash'))]
    return [
      button('Make a new invite', 'btn--primary', start),
      button('Back to stash', '', () => go('stash'))
    ]
  }

  function stopTicker() {
    clearInterval(ticker)
    ticker = null
  }

  function tick() {
    const left = Math.max(0, expiresAt - Date.now())
    $('[data-time]').textContent = formatTime(left)
    $('[data-fill]').style.width = `${(left / TTL_MS) * 100}%`
    if (left === 0 && current === 'waiting') {
      stopTicker()
      show('expired')
    }
  }

  async function start() {
    show('generating')
    try {
      const res = await request(REQ.CREATE_INVITE)
      if (!active) return
      invite = res.invite
      expiresAt = res.expiresAt
      $('[data-code]').textContent = invite.length > 30 ? `${invite.slice(0, 30)}…` : invite
      show('waiting')
      tick()
      ticker = setInterval(tick, 1000)
    } catch (err) {
      if (!active) return
      toast(err.message, 'error')
      show('failed')
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(invite)
      toast('Invite copied')
    } catch {
      toast("Couldn't copy that.", 'error')
    }
  }

  async function leave() {
    try {
      await request(REQ.CANCEL_INVITE)
    } catch (err) {
      console.error(err)
    }
    go('stash')
  }

  on(PUSH.INVITE_JOINED, () => {
    stopTicker()
    show('joined')
    toast('Device joined')
  })
  on(PUSH.INVITE_EXPIRED, () => {
    stopTicker()
    show('expired')
  })

  start()

  return () => {
    active = false
    stopTicker()
    off(PUSH.INVITE_JOINED)
    off(PUSH.INVITE_EXPIRED)
  }
}
