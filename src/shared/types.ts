export interface NavigationEntry {
  url: string;
  title: string;
  faviconUrl?: string;
  timestamp: number;
  transitionType?: string;
}

export interface TabNode {
  uniqueId: string;
  tabId: number;
  windowId: number;
  openerUniqueId?: string;
  history: NavigationEntry[];
  closed: boolean;
  createdAt: number;
}

export interface TabGraph {
  nodes: Record<string, TabNode>;
  tabIdToUniqueId: Record<number, string>;
}

export function createEmptyGraph(): TabGraph {
  return { nodes: {}, tabIdToUniqueId: {} };
}
