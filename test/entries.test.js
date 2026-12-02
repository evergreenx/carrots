const test = require('node:test')
const assert = require('node:assert/strict')
const { makeKey, encode, decode, MAX_FILE_BYTES } = require('../workers/entries')

test('makeKey sorts newest-last as strings and is unique', async () => {
  const first = makeKey()
  await new Promise((resolve) => setTimeout(resolve, 2))
  const second = makeKey()
  assert.ok(first < second)
  assert.notEqual(makeKey(), makeKey())
  assert.match(first, /^\d{13}-[a-z0-9]+$/)
})

test('encode and decode round-trip an entry with its key', () => {
  const entry = { type: 'note', title: 'wifi', body: 'carrots123', from: 'Device a', at: 1 }
  assert.deepEqual(decode('k1', encode(entry)), { key: 'k1', ...entry })
})

test('decode turns unreadable values into a flagged placeholder', () => {
  const entry = decode('k2', 'not json')
  assert.equal(entry.key, 'k2')
  assert.equal(entry.corrupt, true)
  assert.equal(entry.title, 'Unreadable entry')
})

test('file limit is 6 MB', () => {
  assert.equal(MAX_FILE_BYTES, 6 * 1024 * 1024)
})
