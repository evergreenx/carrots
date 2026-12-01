// renderer/state.js
const state = {
  entries: [],
  freshKeys: new Set(),
  deviceName: loadDeviceName()
}
const subscribers = new Set()

function loadDeviceName () {
  try {
    let name = localStorage.getItem('deviceName')
    if (!name) {
      name = `Device ${Math.random().toString(36).slice(2, 6)}`
      localStorage.setItem('deviceName', name)
    }
    return name
  } catch {
    return 'This device'
  }
}

export const getState = () => state

export const subscribe = (cb) => {
  subscribers.add(cb)
  return () => subscribers.delete(cb)
}

export function setEntries (next, { markNew = false } = {}) {
  const known = new Set(state.entries.map((e) => e.key))
  state.freshKeys = new Set(markNew ? next.filter((e) => !known.has(e.key)).map((e) => e.key) : [])
  state.entries = next
  subscribers.forEach((cb) => cb(state))
}