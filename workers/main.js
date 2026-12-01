// https://github.com/holepunchto/hello-pear-worker v1.2.0

const PearRuntime = require('pear-runtime') // pear-runtime on desktop; pear-mobile on mobile
const Hyperswarm = require('hyperswarm')
const Corestore = require('corestore')
const goodbye = require('graceful-goodbye')
const FramedStream = require('framed-stream')
const path = require('bare-path')
const dir = require('bare-storage')
const { isBareKit } = require('which-runtime')
const b4a = require('b4a') // pocket-drop
const { Vault, VaultError } = require('./vault') // pocket-drop
const { REQ, PUSH } = require('./protocol') // pocket-drop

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

// pocket-drop: stash requests from the renderer ------------------------------

let vault = null
const send = (msg) => pipe.write(JSON.stringify(msg))

function requireVault () {
  if (!vault) throw new VaultError('NOT_OPEN', 'Your stash is still opening. Try again.')
  return vault
}

const handlers = {
  [REQ.OPEN]: async ({ deviceName }) => {
    if (vault) await vault.close()
    vault = new Vault(path.join(updaterConfig.dir, 'autopass'), deviceName)
    await vault.open()
    vault.onChange((entries) => send({ type: PUSH.ENTRIES_CHANGED, entries }))
    return vault.list()
  },
  [REQ.LIST]: () => requireVault().list(),
  [REQ.ADD_NOTE]: ({ title, body }) => requireVault().addNote(title, body),
  [REQ.ADD_FILE]: ({ filename, b64 }) => requireVault().addFile(filename, b4a.from(b64, 'base64')),
  [REQ.GET_FILE]: async ({ key }) => b4a.toString(await requireVault().getFile(key), 'base64'),
  [REQ.REMOVE]: ({ key }) => requireVault().remove(key)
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
  if (vault) await vault.close() // pocket-drop
  await swarm.destroy()
  await pear.close()
  await store.close()
})

pipe.on('data', async (data) => {
  const message = data.toString()
  if (message.startsWith('{')) return handleRequest(message) // pocket-drop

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