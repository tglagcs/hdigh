# Contributing

Thanks for considering contributing! Here's what you need to know.

## Setup

```sh
npm install
npm run dev   # esbuild --watch, rebuilds dist/ on every change
npm start     # launch Firefox with the extension loaded (web-ext run)
```

Before submitting a pull request, make sure these all pass:

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

## Project structure

* [`src/background`](src/background) - the background script: tracks tabs/navigation and persists the history graph to `browser.storage.local`.
* [`src/popup`](src/popup) - the popup UI shown when clicking the toolbar icon.
* [`src/shared`](src/shared) - shared types and the storage/graph logic, used by both background and popup.
* [`tests/`](tests) - unit tests (Vitest) for the storage/graph logic.
* [`src/_locales`](src/_locales) - translations (see below).
* [`src/manifest.json`](src/manifest.json) - the Manifest V3 manifest.

## Translations

To add or improve a translation, go to [`src/_locales/en`](src/_locales/en) and copy `messages.json` into a new directory at `src/_locales/<language-code>` (e.g. `src/_locales/fr` for French), then translate the `message` values. Keep the `description` fields as-is - they're just notes for translators, not shown to users.

See the [official MDN docs on i18n](https://developer.mozilla.org/Add-ons/WebExtensions/Internationalization#Providing_localized_strings_in__locales) for details.

## Tests

Unit tests live in [`tests/`](tests) and use [Vitest](https://vitest.dev/). They cover the storage/graph logic in [`src/shared/storage.ts`](src/shared/storage.ts) - not the popup UI, which is tested manually (see [README.md](README.md#development) for how to load the extension).

Run them with `npm test`.
