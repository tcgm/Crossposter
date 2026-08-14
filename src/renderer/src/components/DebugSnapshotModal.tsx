import {
  Box,
  Button,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Text,
  useToast
} from '@chakra-ui/react'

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
export function DebugSnapshotModal({ isOpen, onClose, snapshot, platformName }: DebugSnapshotModalProps): JSX.Element {
  const toast = useToast()

  async function copy(): Promise<void> {
    await navigator.clipboard.writeText(snapshot)
    toast({ title: 'Copied to clipboard', status: 'success', duration: 1500 })
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="4xl" scrollBehavior="inside">
      <ModalOverlay />
      <ModalContent bg="gray.800">
        <ModalHeader fontSize="md">
          Page snapshot — {platformName}
          <Text fontSize="xs" fontWeight="normal" color="gray.400" mt={1}>
            What was actually on the page when this failed. Copy and share it to get the right selector fixed.
          </Text>
        </ModalHeader>
        <ModalCloseButton />
        <ModalBody>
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
        </ModalBody>
        <ModalFooter>
          <Button size="sm" colorScheme="teal" onClick={copy}>
            Copy to clipboard
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  )
}
