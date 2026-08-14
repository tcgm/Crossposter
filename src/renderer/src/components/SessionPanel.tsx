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
  /**
   * Overrides the platform's default compose URL — used for Discord, where
   * each send targets one of the account's configured channels rather than a
   * single fixed URL. Changing this while the same account stays open (fanning
   * out across channels) re-triggers the navigation.
   */
  composeUrl?: string
  /** Extra controls in the header, before the close button — e.g. "Add current channel". */
  headerActions?: React.ReactNode
  /**
   * Temporarily hides the embedded native view. Electron's BrowserView always
   * paints above every bit of regular web content, so any Chakra Modal opened
   * while a session is showing would otherwise be buried underneath it — set
   * this whenever such a modal is open, and unset it on close to bring the
   * view back without re-navigating or re-firing onShown.
   */
  suspended?: boolean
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
export function SessionPanel({
  account,
  mode,
  platformName,
  onClose,
  onShown,
  composeUrl,
  headerActions,
  suspended
}: SessionPanelProps): JSX.Element | null {
  const boundsRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = boundsRef.current
    if (!account || !el) {
      window.api.view.hide()
      return
    }

    let cancelled = false
    window.api.view.show(account.id, mode, boundsOf(el), composeUrl).then(() => {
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
  }, [account?.id, mode, composeUrl])

  // Deliberately separate from the effect above: toggling `suspended` should
  // only hide/reattach the already-loaded view, never re-navigate or re-fire
  // onShown (which — in the Composer's case — would re-run the fill script).
  const mountedRef = useRef(false)
  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true
      return
    }
    if (!account) return
    if (suspended) {
      window.api.view.hide()
    } else {
      const el = boundsRef.current
      if (el) window.api.view.show(account.id, mode, boundsOf(el), composeUrl)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suspended])

  if (!account) return null

  return (
    <Flex direction="column" h="full" borderWidth="1px" borderColor="gray.700" borderRadius="lg" overflow="hidden">
      <HStack justify="space-between" px={4} py={3} bg="gray.800" borderBottomWidth="1px" borderColor="gray.700">
        <Text fontSize="sm" color="gray.300">
          {mode === 'login' ? 'Signed-in session' : 'Review & post'} — {platformName} · {account.label}
        </Text>
        <HStack spacing={2}>
          {headerActions}
          <IconButton
            aria-label="Close embedded session"
            icon={<CloseIcon boxSize={2.5} />}
            size="xs"
            variant="ghost"
            onClick={onClose}
          />
        </HStack>
      </HStack>
      <Box ref={boundsRef} flex="1" bg="gray.950" />
    </Flex>
  )
}
