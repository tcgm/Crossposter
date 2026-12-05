import { Box, Button, Field, HStack, IconButton, Input, Text, VStack } from '@chakra-ui/react'
import { FaTrash } from 'react-icons/fa'
import { useState } from 'react'
import type { Account } from '@shared/types'
import { AppDialog } from './ui/AppDialog'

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
export function ChannelsModal({ isOpen, onClose, account, onChanged }: ChannelsModalProps): React.JSX.Element {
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
    <AppDialog
      open={isOpen}
      onClose={onClose}
      title={`Channels — ${account.label}`}
      subtitle="Sending to this account posts to every channel listed here. In Discord, right-click a channel → Copy Link to get its URL."
    >
      <VStack align="stretch" gap={3} mb={4}>
        {channels.length === 0 && (
          <Text fontSize="sm" color="gray.500">
            No channels yet — add one below.
          </Text>
        )}
        {channels.map((channel) => (
          <HStack key={channel.id} bg="gray.900" borderRadius="md" px={3} py={2} justify="space-between">
            <Box minW={0}>
              <Text fontSize="sm" lineClamp={1}>
                {channel.label}
              </Text>
              <Text fontSize="xs" color="gray.500" lineClamp={1}>
                {channel.url}
              </Text>
            </Box>
            <IconButton
              aria-label="Remove channel"
              size="xs"
              variant="ghost"
              colorPalette="red"
              onClick={() => removeChannel(channel.id)}
            >
              <FaTrash />
            </IconButton>
          </HStack>
        ))}
      </VStack>

      <VStack align="stretch" gap={3}>
        <Field.Root>
          <Field.Label fontSize="sm">Label</Field.Label>
          <Input placeholder="e.g. #general" value={label} onChange={(e) => setLabel(e.target.value)} />
        </Field.Root>
        <Field.Root>
          <Field.Label fontSize="sm">Channel link</Field.Label>
          <Input
            placeholder="https://discord.com/channels/..."
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        </Field.Root>
        <Button colorPalette="teal" size="sm" onClick={addChannel} disabled={!url.trim()}>
          Add channel
        </Button>
      </VStack>
    </AppDialog>
  )
}
