const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { Vault, VaultError } = require('../workers/vault')
const { MAX_FILE_BYTES } = require('../workers/entries')

const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'carrots-test-'))

async function openVault(t, dir = tmpDir(), name = 'Device test') {
  const vault = new Vault(dir, name)
  await vault.open()
  t.after(() => vault.close())
  return vault
}

async function rejectsWith(promise, code) {
  await assert.rejects(promise, (err) => err instanceof VaultError && err.code === code)
}

test('a new stash is empty', async (t) => {
  const vault = await openVault(t)
  assert.deepEqual(await vault.list(), [])
})

test('addNote stores a note with who and when', async (t) => {
  const vault = await openVault(t)
  const key = await vault.addNote('  wifi password  ', 'carrots123')
  const [entry] = await vault.list()
  assert.equal(entry.key, key)
  assert.equal(entry.type, 'note')
  assert.equal(entry.title, 'wifi password')
  assert.equal(entry.body, 'carrots123')
  assert.equal(entry.from, 'Device test')
  assert.equal(typeof entry.at, 'number')
})

test('addNote rejects empty text', async (t) => {
  const vault = await openVault(t)
  await rejectsWith(vault.addNote('   '), 'EMPTY')
  await rejectsWith(vault.addNote(''), 'EMPTY')
  assert.deepEqual(await vault.list(), [])
})

test('list returns newest first', async (t) => {
  const vault = await openVault(t)
  await vault.addNote('first')
  await new Promise((resolve) => setTimeout(resolve, 2))
  await vault.addNote('second')
  assert.deepEqual(
    (await vault.list()).map((e) => e.title),
    ['second', 'first']
  )
})

test('addFile stores bytes that getFile returns unchanged', async (t) => {
  const vault = await openVault(t)
  const bytes = Buffer.from('hello carrots')
  const key = await vault.addFile('hello.txt', bytes)
  const [entry] = await vault.list()
  assert.equal(entry.type, 'file')
  assert.equal(entry.filename, 'hello.txt')
  assert.equal(entry.size, bytes.byteLength)
  assert.ok(Buffer.from(await vault.getFile(key)).equals(bytes))
})

test('addFile rejects files over the limit', async (t) => {
  const vault = await openVault(t)
  await rejectsWith(vault.addFile('big.bin', Buffer.alloc(MAX_FILE_BYTES + 1)), 'TOO_BIG')
})

test('getFile on a note or missing key reports NO_FILE', async (t) => {
  const vault = await openVault(t)
  const noteKey = await vault.addNote('just text')
  await rejectsWith(vault.getFile(noteKey), 'NO_FILE')
  await rejectsWith(vault.getFile('missing'), 'NO_FILE')
})

test('remove deletes an entry', async (t) => {
  const vault = await openVault(t)
  const key = await vault.addNote('temporary')
  await vault.remove(key)
  assert.deepEqual(await vault.list(), [])
})

test('onChange pushes the new list after an add', async (t) => {
  const vault = await openVault(t)
  const changed = new Promise((resolve) => vault.onChange(resolve))
  await vault.addNote('watch me')
  const entries = await changed
  assert.deepEqual(
    entries.map((e) => e.title),
    ['watch me']
  )
})

test('entries survive closing and reopening', async (t) => {
  const dir = tmpDir()
  const first = new Vault(dir, 'Device test')
  await first.open()
  await first.addNote('still here')
  await first.close()
  const second = await openVault(t, dir)
  assert.deepEqual(
    (await second.list()).map((e) => e.title),
    ['still here']
  )
})

test('createInvite returns an invite and expiry; cancelInvite stops it', async (t) => {
  const vault = await openVault(t)
  const { invite, expiresAt } = await vault.createInvite({ onJoined() {}, onExpired() {} })
  assert.equal(typeof invite, 'string')
  assert.ok(invite.length > 40)
  assert.ok(expiresAt > Date.now())
  await vault.cancelInvite()
  assert.equal(vault.joinPoll, null)
  assert.equal(vault.expiryTimer, null)
})

test('join gives up with JOIN_TIMEOUT when nobody answers', async () => {
  const vault = await openVaultForInvite()
  const { invite } = await vault.createInvite({ onJoined() {}, onExpired() {} })
  await vault.close()
  await rejectsWith(Vault.join(tmpDir(), invite, 'Device late', 3000), 'JOIN_TIMEOUT')
})

test(
  'a second device pairs and sees live changes (uses the public DHT)',
  { skip: !process.env.CARROTS_NETWORK_TESTS, timeout: 120000 },
  async (t) => {
    const host = await openVault(t, tmpDir(), 'Device host')
    await host.addNote('before pairing')
    const joined = new Promise((resolve) =>
      host.createInvite({ onJoined: resolve, onExpired() {} }).then(({ invite }) => {
        host.invite = invite
      })
    )
    while (!host.invite) await new Promise((resolve) => setTimeout(resolve, 50))

    const guest = await Vault.join(tmpDir(), host.invite, 'Device guest')
    t.after(() => guest.close())
    await joined

    const synced = async (vault, title) => {
      for (let i = 0; i < 100; i++) {
        if ((await vault.list()).some((e) => e.title === title)) return
        await new Promise((resolve) => setTimeout(resolve, 100))
      }
      assert.fail(`${title} never synced`)
    }
    await synced(guest, 'before pairing')
    await guest.addNote('from guest')
    await synced(host, 'from guest')
  }
)

async function openVaultForInvite() {
  const vault = new Vault(tmpDir(), 'Device host')
  await vault.open()
  return vault
}
