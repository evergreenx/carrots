// renderer/components/entry-row.js
import { getState } from '../state.js'
import { removeEntry, downloadFile } from '../actions.js'
import { toast } from './toast.js'

const TYPE_LABELS = { note: 'Note', file: 'File', link: 'Link' }

const ago = (at) => {
  const mins = Math.round((Date.now() - at) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  if (mins < 1440) return `${Math.round(mins / 60)}h ago`
  return `${Math.round(mins / 1440)}d ago`
}

export function EntryRow (entry, { fresh }) {
  const { deviceName } = getState()
  const who = entry.from === deviceName ? 'This device' : entry.from
  const el = document.createElement('div')
  el.className = `row${fresh ? ' row--new' : ''}`
  el.innerHTML = `
    <span class="row__type"></span>
    <div class="row__text"><div class="row__title"></div><div class="row__meta"></div></div>
    <div class="row__actions">
      <button class="text-btn" data-act="copy">Copy</button>
      ${entry.type === 'file' ? '<button class="text-btn" data-act="download">Download</button>' : ''}
      <button class="text-btn text-btn--danger" data-act="remove">Remove</button>
    </div>`
  el.querySelector('.row__type').textContent = TYPE_LABELS[entry.type] ?? 'Entry'
  el.querySelector('.row__title').textContent = entry.title
  el.querySelector('.row__meta').textContent = `${who} · ${ago(entry.at)}`

  el.addEventListener('click', async (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act
    if (act === 'copy') {
      try {
        await navigator.clipboard.writeText(entry.body || entry.title)
        toast('Copied')
      } catch {
        toast("Couldn't copy that.", 'error')
      }
    }
    if (act === 'download') downloadFile(entry)
    if (act === 'remove') removeEntry(entry.key)
  })
  return el
}