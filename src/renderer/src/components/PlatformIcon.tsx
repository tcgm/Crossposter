import { Flex, type FlexProps } from '@chakra-ui/react'
import { FaXTwitter, FaPatreon, FaDiscord } from 'react-icons/fa6'
import { SiBluesky } from 'react-icons/si'
import type { IconType } from 'react-icons'
import type { PlatformId } from '@shared/types'

const ICONS: Record<PlatformId, IconType> = {
  twitter: FaXTwitter,
  patreon: FaPatreon,
  bluesky: SiBluesky,
  discord: FaDiscord
}

interface PlatformIconProps extends Omit<FlexProps, 'boxSize'> {
  platform: PlatformId
  color?: string
  boxSize?: FlexProps['boxSize']
}

/** A platform's brand mark in a small colored badge — used anywhere an account's platform needs a quick visual tag. */
export function PlatformIcon({ platform, color, boxSize = '32px', ...rest }: PlatformIconProps): React.JSX.Element {
  const Icon = ICONS[platform]
  return (
    <Flex
      align="center"
      justify="center"
      boxSize={boxSize}
      minW={boxSize}
      borderRadius="md"
      bg={color ?? 'gray.600'}
      color="white"
      flexShrink={0}
      {...rest}
    >
      <Icon size="60%" />
    </Flex>
  )
}
