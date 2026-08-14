import {
  Box,
  Button,
  Flex,
  FormControl,
  FormLabel,
  HStack,
  Heading,
  Input,
  Text,
  VStack,
  Wrap,
  WrapItem,
  useToast
} from '@chakra-ui/react'
import { useCallback, useEffect, useState } from 'react'
import type { Account, PlatformDef, PlatformId } from '@shared/types'
import { SessionPanel } from '../components/SessionPanel'
import { PlatformIcon } from '../components/PlatformIcon'
import { AccountCard } from '../components/AccountCard'

interface AccountsPageProps {
  accounts: Account[]
  platforms: PlatformDef[]
  onAccountsChanged: () => void
}

export function AccountsPage({ accounts, platforms, onAccountsChanged }: AccountsPageProps): JSX.Element {
  const toast = useToast()
  const [platformId, setPlatformId] = useState<PlatformId | ''>('')
  const [label, setLabel] = useState('')
  const [openAccountId, setOpenAccountId] = useState<string | null>(null)
  const [sessionStatus, setSessionStatus] = useState<Record<string, boolean>>({})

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
    toast({ title: 'Account removed', description: 'Its stored session was cleared too.', status: 'info' })
  }

  function closePanel(accountId: string): void {
    setOpenAccountId(null)
    refreshSessionStatus([accountId])
  }

  return (
    <Flex gap={8} h="full">
      {/* Narrow and fixed — just the add-account form, never competing with the
          account grid for vertical space. */}
      <Box w="300px" flexShrink={0}>
        <Heading size="sm" mb={3}>
          Add an account
        </Heading>
        <VStack align="stretch" spacing={4} bg="gray.800" p={5} borderRadius="lg">
          <FormControl>
            <FormLabel fontSize="sm">Platform</FormLabel>
            <HStack spacing={3}>
              {platforms.map((p) => {
                const isSelected = platformId === p.id
                return (
                  <VStack
                    key={p.id}
                    spacing={1}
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
          </FormControl>
          <FormControl>
            <FormLabel fontSize="sm">Label</FormLabel>
            <Input placeholder="e.g. Studio page" value={label} onChange={(e) => setLabel(e.target.value)} />
          </FormControl>
          <Button colorScheme="teal" onClick={handleAdd} isDisabled={!platformId}>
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
          />
        ) : (
          <>
            <Heading size="sm" mb={3} flexShrink={0}>
              Your accounts
            </Heading>
            {accounts.length === 0 ? (
              <Text color="gray.500" fontSize="sm">
                No accounts yet — add one on the left.
              </Text>
            ) : (
              <Box overflowY="auto" flex="1">
                <Wrap spacing={4}>
                  {accounts.map((account) => (
                    <WrapItem key={account.id}>
                      <AccountCard
                        account={account}
                        platform={platformOf(account.platform)}
                        signedIn={sessionStatus[account.id]}
                        onToggleOpen={() => setOpenAccountId(account.id)}
                        onRemove={() => handleRemove(account.id)}
                      />
                    </WrapItem>
                  ))}
                </Wrap>
              </Box>
            )}
          </>
        )}
      </Flex>
    </Flex>
  )
}
