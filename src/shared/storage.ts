import browser from "webextension-polyfill";
import { createEmptyGraph, type NavigationEntry, type TabGraph, type TabNode } from "./types.js";

const STORAGE_KEY = "tabGraph";

export async function getGraph(): Promise<TabGraph> {
  const stored = await browser.storage.local.get(STORAGE_KEY);
  const graph = stored[STORAGE_KEY] as TabGraph | undefined;
  return graph ?? createEmptyGraph();
}

async function saveGraph(graph: TabGraph): Promise<void> {
  await browser.storage.local.set({ [STORAGE_KEY]: graph });
}

// Browser events fire close together (e.g. webNavigation.onCommitted and a
// tabs.onUpdated title change for the same navigation), and their handlers
// are async. Without serializing access, two concurrent read-modify-write
// cycles can race: both read the same snapshot, and whichever writes last
// silently discards the other's change (lost update). Chaining every call
// onto this promise forces all graph mutations to run one at a time.
let writeQueue: Promise<unknown> = Promise.resolve();

/**
 * Reads the graph, applies `mutator` in place, persists the result and
 * returns it. Mutations are serialized (see `writeQueue` above) so
 * concurrent calls can't clobber each other.
 */
export function mutateGraph(mutator: (graph: TabGraph) => void): Promise<TabGraph> {
  const result = writeQueue.then(async () => {
    const graph = await getGraph();
    mutator(graph);
    await saveGraph(graph);
    return graph;
  });

  // keep the queue alive even if this mutation throws, so later calls
  // still run instead of getting stuck behind a rejected promise forever
  writeQueue = result.then(
    () => undefined,
    () => undefined
  );

  return result;
}

export function addTabNode(
  graph: TabGraph,
  tab: { id: number; windowId: number; openerTabId?: number }
): TabNode {
  const uniqueId = crypto.randomUUID();
  const node: TabNode = {
    uniqueId,
    tabId: tab.id,
    windowId: tab.windowId,
    openerUniqueId: tab.openerTabId ? graph.tabIdToUniqueId[tab.openerTabId] : undefined,
    history: [],
    closed: false,
    createdAt: Date.now()
  };

  graph.nodes[uniqueId] = node;
  graph.tabIdToUniqueId[tab.id] = uniqueId;
  return node;
}

export function getNodeByTabId(graph: TabGraph, tabId: number): TabNode | undefined {
  const uniqueId = graph.tabIdToUniqueId[tabId];
  return uniqueId ? graph.nodes[uniqueId] : undefined;
}

export function appendNavigationEntry(
  graph: TabGraph,
  tabId: number,
  entry: NavigationEntry
): void {
  const node = getNodeByTabId(graph, tabId);
  if (!node) {
    return;
  }
  node.history.push(entry);
}

/**
 * Patches the most recent history entry matching `url`, not just the last
 * entry in the array. Pages that auto-redirect (Wikipedia search results,
 * meta-refresh, JS redirects, etc.) can commit a second navigation before
 * the first page's title arrives, so "the last entry" and "the entry this
 * title actually belongs to" aren't always the same one.
 */
export function patchEntryByUrl(
  graph: TabGraph,
  tabId: number,
  url: string,
  patch: Partial<Pick<NavigationEntry, "title" | "faviconUrl">>
): void {
  const node = getNodeByTabId(graph, tabId);
  if (!node) {
    return;
  }

  for (let i = node.history.length - 1; i >= 0; i--) {
    const entry = node.history[i];
    if (entry?.url === url) {
      Object.assign(entry, patch);
      return;
    }
  }
}

export function markTabClosed(graph: TabGraph, tabId: number): void {
  const node = getNodeByTabId(graph, tabId);
  if (!node) {
    return;
  }
  node.closed = true;
  delete graph.tabIdToUniqueId[tabId];
}

/**
 * Walks the opener chain from the given tab up to its earliest known
 * ancestor. Stops gracefully if a link in the chain is missing rather
 * than throwing, since data can be incomplete (e.g. the extension was
 * installed after some tabs were already open).
 */
export function getAncestorChain(graph: TabGraph, tabId: number): TabNode[] {
  const chain: TabNode[] = [];
  let current = getNodeByTabId(graph, tabId);
  // skip the starting tab itself, we only want its ancestors
  current = current?.openerUniqueId ? graph.nodes[current.openerUniqueId] : undefined;

  const visited = new Set<string>();
  while (current && !visited.has(current.uniqueId)) {
    visited.add(current.uniqueId);
    chain.push(current);
    current = current.openerUniqueId ? graph.nodes[current.openerUniqueId] : undefined;
  }

  return chain;
}

/**
 * Removes closed tab nodes older than `maxAgeMs` that have no children
 * pointing at them, so the graph doesn't grow forever.
 */
export function pruneClosedNodes(graph: TabGraph, maxAgeMs: number): void {
  const now = Date.now();
  const referencedAsOpener = new Set<string>();
  for (const node of Object.values(graph.nodes)) {
    if (node.openerUniqueId) {
      referencedAsOpener.add(node.openerUniqueId);
    }
  }

  for (const [uniqueId, node] of Object.entries(graph.nodes)) {
    const isStale = node.closed && now - node.createdAt > maxAgeMs;
    if (isStale && !referencedAsOpener.has(uniqueId)) {
      delete graph.nodes[uniqueId];
    }
  }
}
