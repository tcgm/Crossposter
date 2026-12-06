// Dynamic electron-builder config (plain object export, matching electron-builder's
// `electron-builder.js` config-file convention). Compared to a static YAML file, this reads
// author/homepage/description from package.json and substitutes sane defaults for whatever's
// missing, so `.deb` packaging (which requires a homepage + maintainer email) builds regardless
// of how filled-out package.json is. (Same pattern as stormforge's electron-builder.js.)
const pkg = require('./package.json')

const DEFAULT_AUTHOR_NAME = 'TCGM'
const DEFAULT_MAINTAINER_EMAIL = 'thecrazygamemaster@gmail.com'
const DEFAULT_HOMEPAGE = 'https://github.com/tcgm/Crossposter'

/** Accepts package.json's `author` as a string ("Name <email>" or "Name"), an
 * { name, email } object, or nothing, and always returns a filled-in { name, email }. */
function resolveAuthor(author) {
  if (!author) {
    return { name: DEFAULT_AUTHOR_NAME, email: DEFAULT_MAINTAINER_EMAIL }
  }
  if (typeof author === 'string') {
    const match = author.match(/^(.*?)\s*(?:<(.+)>)?$/)
    return {
      name: (match && match[1]) || DEFAULT_AUTHOR_NAME,
      email: (match && match[2]) || DEFAULT_MAINTAINER_EMAIL
    }
  }
  return {
    name: author.name || DEFAULT_AUTHOR_NAME,
    email: author.email || DEFAULT_MAINTAINER_EMAIL
  }
}

const author = resolveAuthor(pkg.author)
const homepage = pkg.homepage || DEFAULT_HOMEPAGE
const description = pkg.description || 'Author a post once, then push it to your logged-in social accounts.'

module.exports = {
  appId: 'com.tcgm.crossposter',
  productName: 'Crossposter',

  // electron-builder reads description/homepage from package.json metadata, not from this
  // file directly - extraMetadata merges these defaults in at build time without touching
  // the committed package.json.
  extraMetadata: {
    description,
    homepage
  },

  directories: {
    buildResources: 'build'
  },

  // Update files: with a publish target, electron-builder writes latest.yml /
  // latest-linux.yml / latest-mac.yml next to the installers, and CI uploads them
  // with the rest (electron-builder itself never publishes: --publish never).
  // scripts/package.mjs sets the URL to this version's release on the repository
  // being built; the app installs from the release its update check finds, on
  // that same server (src/main/updates.ts).
  publish: {
    provider: 'generic',
    url: 'https://updates.invalid/'
  },
  files: [
    '!**/.vscode/*',
    '!src/*',
    '!electron.vite.config.{js,ts,mjs,cjs}',
    '!{.eslintignore,.eslintrc.cjs,.prettierignore,.prettierrc.yaml,dev-app-update.yml,CHANGELOG.md,README.md}',
    // Build-time only: packaging configs, release scripts, TS configs, source artwork.
    '!scripts/*',
    '!electron-builder.{js,*.yml}',
    '!tsconfig*.{json,tsbuildinfo}',
    '!crossposter.png'
  ],

  win: {
    target: 'nsis',
    executableName: 'crossposter',
    icon: 'build/icon.png'
  },
  linux: {
    target: ['AppImage', 'deb'],
    executableName: 'crossposter',
    icon: 'build/icon.png',
    category: 'Utility'
  },
  // dmg + zip for Intel and Apple Silicon. Needs a Mac (CI: release-mac.yml). Unsigned
  // (ad-hoc) until an Apple Developer ID is added as CSC_LINK / CSC_KEY_PASSWORD.
  mac: {
    target: [
      { target: 'dmg', arch: ['x64', 'arm64'] },
      { target: 'zip', arch: ['x64', 'arm64'] }
    ],
    icon: 'build/icon.png',
    category: 'public.app-category.social-networking',
    artifactName: '${name}-${version}-mac-${arch}.${ext}'
  },
  // deb-specific options live under their own top-level key (maintainer/packageName aren't
  // valid inside `linux` above). Setting maintainer directly satisfies the .deb build's
  // required author-email check without needing pkg.author.email to be present.
  deb: {
    maintainer: `${author.name} <${author.email}>`,
    packageName: 'crossposter'
  },

  // "Full" installer: step-by-step wizard, lets the user pick the install directory. This is
  // the default config; electron-builder.win-mini.yml extends it and overrides just the two
  // options below for the "mini" variant (see that file). Building full + mini + portable is
  // npm run package:win.
  nsis: {
    // Pinned to the installer GUID of earlier releases (it was derived from a previous appId), so new
    // installers keep upgrading existing installs in place instead of adding a second entry.
    guid: 'db08e3f2-3735-5e14-abd7-c478624be711',
    oneClick: false,
    allowToChangeInstallationDirectory: true,
    artifactName: '${name}-${version}-setup.${ext}',
    shortcutName: '${productName}',
    uninstallDisplayName: '${productName}',
    createDesktopShortcut: 'always'
  },
  // Standalone .exe, no installer - just extracts and runs. Built alongside the nsis pair
  // above via a separate `electron-builder --win portable` call in package:win (portable
  // isn't an nsis option, so it can't share that invocation).
  portable: {
    artifactName: '${name}-${version}-portable.${ext}'
  }
}
