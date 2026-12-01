// workers/entries.js
const MAX_FILE_BYTES = 6 * 1024 * 1024

const makeKey = () =>
  `${String(Date.now()).padStart(13, '0')}-${Math.random().toString(36).slice(2, 8)}`

const encode = (entry) => JSON.stringify(entry)

function decode (key, raw) {
  try {
    return { key, ...JSON.parse(raw) }
  } catch {
    return { key, type: 'note', title: 'Unreadable entry', body: '', corrupt: true }
  }
}

module.exports = { MAX_FILE_BYTES, makeKey, encode, decode }