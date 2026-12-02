<p align="center"><img src="docs/logo.png" alt="Carrots logo" width="120"></p>

# Carrots

A private stash that follows you across your own devices. No account, no server.

Type a note or drop a file on one device and it shows up on every device you've paired, live, peer to peer. Carrots is a desktop UI on top of [Autopass](https://github.com/holepunchto/autopass), built with Electron, `pear-runtime` and a Bare worker.

## Screenshots

| Welcome                             | Stash                                                       |
| ----------------------------------- | ----------------------------------------------------------- |
| ![Welcome screen](docs/welcome.png) | ![Stash with notes and files](docs/stash.png)               |
| **Invite a device**                 | **Live update from another device**                         |
| ![Invite screen](docs/invite.png)   | ![Toast for a note from another device](docs/live-sync.png) |

## The idea

Autopass is usually shown as a password manager. Carrots uses it as a **personal handoff layer**: the place you drop "that thing I need on my other machine". That might be a Wi-Fi password, a link, a code snippet or a PDF. It works like AirDrop for your own devices, except it also works across operating systems and networks, and entries stay until you remove them.

Where this could go next:

- **Expiring drops:** entries that remove themselves after N minutes, for one-time secrets.
- **Device inbox:** send a drop to one specific device instead of all of them.

## Features

| Feature                                             | Autopass API                                                |
| --------------------------------------------------- | ----------------------------------------------------------- |
| Create a stash                                      | `new Autopass(corestore)`                                   |
| Add a note                                          | `pass.add(key, value)`                                      |
| Add a file (up to 6 MB)                             | `pass.add(key, value, file)`                                |
| List entries                                        | `pass.list()`                                               |
| Remove an entry                                     | `pass.remove(key)`                                          |
| Download a file                                     | `pass.get(key).file`                                        |
| Live updates and "Device X dropped Y" toasts        | `pass.on('update')`                                         |
| Invite a device (10-minute invite with a countdown) | `pass.createInvite()` / `pass.deleteInvite()`               |
| Join with an invite                                 | `Autopass.pair(store, invite).finished()`                   |
| Detect when a device joins                          | Polls `pass.listWriters()`, because Autopass emits no event |

## How it fits together

```
renderer/  (UI, ES modules, no framework)
  screens/      welcome · stash · invite · join
  components/   drop-zone · entry-row · link-strip · toast · logo
  styles/       tokens → base → layout → components → motion
  ipc.js        request/response over the worker pipe, with ids and timeouts
      │  JSON messages: { id, type, payload } → { id, ok, data | error }
electron/main.js  starts the Bare worker and pipes bytes (no app logic)
      │
workers/  (Bare)
  main.js       request handlers, keyed by the shared protocol constants
  vault.js      wraps Autopass: entries, invites, joining, change events
  entries.js    entry encoding and time-sortable keys
  profile.js    per-install device name and stash folder
  protocol.js   request and push message names
```

### Error handling

- Every worker failure becomes a typed `VaultError { code, message }`. The UI shows the message as a toast or an inline error, never a stack trace.
- Requests from the UI time out, so a stuck worker can't freeze the app.
- Each join attempt gets its own folder. A failed join can't corrupt an existing stash, and the folder is deleted afterwards.
- Invites are checked locally before connecting, so a mistyped invite fails straight away.

## Run it

Use npm only; pnpm breaks the Forge config.

```sh
npm run install:all        # on macOS: npm run install:mac
npm start                  # device 1
npm start -- --storage /tmp/carrots-2   # device 2, with separate storage
```

To try it:

1. On device 1, choose **Create a stash**, then **Invite a device**, then **Copy invite**.
2. On device 2, choose **Join with an invite** and paste the invite.
3. Drop notes or files on either device and watch them appear on the other.

## Share

Carrots ships as a Pear app. It's staged and shared as described in [Sharing a Pear app](https://docs.pears.com/guide/sharing-a-pear-app).

Pear link: `pear://qbnoqoqw1mtnfahf5y6qo1bx3d5ntyzay9yi498gmyrucsf57zxy`

The link carries the Windows installer (`Carrots.msix`) and delivers updates peer to peer.

## Tested

| Scenario                                                | Result                               |
| ------------------------------------------------------- | ------------------------------------ |
| Live add and remove between 2 devices                   | About 0.2 s                          |
| File drop, sync and download (byte-for-byte)            | Pass                                 |
| File over 6 MB                                          | Rejected with a toast                |
| Pairing a 2nd, 3rd and 4th device                       | About 2.5 s each; full history syncs |
| A device that didn't create the stash invites a new one | Pass                                 |
| Offline device catches up on reopen                     | Pass                                 |
| Restart keeps data and screen                           | Pass                                 |
| Cancelled, used or garbage invite                       | Clear error                          |
| Packaged build (`npm run package`) boots the worker     | Pass                                 |

## Tests

```sh
npm test                                   # 16 tests, about 40 s, offline-safe
CARROTS_NETWORK_TESTS=1 npm test           # also pairs two devices over the public DHT
```

- `test/entries.test.js` covers key ordering, encoding, and handling of corrupt entries.
- `test/vault.test.js` runs the real Autopass on throwaway folders. It covers adding, listing (newest first), removing, files (bytes round-trip, the 6 MB limit, missing files), empty-input errors, the `onChange` push, persistence across restart, the invite lifecycle, join timeout, and two-device pairing with live sync.

The tests use Node's built-in `node:test`, so they add no dependencies.

## How AI was used

I designed and built Carrots myself. I used AI mostly for research and for help when I got stuck.

- **Understanding Autopass:** its core idea (a multi-writer store that your devices pair into) and how it's packaged as a module. I also used it to see how its API (add, remove, list, update events, files, invites and pairing) could drive a UI. For example, Autopass has no "device joined" event, so the vault polls `listWriters()`.
- **Reading the docs:** going through the Autopass, Pear and Bare docs to see how the pieces connect.
- **Fixing errors:**
  - _Two instances shared one device name._ Identity moved into a profile file inside each instance's own storage folder.
  - _Joins timed out_ ("Couldn't reach your other device"). A network check with `hyperdht` found 66 nodes and `firewalled: true`. I raised the join timeout to 90 s and the request timeout to 100 s, and joins worked after that.
  - _"Create stash" failed in instance B with `DECODING_ERROR` after a failed join_, because both used the same folder. Each join attempt now gets its own `joined-<timestamp>` folder, and B's corrupted `autopass` folder was deleted.
  - _Smaller fixes:_ lint and formatting failures, invite validation so garbage invites fail instantly, deleting folders left by failed joins, and copy that only made sense with two devices.
- **Writing tests:** the tests in `test/`.

## Known gaps and how to close them

| Gap                                               | Fix                                                                                                                                                               |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The Devices sidebar shows only this device        | Store each device name as an entry (`device:<writerKey>`) when it joins, then list those entries.                                                                 |
| "Synced just now" is fixed text                   | Use the time of the last `update` event and the swarm's connection count to show "Synced 2m ago" or "Offline".                                                    |
| An already-used invite waits for the 90 s timeout | Shorten the timeout and add an "it's been a while, still trying" message after 15 s.                                                                              |
| No toast when another device removes an entry     | Compare keys in the `ENTRIES_CHANGED` handler and skip removals this device started.                                                                              |
| Notes are a single line                           | Add an expanding text area. `addNote(title, body)` already supports a body.                                                                                       |
| No way to reset or remove a device                | Add "Leave stash": close the vault, delete its folder, and reset `hasStash` in the profile. Removing another device's write access needs Autopass `removeWriter`. |

## Scripts

```sh
npm test          # unit and integration tests
npm run lint      # prettier --check . && lunte (same as CI)
npm run format    # fix formatting
npm run package   # packaged app in out/
npm run make      # installers
```
