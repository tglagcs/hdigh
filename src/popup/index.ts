import browser from "webextension-polyfill";
import { getGraph } from "../shared/storage.js";
import { buildRenderableHistory, type RenderableTab } from "./render.js";
import type { NavigationEntry } from "../shared/types.js";

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> & { className?: string } = {},
  children: (Node | string)[] = []
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  Object.assign(node, props);
  for (const child of children) {
    node.append(child);
  }
  return node;
}

function faviconImg(url: string | undefined): HTMLImageElement {
  return el("img", {
    className: "favicon",
    src: url || "../icons/icon-light.svg",
    width: 16,
    height: 16,
    alt: ""
  });
}

function renderAncestorRow(tab: RenderableTab): HTMLLIElement {
  const title = tab.label?.title || tab.label?.url || browser.i18n.getMessage("untitledTab");
  const row = el("li", { className: `tabRow ancestorRow${tab.closed ? " closedTab" : ""}` }, [
    el("div", { className: "tabContent", tabIndex: 0 }, [
      faviconImg(tab.label?.faviconUrl),
      el("span", { className: "title", textContent: title })
    ])
  ]);

  row.addEventListener("click", () => openOrFocusTab(tab));
  row.querySelector(".tabContent")?.addEventListener("keydown", (event) => {
    if ((event as KeyboardEvent).key === "Enter") {
      openOrFocusTab(tab);
    }
  });

  return row;
}

function renderHistoryRow(entry: NavigationEntry, isCurrent: boolean): HTMLLIElement {
  const row = el("li", { className: `tabRow historyRow${isCurrent ? " currentRow" : ""}` }, [
    el("div", { className: "tabContent", tabIndex: 0 }, [
      faviconImg(entry.faviconUrl),
      el("span", { className: "title", textContent: entry.title || entry.url })
    ])
  ]);

  // every row is clickable, including the "current" one - after navigating
  // back/forward in the tab, the entry that used to be "current" is just a
  // regular history entry the user should be able to jump back to
  row.addEventListener("click", () => navigateActiveTabTo(entry.url));
  row.querySelector(".tabContent")?.addEventListener("keydown", (event) => {
    if ((event as KeyboardEvent).key === "Enter") {
      navigateActiveTabTo(entry.url);
    }
  });

  return row;
}

async function openOrFocusTab(tab: RenderableTab): Promise<void> {
  if (!tab.closed) {
    try {
      await browser.tabs.update(tab.tabId, { active: true });
      return;
    } catch {
      // tab no longer exists despite not being marked closed yet; fall through
    }
  }

  if (tab.label?.url) {
    await browser.tabs.create({ url: tab.label.url });
  }
}

async function navigateActiveTabTo(url: string): Promise<void> {
  const [activeTab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (activeTab?.id !== undefined) {
    await browser.tabs.update(activeTab.id, { url });
  }
}

async function renderPopup(): Promise<void> {
  const list = document.querySelector<HTMLUListElement>("#tabhistory");
  const emptyMessage = document.querySelector<HTMLElement>("#noElementFound");
  const headerTitle = document.querySelector<HTMLElement>("#currentTab .title");
  const headerFavicon = document.querySelector<HTMLImageElement>("#currentTab .favicon");
  if (!list || !emptyMessage || !headerTitle || !headerFavicon) {
    return;
  }

  const [activeTab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (activeTab?.id === undefined) {
    return;
  }

  const graph = await getGraph();
  const { ancestors, sameTabHistory } = buildRenderableHistory(graph, activeTab.id);

  headerTitle.textContent = activeTab.title ?? activeTab.url ?? "";
  headerFavicon.src = activeTab.favIconUrl || "../icons/icon-light.svg";

  list.innerHTML = "";

  for (const ancestor of ancestors) {
    list.append(renderAncestorRow(ancestor));
  }

  // Mark the entry matching the tab's actual current URL as "current" -
  // not just the most recent one in the array. After the user navigates
  // back/forward with the browser's own buttons, the most recent entry
  // we recorded is no longer where the tab actually is.
  const currentIndex = activeTab.url
    ? sameTabHistory.findLastIndex((entry) => entry.url === activeTab.url)
    : -1;

  sameTabHistory.forEach((entry, index) => {
    list.append(renderHistoryRow(entry, index === currentIndex));
  });

  const isEmpty = ancestors.length === 0 && sameTabHistory.length <= 1;
  emptyMessage.classList.toggle("invisible", !isEmpty);
  if (isEmpty) {
    emptyMessage.textContent = browser.i18n.getMessage("noHistoryFound");
  }
}

renderPopup();
