import { Box, Flex, HStack, IconButton, Text } from '@chakra-ui/react'
import { CloseIcon } from '@chakra-ui/icons'
import { useEffect, useRef } from 'react'
import type { Account } from '@shared/types'

interface SessionPanelProps {
  account: Account | null
  mode: 'login' | 'compose'
  platformName: string
  onClose: () => void
  /** Fires once the view has been attached, positioned, and told to navigate. */
  onShown?: (accountId: string) => void
}

function boundsOf(el: HTMLElement): Electron.Rectangle {
  const rect = el.getBoundingClientRect()
  return {
    x: Math.round(rect.left),
    y: Math.round(rect.top),
    width: Math.round(rect.width),
    height: Math.round(rect.height)
  }
}

/**
 * Hosts the embedded, logged-in browser session for one account. The dark box
 * below the header is a placeholder — the real content is a native BrowserView
 * that main.ts positions exactly over it, so what's on screen is the actual site.
 */
export function SessionPanel({ account, mode, platformName, onClose, onShown }: SessionPanelProps): JSX.Element | null {
  const boundsRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = boundsRef.current
    if (!account || !el) {
      window.api.view.hide()
      return
    }

    let cancelled = false
    window.api.view.show(account.id, mode, boundsOf(el)).then(() => {
      if (!cancelled) onShown?.(account.id)
    })

    const report = (): void => {
      if (boundsRef.current) window.api.view.setBounds(boundsOf(boundsRef.current))
    }
    const observer = new ResizeObserver(report)
    observer.observe(el)
    window.addEventListener('resize', report)

    return () => {
      cancelled = true
      observer.disconnect()
      window.removeEventListener('resize', report)
      window.api.view.hide()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account?.id, mode])

  if (!account) return null

  return (
    <Flex direction="column" h="full" borderWidth="1px" borderColor="gray.700" borderRadius="md" overflow="hidden">
      <HStack justify="space-between" px={3} py={2} bg="gray.800" borderBottomWidth="1px" borderColor="gray.700">
        <Text fontSize="sm" color="gray.300">
          {mode === 'login' ? 'Signed-in session' : 'Review & post'} — {platformName} · {account.label}
        </Text>
        <IconButton
          aria-label="Close embedded session"
          icon={<CloseIcon boxSize={2.5} />}
          size="xs"
          variant="ghost"
          onClick={onClose}
        />
      </HStack>
      <Box ref={boundsRef} flex="1" bg="gray.950" />
    </Flex>
  )
}
