import { Box, Button } from '@chakra-ui/react'
import { AppDialog } from './ui/AppDialog'
import { toaster } from './ui/toaster'

interface DebugSnapshotModalProps {
  isOpen: boolean
  onClose: () => void
  snapshot: string
  platformName: string
}

/**
 * Shows exactly what was rendered on the page when a fill/attach step failed —
 * captured live from the DOM rather than guessed at from a site's source, which
 * may not match what's actually deployed. Meant to be copied and shared back
 * so a selector mismatch can be fixed from ground truth.
 */
export function DebugSnapshotModal({
  isOpen,
  onClose,
  snapshot,
  platformName
}: DebugSnapshotModalProps): React.JSX.Element {
  async function copy(): Promise<void> {
    await navigator.clipboard.writeText(snapshot)
    toaster.create({ title: 'Copied to clipboard', type: 'success', duration: 1500 })
  }

  return (
    <AppDialog
      open={isOpen}
      onClose={onClose}
      size="xl"
      scrollBehavior="inside"
      title={`Page snapshot — ${platformName}`}
      subtitle="What was actually on the page when this failed. Copy and share it to get the right selector fixed."
      footer={
        <Button size="sm" colorPalette="teal" onClick={copy}>
          Copy to clipboard
        </Button>
      }
    >
      <Box
        as="pre"
        fontSize="xs"
        fontFamily="mono"
        whiteSpace="pre-wrap"
        wordBreak="break-word"
        bg="gray.950"
        p={3}
        borderRadius="md"
        borderWidth="1px"
        borderColor="gray.700"
      >
        {snapshot}
      </Box>
    </AppDialog>
  )
}
