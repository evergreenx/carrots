// Stores this instance's device name and where its stash lives, inside its own storage dir.
const fs = require('bare-fs')
const path = require('bare-path')

const DEFAULT_FOLDER = 'autopass'

const fileFor = (dir) => path.join(dir, 'carrots-profile.json')

function load (dir) {
  try {
    return JSON.parse(fs.readFileSync(fileFor(dir), 'utf8'))
  } catch {
    return null
  }
}

function save (dir, profile) {
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(fileFor(dir), JSON.stringify(profile))
}

function ensure (dir) {
  const existing = load(dir)
  if (existing) return { stashFolder: DEFAULT_FOLDER, ...existing }
  const profile = {
    deviceName: `Device ${Math.random().toString(36).slice(2, 6)}`,
    hasStash: false,
    stashFolder: DEFAULT_FOLDER
  }
  save(dir, profile)
  return profile
}

function markHasStash (dir, stashFolder) {
  const current = ensure(dir)
  save(dir, { ...current, hasStash: true, stashFolder: stashFolder || current.stashFolder })
}

module.exports = { ensure, markHasStash }