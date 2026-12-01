// renderer/components/drop-zone.js
import { dropNote, dropFile } from '../actions.js'

export function DropZone () {
  const el = document.createElement('div')
  el.className = 'drop'
  el.innerHTML = '<input class="drop__input" aria-label="Drop a note" placeholder="Type a note and press Enter, or drop files here">'
  const input = el.querySelector('input')

  input.addEventListener('keydown', async (e) => {
    if (e.key !== 'Enter' || !input.value.trim()) return
    const text = input.value
    input.value = ''
    await dropNote(text)
  })
  el.addEventListener('dragover', (e) => {
    e.preventDefault()
    el.classList.add('drop--over')
  })
  el.addEventListener('dragleave', () => el.classList.remove('drop--over'))
  el.addEventListener('drop', async (e) => {
    e.preventDefault()
    el.classList.remove('drop--over')
    for (const file of e.dataTransfer.files) await dropFile(file)
  })
  return el
}