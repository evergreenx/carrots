const Autopass = require('autopass')
const Corestore = require('corestore')
const { encode, decode, makeKey, MAX_FILE_BYTES } = require('./entries')

const INVITE_TTL_MS = 10 * 60 * 1000
const WRITER_POLL_MS = 1500
const JOIN_TIMEOUT_MS = 90000

class VaultError extends Error {
  constructor(code, message) {
    super(message)
    this.code = code
  }
}

class Vault {
  constructor(dir, deviceName) {
    this.dir = dir
    this.deviceName = deviceName
    this.store = null
    this.pass = null
    this.listeners = new Set()
    this.changeTimer = null
    this.expiryTimer = null
    this.joinPoll = null
  }

  async open() {
    this.store = new Corestore(this.dir)
    this.pass = new Autopass(this.store)
    await this.pass.ready()
    this.#watch()
  }

  #watch() {
    this.pass.on('update', () => this.#scheduleChange())
  }

  onChange(cb) {
    this.listeners.add(cb)
    return () => this.listeners.delete(cb)
  }

  #scheduleChange() {
    clearTimeout(this.changeTimer)
    this.changeTimer = setTimeout(async () => {
      try {
        const entries = await this.list()
        for (const cb of this.listeners) cb(entries)
      } catch (err) {
        console.error('change listener failed', err)
      }
    }, 100)
  }

  async list() {
    const out = []
    for await (const rec of this.pass.list()) {
      // Log the first rec once: the exact record shape isn't confirmed.
      out.push(decode(rec.key, rec.value))
    }
    return out.sort((a, b) => b.key.localeCompare(a.key))
  }

  async addNote(title, body) {
    if (!title || !title.trim()) throw new VaultError('EMPTY', 'Enter something to drop.')
    const key = makeKey()
    await this.pass.add(
      key,
      encode({
        type: 'note',
        title: title.trim(),
        body: body || '',
        from: this.deviceName,
        at: Date.now()
      })
    )
    return key
  }

  async addFile(filename, bytes) {
    if (bytes.byteLength > MAX_FILE_BYTES) {
      throw new VaultError('TOO_BIG', "That file's over 6 MB.")
    }
    const key = makeKey()
    await this.pass.add(
      key,
      encode({
        type: 'file',
        title: filename,
        filename,
        size: bytes.byteLength,
        from: this.deviceName,
        at: Date.now()
      }),
      bytes
    )
    return key
  }

  async getFile(key) {
    const rec = await this.pass.get(key)
    if (!rec || !rec.file) throw new VaultError('NO_FILE', "That file isn't here anymore.")
    return rec.file
  }

  remove(key) {
    return this.pass.remove(key)
  }

  // Invites: Autopass never expires them, so the vault enforces the 10 minutes itself.
  async createInvite(hooks) {
    await this.cancelInvite()
    const baseline = await this.#countWriters()
    const invite = await this.pass.createInvite()
    const expiresAt = Date.now() + INVITE_TTL_MS

    this.expiryTimer = setTimeout(async () => {
      await this.cancelInvite()
      hooks.onExpired()
    }, INVITE_TTL_MS)

    // Autopass emits nothing when a device pairs, so watch the writers list instead.
    this.joinPoll = setInterval(async () => {
      try {
        if ((await this.#countWriters()) > baseline) {
          await this.cancelInvite()
          hooks.onJoined()
        }
      } catch (err) {
        console.error('writer poll failed', err)
      }
    }, WRITER_POLL_MS)

    return { invite, expiresAt }
  }

  async cancelInvite() {
    clearTimeout(this.expiryTimer)
    clearInterval(this.joinPoll)
    this.expiryTimer = null
    this.joinPoll = null
    try {
      await this.pass.deleteInvite()
    } catch (err) {
      console.error('deleteInvite failed', err)
    }
  }

  async #countWriters() {
    const writers = []
    for await (const writer of this.pass.listWriters()) writers.push(writer)
    return writers.length
  }

  static async join(dir, invite, deviceName, timeoutMs = JOIN_TIMEOUT_MS) {
    const store = new Corestore(dir)
    const pair = Autopass.pair(store, invite, { name: deviceName })
    let timer
    const timeout = new Promise((resolve, reject) => {
      timer = setTimeout(
        () =>
          reject(
            new VaultError(
              'JOIN_TIMEOUT',
              "Couldn't reach your other device. Check the invite and try again."
            )
          ),
        timeoutMs
      )
    })
    try {
      const pass = await Promise.race([pair.finished(), timeout])
      await pass.ready()
      const vault = new Vault(dir, deviceName)
      vault.store = store
      vault.pass = pass
      vault.#watch()
      return vault
    } catch (err) {
      await pair.close().catch(() => {})
      await store.close().catch(() => {})
      if (err instanceof VaultError) throw err
      throw new VaultError('JOIN_FAILED', "That invite didn't work. Check it and try again.")
    } finally {
      clearTimeout(timer)
    }
  }

  async close() {
    clearTimeout(this.changeTimer)
    clearTimeout(this.expiryTimer)
    clearInterval(this.joinPoll)
    if (this.pass) await this.pass.close()
    if (this.store) await this.store.close()
  }
}

module.exports = { Vault, VaultError }
