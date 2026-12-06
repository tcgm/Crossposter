# Crossposter

Write a post once, then push it out to your Patreon, Bluesky, Twitter/X, and Discord
accounts — without ever calling their APIs.

## How it works

Each added account gets its own persistent, isolated Electron session (like a separate
browser profile). You log into that account's real site once, inside the app, and it
stays signed in.

When you send a draft to an account, the app:
1. Opens that account's real compose page in its embedded session. Where a site has an
   official "compose intent" URL (Bluesky, X), the draft text is passed through that —
   the same mechanism a "Share on X" button uses — so the site fills its own composer.
2. Otherwise (Patreon, Discord), it injects a small script that locates the compose box
   and types or pastes your draft into it, in the same DOM the site itself renders.
3. Attaches any images through the page's real file input, via the Chrome DevTools
   Protocol (no OS file dialog appears).
4. Leaves the page open so **you** click the platform's own "Post" button. Nothing is
   ever submitted automatically.

No credentials are stored by the app — they live only in that Chromium session's
cookies, exactly like a normal logged-in browser tab.

## Features

- **Rich text composer** (TipTap): bold, italic, lists, links. Sent as formatted
  content to platforms that support it (Patreon), as plain text everywhere else.
- **Images**: drag and drop into the composer; attached on every platform that
  supports them.
- **Per-platform limits**: character counts are checked against each platform's
  maximum (e.g. 300 for Bluesky, 2000 for Discord).
- **Discord channels**: one logged-in Discord account can have many target channels
  (paste a `https://discord.com/channels/<guild>/<channel>` link), and each one is a
  separate send target.
- **Multiple accounts per platform**, each in its own isolated session.
- **System tray**: closing the window hides it and Crossposter keeps running with every
  session still logged in. Double-click the tray icon for a new post.
- **Updates**: installed copies check the GitHub releases for a newer version at
  startup and every 12 hours; an **Update** button appears in the header. Installed
  Windows copies (either setup), Linux AppImages and Linux .deb installs download,
  verify and install it themselves and restart (the .deb asks for your password, as
  any package install does); the portable exe and macOS open the release page.
  Click the version number in the header to check now.
- **Debug snapshots**: if a fill or image attach fails, the app captures what was
  actually on the page (URL, interactive elements, an HTML excerpt), so a broken
  selector can be diagnosed from what the site really rendered.

## Stack

Electron + React + TypeScript + Chakra UI + TipTap, scaffolded with `electron-vite`.
Accounts are persisted with `electron-store`.

## Project layout

| Path | Contents |
| --- | --- |
| [src/main/](src/main/) | Main process: window, tray, IPC, per-account session views |
| [src/main/platforms/](src/main/platforms/) | One adapter per site |
| [src/preload/](src/preload/) | Bridge API exposed to the renderer |
| [src/renderer/](src/renderer/) | React UI (composer, accounts, channels) |
| [src/shared/](src/shared/) | Types and IPC channel names shared by all processes |
| [scripts/](scripts/) | Release and Linux build scripts |

## Adding a platform

Platform-specific logic lives in [src/main/platforms/](src/main/platforms/), one file
per site, each exporting a `PlatformAdapter` (see
[types.ts](src/main/platforms/types.ts)):

- `loginUrl` / `composeUrl`, plus capability flags (`supportsImages`,
  `supportsTitle`, `supportsRichText`, `supportsChannels`) and an optional `maxChars`.
- `buildComposeUrl(draft)` *(optional)*: a compose-intent URL that pre-fills the text.
  Preferred whenever the site offers one.
- `readySelectors` *(optional)*: selectors that prove the composer has actually
  mounted, so a slow-hydrating page isn't reported as "filled" too early.
- `buildFillScript(draft)`: the injected JS that finds the compose box and fills it.
  Shared helpers live in [injectRuntime.ts](src/main/platforms/injectRuntime.ts).
- `imageInputSelectors` / `imageTriggerSelectors`: where to find the site's file
  input, or the button that creates one on demand.

Register the adapter in [platforms/index.ts](src/main/platforms/index.ts) and add its
id to `PlatformId` in [shared/types.ts](src/shared/types.ts). Because adapters rely on
each site's current markup, they're the part most likely to need updates when a site
redesigns its compose UI.

## Development

```bash
npm install
npm run dev          # run with hot reload
npm run typecheck    # type-check main + renderer
```

## Building

Packaging is configured in [electron-builder.js](electron-builder.js), which fills in
author/homepage/maintainer defaults from `package.json` at build time.

| Command | Output |
| --- | --- |
| `npm run build:win` | Windows NSIS installer |
| `npm run package:win` | Full installer, mini (one-click) installer, and portable `.exe` |
| `npm run package:linux` | AppImage + `.deb`. On Windows, the build runs in WSL, or in Docker if WSL isn't available ([build-linux.mjs](scripts/build-linux.mjs)). |
| `npm run package:mac` | dmg + zip, Intel and Apple Silicon (on a Mac) |
| `npm run build:unpack` | Unpacked app directory, for quick testing |

Windows installer variants:

- **Full** (`crossposter-<version>-setup.exe`): wizard; lets you choose the install
  directory.
- **Mini** (`crossposter-<version>-setup-mini.exe`): one-click install, no options
  ([electron-builder.win-mini.yml](electron-builder.win-mini.yml)).
- **Portable** (`crossposter-<version>-portable.exe`): no install; just run it.

### Releasing

```bash
npm run release   # typecheck, compile, bump minor version, package all targets
npm run package   # same pipeline, without the version bump/commit/tag
```

[scripts/release.mjs](scripts/release.mjs) builds every platform this host can
produce (on Windows: `win` + `linux`). It also makes sure `build/icon.png` is at least
256×256 before packaging, upscaling with ImageMagick if needed. The version is only
bumped after the builds succeed.

### Updates

[src/main/updates.ts](src/main/updates.ts) (ported from Humbler) reads the
"latest release" API of the repository the build came from: on Actions, the repository
being built; locally, the `origin` remote. [scripts/package.mjs](scripts/package.mjs)
bakes that feed into the packaged app (`crossposter.releaseFeed` in its package.json).
Set `CROSSPOSTER_RELEASE_FEED` to use a different feed (GitHub or Gitea, several
separated by spaces), or `none` to build without update checks. Running from source
never checks unless `CROSSPOSTER_CHECK_UPDATES=1`.

Installing uses `electron-updater` with the release's `latest.yml` /
`latest-linux.yml` (written by electron-builder and uploaded by CI next to the
installers), so the download is checksum-verified before it's installed.
`latest-linux.yml` lists both the AppImage and the .deb; the packaging script fails if
either is missing from it.

### GitHub Actions

| Workflow | Runs on | Does |
| --- | --- | --- |
| [ci.yml](.github/workflows/ci.yml) | every push and PR | typecheck + compile |
| [release.yml](.github/workflows/release.yml) | a `v*` tag | Windows (full, mini, portable) and Linux (AppImage, deb), each on its own runner, then a GitHub release with `SHA256SUMS.txt` |
| [release-mac.yml](.github/workflows/release-mac.yml) | the same tag | macOS dmg + zip (Intel and Apple Silicon), added to that release |

The tag must match `package.json`'s version. `npm run release` makes both the version
bump and its tag, so publishing is:

```bash
npm run release
git push --follow-tags
```

A tag with a hyphen (`v1.0.0-beta.1`) becomes a prerelease. Either release workflow can
be re-run for an existing tag from the Actions tab (Run workflow). Builds are unsigned;
macOS signing turns on when the `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`,
`APPLE_APP_SPECIFIC_PASSWORD` and `APPLE_TEAM_ID` repository secrets exist.
