import { Button, Text } from '@chakra-ui/react'
import { useEffect, useState } from 'react'
import { FaDownload } from 'react-icons/fa'
import type { UpdateStatus } from '@shared/types'
import { Tooltip } from './ui/tooltip'

/**
 * The header's version label (click it to check for a new version now) and,
 * when a newer release is out, an Update button: it installs the release and
 * restarts (copies that can replace themselves), or opens its release page.
 */
export function UpdateControl(): React.JSX.Element | null {
  const [status, setStatus] = useState<UpdateStatus | null>(null)

  useEffect(() => {
    window.api.updates.status().then(setStatus)
    return window.api.updates.onStatus(setStatus)
  }, [])

  if (!status) return null
  const { available, install } = status
  const downloading = install && 'percent' in install ? install : null
  const installError = install && 'error' in install ? install.error : null

  const checkState = !status.feed
    ? "This build doesn't check for updates."
    : status.checking
      ? 'Checking for updates…'
      : status.error
        ? `Last check failed: ${status.error}. Click to try again.`
        : status.checkedAt
          ? `Checked ${new Date(status.checkedAt).toLocaleString()}: ${available ? `v${available.version} is out` : 'this is the latest'}. Click to check again.`
          : 'Click to check for updates.'

  return (
    <>
      <Tooltip content={checkState}>
        <Text
          as="button"
          fontSize="xs"
          color="gray.500"
          cursor={status.feed && !status.checking ? 'pointer' : 'default'}
          _hover={status.feed ? { color: 'gray.300' } : undefined}
          onClick={() => status.feed && !status.checking && void window.api.updates.check()}
        >
          v{status.version}
        </Text>
      </Tooltip>

      {available && (
        // A plain button, not a dropdown: a menu would open under the embedded
        // site view, which paints above everything else in the window.
        <Tooltip
          content={
            available.installable
              ? installError
                ? `Install failed: ${installError}. Click to try again.`
                : `${available.name} is out (you have v${status.version}). Click to download it, install it and restart.`
              : `${available.name} is out (you have v${status.version}). This copy (portable or macOS) can't replace itself: click to open the release page.`
          }
        >
          <Button
            size="sm"
            colorPalette="green"
            variant="outline"
            disabled={!!downloading}
            onClick={() =>
              void (available.installable ? window.api.updates.install() : window.api.app.openExternal(available.url))
            }
          >
            <FaDownload size="0.8em" />
            {downloading
              ? `Downloading v${available.version}… ${Math.floor(downloading.percent)}%`
              : installError
                ? 'Update failed: retry'
                : `Update to v${available.version}`}
          </Button>
        </Tooltip>
      )}
    </>
  )
}
