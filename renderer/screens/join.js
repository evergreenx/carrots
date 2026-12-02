import { request } from '../ipc.js'
import { REQ } from '../protocol.js'
import { setEntries } from '../state.js'
import { LinkStrip, setLinkState } from '../components/link-strip.js'

export function mountJoin(root, { go }) {
  root.innerHTML = `
    <div class="stage">
      <div data-strip></div>
      <h2 class="stage__heading" data-title>Join a stash</h2>
      <p class="stage__text" data-text>Paste the invite from your other device.</p>
      <input class="field" data-input placeholder="Paste your invite" autocomplete="off" spellcheck="false">
      <p class="stage__error" data-error hidden></p>
      <div class="stage__actions">
        <button class="btn btn--primary" data-submit>Join stash</button>
        <button class="btn" data-back>Back</button>
      </div>
    </div>`

  const $ = (sel) => root.querySelector(sel)
  const strip = LinkStrip()
  $('[data-strip]').append(strip)
  const input = $('[data-input]')
  const submit = $('[data-submit]')
  const title = $('[data-title]')
  const text = $('[data-text]')
  const error = $('[data-error]')

  let busy = false
  let active = true

  function showError(message) {
    error.textContent = message
    error.hidden = false
  }

  function setBusy(value) {
    busy = value
    submit.disabled = value
    input.disabled = value
  }

  async function join() {
    if (busy) return
    const invite = input.value.trim()
    if (!invite) {
      showError('Paste an invite first.')
      return
    }
    error.hidden = true
    setBusy(true)
    setLinkState(strip, 'working')
    title.textContent = 'Connecting…'
    text.textContent = 'Finding your other device. This can take a few seconds.'

    try {
      const entries = await request(REQ.JOIN, { invite }, 100000)
      setEntries(entries)
      setLinkState(strip, 'ok')
      title.textContent = "You're in"
      text.textContent = 'Your stash is syncing from your other device.'
      setTimeout(() => {
        if (active) go('stash')
      }, 900)
    } catch (err) {
      setLinkState(strip, 'bad')
      title.textContent = "Couldn't join"
      text.textContent = 'Paste the invite again to retry.'
      showError(err.message)
      input.classList.remove('field--shake')
      void input.offsetWidth
      input.classList.add('field--shake')
      setBusy(false)
    }
  }

  submit.addEventListener('click', join)
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') join()
  })
  input.addEventListener('input', () => {
    error.hidden = true
  })
  $('[data-back]').addEventListener('click', () => go('welcome'))

  return () => {
    active = false
  }
}
