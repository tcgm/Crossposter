import { extendTheme, type ThemeConfig } from '@chakra-ui/react'

const config: ThemeConfig = {
  initialColorMode: 'dark',
  useSystemColorMode: false
}

export const theme = extendTheme({
  config,
  fonts: {
    heading: `'Segoe UI', system-ui, sans-serif`,
    body: `'Segoe UI', system-ui, sans-serif`
  },
  styles: {
    global: {
      // The app fills the whole window (main.ts maximizes it) — nothing here should
      // ever produce a page-level scrollbar; individual panels scroll internally.
      'html, body, #root': { height: '100%', overflow: 'hidden' },
      body: { bg: 'gray.900', color: 'gray.100' }
    }
  }
})
