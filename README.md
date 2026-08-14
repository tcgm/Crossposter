# Crossposter

Write a post once, then push it out to your Patreon, Bluesky, and Twitter/X accounts
— without ever calling their APIs.

## How it works

Each added account gets its own persistent, isolated Electron session (like a separate
browser profile). You log into that account's real site once, inside the app, and it
stays signed in.

When you send a draft to an account, the app:
1. Opens that account's real compose page in its embedded session.
2. Runs a small script that locates the compose box and types your draft into it —
   the same DOM the site itself renders, no network calls of ours involved.
3. Leaves the page open so **you** click the platform's own "Post" button. Nothing is
   ever submitted automatically.

No credentials are stored by the app — they live only in that Chromium session's
cookies, exactly like a normal logged-in browser tab.

## Stack

Electron + React + TypeScript + Chakra UI, scaffolded with `electron-vite`.

## Adding a platform

Platform-specific logic lives in [src/main/platforms/](src/main/platforms/) — one file
per site, each exporting a `PlatformAdapter` with the site's login/compose URLs and a
`buildFillScript(draft)` that returns the injected JS. Because these rely on the
target site's current markup, they're the part most likely to need updates if a site
redesigns its compose UI.

## Development

```bash
npm install
npm run dev
```

## Building

```bash
npm run build:win
```
