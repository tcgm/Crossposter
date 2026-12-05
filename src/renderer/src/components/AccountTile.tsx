import { Box, Text, VStack } from '@chakra-ui/react'
import type { Account, PlatformDef } from '@shared/types'
import { PlatformIcon } from './PlatformIcon'

interface AccountTileProps {
  account: Account
  platform: PlatformDef | undefined
  selected: boolean
  onToggle: () => void
  /** Small overlay in the corner — e.g. a fill-status dot. */
  corner?: React.ReactNode
  /** Overrides account.label — used for per-channel tiles (Discord). */
  label?: string
}

/** A square, selectable platform tile — the grid-view counterpart to the list row. */
export function AccountTile({ account, platform, selected, onToggle, corner, label }: AccountTileProps): React.JSX.Element {
  return (
    <Box
      position="relative"
      role="button"
      tabIndex={0}
      cursor="pointer"
      onClick={onToggle}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onToggle()
        }
      }}
      bg="gray.800"
      borderWidth="1px"
      borderColor={selected ? 'teal.400' : 'transparent'}
      borderRadius="lg"
      p={3}
      w="100px"
      _hover={{ bg: 'gray.700' }}
      transition="background 0.1s, border-color 0.1s"
    >
      {corner && (
        <Box position="absolute" top="4px" right="4px">
          {corner}
        </Box>
      )}
      <VStack gap={2}>
        <PlatformIcon platform={account.platform} color={platform?.color} boxSize="40px" />
        <Text fontSize="xs" fontWeight="medium" lineClamp={1} maxW="100%">
          {label ?? account.label}
        </Text>
      </VStack>
    </Box>
  )
}
