import browser, { type Tabs, type WebNavigation } from "webextension-polyfill";
import {
  addTabNode,
  appendNavigationEntry,
  markTabClosed,
  mutateGraph,
  patchEntryByUrl,
  pruneClosedNodes
} from "../shared/storage.js";

const PRUNE_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export function registerListeners(): void {
  browser.tabs.onCreated.addListener(onTabCreated);
  browser.webNavigation.onCommitted.addListener(onNavigationCommitted);
  browser.tabs.onUpdated.addListener(onTabUpdated);
  browser.tabs.onRemoved.addListener(onTabRemoved);
  browser.runtime.onInstalled.addListener(onStartupOrInstall);
  browser.runtime.onStartup.addListener(onStartupOrInstall);
}

async function onTabCreated(tab: Tabs.Tab): Promise<void> {
  if (tab.id === undefined || tab.windowId === undefined) {
    return;
  }

  await mutateGraph((graph) => {
    addTabNode(graph, { id: tab.id!, windowId: tab.windowId!, openerTabId: tab.openerTabId });
  });
}

async function onNavigationCommitted(details: WebNavigation.OnCommittedDetailsType): Promise<void> {
  // ignore navigation in iframes, we only care about the tab's main document
  if (details.frameId !== 0) {
    return;
  }

  await mutateGraph((graph) => {
    appendNavigationEntry(graph, details.tabId, {
      url: details.url,
      title: "",
      timestamp: Date.now(),
      transitionType: details.transitionType
    });
  });
}

async function onTabUpdated(
  tabId: number,
  changeInfo: Tabs.OnUpdatedChangeInfoType,
  tab: Tabs.Tab
): Promise<void> {
  if (!tab.url || (changeInfo.title === undefined && changeInfo.favIconUrl === undefined)) {
    return;
  }

  // Match by tab.url (the page this update actually belongs to) rather than
  // "whatever is currently the last history entry" - pages that auto-redirect
  // can commit a new navigation before the previous page's title arrives.
  await mutateGraph((graph) => {
    patchEntryByUrl(graph, tabId, tab.url!, {
      title: tab.title,
      faviconUrl: tab.favIconUrl
    });
  });
}

async function onTabRemoved(tabId: number): Promise<void> {
  await mutateGraph((graph) => {
    markTabClosed(graph, tabId);
    pruneClosedNodes(graph, PRUNE_MAX_AGE_MS);
  });
}

async function onStartupOrInstall(): Promise<void> {
  const tabs = await browser.tabs.query({});

  await mutateGraph((graph) => {
    for (const tab of tabs) {
      if (tab.id === undefined || tab.windowId === undefined) {
        continue;
      }
      if (graph.tabIdToUniqueId[tab.id]) {
        continue;
      }

      const node = addTabNode(graph, {
        id: tab.id,
        windowId: tab.windowId,
        openerTabId: tab.openerTabId
      });

      if (tab.url) {
        node.history.push({
          url: tab.url,
          title: tab.title ?? "",
          faviconUrl: tab.favIconUrl,
          timestamp: Date.now()
        });
      }
    }
  });
}
