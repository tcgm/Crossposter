import type { PostDraft } from '../../shared/types'
import type { PlatformAdapter } from './types'
import { jsStringLiteral } from './types'
import { RUNTIME_HELPERS } from './injectRuntime'

// Bluesky's web composer is a contenteditable rich-text box, but the post body
// itself is always rendered as plain text on the network — so we only ever type
// plain text into it. Selectors are best-effort and may need updating if bsky.app
// changes its markup — that's the trade-off of not using an API.
const BODY_SELECTORS = [
  '[data-testid="composerTextInput"] div[contenteditable="true"]',
  '[data-testid="composerTextInput"]',
  'div[aria-label="Write your post"]',
  'div[role="textbox"][contenteditable="true"]'
]

export const bluesky: PlatformAdapter = {
  id: 'bluesky',
  name: 'Bluesky',
  color: '#1185fe',
  loginUrl: 'https://bsky.app/',
  composeUrl: 'https://bsky.app/',
  maxChars: 300,
  supportsImages: true,
  supportsTitle: false,
  supportsRichText: false,
  supportsChannels: false,
  // Bluesky's web app builds its file input on demand (via a web image-picker
  // library) only once you click "Add media" — there's no static input sitting
  // in the DOM beforehand, so the real selector list is imageTriggerSelectors.
  imageInputSelectors: ['input[type="file"][accept*="image"]', 'input[type="file"]'],
  imageTriggerSelectors: ['[data-testid="openMediaBtn"]', 'button[aria-label="Add media to post"]'],
  // Confirmed real and working — the same "Add media" button doubles as our
  // signal that the composer has actually mounted.
  readySelectors: ['[data-testid="openMediaBtn"]', 'button[aria-label="Add media to post"]'],
  // Bluesky's official share-intent URL — the app itself reads `text` and opens
  // its composer pre-filled, so we don't have to locate/type into the box at all.
  // https://docs.bsky.app/docs/advanced-guides/intent-links
  buildComposeUrl(draft: PostDraft): string {
    return `https://bsky.app/intent/compose?text=${encodeURIComponent(draft.plainText)}`
  },
  buildFillScript(draft: PostDraft): string {
    const body = jsStringLiteral(draft.plainText)
    return `
      (async () => {
        ${RUNTIME_HELPERS}
        try {
          // Bluesky needs the "New post" composer opened first; try the FAB/button if
          // the composer isn't already on screen.
          let box = cpFindOne(${JSON.stringify(BODY_SELECTORS)})
          if (!box) {
            const openBtn = cpFindOne([
              '[data-testid="composeFAB"]',
              'button[aria-label="New post"]'
            ])
            if (openBtn) openBtn.click()
          }
          box = await cpWaitFor(${JSON.stringify(BODY_SELECTORS)}, 8000)
          cpTypeIntoContentEditable(box, ${body})
          return JSON.stringify({ ok: true })
        } catch (e) {
          return JSON.stringify({ ok: false, error: String(e && e.message || e) })
        }
      })()
    `
  }
}
