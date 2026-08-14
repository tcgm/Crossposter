import {
  Badge,
  Box,
  Button,
  Flex,
  FormControl,
  FormLabel,
  HStack,
  Heading,
  IconButton,
  Input,
  Select,
  Text,
  VStack,
  useToast
} from '@chakra-ui/react'
import { DeleteIcon } from '@chakra-ui/icons'
import { useEffect, useState } from 'react'
import type { Account, PlatformDef, PlatformId } from '@shared/types'
import { SessionPanel } from '../components/SessionPanel'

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

  useEffect(() => {
    if (platforms.length && !platformId) setPlatformId(platforms[0].id)
  }, [platforms, platformId])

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

  return (
    <Flex gap={6} h="full">
      <VStack align="stretch" spacing={5} w="380px" flexShrink={0}>
        <Box>
          <Heading size="sm" mb={3}>
            Add an account
          </Heading>
          <VStack align="stretch" spacing={3} bg="gray.800" p={4} borderRadius="md">
            <FormControl>
              <FormLabel fontSize="sm">Platform</FormLabel>
              <Select value={platformId} onChange={(e) => setPlatformId(e.target.value as PlatformId)}>
                {platforms.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </FormControl>
            <FormControl>
              <FormLabel fontSize="sm">Label</FormLabel>
              <Input
                placeholder="e.g. Studio page"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
              />
            </FormControl>
            <Button colorScheme="teal" onClick={handleAdd} isDisabled={!platformId}>
              Add account
            </Button>
          </VStack>
        </Box>

        <Box>
          <Heading size="sm" mb={3}>
            Your accounts
          </Heading>
          <VStack align="stretch" spacing={2}>
            {accounts.length === 0 && (
              <Text color="gray.500" fontSize="sm">
                No accounts yet — add one above.
              </Text>
            )}
            {accounts.map((account) => {
              const platform = platformOf(account.platform)
              return (
                <HStack
                  key={account.id}
                  bg="gray.800"
                  p={3}
                  borderRadius="md"
                  justify="space-between"
                  borderWidth="1px"
                  borderColor={openAccountId === account.id ? 'teal.400' : 'transparent'}
                >
                  <Box>
                    <HStack>
                      <Badge colorScheme="gray" bg={platform?.color} color="white">
                        {platform?.name ?? account.platform}
                      </Badge>
                      <Text fontSize="sm">{account.label}</Text>
                    </HStack>
                    {account.lastPostedAt && (
                      <Text fontSize="xs" color="gray.500">
                        Last posted {new Date(account.lastPostedAt).toLocaleString()}
                      </Text>
                    )}
                  </Box>
                  <HStack>
                    <Button
                      size="xs"
                      variant={openAccountId === account.id ? 'solid' : 'outline'}
                      colorScheme="teal"
                      onClick={() => setOpenAccountId(openAccountId === account.id ? null : account.id)}
                    >
                      {openAccountId === account.id ? 'Hide' : 'Log in / view'}
                    </Button>
                    <IconButton
                      aria-label="Remove account"
                      icon={<DeleteIcon />}
                      size="xs"
                      variant="ghost"
                      colorScheme="red"
                      onClick={() => handleRemove(account.id)}
                    />
                  </HStack>
                </HStack>
              )
            })}
          </VStack>
        </Box>
      </VStack>

      <Box flex="1" minW={0}>
        {openAccount ? (
          <SessionPanel
            account={openAccount}
            mode="login"
            platformName={platformOf(openAccount.platform)?.name ?? openAccount.platform}
            onClose={() => setOpenAccountId(null)}
          />
        ) : (
          <Flex h="full" align="center" justify="center" color="gray.500" borderWidth="1px" borderColor="gray.800" borderRadius="md">
            <Text fontSize="sm">Pick an account to sign in — each keeps its own private, persistent session.</Text>
          </Flex>
        )}
      </Box>
    </Flex>
  )
}
