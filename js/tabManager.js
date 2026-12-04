/**
 * TabManager
 * ----------
 * Every tab is an independent object:
 *   { id, title, history: [entry, ...], currentIndex, createdAt, pinned }
 * An empty history (currentIndex -1) means the tab shows the New Tab page.
 *
 * Invariants kept here:
 *   - there is always at least one open tab
 *   - activeTabId always points at an open tab
 *   - pinned tabs always sit before unpinned ones
 */
(function (root) {
  'use strict';

  const HistoryManager = root.HistoryManager || require('./historyManager.js');

  const CLOSED_LIMIT = 10;

  function makeTab(state, now) {
    return {
      id: HistoryManager.nextId(state, 'tab', state.incognito ? 'incognito-' : 'tab-'),
      title: 'New Tab',
      history: [],
      currentIndex: -1,
      createdAt: now || Date.now(),
      pinned: false
    };
  }

  function isPrivateId(id) { return /^incognito-/.test(String(id)); }
  function tabNumber(tab) { return tab ? String(tab.id).replace(/^(tab|incognito)-/, '') : '?'; }
  function tabLabel(tab) { return (tab && isPrivateId(tab.id) ? 'Private tab ' : 'Tab ') + tabNumber(tab); }

  function getTab(state, id) { return state.tabs.find((t) => t.id === id) || null; }
  function getTabIndex(state, id) { return state.tabs.findIndex((t) => t.id === id); }
  function getActiveTab(state) { return getTab(state, state.activeTabId); }
  function pinnedCount(state) { return state.tabs.filter((t) => t.pinned).length; }

  /** Stable re-order: pinned tabs first, relative order otherwise kept. */
  function normalizeOrder(state) {
    state.tabs = state.tabs.filter((t) => t.pinned).concat(state.tabs.filter((t) => !t.pinned));
  }

  function createTab(state, opts) {
    const o = opts || {};
    const tab = makeTab(state, o.now);
    const index = typeof o.index === 'number' ? Math.max(pinnedCount(state), Math.min(o.index, state.tabs.length)) : state.tabs.length;
    state.tabs.splice(index, 0, tab);
    if (o.activate !== false) state.activeTabId = tab.id;
    state.stats.tabsCreated += 1;
    return tab;
  }

  function switchTab(state, id) {
    const tab = getTab(state, id);
    if (!tab) return { ok: false, error: 'Tab "' + id + '" does not exist.' };
    const unchanged = state.activeTabId === id;
    state.activeTabId = id;
    return { ok: true, tab, unchanged };
  }

  /** Move to the next/previous tab, wrapping around (the "tab cycle"). */
  function cycleTab(state, direction) {
    if (state.tabs.length < 2) return { ok: false, error: 'Only one tab is open.' };
    const i = getTabIndex(state, state.activeTabId);
    const next = state.tabs[(i + (direction < 0 ? -1 : 1) + state.tabs.length) % state.tabs.length];
    return switchTab(state, next.id);
  }

  /**
   * Close a tab. If it was active, the tab to its right (or else its left)
   * becomes active. Closing the last tab opens a fresh New Tab, so the app
   * is never left without a tab.
   */
  function closeTab(state, id, now) {
    const index = getTabIndex(state, id);
    if (index === -1) return { ok: false, error: 'Tab "' + id + '" does not exist.' };
    const tab = state.tabs.splice(index, 1)[0];
    const wasActive = state.activeTabId === id;

    if (tab.history.length > 0 && !state.incognito) { // Incognito tabs are never remembered once closed
      state.closedTabs.unshift({ closedId: HistoryManager.nextId(state, 'closed', 'c'), tab, index, closedAt: now || Date.now() });
      if (state.closedTabs.length > CLOSED_LIMIT) state.closedTabs.length = CLOSED_LIMIT;
    }

    let replacement = null;
    if (state.tabs.length === 0) {
      replacement = createTab(state, { now });
    } else if (wasActive) {
      state.activeTabId = state.tabs[Math.min(index, state.tabs.length - 1)].id;
    }
    return { ok: true, tab, wasActive, replacement, activeTabId: state.activeTabId };
  }

  function closeOtherTabs(state, keepId, now) {
    if (!getTab(state, keepId)) return { ok: false, error: 'Tab "' + keepId + '" does not exist.' };
    const victims = state.tabs.filter((t) => t.id !== keepId && !t.pinned).map((t) => t.id);
    victims.forEach((id) => closeTab(state, id, now));
    state.activeTabId = keepId;
    return { ok: true, closed: victims.length };
  }

  /** Copies history + position; the copy gets fresh entry ids so it is fully independent. */
  function duplicateTab(state, id, now) {
    const index = getTabIndex(state, id);
    if (index === -1) return { ok: false, error: 'Tab "' + id + '" does not exist.' };
    const src = state.tabs[index];
    const copy = makeTab(state, now);
    copy.history = src.history.map((e) => ({ id: HistoryManager.nextId(state, 'entry', HistoryManager.entryPrefix(state)), url: e.url, title: e.title, visitedAt: e.visitedAt }));
    copy.currentIndex = src.currentIndex;
    copy.title = src.title;
    copy.pinned = src.pinned;
    copy.duplicatedFrom = src.id;
    state.tabs.splice(index + 1, 0, copy);
    state.activeTabId = copy.id;
    state.stats.tabsCreated += 1;
    return { ok: true, tab: copy, source: src };
  }

  function reopenClosedTab(state, closedId) {
    if (!state.closedTabs.length) return { ok: false, error: 'There are no recently closed tabs.' };
    const i = closedId ? state.closedTabs.findIndex((c) => c.closedId === closedId) : 0;
    if (i === -1) return { ok: false, error: 'That closed tab is no longer available.' };
    const record = state.closedTabs.splice(i, 1)[0];
    const tab = record.tab;
    if (getTab(state, tab.id)) tab.id = HistoryManager.nextId(state, 'tab', state.incognito ? 'incognito-' : 'tab-');
    state.tabs.splice(Math.min(record.index, state.tabs.length), 0, tab);
    normalizeOrder(state);
    state.activeTabId = tab.id;
    return { ok: true, tab };
  }

  /**
   * Reopen every recently closed tab. Undoing the closes in reverse order (newest first)
   * puts each tab back at the position it was closed from; the most recently closed one ends up active.
   */
  function reopenAllClosedTabs(state) {
    const ids = state.closedTabs.map((c) => c.closedId); // newest first
    const reopened = [];
    ids.forEach((id) => { const r = reopenClosedTab(state, id); if (r.ok) reopened.push(r.tab); });
    if (!reopened.length) return { ok: false, error: 'There are no recently closed tabs.' };
    state.activeTabId = reopened[0].id;
    return { ok: true, tabs: reopened };
  }

  /** Forget one closed tab without reopening it. */
  function removeClosedTab(state, closedId) {
    const i = state.closedTabs.findIndex((c) => c.closedId === closedId);
    if (i === -1) return { ok: false, error: 'That closed tab is no longer available.' };
    return { ok: true, record: state.closedTabs.splice(i, 1)[0] };
  }

  function clearClosedTabs(state) {
    const n = state.closedTabs.length;
    state.closedTabs = [];
    return n;
  }

  /** Drag-and-drop reordering. Pinned and unpinned tabs stay in their own groups. */
  function moveTab(state, id, toIndex) {
    const from = getTabIndex(state, id);
    if (from === -1) return { ok: false, error: 'Tab "' + id + '" does not exist.' };
    const tab = state.tabs.splice(from, 1)[0];
    const pins = pinnedCount(state);
    const lo = tab.pinned ? 0 : pins;
    const hi = tab.pinned ? pins : state.tabs.length;
    const to = Math.max(lo, Math.min(Number(toIndex) || 0, hi));
    state.tabs.splice(to, 0, tab);
    return { ok: true, from, to, tab };
  }

  function togglePin(state, id) {
    const from = getTabIndex(state, id);
    if (from === -1) return { ok: false, error: 'Tab "' + id + '" does not exist.' };
    const tab = state.tabs.splice(from, 1)[0];
    tab.pinned = !tab.pinned;
    state.tabs.splice(pinnedCount(state), 0, tab); // end of pinned group / start of unpinned group
    return { ok: true, tab, pinned: tab.pinned };
  }

  const TabManager = {
    CLOSED_LIMIT, makeTab, tabLabel, tabNumber, isPrivateId, getTab, getTabIndex, getActiveTab, pinnedCount, normalizeOrder,
    createTab, switchTab, cycleTab, closeTab, closeOtherTabs, duplicateTab, reopenClosedTab, reopenAllClosedTabs, removeClosedTab, clearClosedTabs, moveTab, togglePin
  };

  root.TabManager = TabManager;
  if (typeof module !== 'undefined' && module.exports) module.exports = TabManager;
})(typeof window !== 'undefined' ? window : globalThis);
