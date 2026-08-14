import type { PlatformDef, PostDraft } from '../../shared/types'

export interface PlatformAdapter extends PlatformDef {
  /**
   * For platforms with an official "compose intent" URL (Bluesky, X): returns the
   * URL that opens the site's own composer pre-filled with the draft text via a
   * query param. Preferred over buildFillScript whenever available — the site
   * parses its own URL, so there's no DOM-selector guessing for the text at all.
   * Still no API calls involved; it's the same mechanism a "Share on X" button uses.
   */
  buildComposeUrl?(draft: PostDraft): string

  /**
   * CSS selectors (tried in order) proving the composer opened by buildComposeUrl
   * has actually mounted — main polls for these (generously, since some sites'
   * client-side hydration keeps working well after Electron considers the page
   * "loaded") before declaring the text filled or moving on to images. Without
   * this, a slow-hydrating page reads as a false-positive "filled" when nothing
   * actually rendered yet.
   */
  readySelectors?: string[]

  /**
   * Returns a self-contained JS snippet (as a string) that is injected into the
   * platform's compose page via webContents.executeJavaScript. It must locate the
   * compose box itself (the page is a live, logged-in session we don't control)
   * and fill in the draft's title/body, dispatching whatever the site's own JS
   * framework needs to "see" the change (input events for plain text, a synthetic
   * paste for rich text). It never submits/clicks Post — the user always does that
   * final click by hand, in the real site UI. Used as the fallback when the
   * platform has no compose intent URL (Patreon), or as a defensive backstop.
   *
   * The snippet resolves to a JSON string: '{"ok":true}' or '{"ok":false,"error":"..."}'.
   */
  buildFillScript(draft: PostDraft): string

  /**
   * CSS selectors (tried in order) for a static `<input type="file">` already
   * present in the page's DOM. Real file uploads can't be faked from injected
   * page JS — a `File` can't be constructed from a disk path in that sandboxed
   * context — so main attaches images out of band via the Chrome DevTools
   * Protocol's DOM.setFileInputFiles, which is why this is just selectors
   * rather than another script string.
   */
  imageInputSelectors: string[]

  /**
   * CSS selectors (tried in order) for the button that opens the platform's own
   * image picker, for sites that build their file input on demand rather than
   * keeping one in the DOM (Bluesky). Used only if imageInputSelectors finds
   * nothing — main clicks this with CDP's file-chooser interception on, so no
   * real OS dialog ever appears.
   */
  imageTriggerSelectors?: string[]
}

/** Escapes a string for safe embedding inside a JS template literal we inject. */
export function jsStringLiteral(value: string): string {
  return JSON.stringify(value)
}
