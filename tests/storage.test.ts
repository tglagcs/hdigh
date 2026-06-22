import { beforeEach, describe, expect, it, vi } from "vitest";

const storageData: Record<string, unknown> = {};

// Real chrome.storage.local structured-clones values on both get() and
// set() - callers never share object references with what's stored. The
// mock has to replicate that, otherwise concurrent mutateGraph() calls
// would (incorrectly) appear to mutate one shared object and the lost-
// update race below couldn't be reproduced.
vi.mock("webextension-polyfill", () => ({
  default: {
    storage: {
      local: {
        get: async (key: string) => ({ [key]: structuredClone(storageData[key]) }),
        set: async (items: Record<string, unknown>) => {
          for (const [key, value] of Object.entries(items)) {
            storageData[key] = structuredClone(value);
          }
        }
      }
    }
  }
}));

import {
  addTabNode,
  appendNavigationEntry,
  getAncestorChain,
  getGraph,
  markTabClosed,
  mutateGraph,
  patchEntryByUrl,
  pruneClosedNodes
} from "../src/shared/storage.js";
import { createEmptyGraph } from "../src/shared/types.js";

beforeEach(() => {
  for (const key of Object.keys(storageData)) {
    delete storageData[key];
  }
});

describe("getGraph", () => {
  it("returns an empty graph when nothing is stored", async () => {
    const graph = await getGraph();
    expect(graph).toEqual(createEmptyGraph());
  });
});

describe("addTabNode", () => {
  it("creates a node and resolves the opener chain via tabIdToUniqueId", () => {
    const graph = createEmptyGraph();
    const parent = addTabNode(graph, { id: 1, windowId: 1 });
    const child = addTabNode(graph, { id: 2, windowId: 1, openerTabId: 1 });

    expect(child.openerUniqueId).toBe(parent.uniqueId);
    expect(graph.tabIdToUniqueId[1]).toBe(parent.uniqueId);
    expect(graph.tabIdToUniqueId[2]).toBe(child.uniqueId);
  });
});

describe("appendNavigationEntry / patchEntryByUrl", () => {
  it("appends entries and patches the entry matching the given url", () => {
    const graph = createEmptyGraph();
    addTabNode(graph, { id: 1, windowId: 1 });

    appendNavigationEntry(graph, 1, { url: "https://a.example", title: "", timestamp: 1 });
    appendNavigationEntry(graph, 1, { url: "https://b.example", title: "", timestamp: 2 });
    patchEntryByUrl(graph, 1, "https://b.example", { title: "B page" });

    const node = graph.nodes[graph.tabIdToUniqueId[1]!]!;
    expect(node.history).toHaveLength(2);
    expect(node.history[0]!.title).toBe("");
    expect(node.history[1]!.title).toBe("B page");
  });

  it("patches the entry matching the url even if a newer entry was appended in between (auto-redirect race)", () => {
    const graph = createEmptyGraph();
    addTabNode(graph, { id: 1, windowId: 1 });

    appendNavigationEntry(graph, 1, { url: "https://search.example", title: "", timestamp: 1 });
    // the search page auto-redirects before its own title patch arrives
    appendNavigationEntry(graph, 1, { url: "https://article.example", title: "", timestamp: 2 });
    patchEntryByUrl(graph, 1, "https://search.example", { title: "Search results" });

    const node = graph.nodes[graph.tabIdToUniqueId[1]!]!;
    expect(node.history[0]!.title).toBe("Search results");
    expect(node.history[1]!.title).toBe("");
  });
});

describe("getAncestorChain", () => {
  it("walks from the immediate parent up to the oldest ancestor, excluding the tab itself", () => {
    const graph = createEmptyGraph();
    addTabNode(graph, { id: 1, windowId: 1 }); // grandparent
    addTabNode(graph, { id: 2, windowId: 1, openerTabId: 1 }); // parent
    addTabNode(graph, { id: 3, windowId: 1, openerTabId: 2 }); // self

    const chain = getAncestorChain(graph, 3);
    expect(chain.map((node) => node.tabId)).toEqual([2, 1]);
  });

  it("returns an empty array when the tab has no opener", () => {
    const graph = createEmptyGraph();
    addTabNode(graph, { id: 1, windowId: 1 });

    expect(getAncestorChain(graph, 1)).toEqual([]);
  });

  it("stops instead of looping forever if the chain is somehow circular", () => {
    const graph = createEmptyGraph();
    const a = addTabNode(graph, { id: 1, windowId: 1 });
    const b = addTabNode(graph, { id: 2, windowId: 1, openerTabId: 1 });
    // artificially create a cycle
    a.openerUniqueId = b.uniqueId;

    expect(() => getAncestorChain(graph, 2)).not.toThrow();
  });
});

describe("markTabClosed / pruneClosedNodes", () => {
  it("marks a node closed and removes the tabId mapping", () => {
    const graph = createEmptyGraph();
    addTabNode(graph, { id: 1, windowId: 1 });

    markTabClosed(graph, 1);

    expect(graph.tabIdToUniqueId[1]).toBeUndefined();
    const node = Object.values(graph.nodes)[0]!;
    expect(node.closed).toBe(true);
  });

  it("prunes old closed nodes that are not referenced as an opener", () => {
    const graph = createEmptyGraph();
    const node = addTabNode(graph, { id: 1, windowId: 1 });
    node.closed = true;
    node.createdAt = Date.now() - 1000 * 60 * 60 * 24 * 30; // 30 days ago

    pruneClosedNodes(graph, 1000 * 60 * 60 * 24 * 7);

    expect(graph.nodes[node.uniqueId]).toBeUndefined();
  });

  it("keeps a stale closed node if a child still references it as opener", () => {
    const graph = createEmptyGraph();
    const parent = addTabNode(graph, { id: 1, windowId: 1 });
    parent.closed = true;
    parent.createdAt = Date.now() - 1000 * 60 * 60 * 24 * 30;
    addTabNode(graph, { id: 2, windowId: 1, openerTabId: 1 });

    pruneClosedNodes(graph, 1000 * 60 * 60 * 24 * 7);

    expect(graph.nodes[parent.uniqueId]).toBeDefined();
  });
});

describe("mutateGraph", () => {
  it("persists mutations across calls", async () => {
    await mutateGraph((graph) => {
      addTabNode(graph, { id: 1, windowId: 1 });
    });

    const graph = await getGraph();
    expect(graph.tabIdToUniqueId[1]).toBeDefined();
  });

  it("serializes concurrent mutations instead of losing one (the webNavigation vs. tabs.onUpdated race)", async () => {
    await mutateGraph((graph) => {
      addTabNode(graph, { id: 1, windowId: 1 });
    });

    // fire both "events" without awaiting the first, like the browser does
    // when onCommitted and onUpdated happen for the same navigation
    const commit = mutateGraph((graph) => {
      appendNavigationEntry(graph, 1, { url: "https://a.example", title: "", timestamp: 1 });
    });
    const titleUpdate = mutateGraph((graph) => {
      patchEntryByUrl(graph, 1, "https://a.example", { title: "A page" });
    });

    await Promise.all([commit, titleUpdate]);

    const graph = await getGraph();
    const node = graph.nodes[graph.tabIdToUniqueId[1]!]!;
    expect(node.history).toHaveLength(1);
    expect(node.history[0]).toMatchObject({ url: "https://a.example", title: "A page" });
  });
});
