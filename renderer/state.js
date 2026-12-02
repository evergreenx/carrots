// renderer/state.js
const state = {
  entries: [],
  freshKeys: new Set(),
  deviceName: ''
}
const subscribers = new Set()

export const setDeviceName = (name) => {
  state.deviceName = name
}

export const getState = () => state

export const subscribe = (cb) => {
  subscribers.add(cb)
  return () => subscribers.delete(cb)
}

export function setEntries(next, { markNew = false } = {}) {
  const known = new Set(state.entries.map((e) => e.key))
  state.freshKeys = new Set(markNew ? next.filter((e) => !known.has(e.key)).map((e) => e.key) : [])
  state.entries = next
  subscribers.forEach((cb) => cb(state))
}
