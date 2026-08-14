import type { PostDraft } from '../../shared/types'
import type { PlatformAdapter } from './types'
import { jsStringLiteral } from './types'
import { RUNTIME_HELPERS } from './injectRuntime'

const BODY_SELECTORS = [
  '[data-testid="tweetTextarea_0"]',
  'div[aria-label="Post text"][contenteditable="true"]',
  'div[role="textbox"][contenteditable="true"][data-testid^="tweetTextarea"]'
]

export const twitter: PlatformAdapter = {
  id: 'twitter',
  name: 'Twitter / X',
  color: '#1d9bf0',
  loginUrl: 'https://x.com/login',
  composeUrl: 'https://x.com/compose/post',
  maxChars: 280,
  supportsImages: true,
  supportsTitle: false,
  supportsRichText: false,
  supportsChannels: false,
  imageInputSelectors: [
    'input[data-testid="fileInput"]',
    'input[type="file"][accept*="image"]',
    'input[type="file"]'
  ],
  // X's client-side hydration (huge feature-flag payload) can keep chewing well
  // after Electron considers the page loaded — this is what main actually polls
  // for before trusting the intent URL landed.
  readySelectors: BODY_SELECTORS,
  // X still honors the legacy Twitter share-intent URL — opens the composer
  // pre-filled with `text`, same mechanism a "Tweet this" button uses.
  buildComposeUrl(draft: PostDraft): string {
    return `https://x.com/intent/tweet?text=${encodeURIComponent(draft.plainText)}`
  },
  buildFillScript(draft: PostDraft): string {
    const body = jsStringLiteral(draft.plainText)
    return `
      (async () => {
        ${RUNTIME_HELPERS}
        try {
          const box = await cpWaitFor(${JSON.stringify(BODY_SELECTORS)}, 8000)
          cpTypeIntoContentEditable(box, ${body})
          return JSON.stringify({ ok: true })
        } catch (e) {
          return JSON.stringify({ ok: false, error: String(e && e.message || e) })
        }
      })()
    `
  }
}
