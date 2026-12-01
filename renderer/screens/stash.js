// renderer/screens/stash.js
import { subscribe, getState } from '../state.js'
import { DropZone } from '../components/drop-zone.js'
import { EntryRow } from '../components/entry-row.js'
import { toast } from '../components/toast.js'
import { logoMarkup } from '../components/logo.js'

export function mountStash (root) {
  root.replaceChildren()

  const shell = document.createElement('div')
  shell.className = 'shell'
  shell.innerHTML = `
    <aside class="side">
     <div class="side__brand brand">${logoMarkup(22)}<span>Carrots</span></div>
      <div class="side__label">Devices</div>
      <div class="side__device" data-me></div>
      <button class="btn" data-invite>Invite a device</button>
      <div class="side__sync">Synced just now</div>
    </aside>
    <main class="stash"></main>`
  shell.querySelector('[data-me]').textContent = `${getState().deviceName} (this device)`
  shell.querySelector('[data-invite]').addEventListener('click', () => toast('Pairing is the next step.'))

  const stash = shell.querySelector('.stash')
  const list = document.createElement('div')
  list.className = 'stash__list'
  stash.append(DropZone(), list)
  root.append(shell)

  const render = ({ entries, freshKeys }) => {
    if (!entries.length) {
      list.innerHTML = '<div class="empty"><h3>Drop your first note or file</h3><p>Anything you drop here follows you to every device you invite.</p></div>'
      return
    }
    list.replaceChildren(...entries.map((e) => EntryRow(e, { fresh: freshKeys.has(e.key) })))
  }
  render(getState())
  return subscribe(render)
}