/**
 * BrowserEngine
 * -------------
 * Navigation inside the active tab: visit, back, forward, jump, refresh.
 *
 * Each navigation stores a small "receipt" in state.lastNavigation (what the
 * stack looked like before the operation). The ConsistencyChecker uses that
 * receipt to independently verify that the operation behaved correctly,
 * e.g. that forward history really was dropped after a new visit.
 */
(function (root) {
  'use strict';

  const SiteRegistry = root.SiteRegistry || require('./siteRegistry.js');
  const HistoryManager = root.HistoryManager || require('./historyManager.js');
  const TabManager = root.TabManager || require('./tabManager.js');
  const CookieManager = root.CookieManager || require('./cookieManager.js');

  function getCurrentEntry(tab) {
    if (!tab || !Array.isArray(tab.history)) return null;
    const i = tab.currentIndex;
    return Number.isInteger(i) && i >= 0 && i < tab.history.length ? tab.history[i] : null;
  }
  function canGoBack(tab) { return !!tab && Number.isInteger(tab.currentIndex) && tab.currentIndex > 0 && tab.currentIndex < tab.history.length; }
  function canGoForward(tab) { return !!tab && Number.isInteger(tab.currentIndex) && tab.currentIndex >= 0 && tab.currentIndex < tab.history.length - 1; }

  function ids(list) { return list.map((e) => e.id); }

  function visitPage(state, input, opts) {
    const o = opts || {};
    const tab = TabManager.getActiveTab(state);
    if (!tab) return { ok: false, error: 'There is no active tab to navigate.' };

    const norm = SiteRegistry.normalizeInput(input);
    if (!norm.ok) return { ok: false, error: norm.error, code: norm.code };

    const current = getCurrentEntry(tab);
    if (current && current.url === norm.url && !o.forceNewEntry) {
      // Same page as the one on screen: a real browser reloads instead of adding a duplicate entry.
      state.stats.refreshes += 1;
      state.lastNavigation = { type: 'reload', tabId: tab.id, idsBefore: ids(tab.history), indexBefore: tab.currentIndex };
      return { ok: true, sameAsCurrent: true, tab, entry: current, removedForward: [], trimmed: [] };
    }

    const receipt = {
      type: 'visit',
      tabId: tab.id,
      indexBefore: tab.currentIndex,
      keptIds: ids(tab.history.slice(0, tab.currentIndex + 1)),
      discardedIds: ids(tab.history.slice(tab.currentIndex + 1))
    };
    const entry = HistoryManager.createEntry(state, norm.url, norm.title, o.now);
    const res = HistoryManager.addHistoryEntry(state, tab, entry);
    state.stats.pagesVisited += 1;
    receipt.entryId = entry.id;
    state.lastNavigation = receipt;
    const cookies = CookieManager.setCookiesForVisit(state, entry.url, o.now);
    return { ok: true, tab, entry, isSearch: norm.isSearch, removedForward: res.removed, trimmed: res.trimmed, cookies };
  }

  function step(state, delta) {
    const tab = TabManager.getActiveTab(state);
    if (!tab) return { ok: false, error: 'There is no active tab.' };
    const allowed = delta < 0 ? canGoBack(tab) : canGoForward(tab);
    if (!allowed) return { ok: false, error: delta < 0 ? 'There is no previous page in this tab.' : 'There is no next page in this tab.' };
    state.lastNavigation = { type: delta < 0 ? 'back' : 'forward', tabId: tab.id, idsBefore: ids(tab.history), indexBefore: tab.currentIndex };
    tab.currentIndex += delta;
    const entry = getCurrentEntry(tab);
    tab.title = entry.title;
    if (delta < 0) state.stats.backOps += 1; else state.stats.forwardOps += 1;
    return { ok: true, tab, entry };
  }

  function goBack(state) { return step(state, -1); }
  function goForward(state) { return step(state, +1); }

  /** Jump straight to any position in the active tab's stack (no entries are removed). */
  function goToIndex(state, index) {
    const tab = TabManager.getActiveTab(state);
    if (!tab) return { ok: false, error: 'There is no active tab.' };
    if (!Number.isInteger(index) || index < 0 || index >= tab.history.length) return { ok: false, error: 'History position ' + index + ' does not exist in this tab.' };
    if (index === tab.currentIndex) return { ok: true, tab, entry: getCurrentEntry(tab), unchanged: true };
    state.lastNavigation = { type: 'jump', tabId: tab.id, idsBefore: ids(tab.history), indexBefore: tab.currentIndex, indexAfter: index };
    tab.currentIndex = index;
    const entry = getCurrentEntry(tab);
    tab.title = entry.title;
    return { ok: true, tab, entry };
  }

  function refreshPage(state) {
    const tab = TabManager.getActiveTab(state);
    if (!tab) return { ok: false, error: 'There is no active tab.' };
    state.stats.refreshes += 1;
    state.lastNavigation = { type: 'reload', tabId: tab.id, idsBefore: ids(tab.history), indexBefore: tab.currentIndex };
    return { ok: true, tab, entry: getCurrentEntry(tab) };
  }

  const BrowserEngine = { getCurrentEntry, canGoBack, canGoForward, visitPage, goBack, goForward, goToIndex, refreshPage };

  root.BrowserEngine = BrowserEngine;
  if (typeof module !== 'undefined' && module.exports) module.exports = BrowserEngine;
})(typeof window !== 'undefined' ? window : globalThis);
