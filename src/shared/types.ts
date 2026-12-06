// Types shared between main, preload, and renderer processes.

export type PlatformId = 'patreon' | 'bluesky' | 'twitter' | 'discord'

export interface PlatformDef {
  id: PlatformId
  name: string
  color: string
  loginUrl: string
  composeUrl: string
  /** Max characters the platform enforces on the main text body, if any. */
  maxChars?: number
  supportsImages: boolean
  supportsTitle: boolean
  /** Composer accepts formatted (bold/italic/lists/links) content, not just plain text. */
  supportsRichText: boolean
  /** True for platforms where one account fans out to multiple send targets (Discord: channels). */
  supportsChannels: boolean
}

export interface DiscordChannel {
  id: string
  /** User-facing label, e.g. "#general" or "Announcements". */
  label: string
  /** A channel link, e.g. https://discord.com/channels/<guildId>/<channelId> */
  url: string
}

export interface Account {
  id: string
  platform: PlatformId
  /** User-facing label, e.g. "Personal" or "Studio Page". */
  label: string
  /** Electron session partition name — one persistent "browser profile" per account. */
  partition: string
  createdAt: number
  lastPostedAt?: number
  /** Only meaningful when platform.supportsChannels (Discord) — one login, many send targets. */
  channels?: DiscordChannel[]
}

export interface PostImage {
  /** Absolute filesystem path — needed so main can hand it to the page's real file input via CDP. */
  path: string
  name: string
}

export interface PostDraft {
  title?: string
  /** HTML when the target platform supports rich text, plain text otherwise. */
  body: string
  /** Plain-text rendering of the same content — used as a paste fallback and for char-limit checks. */
  plainText: string
  images: PostImage[]
}

export type PostStatus = 'idle' | 'loading' | 'filled' | 'error'

export interface PostResult {
  accountId: string
  status: PostStatus
  message?: string
  /**
   * A snapshot of what was actually on the page when a fill/attach step failed —
   * the URL, a list of interactive elements (buttons/inputs with their
   * data-testid/aria-label/role), and a truncated HTML excerpt. Captured instead
   * of guessing selectors from a site's (possibly stale) source, so a real
   * mismatch can be diagnosed from what's really rendered.
   */
  debugSnapshot?: string
}

/** The update check's state, as the main process pushes it to the renderer (see src/main/updates.ts). */
export interface UpdateStatus {
  /** this copy's version */
  version: string
  /** the "latest release" API this copy checks, or null when it doesn't check */
  feed: string | null
  /** a newer release, when the last check found one */
  available: {
    version: string
    name: string
    /** its release page */
    url: string
    /** this copy can download and install it itself (either Windows setup, a Linux AppImage) */
    installable: boolean
  } | null
  checking: boolean
  checkedAt: number | null
  /** why the last check failed (offline, no release yet) */
  error: string | null
  /** downloading the update, or why installing it failed */
  install: { percent: number } | { error: string } | null
}
