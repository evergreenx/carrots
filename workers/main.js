// https://github.com/holepunchto/hello-pear-worker v1.2.0

const PearRuntime = require('pear-runtime') // pear-runtime on desktop; pear-mobile on mobile
const Hyperswarm = require('hyperswarm')
const Corestore = require('corestore')
const goodbye = require('graceful-goodbye')
const FramedStream = require('framed-stream')
const path = require('bare-path')
const dir = require('bare-storage')
const { isBareKit } = require('which-runtime')
const b4a = require('b4a')
const { Vault, VaultError } = require('./vault')
const { REQ, PUSH } = require('./protocol')
const profile = require('./profile')

// mobile doesn't have the executable path (argv[0])
// and the worker entry path (argv[1]) in the workers argv‘s
// ... to reuse the same worker in all platforms this logic is needed
const argv = (index) => Bare.argv[index + (isBareKit ? 0 : 2)]

const updaterConfig = {
  updates: argv(0) !== 'false',
  version: argv(1),
  upgrade: argv(2),
  name: argv(3),
  dir: argv(4) || dir.persistent(), // argv[4] is undefined in mobile
  app: argv(5) // argv[5] is undefined in mobile
}

const pipe = new FramedStream(Bare.IPC)
const store = new Corestore(path.join(updaterConfig.dir, 'pear-runtime', 'corestore'))
const swarm = new Hyperswarm()
const pear = new PearRuntime({ ...updaterConfig, swarm, store })

pear.updater.on('error', (err) => pipe.write('updater-error ' + err.message))

if (updaterConfig.updates !== false) {
  swarm.on('connection', (connection) => store.replicate(connection))
  swarm.join(pear.updater.drive.core.discoveryKey, {
    client: true,
    server: false
  })
}

// An append on the app's drive doesn't check for an update straight away: the
// updater defers it by a random delay of up to an hour (see PearRuntimeUpdater)
// so that a released fleet doesn't hit the seeder all at once. Forward the
// delay so the app can say it is waiting rather than look inert — without it,
// a staged update is indistinguishable from a broken updater for up to an hour.
pear.updater.on('update-scheduled', (delay) => pipe.write('update-scheduled ' + delay))
pear.updater.on('updating', () => pipe.write('updating'))
pear.updater.on('updated', () => pipe.write('updated'))
pear.on('minver-required', () => pipe.write('minver-required')) // for mobile store update notification

// Carrots: stash requests from the renderer ----------------------------------

let vault = null
const send = (msg) => pipe.write(JSON.stringify(msg))

const storageDir = () => updaterConfig.dir
const stashPath = (folder) => path.join(updaterConfig.dir, folder)

function requireVault () {
  if (!vault) throw new VaultError('NOT_OPEN', 'Your stash is still opening. Try again.')
  return vault
}

async function openVault (deviceName, folder) {
  if (vault) await vault.close()
  vault = new Vault(stashPath(folder), deviceName)
  await vault.open()
  vault.onChange((entries) => send({ type: PUSH.ENTRIES_CHANGED, entries }))
}

const handlers = {
  [REQ.GET_PROFILE]: () => profile.ensure(storageDir()),

  [REQ.CREATE_STASH]: async () => {
    const { deviceName, stashFolder } = profile.ensure(storageDir())
    await openVault(deviceName, stashFolder)
    profile.markHasStash(storageDir())
    return vault.list()
  },

  [REQ.OPEN]: async () => {
    const { deviceName, stashFolder } = profile.ensure(storageDir())
    await openVault(deviceName, stashFolder)
    return vault.list()
  },

  [REQ.LIST]: () => requireVault().list(),
  [REQ.ADD_NOTE]: ({ title, body }) => requireVault().addNote(title, body),
  [REQ.ADD_FILE]: ({ filename, b64 }) => requireVault().addFile(filename, b4a.from(b64, 'base64')),
  [REQ.GET_FILE]: async ({ key }) => b4a.toString(await requireVault().getFile(key), 'base64'),
  [REQ.REMOVE]: ({ key }) => requireVault().remove(key),

  [REQ.CREATE_INVITE]: () =>
    requireVault().createInvite({
      onJoined: () => send({ type: PUSH.INVITE_JOINED }),
      onExpired: () => send({ type: PUSH.INVITE_EXPIRED })
    }),

  [REQ.CANCEL_INVITE]: () => requireVault().cancelInvite(),

  [REQ.JOIN]: async ({ invite }) => {
    if (!invite || !invite.trim()) throw new VaultError('EMPTY', 'Paste an invite first.')
    const { deviceName } = profile.ensure(storageDir())
    const folder = `joined-${Date.now()}`
    if (vault) await vault.close()
    vault = await Vault.join(stashPath(folder), invite.trim(), deviceName)
    vault.onChange((entries) => send({ type: PUSH.ENTRIES_CHANGED, entries }))
    profile.markHasStash(storageDir(), folder)
    return vault.list()
  }
}

async function handleRequest (raw) {
  let req
  try {
    req = JSON.parse(raw)
  } catch {
    pipe.write('unknown-message ' + raw.slice(0, 80))
    return
  }
  const { id, type, payload } = req
  try {
    const handler = handlers[type]
    if (!handler) throw new VaultError('UNKNOWN', 'Unknown request.')
    send({ id, ok: true, data: await handler(payload || {}) })
  } catch (err) {
    console.error(err)
    send({
      id,
      ok: false,
      error: {
        code: err.code || 'INTERNAL',
        message: err instanceof VaultError ? err.message : 'Something went wrong. Try again.'
      }
    })
  }
}

// ----------------------------------------------------------------------------

goodbye(async () => {
  if (vault) await vault.close()
  await swarm.destroy()
  await pear.close()
  await store.close()
})

pipe.on('data', async (data) => {
  const message = data.toString()
  if (message.startsWith('{')) return handleRequest(message)

  if (message !== 'pear:applyUpdate') {
    pipe.write('unknown-message ' + message)
    return
  }

  try {
    await pear.ready()
    await pear.updater.applyUpdate()
    pipe.write('pear:updateApplied')
  } catch (err) {
    pipe.write('pear:updateFailed ' + err.message)
  }
})

pipe.write('Hello from worker')