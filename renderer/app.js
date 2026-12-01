import { handleIncoming, request, on } from './ipc.js'
import { REQ, PUSH } from './protocol.js'

const bridge = window.bridge
const decoder = new TextDecoder('utf-8')

document.getElementById('v').innerText += bridge.pkg().version

function showUpdateReady() {
  document.getElementById('v').innerText = 'Update ready!'
  const btn = document.getElementById('update-btn')
  btn.style.display = 'inline-block'
  btn.onclick = async () => {
    btn.disabled = true
    btn.innerText = 'Updating...'
    try {
      await bridge.applyUpdate()
      await bridge.appAfterUpdate()
    } catch (err) {
      document.getElementById('v').innerText = 'Update failed: ' + err.message
      btn.style.display = 'none'
    }
  }
}

function onWorkerUpdaterEvent(name) {
  if (name === 'updating') {
    document.getElementById('v').innerText = 'UPDATING...'
    return
  }
  if (name === 'updated') showUpdateReady()
}

// pocket-drop: temporary checkpoint, replaced by the stash screen in stage 2
async function boot() {
  on(PUSH.ENTRIES_CHANGED, ({ entries }) => console.log('entries changed', entries.length))
  try {
    console.log('opened', await request(REQ.OPEN, { deviceName: 'dev-test' }))
    await request(REQ.ADD_NOTE, { title: 'hello ' + new Date().toISOString() })
    console.log('after add', await request(REQ.LIST))
  } catch (err) {
    console.error('boot failed', err)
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
  if (handleIncoming(message)) return // pocket-drop: JSON replies and pushes

  console.log('worker ipc', '[', workers.main, ']:', message)
  onWorkerUpdaterEvent(message)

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