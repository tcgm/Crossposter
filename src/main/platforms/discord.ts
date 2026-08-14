import type { PostDraft } from '../../shared/types'
import type { PlatformAdapter } from './types'
import { jsStringLiteral } from './types'
import { RUNTIME_HELPERS } from './injectRuntime'

// Discord's message box is a Slate-based contenteditable — plain text in, and
// **bold**/*italic*/etc. only render as formatting after it's sent, so typing
// (not a rich paste) is the right move here, same as Twitter/Bluesky.
const BODY_SELECTORS = [
  'div[role="textbox"][data-slate-editor="true"]',
  'div[aria-label^="Message"][contenteditable="true"]'
]

export const discord: PlatformAdapter = {
  id: 'discord',
  name: 'Discord',
  color: '#5865f2',
  loginUrl: 'https://discord.com/login',
  // No account-level compose URL — every send targets one of the account's
  // configured channels instead (see Account.channels / ComposerPage). This is
  // only a fallback for the rare case a Discord account has no channels yet.
  composeUrl: 'https://discord.com/channels/@me',
  maxChars: 2000,
  supportsImages: true,
  supportsTitle: false,
  supportsRichText: false,
  supportsChannels: true,
  imageInputSelectors: ['input[type="file"]'],
  imageTriggerSelectors: [
    'button[aria-label="Upload a File"]',
    'button[aria-label="Attach files"]',
    'button[aria-label="Add attachments"]'
  ],
  readySelectors: BODY_SELECTORS,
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
