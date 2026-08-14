import {
  Button,
  FormControl,
  FormLabel,
  Input,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Text
} from '@chakra-ui/react'
import { useEffect, useState } from 'react'

interface AddChannelModalProps {
  isOpen: boolean
  onClose: () => void
  url: string
  suggestedLabel: string
  onConfirm: (label: string) => void
}

/**
 * A tiny "name this channel" dialog. Exists only because window.prompt() is
 * unimplemented in Electron's renderer — it returns null instantly with no
 * dialog ever shown, which made the "Add current channel" button look dead.
 */
export function AddChannelModal({ isOpen, onClose, url, suggestedLabel, onConfirm }: AddChannelModalProps): JSX.Element {
  const [label, setLabel] = useState(suggestedLabel)

  useEffect(() => {
    if (isOpen) setLabel(suggestedLabel)
  }, [isOpen, suggestedLabel])

  function confirm(): void {
    onConfirm(label.trim() || url)
    onClose()
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="md">
      <ModalOverlay />
      <ModalContent bg="gray.800">
        <ModalHeader fontSize="md">Add this channel</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <FormControl>
            <FormLabel fontSize="sm">Label</FormLabel>
            <Input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. #general"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter') confirm()
              }}
            />
          </FormControl>
          <Text fontSize="xs" color="gray.500" mt={2} noOfLines={1}>
            {url}
          </Text>
        </ModalBody>
        <ModalFooter>
          <Button variant="ghost" mr={2} onClick={onClose}>
            Cancel
          </Button>
          <Button colorScheme="teal" onClick={confirm}>
            Add channel
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  )
}
