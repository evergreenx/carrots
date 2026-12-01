import { handleIncoming, request, on } from './ipc.js'
import { REQ, PUSH } from './protocol.js'
import { getState, setEntries, setDeviceName } from './state.js'
import { mountWelcome } from './screens/welcome.js'
import { mountStash } from './screens/stash.js'
import { mountInvite } from './screens/invite.js'
import { mountJoin } from './screens/join.js'
import { toast } from './components/toast.js'

const bridge = window.bridge
const decoder = new TextDecoder('utf-8')
const app = document.getElementById('app')

const screens = {
  welcome: mountWelcome,
  stash: mountStash,
  invite: mountInvite,
  join: mountJoin
}

let unmount = null

function go (name) {
  if (unmount) unmount()
  unmount = screens[name](app, { go }) || null
}

async function boot () {
  on(PUSH.ENTRIES_CHANGED, ({ entries }) => {
    const { deviceName, entries: current } = getState()
    const known = new Set(current.map((e) => e.key))
    for (const e of entries) {
      if (!known.has(e.key) && e.from !== deviceName) toast(`${e.from} dropped ${e.title}`)
    }
    setEntries(entries, { markNew: true })
  })

  try {
    const profile = await request(REQ.GET_PROFILE)
    setDeviceName(profile.deviceName)
    if (profile.hasStash) {
      setEntries(await request(REQ.OPEN))
      go('stash')
    } else {
      go('welcome')
    }
  } catch (err) {
    app.textContent = err.message
  }
}

const workers = {
  main: '/workers/main.js'
}

bridge.startWorker(workers.main)
let workerReady = false

const offWorkerStdout = bridge.onWorkerStdout(workers.main, (data) => {
  console.log('worker stdout', '[', workers.main, ']:', decoder.decode(data))
})

const offWorkerStderr = bridge.onWorkerStderr(workers.main, (data) => {
  console.error('worker stderr', '[', workers.main, ']:', decoder.decode(data))
})

const offWorkerIpc = bridge.onWorkerIPC(workers.main, (data) => {
  const message = decoder.decode(data)
  if (handleIncoming(message)) return

  console.log('worker ipc', '[', workers.main, ']:', message)

  if (!workerReady) {
    workerReady = true
    boot()
  }
})

const offWorkerExit = bridge.onWorkerExit(workers.main, (code) => {
  console.log('Worker exited with code', code)
  offWorkerStdout()
  offWorkerStderr()
  offWorkerIpc()
  offWorkerExit()
})