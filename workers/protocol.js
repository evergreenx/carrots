const REQ = {
  GET_PROFILE: 'profile:get',
  CREATE_STASH: 'stash:create',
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
const PUSH = {
  ENTRIES_CHANGED: 'entries:changed',
  INVITE_JOINED: 'invite:joined',
  INVITE_EXPIRED: 'invite:expired'
}

module.exports = { REQ, PUSH }
