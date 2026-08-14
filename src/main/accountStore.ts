import Store from 'electron-store'
import { randomUUID } from 'crypto'
import type { Account, DiscordChannel, PlatformId } from '../shared/types'

interface StoreShape {
  accounts: Account[]
}

// Only account metadata (id/platform/label/partition name) lives here. Login state
// itself is never touched by us — it's whatever cookies Chromium stored in that
// account's own persistent session partition, exactly like a separate browser profile.
const store = new Store<StoreShape>({
  name: 'accounts',
  defaults: { accounts: [] }
})

export function listAccounts(): Account[] {
  return store.get('accounts')
}

export function addAccount(platform: PlatformId, label: string): Account {
  const id = randomUUID().slice(0, 10)
  const account: Account = {
    id,
    platform,
    label: label.trim() || platform,
    partition: `persist:acct-${id}`,
    createdAt: Date.now()
  }
  const accounts = listAccounts()
  accounts.push(account)
  store.set('accounts', accounts)
  return account
}

export function removeAccount(id: string): void {
  const accounts = listAccounts().filter((a) => a.id !== id)
  store.set('accounts', accounts)
}

export function getAccount(id: string): Account | undefined {
  return listAccounts().find((a) => a.id === id)
}

export function touchAccountPosted(id: string): void {
  const accounts = listAccounts()
  const acct = accounts.find((a) => a.id === id)
  if (acct) {
    acct.lastPostedAt = Date.now()
    store.set('accounts', accounts)
  }
}

export function addChannel(accountId: string, label: string, url: string): Account | undefined {
  const accounts = listAccounts()
  const acct = accounts.find((a) => a.id === accountId)
  if (!acct) return undefined
  const channel: DiscordChannel = { id: randomUUID().slice(0, 10), label: label.trim() || url, url: url.trim() }
  acct.channels = [...(acct.channels ?? []), channel]
  store.set('accounts', accounts)
  return acct
}

export function removeChannel(accountId: string, channelId: string): Account | undefined {
  const accounts = listAccounts()
  const acct = accounts.find((a) => a.id === accountId)
  if (!acct) return undefined
  acct.channels = (acct.channels ?? []).filter((c) => c.id !== channelId)
  store.set('accounts', accounts)
  return acct
}
