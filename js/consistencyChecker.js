/**
 * ConsistencyChecker
 * ------------------
 * Runs after EVERY state-changing action. Each check inspects the real state
 * (and, when available, a snapshot of what the UI is actually showing) and
 * returns a list of issues. Nothing here is hard-coded to "pass".
 *
 * runAllChecks(state, ui) -> {
 *   status: 'healthy' | 'issues' | 'failed',
 *   label:  'System Healthy' | 'Issues Detected' | 'Validation Failed',
 *   headline: 'All Checks Passed' | ...,
 *   passed, failed, skipped, total, results: [...], issues: [...], timestamp
 * }
 *
 * ui snapshot (optional): { backDisabled, forwardDisabled, displayedUrl, activeTabId, tabIds }
 */
(function (root) {
  'use strict';

  const HistoryManager = root.HistoryManager || require('./historyManager.js');
  const BrowserEngine = root.BrowserEngine || require('./browserEngine.js');
  const TabManager = root.TabManager || require('./tabManager.js');

  const SKIP = '__skip__';

  function tabsOf(state) { return Array.isArray(state.tabs) ? state.tabs.filter((t) => t && typeof t === 'object') : []; }
  function name(tab) { return tab && tab.id ? TabManager.tabLabel(tab) : 'unknown tab'; }
  function sameList(a, b) { return a.length === b.length && a.every((v, i) => v === b[i]); }

  // 1. Every tab has a valid browsing history.
  function validateHistory(state) {
    const issues = [];
    if (!Array.isArray(state.tabs)) return ['state.tabs is not an array.'];
    state.tabs.forEach((tab, i) => {
      if (!tab || typeof tab !== 'object') { issues.push('Tab slot ' + i + ' is not a tab object.'); return; }
      if (!Array.isArray(tab.history)) { issues.push(name(tab) + ' has no history array.'); return; }
      const seen = new Set();
      tab.history.forEach((e, j) => {
        if (!e || typeof e !== 'object') { issues.push(name(tab) + ' history[' + j + '] is not an entry.'); return; }
        if (typeof e.url !== 'string' || !/^https?:\/\//.test(e.url)) issues.push(name(tab) + ' history[' + j + '] has an invalid URL.');
        if (typeof e.title !== 'string') issues.push(name(tab) + ' history[' + j + '] has no title.');
        if (typeof e.id !== 'string' || !e.id) issues.push(name(tab) + ' history[' + j + '] has no id.');
        else if (seen.has(e.id)) issues.push(name(tab) + ' contains entry ' + e.id + ' twice.');
        seen.add(e.id);
      });
      if (tab.history.length > HistoryManager.LIMITS.TAB_HISTORY) issues.push(name(tab) + ' exceeds the ' + HistoryManager.LIMITS.TAB_HISTORY + '-entry limit.');
    });
    return issues;
  }

  // 2. Every tab has a valid current history index (an integer).
  function validateIndexType(state) {
    return tabsOf(state).filter((t) => !Number.isInteger(t.currentIndex))
      .map((t) => name(t) + ' has a non-integer currentIndex (' + String(t.currentIndex) + ').');
  }

  // 3. The current index never exceeds the history boundaries.
  function validateNavigationIndex(state) {
    const issues = [];
    tabsOf(state).forEach((t) => {
      if (!Array.isArray(t.history) || !Number.isInteger(t.currentIndex)) return;
      if (t.history.length === 0 && t.currentIndex !== -1) issues.push(name(t) + ' is empty but currentIndex is ' + t.currentIndex + ' (expected -1).');
      if (t.history.length > 0 && (t.currentIndex < 0 || t.currentIndex >= t.history.length)) {
        issues.push(name(t) + ' currentIndex ' + t.currentIndex + ' is outside 0..' + (t.history.length - 1) + '.');
      }
    });
    return issues;
  }

  // 4. No invalid tab references.
  function validateTabs(state) {
    const issues = [];
    const tabs = tabsOf(state);
    const ids = new Set();
    tabs.forEach((t) => {
      if (typeof t.id !== 'string' || !t.id) issues.push('A tab has no id.');
      else if (ids.has(t.id)) issues.push('Tab id "' + t.id + '" is used by more than one tab.');
      ids.add(t.id);
    });
    let seenUnpinned = false;
    tabs.forEach((t) => {
      if (!t.pinned) seenUnpinned = true;
      else if (seenUnpinned) issues.push(name(t) + ' is pinned but sits after an unpinned tab.');
    });
    (Array.isArray(state.closedTabs) ? state.closedTabs : []).forEach((c) => {
      if (!c || !c.tab || typeof c.tab.id !== 'string') issues.push('A recently-closed record has no tab.');
      else if (ids.has(c.tab.id)) issues.push('Closed tab "' + c.tab.id + '" is still listed as open.');
    });
    if (!Array.isArray(state.closedTabs)) issues.push('closedTabs is not an array.');
    if (state.lastNavigation && state.lastNavigation.tabId && typeof state.lastNavigation.tabId !== 'string') issues.push('lastNavigation points at an invalid tab id.');
    return issues;
  }

  // 5. The active tab exists.
  function validateActiveTab(state) {
    const tabs = tabsOf(state);
    if (tabs.length === 0) return ['There are no open tabs.'];
    if (typeof state.activeTabId !== 'string') return ['No active tab is set.'];
    if (!tabs.some((t) => t.id === state.activeTabId)) return ['Active tab "' + state.activeTabId + '" does not exist.'];
    return [];
  }

  // 6. Each tab maintains an independent history (no shared arrays or entries).
  function validateIndependence(state) {
    const issues = [];
    const arrays = new Map();
    const entries = new Map();
    const entryIds = new Map();
    tabsOf(state).forEach((t) => {
      if (!Array.isArray(t.history)) return;
      if (arrays.has(t.history)) issues.push(name(t) + ' shares its history array with ' + name(arrays.get(t.history)) + '.');
      arrays.set(t.history, t);
      t.history.forEach((e) => {
        if (!e || typeof e !== 'object') return;
        if (entries.has(e) && entries.get(e) !== t) issues.push(name(t) + ' shares an entry object with ' + name(entries.get(e)) + '.');
        entries.set(e, t);
        if (entryIds.has(e.id) && entryIds.get(e.id) !== t) issues.push('Entry id ' + e.id + ' appears in both ' + name(entryIds.get(e.id)) + ' and ' + name(t) + '.');
        entryIds.set(e.id, t);
      });
    });
    return Array.from(new Set(issues));
  }

  // 7. Forward history removed after a new visit (and back/forward/jump never delete entries).
  function validateForwardTruncation(state) {
    const nav = state.lastNavigation;
    if (!nav) return [];
    const tab = tabsOf(state).find((t) => t.id === nav.tabId);
    if (!tab || !Array.isArray(tab.history)) return []; // tab since closed: nothing to compare
    const now = tab.history.map((e) => e && e.id);
    if (nav.type === 'visit') {
      const issues = [];
      const expected = nav.keptIds.concat(nav.entryId).slice(-HistoryManager.LIMITS.TAB_HISTORY);
      const leftovers = (nav.discardedIds || []).filter((id) => now.includes(id));
      if (leftovers.length) issues.push(leftovers.length + ' forward entr' + (leftovers.length === 1 ? 'y was' : 'ies were') + ' not removed after visiting a new page in ' + name(tab) + '.');
      if (!sameList(now, expected)) issues.push(name(tab) + ' history does not equal [entries up to old position] + [new page].');
      if (tab.currentIndex !== tab.history.length - 1) issues.push(name(tab) + ' is not positioned on the newly visited page.');
      return issues;
    }
    if (nav.type === 'back' || nav.type === 'forward' || nav.type === 'jump' || nav.type === 'reload') {
      if (!sameList(now, nav.idsBefore)) return ['A ' + nav.type + ' operation changed the entries of ' + name(tab) + ' (it must only move the index).'];
    }
    return [];
  }

  // 8. Back and Forward button states match the current history position.
  function validateNavButtons(state, ui) {
    if (!ui) return SKIP;
    const tab = TabManager.getActiveTab(state);
    const issues = [];
    const expectBackDisabled = !BrowserEngine.canGoBack(tab);
    const expectFwdDisabled = !BrowserEngine.canGoForward(tab);
    if (ui.backDisabled !== expectBackDisabled) issues.push('Back button is ' + (ui.backDisabled ? 'disabled' : 'enabled') + ' but should be ' + (expectBackDisabled ? 'disabled' : 'enabled') + '.');
    if (ui.forwardDisabled !== expectFwdDisabled) issues.push('Forward button is ' + (ui.forwardDisabled ? 'disabled' : 'enabled') + ' but should be ' + (expectFwdDisabled ? 'disabled' : 'enabled') + '.');
    return issues;
  }

  // 9. The displayed current URL matches the active tab's current entry.
  function validateDisplayedUrl(state, ui) {
    if (!ui) return SKIP;
    const entry = BrowserEngine.getCurrentEntry(TabManager.getActiveTab(state));
    const expected = entry ? entry.url : '';
    return ui.displayedUrl === expected ? [] : ['Page shows "' + (ui.displayedUrl || 'New Tab') + '" but the active tab is on "' + (expected || 'New Tab') + '".'];
  }

  // 10. The tab bar shows exactly the open tabs, with the right one highlighted.
  function validateTabStrip(state, ui) {
    if (!ui) return SKIP;
    const issues = [];
    const ids = tabsOf(state).map((t) => t.id);
    if (!sameList(ui.tabIds || [], ids)) issues.push('Tab bar shows [' + (ui.tabIds || []).join(', ') + '] but open tabs are [' + ids.join(', ') + '].');
    if (ui.activeTabId !== state.activeTabId) issues.push('Tab bar highlights "' + ui.activeTabId + '" but the active tab is "' + state.activeTabId + '".');
    return issues;
  }

  // 11. Tab titles reflect each tab's current page.
  function validateTitles(state) {
    return tabsOf(state).filter((t) => Array.isArray(t.history)).map((t) => {
      const e = BrowserEngine.getCurrentEntry(t);
      const expected = e ? e.title : 'New Tab';
      return t.title === expected ? null : name(t) + ' title "' + t.title + '" should be "' + expected + '".';
    }).filter(Boolean);
  }

  // 12. Statistics are sane counters.
  function validateStats(state) {
    const s = state.stats || {};
    const issues = ['pagesVisited', 'tabsCreated', 'backOps', 'forwardOps', 'actions', 'checksRun', 'refreshes']
      .filter((k) => !Number.isInteger(s[k]) || s[k] < 0).map((k) => 'Statistic "' + k + '" is not a non-negative integer.');
    if (Number.isInteger(s.tabsCreated) && s.tabsCreated < tabsOf(state).length) {
      issues.push('More tabs are open (' + tabsOf(state).length + ') than were ever created (' + s.tabsCreated + ').');
    }
    return issues;
  }

  // 13. Cookies are well-formed and respect the third-party setting.
  function validateCookies(state) {
    if (state.cookies === undefined) return [];
    if (!Array.isArray(state.cookies)) return ['cookies is not an array.'];
    const issues = [];
    const keys = new Set();
    const now = Date.now();
    state.cookies.forEach((c, i) => {
      if (!c || typeof c.domain !== 'string' || typeof c.name !== 'string' || typeof c.value !== 'string') { issues.push('Cookie #' + i + ' is malformed.'); return; }
      const key = c.domain + '|' + c.name;
      if (keys.has(key)) issues.push('Cookie "' + c.name + '" is stored twice for ' + c.domain + '.');
      keys.add(key);
      if (c.size !== c.name.length + c.value.length) issues.push('Cookie "' + c.name + '" on ' + c.domain + ' reports the wrong size.');
      if (c.expiresAt !== null && c.expiresAt <= now - 1000) issues.push('Expired cookie "' + c.name + '" on ' + c.domain + ' was not removed.');
      if (c.thirdParty && state.settings && state.settings.blockThirdPartyCookies) issues.push('Third-party cookie "' + c.name + '" exists although third-party cookies are blocked.');
      if (state.incognito && !/^pk/.test(String(c.id))) issues.push('A normal-window cookie leaked into Incognito.');
      if (!state.incognito && /^pk/.test(String(c.id))) issues.push('An Incognito cookie leaked into the normal window.');
    });
    return issues;
  }

  // 14. Incognito stays private: nothing recorded, nothing persisted, nothing leaked between windows.
  const PRIVATE_IN_STORAGE = /"(incognito-\d+|pe\d+|pk\d+)"/;
  function validatePrivacy(state, ui, ctx) {
    const issues = [];
    const tabs = tabsOf(state);
    if (state.incognito) {
      if ((state.globalHistory || []).length) issues.push('Incognito recorded ' + state.globalHistory.length + ' browsing-history record(s).');
      if ((state.closedTabs || []).length) issues.push('Incognito remembered ' + state.closedTabs.length + ' closed tab(s).');
      tabs.forEach((t) => { if (!TabManager.isPrivateId(t.id)) issues.push(name(t) + ' in the Incognito window is not a private tab.'); });
    } else {
      tabs.forEach((t) => { if (TabManager.isPrivateId(t.id)) issues.push('Private tab "' + t.id + '" is open in the normal window.'); });
      (state.globalHistory || []).forEach((r) => { if (TabManager.isPrivateId(r.tabId) || /^pe/.test(String(r.entryId))) issues.push('Browsing history contains a visit from Incognito.'); });
      (state.closedTabs || []).forEach((c) => { if (c && c.tab && TabManager.isPrivateId(c.tab.id)) issues.push('Recently closed list contains an Incognito tab.'); });
    }
    if (ctx && typeof ctx.persistedRaw === 'string' && PRIVATE_IN_STORAGE.test(ctx.persistedRaw)) issues.push('Incognito data was found in LocalStorage.');
    if (ctx && ctx.persistedRaw && /"incognito"\s*:\s*true/.test(ctx.persistedRaw)) issues.push('An Incognito session was written to LocalStorage.');
    return Array.from(new Set(issues));
  }

  const CHECKS = [
    { id: 'history-valid', label: 'Every tab has a valid browsing history', fn: validateHistory, critical: true },
    { id: 'index-valid', label: 'Every tab has a valid current index', fn: validateIndexType, critical: true },
    { id: 'index-bounds', label: 'Current index stays inside history bounds', fn: validateNavigationIndex, critical: true },
    { id: 'tab-refs', label: 'No invalid tab references', fn: validateTabs, critical: true },
    { id: 'active-tab', label: 'Active tab exists', fn: validateActiveTab, critical: true },
    { id: 'independent', label: 'Each tab keeps an independent history', fn: validateIndependence, critical: true },
    { id: 'forward-truncation', label: 'Forward history removed after a new visit', fn: validateForwardTruncation, critical: false },
    { id: 'nav-buttons', label: 'Back / Forward buttons match position', fn: validateNavButtons, critical: false },
    { id: 'displayed-url', label: 'Displayed URL matches current entry', fn: validateDisplayedUrl, critical: false },
    { id: 'tab-strip', label: 'Tab bar matches open tabs', fn: validateTabStrip, critical: false },
    { id: 'tab-titles', label: 'Tab titles match current pages', fn: validateTitles, critical: false },
    { id: 'stats', label: 'Statistics are valid counters', fn: validateStats, critical: false },
    { id: 'cookies', label: 'Cookies are valid and respect blocking', fn: validateCookies, critical: false },
    { id: 'privacy', label: 'Incognito stays private (nothing saved or leaked)', fn: validatePrivacy, critical: true }
  ];

  function runAllChecks(state, ui, ctx) {
    if (state && state.stats && Number.isInteger(state.stats.checksRun)) state.stats.checksRun += 1;
    const results = CHECKS.map((c) => {
      let out;
      try { out = c.fn(state, ui, ctx); } catch (err) { out = ['Checker crashed: ' + (err && err.message ? err.message : String(err))]; }
      if (out === SKIP) return { id: c.id, label: c.label, critical: c.critical, status: 'skipped', issues: [] };
      return { id: c.id, label: c.label, critical: c.critical, status: out.length ? 'failed' : 'passed', issues: out };
    });
    const failedResults = results.filter((r) => r.status === 'failed');
    const passed = results.filter((r) => r.status === 'passed').length;
    const skipped = results.filter((r) => r.status === 'skipped').length;
    const critical = failedResults.some((r) => r.critical);
    const status = failedResults.length === 0 ? 'healthy' : critical ? 'failed' : 'issues';
    return {
      status,
      label: status === 'healthy' ? 'System Healthy' : status === 'failed' ? 'Validation Failed' : 'Issues Detected',
      headline: status === 'healthy' ? 'All Checks Passed' : failedResults.length + ' of ' + (results.length - skipped) + ' checks failed',
      passed,
      failed: failedResults.length,
      skipped,
      total: results.length,
      results,
      issues: failedResults.reduce((acc, r) => acc.concat(r.issues), []),
      timestamp: Date.now()
    };
  }

  /** Best-effort repair used by the "Repair state" button and when loading damaged storage. */
  function repairState(state) {
    const fixes = [];
    if (!Array.isArray(state.tabs)) { state.tabs = []; fixes.push('Rebuilt the tab list.'); }
    const before = state.tabs.length;
    state.tabs = state.tabs.filter((t) => t && typeof t === 'object');
    if (state.tabs.length !== before) fixes.push('Removed ' + (before - state.tabs.length) + ' broken tab slot(s).');

    const ids = new Set();
    const usedArrays = new Set();
    const usedEntries = new Set();
    state.tabs.forEach((t) => {
      if (typeof t.id !== 'string' || !t.id || ids.has(t.id)) { t.id = HistoryManager.nextId(state, 'tab', state.incognito ? 'incognito-' : 'tab-'); fixes.push('Gave a tab a new unique id (' + t.id + ').'); }
      ids.add(t.id);
      if (!Array.isArray(t.history)) { t.history = []; fixes.push(name(t) + ': rebuilt missing history.'); }
      if (usedArrays.has(t.history)) { t.history = t.history.slice(); fixes.push(name(t) + ': un-shared its history array.'); }
      const cleaned = t.history.filter((e) => e && typeof e.url === 'string' && /^https?:\/\//.test(e.url));
      if (cleaned.length !== t.history.length) fixes.push(name(t) + ': dropped ' + (t.history.length - cleaned.length) + ' invalid entr(ies).');
      t.history = cleaned.map((e) => {
        if (usedEntries.has(e) || typeof e.id !== 'string') {
          fixes.push(name(t) + ': copied a shared/unnamed entry.');
          return { id: HistoryManager.nextId(state, 'entry', HistoryManager.entryPrefix(state)), url: e.url, title: String(e.title || e.url), visitedAt: Number(e.visitedAt) || Date.now() };
        }
        return e;
      });
      usedArrays.add(t.history);
      t.history.forEach((e) => usedEntries.add(e));
      const max = t.history.length - 1;
      let idx = Number.isInteger(t.currentIndex) ? t.currentIndex : max;
      idx = t.history.length === 0 ? -1 : Math.max(0, Math.min(idx, max));
      if (idx !== t.currentIndex) { fixes.push(name(t) + ': clamped currentIndex ' + t.currentIndex + ' to ' + idx + '.'); t.currentIndex = idx; }
      const e = BrowserEngine.getCurrentEntry(t);
      const title = e ? e.title : 'New Tab';
      if (t.title !== title) { t.title = title; fixes.push(name(t) + ': resynced its title.'); }
    });
    if (state.tabs.length === 0) { TabManager.createTab(state); fixes.push('Opened a new tab because none were left.'); }
    if (!state.tabs.some((t) => t.id === state.activeTabId)) { state.activeTabId = state.tabs[0].id; fixes.push('Re-pointed the active tab to ' + name(state.tabs[0]) + '.'); }
    TabManager.normalizeOrder(state);
    if (!Array.isArray(state.closedTabs)) state.closedTabs = [];
    state.closedTabs = state.closedTabs.filter((c) => c && c.tab && typeof c.tab.id === 'string' && !ids.has(c.tab.id));
    Object.keys(state.stats || {}).forEach((k) => {
      if (!Number.isInteger(state.stats[k]) || state.stats[k] < 0) { state.stats[k] = Math.max(0, Math.floor(Number(state.stats[k]) || 0)); fixes.push('Reset statistic "' + k + '".'); }
    });
    if (state.stats.tabsCreated < state.tabs.length) state.stats.tabsCreated = state.tabs.length;
    if (Array.isArray(state.cookies)) {
      const seen = new Set();
      const before = state.cookies.length;
      state.cookies = state.cookies.filter((c) => {
        if (!c || typeof c.name !== 'string' || typeof c.value !== 'string' || typeof c.domain !== 'string') return false;
        const k = c.domain + '|' + c.name;
        if (seen.has(k)) return false;
        seen.add(k);
        if (c.thirdParty && state.settings && state.settings.blockThirdPartyCookies) return false;
        if (c.expiresAt !== null && c.expiresAt <= Date.now()) return false;
        c.size = c.name.length + c.value.length;
        return true;
      });
      if (state.cookies.length !== before) fixes.push('Removed ' + (before - state.cookies.length) + ' invalid or blocked cookie(s).');
    }
    if (state.incognito) {
      if (state.globalHistory.length) { state.globalHistory = []; fixes.push('Erased browsing history recorded in Incognito.'); }
      if (state.closedTabs.length) { state.closedTabs = []; fixes.push('Erased closed tabs remembered in Incognito.'); }
    } else {
      const n = state.globalHistory.length;
      state.globalHistory = state.globalHistory.filter((r) => !TabManager.isPrivateId(r.tabId) && !/^pe/.test(String(r.entryId)));
      if (n !== state.globalHistory.length) fixes.push('Removed Incognito visits from browsing history.');
    }
    state.lastNavigation = null;
    return fixes;
  }

  const ConsistencyChecker = {
    CHECKS, runAllChecks, repairState,
    validateTabs, validateHistory, validateActiveTab, validateNavigationIndex,
    validateIndependence, validateForwardTruncation, validateNavButtons, validateDisplayedUrl, validateCookies, validatePrivacy
  };

  root.ConsistencyChecker = ConsistencyChecker;
  if (typeof module !== 'undefined' && module.exports) module.exports = ConsistencyChecker;
})(typeof window !== 'undefined' ? window : globalThis);
