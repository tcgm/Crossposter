import { Portal, Tooltip as ChakraTooltip } from '@chakra-ui/react'

interface TooltipProps {
  content: React.ReactNode
  children: React.ReactElement
}

/** Small hover label. Renders the child untouched when there's no content to show. */
export function Tooltip({ content, children }: TooltipProps): React.JSX.Element {
  if (content === undefined || content === null || content === '') return children
  return (
    <ChakraTooltip.Root openDelay={300}>
      <ChakraTooltip.Trigger asChild>{children}</ChakraTooltip.Trigger>
      <Portal>
        <ChakraTooltip.Positioner>
          <ChakraTooltip.Content fontSize="xs">{content}</ChakraTooltip.Content>
        </ChakraTooltip.Positioner>
      </Portal>
    </ChakraTooltip.Root>
  )
}
