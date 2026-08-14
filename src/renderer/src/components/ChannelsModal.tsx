import {
  Box,
  Button,
  FormControl,
  FormLabel,
  HStack,
  IconButton,
  Input,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalHeader,
  ModalOverlay,
  Text,
  VStack
} from '@chakra-ui/react'
import { DeleteIcon } from '@chakra-ui/icons'
import { useState } from 'react'
import type { Account } from '@shared/types'

interface ChannelsModalProps {
  isOpen: boolean
  onClose: () => void
  account: Account
  onChanged: (account: Account) => void
}

/**
 * Manages the list of channels a Discord account fans out to. One Discord
 * login can post to many channels, so unlike the other platforms an "account"
 * here is really "a session plus whichever channels you've pointed it at" —
 * add each channel's link (right-click a channel in Discord → Copy Link).
 */
export function ChannelsModal({ isOpen, onClose, account, onChanged }: ChannelsModalProps): JSX.Element {
  const [label, setLabel] = useState('')
  const [url, setUrl] = useState('')
  const channels = account.channels ?? []

  async function addChannel(): Promise<void> {
    if (!url.trim()) return
    const updated = await window.api.accounts.addChannel(account.id, label, url)
    if (updated) onChanged(updated)
    setLabel('')
    setUrl('')
  }

  async function removeChannel(channelId: string): Promise<void> {
    const updated = await window.api.accounts.removeChannel(account.id, channelId)
    if (updated) onChanged(updated)
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="md">
      <ModalOverlay />
      <ModalContent bg="gray.800">
        <ModalHeader fontSize="md">
          Channels — {account.label}
          <Text fontSize="xs" fontWeight="normal" color="gray.400" mt={1}>
            Sending to this account posts to every channel listed here. In Discord, right-click a channel → Copy
            Link to get its URL.
          </Text>
        </ModalHeader>
        <ModalCloseButton />
        <ModalBody pb={6}>
          <VStack align="stretch" spacing={3} mb={4}>
            {channels.length === 0 && (
              <Text fontSize="sm" color="gray.500">
                No channels yet — add one below.
              </Text>
            )}
            {channels.map((channel) => (
              <HStack key={channel.id} bg="gray.900" borderRadius="md" px={3} py={2} justify="space-between">
                <Box minW={0}>
                  <Text fontSize="sm" noOfLines={1}>
                    {channel.label}
                  </Text>
                  <Text fontSize="xs" color="gray.500" noOfLines={1}>
                    {channel.url}
                  </Text>
                </Box>
                <IconButton
                  aria-label="Remove channel"
                  icon={<DeleteIcon />}
                  size="xs"
                  variant="ghost"
                  colorScheme="red"
                  onClick={() => removeChannel(channel.id)}
                />
              </HStack>
            ))}
          </VStack>

          <VStack align="stretch" spacing={3}>
            <FormControl>
              <FormLabel fontSize="sm">Label</FormLabel>
              <Input placeholder="e.g. #general" value={label} onChange={(e) => setLabel(e.target.value)} />
            </FormControl>
            <FormControl>
              <FormLabel fontSize="sm">Channel link</FormLabel>
              <Input
                placeholder="https://discord.com/channels/..."
                value={url}
                onChange={(e) => setUrl(e.target.value)}
              />
            </FormControl>
            <Button colorScheme="teal" size="sm" onClick={addChannel} isDisabled={!url.trim()}>
              Add channel
            </Button>
          </VStack>
        </ModalBody>
      </ModalContent>
    </Modal>
  )
}
