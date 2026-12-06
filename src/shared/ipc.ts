// Central list of IPC channel names, shared by main and preload so they can't drift.
export const IPC = {
  accountsList: 'accounts:list',
  accountsAdd: 'accounts:add',
  accountsRemove: 'accounts:remove',
  accountsCheckSession: 'accounts:checkSession',
  accountsAddChannel: 'accounts:addChannel',
  accountsRemoveChannel: 'accounts:removeChannel',
  platformsList: 'platforms:list',
  viewShow: 'view:show',
  viewSetBounds: 'view:setBounds',
  viewHide: 'view:hide',
  viewGetCurrentPage: 'view:getCurrentPage',
  postFillDraft: 'post:fillDraft',
  updateStatus: 'update:status',
  updateCheck: 'update:check',
  updateInstall: 'update:install',
  openExternal: 'app:openExternal',
  // Main → renderer only: the update status changed.
  updateStatusChanged: 'update:status-changed',
  // Main → renderer only (no invoke/handle pair): fired when the tray's "New
  // Post" action is used.
  trayNewPost: 'tray:new-post'
} as const
