import browser from "webextension-polyfill";

const DARK_ICON = "icons/icon-dark.svg";
const LIGHT_ICON = "icons/icon-light.svg";

/**
 * The declarative `theme_icons` in manifest.json only reacts to an
 * explicitly installed browser theme - it doesn't reliably follow Firefox's
 * "default theme follows the OS" dark mode. Setting the icon here based on
 * prefers-color-scheme covers that case too, and takes priority over the
 * manifest's static icon once called.
 */
function applyIconForColorScheme(): void {
  const isDark = matchMedia("(prefers-color-scheme: dark)").matches;
  browser.action.setIcon({ path: isDark ? LIGHT_ICON : DARK_ICON });
}

export function watchColorScheme(): void {
  applyIconForColorScheme();
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyIconForColorScheme);
}
