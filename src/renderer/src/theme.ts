import { createSystem, defaultConfig, defineConfig } from '@chakra-ui/react'

// The app is dark-only: index.html puts the `dark` class on <html>, which is what
// Chakra's semantic tokens (and so every built-in component) key their dark styles off.
const config = defineConfig({
  theme: {
    tokens: {
      fonts: {
        heading: { value: `'Segoe UI', system-ui, sans-serif` },
        body: { value: `'Segoe UI', system-ui, sans-serif` }
      }
    },
    semanticTokens: {
      colors: {
        // Chakra 3's dark default border (gray.800) disappears against the app's
        // gray.800 cards and dialogs - lift it a step so inputs stay outlined.
        border: { value: { _light: '{colors.gray.200}', _dark: '{colors.gray.700}' } }
      }
    }
  },
  globalCss: {
    // The app fills the whole window (main.ts maximizes it) — nothing here should
    // ever produce a page-level scrollbar; individual panels scroll internally.
    'html, body, #root': { height: '100%', overflow: 'hidden' },
    body: { bg: 'gray.900', color: 'gray.100' }
  }
})

export const system = createSystem(defaultConfig, config)
