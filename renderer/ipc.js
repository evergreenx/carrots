// renderer/ipc.js
const WORKER = '/workers/main.js'
const pending = new Map()
const pushHandlers = new Map()
let nextId = 1

// Call this from the template's existing onWorkerIPC listener, with the decoded text.
export function handleIncoming (text) {
  if (!text.startsWith('{')) return false
  const msg = JSON.parse(text)
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject, timer } = pending.get(msg.id)
    clearTimeout(timer)
    pending.delete(msg.id)
    msg.ok ? resolve(msg.data) : reject(Object.assign(new Error(msg.error.message), msg.error))
  } else {
    const handler = pushHandlers.get(msg.type)
    if (handler) handler(msg)
  }
  return true
}

export const on = (type, cb) => pushHandlers.set(type, cb)
export const off = (type) => pushHandlers.delete(type)

export function request (type, payload, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const id = nextId++
    const timer = setTimeout(() => {
      pending.delete(id)
      reject(Object.assign(new Error('That took too long. Try again.'), { code: 'TIMEOUT' }))
    }, timeoutMs)
    pending.set(id, { resolve, reject, timer })
    window.bridge.writeWorkerIPC(WORKER, JSON.stringify({ id, type, payload }))
  })
}