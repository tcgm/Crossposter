import type { PlatformId } from '../../shared/types'
import type { PlatformAdapter } from './types'
import { patreon } from './patreon'
import { bluesky } from './bluesky'
import { twitter } from './twitter'

export const PLATFORMS: Record<PlatformId, PlatformAdapter> = {
  patreon,
  bluesky,
  twitter
}

export const PLATFORM_LIST = Object.values(PLATFORMS)

export function getPlatform(id: PlatformId): PlatformAdapter {
  const p = PLATFORMS[id]
  if (!p) throw new Error(`Unknown platform: ${id}`)
  return p
}
