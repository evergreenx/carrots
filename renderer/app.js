import { handleIncoming, request, on } from './ipc.js'
import { REQ, PUSH } from './protocol.js'
import { getState, setEntries } from './state.js'
import { mountStash } from './screens/stash.js'
import { toast } from './components/toast.js'

const bridge = window.bridge
const decoder = new TextDecoder('utf-8')

async function boot() {
  on(PUSH.ENTRIES_CHANGED, ({ entries }) => {
    const { deviceName, entries: current } = getState()
    const known = new Set(current.map((e) => e.key))
    for (const e of entries) {
      if (!known.has(e.key) && e.from !== deviceName) toast(`${e.from} dropped ${e.title}`)
    }
    setEntries(entries, { markNew: true })
  })

  const app = document.getElementById('app')
  try {
    setEntries(await request(REQ.OPEN, { deviceName: getState().deviceName }))
    mountStash(app)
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