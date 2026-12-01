// renderer/protocol.js  (ESM copy, keep in sync with the worker's)
export const REQ = {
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
export const PUSH = { ENTRIES_CHANGED: 'entries:changed' }