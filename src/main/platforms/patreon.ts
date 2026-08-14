import type { PostDraft } from '../../shared/types'
import type { PlatformAdapter } from './types'
import { jsStringLiteral } from './types'
import { RUNTIME_HELPERS } from './injectRuntime'

const TITLE_SELECTORS = [
  'input[placeholder="Title"]',
  'textarea[placeholder="Title"]',
  '[data-tag="post-title-input"] textarea',
  '[data-tag="post-title-input"] input'
]

const BODY_SELECTORS = [
  '[data-tag="post-editor"] div[contenteditable="true"]',
  '.ProseMirror[contenteditable="true"]',
  'div[aria-label="Body"][contenteditable="true"]',
  'div[role="textbox"][contenteditable="true"]'
]

export const patreon: PlatformAdapter = {
  id: 'patreon',
  name: 'Patreon',
  color: '#ff424d',
  loginUrl: 'https://www.patreon.com/login',
  composeUrl: 'https://www.patreon.com/posts/new',
  supportsImages: true,
  supportsTitle: true,
  // Patreon's body editor is ProseMirror — it understands formatted paste input.
  supportsRichText: true,
  supportsChannels: false,
  imageInputSelectors: [
    '[data-tag="post-editor"] input[type="file"]',
    'input[type="file"][accept*="image"]',
    'input[type="file"]'
  ],
  buildFillScript(draft: PostDraft): string {
    const title = jsStringLiteral(draft.title ?? '')
    const html = jsStringLiteral(draft.body)
    const plain = jsStringLiteral(draft.plainText)
    return `
      (async () => {
        ${RUNTIME_HELPERS}
        try {
          const titleText = ${title}
          if (titleText) {
            const titleEl = await cpWaitFor(${JSON.stringify(TITLE_SELECTORS)}, 8000).catch(() => null)
            if (titleEl) {
              if (titleEl.isContentEditable) cpTypeIntoContentEditable(titleEl, titleText)
              else cpSetNativeValue(titleEl, titleText)
            }
          }
          const bodyEl = await cpWaitFor(${JSON.stringify(BODY_SELECTORS)}, 8000)
          cpPasteIntoContentEditable(bodyEl, ${html}, ${plain})
          return JSON.stringify({ ok: true })
        } catch (e) {
          return JSON.stringify({ ok: false, error: String(e && e.message || e) })
        }
      })()
    `
  }
}
