<div align="center">
  
<h1>🕒 hdigh &nbsp; <a href="https://addons.mozilla.org/ru/firefox/addon/hdigh/"><img src="https://blog.mozilla.org/addons/files/2020/04/get-the-addon-fx-apr-2020.svg" height="42"></a></h1>

</div>

> [!IMPORTANT]
> This extension is currently awaiting review on [addons.mozilla.org](https://addons.mozilla.org/) and isn't published yet. For now, you'll need to build it yourself - see [Development](#development) below.

Shows you the path of tabs that led you here - which tab opened which - plus the pages you visited within the current tab. Lost in tabs? This add-on helps you find your way back.

![Popup preview](assets/preview.png)

This is a fork of [rugk/how-did-i-get-here](https://github.com/rugk/how-did-i-get-here), which was an early, unfinished prototype (browser-session-only history, only the tab-opener chain, no tracking of in-tab navigation). This fork is a full rewrite:

* **Manifest V3**, TypeScript, and an esbuild-based build pipeline (no more raw scripts loaded via `<script>` tags).
* History now also tracks **navigation within a single tab**, not just which tab opened which.
* History is **persisted** in `browser.storage.local`, so it survives closing and reopening the browser (the original only kept it in `sessionStorage`, wiped on restart).
* A refreshed popup UI with dark mode support.

[Idea by](https://mstdn.io/@jomo/100080000369608251) [@jomo](https://mstdn.io/@jomo).
Also inspired by [KeepParentTabHistory](https://github.com/theborg3of5/KeepParentTabHistory) by [@theborg3of5](https://github.com/theborg3of5).

## Development

```sh
npm install
npm run dev      # esbuild --watch, output in dist/
npm run build    # production build, output in dist/
npm run package  # build + package a Firefox-ready zip into artifacts/
npm start         # launch Firefox with the extension loaded (web-ext run)
npm test          # unit tests (vitest)
npm run lint      # eslint
npm run typecheck # tsc --noEmit
```

To load it manually instead: build with `npm run build`, then load `dist/` as a temporary add-on via `about:debugging` in Firefox (or "Load unpacked" in Chrome).

## Permissions

| Permission      | Why                                                                                                 |
|:----------------|:-----------------------------------------------------------------------------------------------------|
| `tabs`          | To detect which tab opened which, and read each tab's title/favicon for the history list.            |
| `webNavigation` | To track the pages you visit *within* a single tab.                                                  |
| `storage`       | To remember the history locally so it survives closing and reopening the browser. Nothing leaves your device. |

## Contribute

Issues and pull requests are welcome - see [CONTRIBUTING.md](CONTRIBUTING.md). Translations live in [`src/_locales`](src/_locales).
