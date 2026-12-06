import { Box, Button, Field, Flex, Grid, HStack, Heading, Input, Text, VStack } from '@chakra-ui/react'
import { useCallback, useEffect, useState } from 'react'
import type { Account, PlatformDef, PlatformId } from '@shared/types'
import { SessionPanel } from '../components/SessionPanel'
import { PlatformIcon } from '../components/PlatformIcon'
import { AccountCard } from '../components/AccountCard'
import { ChannelsModal } from '../components/ChannelsModal'
import { AddChannelModal } from '../components/AddChannelModal'
import { toaster } from '../components/ui/toaster'

interface AccountsPageProps {
  accounts: Account[]
  platforms: PlatformDef[]
  onAccountsChanged: () => void
}

export function AccountsPage({ accounts, platforms, onAccountsChanged }: AccountsPageProps): React.JSX.Element {
  const [platformId, setPlatformId] = useState<PlatformId | ''>('')
  const [label, setLabel] = useState('')
  const [openAccountId, setOpenAccountId] = useState<string | null>(null)
  const [sessionStatus, setSessionStatus] = useState<Record<string, boolean>>({})
  const [channelsAccountId, setChannelsAccountId] = useState<string | null>(null)
  const [channelCapture, setChannelCapture] = useState<{ accountId: string; url: string; suggested: string } | null>(
    null
  )

  useEffect(() => {
    if (platforms.length && !platformId) setPlatformId(platforms[0].id)
  }, [platforms, platformId])

  const refreshSessionStatus = useCallback(async (ids: string[]) => {
    const entries = await Promise.all(
      ids.map(async (id) => [id, await window.api.accounts.checkSession(id)] as const)
    )
    setSessionStatus((prev) => ({ ...prev, ...Object.fromEntries(entries) }))
  }, [])

  // Re-check whenever the account list changes, and again once the login panel
  // for an account is closed — that's the moment a fresh sign-in most likely
  // just happened.
  useEffect(() => {
    refreshSessionStatus(accounts.map((a) => a.id))
  }, [accounts, refreshSessionStatus])

  const platformOf = (id: PlatformId): PlatformDef | undefined => platforms.find((p) => p.id === id)
  const openAccount = accounts.find((a) => a.id === openAccountId) ?? null
  const channelsAccount = accounts.find((a) => a.id === channelsAccountId) ?? null

  async function handleAdd(): Promise<void> {
    if (!platformId) return
    await window.api.accounts.add(platformId, label)
    setLabel('')
    onAccountsChanged()
  }

  async function handleRemove(id: string): Promise<void> {
    if (openAccountId === id) setOpenAccountId(null)
    await window.api.accounts.remove(id)
    onAccountsChanged()
    toaster.create({ title: 'Account removed', description: 'Its stored session was cleared too.', type: 'info' })
  }

  function closePanel(accountId: string): void {
    setOpenAccountId(null)
    refreshSessionStatus([accountId])
  }

  async function handleAddCurrentChannel(account: Account): Promise<void> {
    const page = await window.api.view.getCurrentPage(account.id)
    if (!page?.url) {
      toaster.create({ title: 'Could not read the current page', type: 'error' })
      return
    }
    const suggested = page.title?.replace(/^Discord\s*[|·-]\s*/i, '').trim() || ''
    setChannelCapture({ accountId: account.id, url: page.url, suggested })
  }

  async function confirmAddChannel(label: string): Promise<void> {
    if (!channelCapture) return
    const updated = await window.api.accounts.addChannel(channelCapture.accountId, label, channelCapture.url)
    if (updated) {
      onAccountsChanged()
      toaster.create({ title: 'Channel added', description: label, type: 'success' })
    }
  }

  return (
    <Flex gap={6} h="full" minH={0}>
      {/* Narrow: just the add-account form, never competing with the account grid
          for space. Scrolls itself only in a very short window. */}
      <Box w="clamp(260px, 22vw, 340px)" flexShrink={0} minH={0} overflowY="auto">
        <Heading size="md" mb={3}>
          Add an account
        </Heading>
        <VStack align="stretch" gap={4} bg="gray.800" p={5} borderRadius="lg">
          <Field.Root>
            <Field.Label fontSize="sm">Platform</Field.Label>
            <HStack gap={3} wrap="wrap">
              {platforms.map((p) => {
                const isSelected = platformId === p.id
                return (
                  <VStack
                    key={p.id}
                    gap={1}
                    cursor="pointer"
                    role="button"
                    tabIndex={0}
                    onClick={() => setPlatformId(p.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        setPlatformId(p.id)
                      }
                    }}
                  >
                    <Box borderWidth="2px" borderColor={isSelected ? 'teal.400' : 'transparent'} borderRadius="lg" p="2px">
                      <PlatformIcon platform={p.id} color={p.color} boxSize="40px" />
                    </Box>
                    <Text fontSize="xs" color={isSelected ? 'teal.300' : 'gray.400'}>
                      {p.name}
                    </Text>
                  </VStack>
                )
              })}
            </HStack>
          </Field.Root>
          <Field.Root>
            <Field.Label fontSize="sm">Label</Field.Label>
            <Input placeholder="e.g. Studio page" value={label} onChange={(e) => setLabel(e.target.value)} />
          </Field.Root>
          <Button colorPalette="teal" onClick={handleAdd} disabled={!platformId}>
            Add account
          </Button>
        </VStack>
      </Box>

      {/* Gets the whole rest of the page — full width and height, whether it's
          showing the account grid or a signed-in session. */}
      <Flex direction="column" flex="1" minH={0} minW={0}>
        {openAccount ? (
          <SessionPanel
            account={openAccount}
            mode="login"
            platformName={platformOf(openAccount.platform)?.name ?? openAccount.platform}
            onClose={() => closePanel(openAccount.id)}
            suspended={channelCapture !== null}
            headerActions={
              platformOf(openAccount.platform)?.supportsChannels ? (
                <Button size="xs" colorPalette="teal" variant="outline" onClick={() => handleAddCurrentChannel(openAccount)}>
                  Add current channel
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <Heading size="md" mb={3} flexShrink={0}>
              Your accounts
            </Heading>
            {accounts.length === 0 ? (
              <Text color="gray.500" fontSize="sm">
                No accounts yet — add one on the left.
              </Text>
            ) : (
              <Box overflowY="auto" flex="1" minH={0}>
                {/* Cards stretch to fill each row, so the grid spans the full width. */}
                <Grid templateColumns="repeat(auto-fit, minmax(190px, 1fr))" gap={4}>
                  {accounts.map((account) => (
                    <AccountCard
                      key={account.id}
                      account={account}
                      platform={platformOf(account.platform)}
                      signedIn={sessionStatus[account.id]}
                      onToggleOpen={() => setOpenAccountId(account.id)}
                      onRemove={() => handleRemove(account.id)}
                      onManageChannels={() => setChannelsAccountId(account.id)}
                    />
                  ))}
                </Grid>
              </Box>
            )}
          </>
        )}
      </Flex>

      {channelsAccount && (
        <ChannelsModal
          isOpen
          onClose={() => setChannelsAccountId(null)}
          account={channelsAccount}
          onChanged={() => onAccountsChanged()}
        />
      )}

      {channelCapture && (
        <AddChannelModal
          isOpen
          onClose={() => setChannelCapture(null)}
          url={channelCapture.url}
          suggestedLabel={channelCapture.suggested}
          onConfirm={confirmAddChannel}
        />
      )}
    </Flex>
  )
}
