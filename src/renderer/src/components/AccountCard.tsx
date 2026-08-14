import { Box, Button, HStack, IconButton, Text, Tooltip, VStack } from '@chakra-ui/react'
import { DeleteIcon } from '@chakra-ui/icons'
import type { Account, PlatformDef } from '@shared/types'
import { PlatformIcon } from './PlatformIcon'

interface AccountCardProps {
  account: Account
  platform: PlatformDef | undefined
  /** undefined while still checking, then true/false — see accounts:checkSession. */
  signedIn: boolean | undefined
  onToggleOpen: () => void
  onRemove: () => void
  /** Only relevant when platform.supportsChannels (Discord). */
  onManageChannels?: () => void
}

/** A card-tile for one account — the Accounts-tab counterpart to the compose grid's AccountTile, with room for status and actions. */
export function AccountCard({
  account,
  platform,
  signedIn,
  onToggleOpen,
  onRemove,
  onManageChannels
}: AccountCardProps): JSX.Element {
  return (
    <Box
      w="180px"
      bg="gray.800"
      borderWidth="1px"
      borderColor="transparent"
      borderRadius="lg"
      p={4}
      cursor="pointer"
      role="button"
      tabIndex={0}
      onClick={onToggleOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onToggleOpen()
        }
      }}
      _hover={{ bg: 'gray.700' }}
      transition="background 0.1s, border-color 0.1s"
    >
      <VStack spacing={3} align="stretch">
        <HStack justify="space-between" align="flex-start">
          <Box position="relative">
            <PlatformIcon platform={account.platform} color={platform?.color} boxSize="44px" />
            <Tooltip
              label={signedIn === undefined ? 'Checking session…' : signedIn ? 'Signed in' : 'Not signed in yet'}
              fontSize="xs"
            >
              <Box
                position="absolute"
                bottom="-2px"
                right="-2px"
                boxSize="12px"
                borderRadius="full"
                borderWidth="2px"
                borderColor="gray.800"
                bg={signedIn === undefined ? 'gray.500' : signedIn ? 'green.400' : 'orange.400'}
              />
            </Tooltip>
          </Box>
          <IconButton
            aria-label="Remove account"
            icon={<DeleteIcon />}
            size="xs"
            variant="ghost"
            colorScheme="red"
            onClick={(e) => {
              e.stopPropagation()
              onRemove()
            }}
          />
        </HStack>

        <Box>
          <Text fontSize="sm" fontWeight="medium" noOfLines={1}>
            {account.label}
          </Text>
          <Text fontSize="xs" color="gray.500">
            {platform?.name ?? account.platform}
          </Text>
          {account.lastPostedAt && (
            <Text fontSize="xs" color="gray.600" mt={1}>
              Posted {new Date(account.lastPostedAt).toLocaleDateString()}
            </Text>
          )}
        </Box>

        <Button
          size="xs"
          variant="outline"
          colorScheme="teal"
          onClick={(e) => {
            e.stopPropagation()
            onToggleOpen()
          }}
        >
          {signedIn ? 'View' : 'Log in'}
        </Button>

        {platform?.supportsChannels && (
          <Button
            size="xs"
            variant="ghost"
            onClick={(e) => {
              e.stopPropagation()
              onManageChannels?.()
            }}
          >
            {(account.channels?.length ?? 0) === 1
              ? '1 channel'
              : `${account.channels?.length ?? 0} channels`}
          </Button>
        )}
      </VStack>
    </Box>
  )
}
