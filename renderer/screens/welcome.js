import { logoMarkup } from '../components/logo.js'
import { request } from '../ipc.js'
import { REQ } from '../protocol.js'
import { setEntries } from '../state.js'
import { run } from '../actions.js'

export function mountWelcome (root, { go }) {
  root.innerHTML = `
    <div class="stage">
      ${logoMarkup(72)}
      <h1 class="stage__title">Carrots</h1>
      <p class="stage__text">A private stash that follows you across your devices. No account, no server.</p>
      <div class="stage__actions">
        <button class="btn btn--primary" data-create>Create a stash</button>
        <button class="btn" data-join>Join with an invite</button>
      </div>
    </div>`

  const create = root.querySelector('[data-create]')
  create.addEventListener('click', async () => {
    create.disabled = true
    const entries = await run('create-stash', () => request(REQ.CREATE_STASH))
    if (entries) {
      setEntries(entries)
      go('stash')
    } else {
      create.disabled = false
    }
  })
  root.querySelector('[data-join]').addEventListener('click', () => go('join'))
}