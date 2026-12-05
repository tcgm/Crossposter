import { Button, Field, Input, Text } from '@chakra-ui/react'
import { useEffect, useRef, useState } from 'react'
import { AppDialog } from './ui/AppDialog'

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
export function AddChannelModal({
  isOpen,
  onClose,
  url,
  suggestedLabel,
  onConfirm
}: AddChannelModalProps): React.JSX.Element {
  const [label, setLabel] = useState(suggestedLabel)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (isOpen) setLabel(suggestedLabel)
  }, [isOpen, suggestedLabel])

  function confirm(): void {
    onConfirm(label.trim() || url)
    onClose()
  }

  return (
    <AppDialog
      open={isOpen}
      onClose={onClose}
      title="Add this channel"
      initialFocusRef={inputRef}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button colorPalette="teal" onClick={confirm}>
            Add channel
          </Button>
        </>
      }
    >
      <Field.Root>
        <Field.Label fontSize="sm">Label</Field.Label>
        <Input
          ref={inputRef}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="e.g. #general"
          onKeyDown={(e) => {
            if (e.key === 'Enter') confirm()
          }}
        />
      </Field.Root>
      <Text fontSize="xs" color="gray.500" mt={2} lineClamp={1}>
        {url}
      </Text>
    </AppDialog>
  )
}
