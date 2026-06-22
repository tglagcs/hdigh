import type { NavigationEntry, TabGraph, TabNode } from "../shared/types.js";
import { getAncestorChain, getNodeByTabId } from "../shared/storage.js";

export interface RenderableTab {
  uniqueId: string;
  tabId: number;
  closed: boolean;
  /** Best-known label for this tab (its most recent navigation entry). */
  label: NavigationEntry | undefined;
}

export interface RenderableHistory {
  /** Ancestor tabs (the opener chain), ordered oldest first, current tab last. */
  ancestors: RenderableTab[];
  /** The active tab itself. */
  current: RenderableTab | undefined;
  /** Same-tab navigation history of the active tab, oldest first. */
  sameTabHistory: NavigationEntry[];
}

function toRenderableTab(node: TabNode): RenderableTab {
  return {
    uniqueId: node.uniqueId,
    tabId: node.tabId,
    closed: node.closed,
    label: node.history[node.history.length - 1]
  };
}

export function buildRenderableHistory(graph: TabGraph, activeTabId: number): RenderableHistory {
  const currentNode = getNodeByTabId(graph, activeTabId);
  const ancestorNodes = getAncestorChain(graph, activeTabId).reverse();

  return {
    ancestors: ancestorNodes.map(toRenderableTab),
    current: currentNode ? toRenderableTab(currentNode) : undefined,
    sameTabHistory: currentNode ? currentNode.history : []
  };
}
