// workers/vault.js
const Autopass = require('autopass')
const Corestore = require('corestore')
const b4a = require('b4a')
const { encode, decode, makeKey, MAX_FILE_BYTES } = require('./entries')

class VaultError extends Error {
  constructor (code, message) {
    super(message)
    this.code = code
  }
}

class Vault {
  constructor (dir, deviceName) {
    this.dir = dir
    this.deviceName = deviceName
    this.store = null
    this.pass = null
    this.listeners = new Set()
    this.timer = null
  }

  async open () {
    this.store = new Corestore(this.dir)
    this.pass = new Autopass(this.store)
    await this.pass.ready()
    this.pass.on('update', () => this.#scheduleChange())
  }

  onChange (cb) {
    this.listeners.add(cb)
    return () => this.listeners.delete(cb)
  }

  #scheduleChange () {
    clearTimeout(this.timer)
    this.timer = setTimeout(async () => {
      try {
        const entries = await this.list()
        for (const cb of this.listeners) cb(entries)
      } catch (err) {
        console.error('change listener failed', err)
      }
    }, 100)
  }

  async list () {
    const out = []
    for await (const rec of this.pass.list()) {
      // Log the first rec once: the exact record shape isn't confirmed.
      out.push(decode(rec.key, rec.value))
    }
    return out.sort((a, b) => b.key.localeCompare(a.key))
  }

  async addNote (title, body) {
    if (!title || !title.trim()) throw new VaultError('EMPTY', 'Enter something to drop.')
    const key = makeKey()
    await this.pass.add(key, encode({
      type: 'note', title: title.trim(), body: body || '', from: this.deviceName, at: Date.now()
    }))
    return key
  }

  async addFile (filename, bytes) {
    if (bytes.byteLength > MAX_FILE_BYTES) {
      throw new VaultError('TOO_BIG', "That file's over 6 MB.")
    }
    const key = makeKey()
    await this.pass.add(key, encode({
      type: 'file', title: filename, filename, size: bytes.byteLength,
      from: this.deviceName, at: Date.now()
    }), bytes)
    return key
  }

  async getFile (key) {
    const rec = await this.pass.get(key)
    if (!rec || !rec.file) throw new VaultError('NO_FILE', "That file isn't here anymore.")
    return rec.file
  }

  remove (key) {
    return this.pass.remove(key)
  }

  async close () {
    clearTimeout(this.timer)
    if (this.pass) await this.pass.close()
    if (this.store) await this.store.close()
  }
}

module.exports = { Vault, VaultError }