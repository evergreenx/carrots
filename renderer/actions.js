// renderer/actions.js
import { request } from './ipc.js'
import { REQ } from './protocol.js'
import { setEntries } from './state.js'
import { toast } from './components/toast.js'

const MAX_FILE_BYTES = 6 * 1024 * 1024

export async function run (label, fn) {
  try {
    return await fn()
  } catch (err) {
    toast(err.message || 'Something went wrong. Try again.', 'error')
    console.error(label, err)
  }
}

export const refresh = () =>
  run('refresh', async () => setEntries(await request(REQ.LIST), { markNew: true }))

export const dropNote = (title) =>
  run('add-note', async () => {
    await request(REQ.ADD_NOTE, { title })
    await refresh()
    toast('Dropped')
  })

export const dropFile = (file) =>
  run('add-file', async () => {
    if (file.size > MAX_FILE_BYTES) throw new Error("That file's over 6 MB.")
    const b64 = await toBase64(file)
    await request(REQ.ADD_FILE, { filename: file.name, b64 })
    await refresh()
    toast(`${file.name} dropped`)
  })

export const removeEntry = (key) =>
  run('remove', async () => {
    await request(REQ.REMOVE, { key })
    await refresh()
    toast('Removed')
  })

export const downloadFile = (entry) =>
  run('download', async () => {
    const b64 = await request(REQ.GET_FILE, { key: entry.key })
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([bytes]))
    link.download = entry.filename
    link.click()
    URL.revokeObjectURL(link.href)
  })

async function toBase64 (file) {
  try {
    const bytes = new Uint8Array(await file.arrayBuffer())
    let binary = ''
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    }
    return btoa(binary)
  } catch {
    throw new Error("Couldn't read that file.")
  }
}