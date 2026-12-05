import { CloseButton, Dialog, Portal, Text } from '@chakra-ui/react'

interface AppDialogProps {
  open: boolean
  onClose: () => void
  title: React.ReactNode
  /** Smaller explanatory line under the title. */
  subtitle?: React.ReactNode
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  scrollBehavior?: 'inside' | 'outside'
  footer?: React.ReactNode
  /** Element to focus when the dialog opens (e.g. its text input). */
  initialFocusRef?: React.RefObject<HTMLElement | null>
  children: React.ReactNode
}

/** The app's one modal shape: title (+ optional subtitle), body, optional footer, close button. */
export function AppDialog({
  open,
  onClose,
  title,
  subtitle,
  size = 'md',
  scrollBehavior,
  footer,
  initialFocusRef,
  children
}: AppDialogProps): React.JSX.Element {
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(e) => {
        if (!e.open) onClose()
      }}
      size={size}
      scrollBehavior={scrollBehavior}
      placement="center"
      initialFocusEl={initialFocusRef ? () => initialFocusRef.current : undefined}
    >
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content bg="gray.800">
            <Dialog.Header flexDirection="column" alignItems="flex-start" gap={1}>
              <Dialog.Title fontSize="md">{title}</Dialog.Title>
              {subtitle && (
                <Text fontSize="xs" color="gray.400">
                  {subtitle}
                </Text>
              )}
            </Dialog.Header>
            <Dialog.Body pb={footer ? undefined : 6}>{children}</Dialog.Body>
            {footer && <Dialog.Footer>{footer}</Dialog.Footer>}
            <Dialog.CloseTrigger asChild>
              <CloseButton size="sm" />
            </Dialog.CloseTrigger>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  )
}
