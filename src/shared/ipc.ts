// Central list of IPC channel names, shared by main and preload so they can't drift.
export const IPC = {
  accountsList: 'accounts:list',
  accountsAdd: 'accounts:add',
  accountsRemove: 'accounts:remove',
  platformsList: 'platforms:list',
  viewShow: 'view:show',
  viewSetBounds: 'view:setBounds',
  viewHide: 'view:hide',
  postFillDraft: 'post:fillDraft'
} as const
