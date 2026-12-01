// workers/protocol.js
const REQ = {
  OPEN: 'vault:open',
  LIST: 'entries:list',
  ADD_NOTE: 'entries:add-note',
  ADD_FILE: 'entries:add-file',
  REMOVE: 'entries:remove',
  GET_FILE: 'entries:get-file',
  CREATE_INVITE: 'invite:create',
  CANCEL_INVITE: 'invite:cancel',
  JOIN: 'invite:join'
}
const PUSH = { ENTRIES_CHANGED: 'entries:changed' }

module.exports = { REQ, PUSH }