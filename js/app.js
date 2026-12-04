/**
 * app.js — controller
 * -------------------
 * Wires DOM events and keyboard shortcuts to the engine modules.
 *
 * Every state-changing action goes through act():
 *     action → log it → render → run ConsistencyChecker → save (only if healthy)
 */
(function () {
  'use strict';

  const { HistoryManager, ActionLogger, TabManager, BrowserEngine, ConsistencyChecker, StorageManager, CookieManager, SiteRenderer, UIManager: UI } = window;
  const A = ActionLogger.ACTIONS;
  const $ = (id) => document.getElementById(id);

  let state;                 // the window on screen (normal or Incognito)
  let normalState;           // the normal window: validated and saved to LocalStorage
  let privateState = null;   // the Incognito window: memory only, discarded on close
  let theme = StorageManager.loadTheme();
  let lastReport = null;
  let uiFault = false;
  let saveWarned = false;

  // UI-only state (not persisted, not part of the engine).
  const view = {
    historyFilter: { query: '', range: 'all', date: '' },
    logFilter: { query: '', result: 'all' },
    tabsQuery: '',
    closedQuery: '',
    cookieQuery: '',
    cookieOpen: new Set(),
    privateTabs: 0,
    addressDirty: false,
    removed: null,
    reloadToken: 0
  };

  // ======================================================================
  // Core loop
  // ======================================================================

  function log(type, target, result, message) { return ActionLogger.logAction(state, type, target, result, message); }

  function act(fn) {
    try {
      fn();
    } catch (err) {
      console.error(err);
      log('Unexpected Error', '-', 'Failed', err && err.message ? err.message : String(err));
      UI.toast('Something went wrong: ' + (err && err.message ? err.message : err), 'error');
    }
    commit();
  }

  function commit() {
    view.privateTabs = !state.incognito && privateState ? privateState.tabs.length : 0;
    try {
      UI.renderAll(state, view);
    } catch (err) {
      console.error('Render failed', err);
    }
    if (uiFault) {
      // Demo fault: pretend the page view got out of sync with the engine.
      $('page-info').dataset.url = 'https://tampered.example';
      if ($('page-url')) $('page-url').textContent = 'https://tampered.example';
      uiFault = false;
    }
    validate();
    view.removed = null;
  }

  function validate() {
    const report = ConsistencyChecker.runAllChecks(state, UI.snapshot(), { persistedRaw: StorageManager.readRaw() });
    lastReport = report;
    let saveInfo;
    if (report.failed > 0) {
      ActionLogger.logAction(state, A.CHECK, report.failed + ' check(s) failed', 'Failed', report.issues.join(' | '), { countAsAction: false });
      UI.renderActivityLogs(state, view.logFilter);
      saveInfo = 'Not saved – state has issues';
    } else if (state.incognito) {
      saveInfo = 'Incognito – nothing is saved';
    } else {
      const res = StorageManager.saveState(state);
      if (!res.ok) {
        saveInfo = 'Save failed';
        if (!saveWarned) { UI.toast(res.error, 'error'); saveWarned = true; }
      } else {
        saveInfo = res.persistent ? 'Saved' + (res.trimmed ? ' (trimmed)' : '') : 'Memory only – LocalStorage unavailable';
      }
    }
    UI.renderStats(state);
    UI.renderChecker(state, report, saveInfo);
    return report;
  }

  function quietSave() {
    if (!state.incognito && lastReport && lastReport.failed === 0) StorageManager.saveState(state);
  }

  const label = (tab) => TabManager.tabLabel(tab);
  const activeTab = () => TabManager.getActiveTab(state);
  const position = (tab) => label(tab) + ' · page ' + (tab.currentIndex + 1) + ' of ' + tab.history.length;

  // ======================================================================
  // Navigation
  // ======================================================================

  function visit(input, source) {
    act(() => {
      const res = BrowserEngine.visitPage(state, input);
      if (!res.ok) {
        log(A.VISIT, String(input || '').trim().slice(0, 80) || '(empty input)', 'Failed', res.error);
        UI.toast(res.error, 'error');
        UI.flashAddressError();
        return;
      }
      view.addressDirty = false;
      if (document.activeElement === $('address-input')) $('address-input').blur();
      if (res.sameAsCurrent) {
        view.reloadToken++;
        log(A.RELOAD, res.entry.title, 'Success', 'Same URL as the current page, so it was reloaded instead of adding a duplicate entry.');
        return;
      }
      let msg = position(res.tab);
      if (res.removedForward.length) {
        const names = res.removedForward.map((e) => e.title).join(', ');
        msg += ' · forward history removed: ' + names;
        view.removed = { tabId: res.tab.id, entries: res.removedForward };
        UI.toast('Forward history replaced: removed ' + names, 'warn');
      }
      if (res.trimmed.length) msg += ' · trimmed ' + res.trimmed.length + ' oldest entr' + (res.trimmed.length === 1 ? 'y' : 'ies') + ' (limit ' + HistoryManager.LIMITS.TAB_HISTORY + ')';
      if (res.cookies && (res.cookies.created || res.cookies.blocked)) {
        msg += ' · cookies: ' + res.cookies.created + ' new' + (res.cookies.blocked ? ', ' + res.cookies.blocked + ' third-party blocked' : '');
      }
      if (state.incognito) msg += ' · private: not added to history';
      log(source === 'history' ? A.REVISIT : A.VISIT, res.entry.title + ' (' + res.entry.url + ')', 'Success', msg);
    });
  }

  function back() {
    act(() => {
      const r = BrowserEngine.goBack(state);
      const tab = activeTab();
      if (!r.ok) { log(A.BACK, tab ? label(tab) : '-', 'Failed', r.error); UI.toast(r.error, 'warn'); return; }
      log(A.BACK, r.entry.title + ' (' + r.entry.url + ')', 'Success', position(r.tab));
    });
  }

  function forward() {
    act(() => {
      const r = BrowserEngine.goForward(state);
      const tab = activeTab();
      if (!r.ok) { log(A.FORWARD, tab ? label(tab) : '-', 'Failed', r.error); UI.toast(r.error, 'warn'); return; }
      log(A.FORWARD, r.entry.title + ' (' + r.entry.url + ')', 'Success', position(r.tab));
    });
  }

  function jump(index) {
    const tab = activeTab();
    if (tab && index === tab.currentIndex) return;
    act(() => {
      const r = BrowserEngine.goToIndex(state, index);
      if (!r.ok) { log(A.JUMP, 'position ' + index, 'Failed', r.error); UI.toast(r.error, 'warn'); return; }
      log(A.JUMP, r.entry.title + ' (' + r.entry.url + ')', 'Success', position(r.tab) + ' · no entries were removed');
    });
  }

  function refresh() {
    act(() => {
      const r = BrowserEngine.refreshPage(state);
      if (!r.ok) { log(A.RELOAD, '-', 'Failed', r.error); return; }
      view.reloadToken++;
      log(A.RELOAD, r.entry ? r.entry.title : 'New Tab', 'Success', label(r.tab));
    });
  }

  // ======================================================================
  // Tabs
  // ======================================================================

  function newTab() {
    act(() => {
      const tab = TabManager.createTab(state);
      view.addressDirty = false;
      log(A.NEW_TAB, label(tab), 'Success', state.tabs.length + ' tab(s) open');
    });
    focusAddress();
  }

  function switchTab(id) {
    if (id === state.activeTabId) return;
    act(() => {
      const r = TabManager.switchTab(state, id);
      if (!r.ok) { log(A.SWITCH_TAB, id, 'Failed', r.error); return; }
      view.addressDirty = false;
      log(A.SWITCH_TAB, label(r.tab) + ' — ' + r.tab.title, 'Success', r.tab.history.length ? position(r.tab) : 'New Tab page');
    });
  }

  function closeTab(id) {
    if (state.incognito && state.tabs.length === 1 && TabManager.getTab(state, id)) { closeIncognito(); return; }
    act(() => {
      const r = TabManager.closeTab(state, id);
      if (!r.ok) { log(A.CLOSE_TAB, id, 'Failed', r.error); UI.toast(r.error, 'error'); return; }
      view.addressDirty = false;
      const now = TabManager.getActiveTab(state);
      const msg = r.replacement ? 'Last tab closed, so a fresh New Tab was opened.' : r.wasActive ? 'Switched to ' + label(now) + '.' : 'Active tab unchanged.';
      if (state.incognito) { log(A.CLOSE_TAB, label(r.tab), 'Success', msg + ' Private tab discarded with its history.'); return; }
      log(A.CLOSE_TAB, label(r.tab) + ' — ' + r.tab.title, 'Success', msg + (r.tab.history.length ? ' Saved to recently closed.' : ''));
      if (r.tab.history.length) UI.toast('Closed ' + label(r.tab) + ' (' + r.tab.title + ')', '', { label: 'Undo', onClick: () => reopen() });
    });
  }

  function closeOthers(id) {
    act(() => {
      const r = TabManager.closeOtherTabs(state, id);
      if (!r.ok) { log(A.CLOSE_TAB, id, 'Failed', r.error); return; }
      log(A.CLOSE_TAB, r.closed + ' other tab(s)', 'Success', 'Kept ' + label(TabManager.getTab(state, id)) + ' and pinned tabs.');
    });
  }

  function duplicate(id) {
    act(() => {
      const r = TabManager.duplicateTab(state, id || state.activeTabId);
      if (!r.ok) { log(A.DUPLICATE_TAB, String(id), 'Failed', r.error); return; }
      log(A.DUPLICATE_TAB, label(r.source) + ' → ' + label(r.tab), 'Success', 'Copied ' + r.tab.history.length + ' history entr' + (r.tab.history.length === 1 ? 'y' : 'ies') + '; the copy now has its own independent history.');
    });
  }

  function reopen(closedId) {
    if (state.incognito) { UI.toast('Incognito does not remember closed tabs.', 'warn'); return; }
    act(() => {
      const r = TabManager.reopenClosedTab(state, closedId);
      if (!r.ok) { log(A.REOPEN_TAB, '-', 'Failed', r.error); UI.toast(r.error, 'warn'); return; }
      view.addressDirty = false;
      log(A.REOPEN_TAB, label(r.tab) + ' — ' + r.tab.title, 'Success', 'Restored ' + r.tab.history.length + ' entries at ' + position(r.tab));
    });
  }

  function reopenAll() {
    act(() => {
      const r = TabManager.reopenAllClosedTabs(state);
      if (!r.ok) { log(A.REOPEN_ALL, '-', 'Failed', r.error); UI.toast(r.error, 'warn'); return; }
      view.addressDirty = false;
      log(A.REOPEN_ALL, r.tabs.length + ' tab(s)', 'Success', r.tabs.map((t) => label(t) + ' (' + t.title + ', ' + t.history.length + ' pages)').join(', '));
      UI.toast('Reopened ' + r.tabs.length + ' tab' + (r.tabs.length === 1 ? '' : 's') + ' with their history', 'ok');
    });
  }

  function forgetClosed(closedId) {
    act(() => {
      const r = TabManager.removeClosedTab(state, closedId);
      if (!r.ok) { log(A.CLOSED_REMOVED, closedId, 'Failed', r.error); return; }
      log(A.CLOSED_REMOVED, label(r.record.tab) + ' — ' + r.record.tab.title, 'Success', 'Removed from the recently closed list without reopening.');
    });
  }

  async function clearClosed() {
    if (!state.closedTabs.length) return;
    const ok = await UI.confirmDialog('Clear recently closed tabs?', 'The ' + state.closedTabs.length + ' closed tab(s) and their histories will be forgotten and can no longer be reopened.', 'Clear list');
    if (!ok) return;
    act(() => {
      const n = TabManager.clearClosedTabs(state);
      log(A.CLOSED_CLEARED, n + ' tab(s)', 'Success', '');
    });
  }

  function moveTab(id, to) {
    act(() => {
      const r = TabManager.moveTab(state, id, to);
      if (!r.ok) { log(A.MOVE_TAB, id, 'Failed', r.error); return; }
      log(A.MOVE_TAB, label(r.tab), 'Success', 'Position ' + (r.from + 1) + ' → ' + (r.to + 1));
    });
  }

  function togglePin(id) {
    act(() => {
      const r = TabManager.togglePin(state, id);
      if (!r.ok) { log(A.PIN_TAB, id, 'Failed', r.error); return; }
      log(r.pinned ? A.PIN_TAB : A.UNPIN_TAB, label(r.tab) + ' — ' + r.tab.title, 'Success', '');
    });
  }

  function cycle(dir) {
    act(() => {
      const r = TabManager.cycleTab(state, dir);
      if (!r.ok) { log(A.SWITCH_TAB, 'cycle', 'Failed', r.error); return; }
      view.addressDirty = false;
      log(A.SWITCH_TAB, label(r.tab) + ' — ' + r.tab.title, 'Success', 'Cycled ' + (dir < 0 ? 'backward' : 'forward'));
    });
  }

  function jumpToTab(n) {
    const tab = n === 9 ? state.tabs[state.tabs.length - 1] : state.tabs[n - 1];
    if (tab) switchTab(tab.id);
  }

  // ======================================================================
  // History, logs, bookmarks
  // ======================================================================

  async function clearHistory() {
    if (!state.globalHistory.length) { UI.toast('History is already empty.'); return; }
    const ok = await UI.confirmDialog('Clear all browsing history?', 'This removes ' + state.globalHistory.length + ' record(s) from the History dashboard. Open tabs keep their back/forward stacks, just like a real browser.', 'Clear history');
    if (!ok) return;
    act(() => {
      const n = HistoryManager.clearHistory(state);
      log(A.HISTORY_CLEARED, n + ' record(s)', 'Success', 'Tab navigation stacks were left intact.');
    });
  }

  function removeHistory(id) {
    act(() => {
      const r = HistoryManager.removeHistoryEntry(state, id);
      if (!r) { log(A.HISTORY_REMOVED, id, 'Failed', 'Record not found.'); return; }
      log(A.HISTORY_REMOVED, r.title + ' (' + r.url + ')', 'Success', '');
    });
  }

  async function clearLogs() {
    if (!state.logs.length) return;
    const ok = await UI.confirmDialog('Clear the activity log?', 'All ' + state.logs.length + ' log entries will be removed.', 'Clear logs');
    if (!ok) return;
    act(() => {
      const n = ActionLogger.clearLogs(state);
      log(A.LOGS_CLEARED, n + ' entr' + (n === 1 ? 'y' : 'ies'), 'Success', '');
    });
  }

  function toggleBookmark() {
    const e = BrowserEngine.getCurrentEntry(activeTab());
    if (!e) return;
    if (state.incognito) { UI.toast('Bookmarks are turned off in Incognito.', 'warn'); return; }
    act(() => {
      const i = state.bookmarks.findIndex((b) => b.url === e.url);
      if (i >= 0) { state.bookmarks.splice(i, 1); log(A.BOOKMARK_REMOVE, e.title + ' (' + e.url + ')', 'Success', ''); UI.toast('Bookmark removed'); }
      else { state.bookmarks.push({ url: e.url, title: e.title, addedAt: Date.now() }); log(A.BOOKMARK_ADD, e.title + ' (' + e.url + ')', 'Success', ''); UI.toast('Bookmarked ' + e.title, 'ok'); }
    });
  }

  function removeBookmark(url) {
    act(() => {
      const i = state.bookmarks.findIndex((b) => b.url === url);
      if (i < 0) { log(A.BOOKMARK_REMOVE, url, 'Failed', 'Bookmark not found.'); return; }
      const b = state.bookmarks.splice(i, 1)[0];
      log(A.BOOKMARK_REMOVE, b.title + ' (' + b.url + ')', 'Success', '');
    });
  }

  // ======================================================================
  // Settings: theme, export/import, reset, checker demo
  // ======================================================================

  function toggleTheme() {
    theme = theme === 'dark' ? 'light' : 'dark';
    StorageManager.saveTheme(theme);
    UI.renderTheme(theme);
    act(() => log(A.THEME, theme === 'dark' ? 'Dark mode' : 'Light mode', 'Success', 'Saved in LocalStorage'));
  }

  function exportData() {
    if (state.incognito) { UI.toast('Incognito sessions cannot be exported.', 'warn'); return; }
    act(() => {
      const json = StorageManager.exportData(state);
      const blob = new Blob([json], { type: 'application/json' });
      const a = document.createElement('a');
      const d = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      a.href = URL.createObjectURL(blob);
      a.download = 'browser-engine-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + '.json';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      log(A.EXPORT, a.download, 'Success', state.tabs.length + ' tabs, ' + state.globalHistory.length + ' history records, ' + state.logs.length + ' log entries');
      UI.toast('Exported ' + a.download, 'ok');
    });
  }

  function importFile(file) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { act(() => log(A.IMPORT, file.name, 'Failed', 'File is larger than 5 MB.')); UI.toast('That file is too large to import (max 5 MB).', 'error'); return; }
    const reader = new FileReader();
    reader.onerror = () => { act(() => log(A.IMPORT, file.name, 'Failed', 'Could not read the file.')); UI.toast('Could not read the file.', 'error'); };
    reader.onload = async () => {
      const res = StorageManager.importData(reader.result);
      if (!res.ok) { act(() => log(A.IMPORT, file.name, 'Failed', res.error)); UI.toast(res.error, 'error'); return; }
      const ok = await UI.confirmDialog('Replace the current session?', 'Import ' + res.summary + ' from "' + file.name + '". Your current tabs, history and logs will be replaced.', 'Import');
      if (!ok) return;
      state = normalState = res.state;
      view.addressDirty = false;
      act(() => log(A.IMPORT, file.name, 'Success', res.summary));
      UI.toast('Imported ' + res.summary, 'ok');
    };
    reader.readAsText(file);
  }

  async function resetSimulation() {
    if (state.incognito) { UI.toast('Switch to the normal window to reset the simulation.', 'warn'); return; }
    const ok = await UI.confirmDialog('Reset the simulation?', 'All tabs, browsing history, activity logs, bookmarks and statistics will be erased. Your theme is kept.', 'Reset everything');
    if (!ok) return;
    StorageManager.clearSaved();
    state = normalState = StorageManager.createDefaultState();
    view.addressDirty = false;
    act(() => log(A.RESET, 'Everything', 'Success', 'Started a fresh session'));
    UI.toast('Simulation reset', 'ok');
  }

  function injectFault(kind) {
    act(() => {
      const tab = activeTab() || state.tabs[0];
      if (kind === 'index') {
        tab.currentIndex = tab.history.length + 3;
        log(A.FAULT, label(tab), 'Success', 'Set currentIndex to ' + tab.currentIndex + ' (history has ' + tab.history.length + ' entries)');
      } else if (kind === 'active') {
        state.activeTabId = 'tab-ghost';
        log(A.FAULT, 'activeTabId', 'Success', 'Pointed the active tab at a tab that does not exist');
      } else if (kind === 'shared') {
        if (state.tabs.length < 2) TabManager.createTab(state, { activate: false });
        const [a, b] = state.tabs;
        b.history = a.history;
        b.currentIndex = a.currentIndex;
        b.title = a.title;
        log(A.FAULT, label(a) + ' + ' + label(b), 'Success', 'Made two tabs share one history array');
      } else if (kind === 'ui') {
        uiFault = true;
        log(A.FAULT, 'Page view', 'Success', 'Made the page show a URL that is not the active entry');
      }
    });
    openPanel('health');
    UI.toast('Fault injected. The checker should flag it; use “Repair state” to fix.', 'warn');
  }

  function repair() {
    act(() => {
      const fixes = ConsistencyChecker.repairState(state);
      view.addressDirty = false;
      log(A.REPAIR, fixes.length + ' fix(es)', 'Success', fixes.join(' ') || 'Nothing needed repairing (UI-only issues are fixed by re-rendering).');
      UI.toast(fixes.length ? 'Repaired: ' + fixes.length + ' fix(es) applied' : 'Re-rendered the UI; no state repairs were needed.', 'ok');
    });
  }

  function runChecksNow() {
    UI.renderAll(state, view);
    const r = validate();
    ActionLogger.logAction(state, A.CHECK, 'Manual run', r.failed ? 'Failed' : 'Success', r.failed ? r.issues.join(' | ') : 'All ' + r.passed + ' checks passed', { countAsAction: true });
    UI.renderActivityLogs(state, view.logFilter);
    UI.renderStats(state);
    quietSave();
    UI.toast(r.failed ? r.label + ': ' + r.failed + ' check(s) failed' : 'All Checks Passed (' + r.passed + '/' + (r.total - r.skipped) + ')', r.failed ? 'error' : 'ok');
  }

  // ======================================================================
  // Cookies
  // ======================================================================

  function deleteCookie(id) {
    act(() => {
      const c = CookieManager.deleteCookie(state, id);
      if (!c) { log(A.COOKIE_DELETED, id, 'Failed', 'Cookie not found.'); return; }
      log(A.COOKIE_DELETED, c.name + ' (' + c.domain + ')', 'Success', c.size + ' bytes freed');
    });
  }

  function clearCookieDomain(domain) {
    act(() => {
      const n = CookieManager.clearDomain(state, domain);
      log(A.COOKIES_CLEARED, domain, n ? 'Success' : 'Failed', n ? n + ' cookie(s) removed' : 'No cookies for that site.');
      if (n) UI.toast('Cleared ' + n + ' cookie' + (n === 1 ? '' : 's') + ' for ' + domain, 'ok');
    });
  }

  async function clearAllCookies() {
    const t = CookieManager.totals(state);
    if (!t.count) return;
    const ok = await UI.confirmDialog('Clear all cookies?', 'This deletes ' + t.count + ' cookie(s) from ' + t.domains + ' site(s)' + (state.incognito ? ' in this Incognito window.' : '. Sites will set new ones the next time you visit them.'), 'Clear cookies');
    if (!ok) return;
    act(() => {
      const n = CookieManager.clearAll(state);
      log(A.COOKIES_CLEARED, 'All sites', 'Success', n + ' cookie(s) removed');
    });
  }

  function setThirdParty(on) {
    act(() => {
      const removed = CookieManager.setBlockThirdParty(state, on);
      log(A.COOKIE_SETTING, 'Third-party cookies ' + (on ? 'blocked' : 'allowed'), 'Success', removed ? removed + ' existing third-party cookie(s) removed' : '');
      UI.toast(on ? 'Third-party cookies blocked' + (removed ? ' · removed ' + removed : '') : 'Third-party cookies allowed', 'ok');
    });
  }

  // ======================================================================
  // Incognito window
  // ======================================================================

  /** Open the Incognito window, or switch between the two windows when it is already open. */
  function toggleIncognito() {
    if (state.incognito) { switchToNormal(); return; }
    closeMenus();
    const fresh = !privateState;
    if (fresh) {
      ActionLogger.logAction(normalState, A.INCOGNITO_OPEN, 'Incognito window', 'Success', 'Private browsing started. Nothing from it will be saved.');
      quietSave();
      privateState = StorageManager.createIncognitoState();
    } else {
      ActionLogger.logAction(normalState, A.WINDOW_SWITCH, 'Incognito window', 'Success', '');
      quietSave();
    }
    state = privateState;
    view.addressDirty = false;
    view.cookieOpen.clear();
    act(() => log(fresh ? A.INCOGNITO_OPEN : A.WINDOW_SWITCH, fresh ? 'Private tab 1' : 'Incognito window', 'Success', fresh ? 'History, closed tabs and saving are switched off in this window.' : ''));
    if (fresh) { UI.toast('Incognito window opened. Nothing you do here will be saved.', 'ok'); focusAddress(); }
  }

  function switchToNormal() {
    if (!state.incognito) return;
    state = normalState;
    view.addressDirty = false;
    view.cookieOpen.clear();
    act(() => log(A.WINDOW_SWITCH, 'Normal window', 'Success', 'Incognito window is still open in the background (' + privateState.tabs.length + ' tab(s)).'));
  }

  function closeIncognito() {
    if (!privateState) return;
    const tabs = privateState.tabs.length;
    const cookies = privateState.cookies.length;
    privateState = null;
    SiteRenderer.forgetPrivate();
    state = normalState;
    view.addressDirty = false;
    view.cookieOpen.clear();
    act(() => log(A.INCOGNITO_CLOSE, 'Incognito window', 'Success', tabs + ' private tab(s) and ' + cookies + ' cookie(s) deleted. No history was kept.'));
    UI.toast('Incognito closed: ' + tabs + ' tab(s) and ' + cookies + ' cookie(s) deleted', 'ok');
  }

  // ======================================================================
  // Sidebar & menus
  // ======================================================================

  function openPanel(name) {
    state.settings.sidebarOpen = true;
    if (name) state.settings.sidebarPanel = name;
    UI.renderSidebar(state);
    quietSave();
  }
  function toggleSidebar(force) {
    state.settings.sidebarOpen = typeof force === 'boolean' ? force : !state.settings.sidebarOpen;
    UI.renderSidebar(state);
    quietSave();
  }

  function focusAddress() {
    const input = $('address-input');
    input.focus();
    input.select();
  }

  const menus = [['settings-btn', 'settings-menu'], ['tab-search-btn', 'tab-search-menu'], ['closed-tabs-btn', 'closed-tabs-menu']];
  function closeMenus(except) {
    menus.forEach(([b, m]) => { if (m !== except) { $(m).hidden = true; $(b).setAttribute('aria-expanded', 'false'); } });
    UI.hideContextMenu();
  }
  function toggleMenu(btnId, menuId) {
    const menu = $(menuId);
    const opening = menu.hidden;
    closeMenus(menuId);
    menu.hidden = !opening;
    $(btnId).setAttribute('aria-expanded', String(opening));
    if (opening && menuId === 'tab-search-menu') {
      $('tab-search-input').value = '';
      UI.renderTabSearch(state, '');
      $('tab-search-input').focus();
    }
    if (opening && menuId === 'closed-tabs-menu') {
      UI.renderClosedTabs(state, view.closedQuery);
      $('closed-tabs-search').focus();
    }
  }

  function tabContextMenu(id, x, y) {
    const tab = TabManager.getTab(state, id);
    if (!tab) return;
    UI.showContextMenu(x, y, [
      { label: label(tab) + ' — ' + tab.title, header: true },
      { label: 'New tab', icon: 'plus', onClick: newTab },
      { label: 'Duplicate', icon: 'copy', onClick: () => duplicate(id) },
      { label: tab.pinned ? 'Unpin' : 'Pin', icon: 'pin', onClick: () => togglePin(id) },
      'sep',
      { label: 'Close tab', icon: 'close', onClick: () => closeTab(id) },
      { label: 'Close other tabs', icon: 'trash', disabled: state.tabs.length < 2, onClick: () => closeOthers(id) },
      { label: 'Reopen closed tab', icon: 'reopen', disabled: !state.closedTabs.length, onClick: () => reopen() },
      { label: 'Show recently closed tabs…', icon: 'history', onClick: () => openPanel('closed') }
    ]);
  }

  function navHistoryMenu(dir, x, y) {
    const tab = activeTab();
    if (!tab) return;
    const items = [];
    if (dir < 0) for (let i = tab.currentIndex - 1; i >= 0 && items.length < 12; i--) items.push(i);
    else for (let i = tab.currentIndex + 1; i < tab.history.length && items.length < 12; i++) items.push(i);
    if (!items.length) return;
    UI.showContextMenu(x, y, [{ label: dir < 0 ? 'Back history' : 'Forward history', header: true }].concat(items.map((i) => ({
      label: tab.history[i].title, sub: '#' + i + ' · ' + tab.history[i].url, onClick: () => jump(i)
    }))));
  }

  // ======================================================================
  // Event wiring
  // ======================================================================

  function bindEvents() {
    $('address-form').addEventListener('submit', (e) => { e.preventDefault(); visit($('address-input').value, 'address'); });
    $('address-input').addEventListener('input', () => { view.addressDirty = true; });
    $('address-input').addEventListener('focus', (e) => e.target.select());
    $('address-input').addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { view.addressDirty = false; UI.updateNavigationButtons(state, view); e.target.blur(); }
    });

    $('back-btn').addEventListener('click', back);
    $('forward-btn').addEventListener('click', forward);
    $('back-btn').addEventListener('contextmenu', (e) => { e.preventDefault(); navHistoryMenu(-1, e.clientX, e.clientY); });
    $('forward-btn').addEventListener('contextmenu', (e) => { e.preventDefault(); navHistoryMenu(1, e.clientX, e.clientY); });
    $('refresh-btn').addEventListener('click', refresh);
    $('bookmark-btn').addEventListener('click', toggleBookmark);
    $('new-tab-btn').addEventListener('click', newTab);
    $('history-btn').addEventListener('click', () => {
      const open = state.settings.sidebarOpen && state.settings.sidebarPanel === 'history';
      if (open) toggleSidebar(false); else { openPanel('history'); $('history-search').focus(); }
    });
    $('sidebar-toggle').addEventListener('click', () => toggleSidebar());
    $('sidebar-close').addEventListener('click', () => toggleSidebar(false));
    $('system-status').addEventListener('click', () => openPanel('health'));
    $('theme-toggle').addEventListener('click', toggleTheme);
    $('incognito-btn').addEventListener('click', toggleIncognito);
    $('cookie-btn').addEventListener('click', () => {
      const host = $('cookie-btn').dataset.host;
      if (host) view.cookieOpen.add(host);
      openPanel('cookies');
      UI.renderCookies(state, view);
    });
    $('cookie-search').addEventListener('input', (e) => { view.cookieQuery = e.target.value; UI.renderCookies(state, view); });
    $('block-third-party').addEventListener('change', (e) => setThirdParty(e.target.checked));

    // Tab strip
    const strip = $('tab-strip');
    strip.addEventListener('click', (e) => {
      const tabEl = e.target.closest('.tab');
      if (!tabEl) return;
      const id = tabEl.dataset.tabId;
      const action = e.target.closest('[data-action]');
      if (action && action.dataset.action === 'close') { e.stopPropagation(); closeTab(id); return; }
      if (action && action.dataset.action === 'duplicate') { e.stopPropagation(); duplicate(id); return; }
      switchTab(id);
    });
    strip.addEventListener('auxclick', (e) => { const t = e.target.closest('.tab'); if (t && e.button === 1) { e.preventDefault(); closeTab(t.dataset.tabId); } });
    strip.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });
    strip.addEventListener('contextmenu', (e) => { const t = e.target.closest('.tab'); if (!t) return; e.preventDefault(); tabContextMenu(t.dataset.tabId, e.clientX, e.clientY); });
    strip.addEventListener('keydown', (e) => {
      const t = e.target.closest('.tab');
      if (!t) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); switchTab(t.dataset.tabId); }
      if (e.key === 'Delete') { e.preventDefault(); closeTab(t.dataset.tabId); }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const all = Array.from(strip.querySelectorAll('.tab'));
        const i = all.indexOf(t);
        const next = all[(i + (e.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length];
        if (next) next.focus();
      }
    });

    // Drag & drop reordering
    let dragId = null;
    const clearMarks = () => strip.querySelectorAll('.drop-before, .drop-after, .dragging').forEach((el) => el.classList.remove('drop-before', 'drop-after', 'dragging'));
    strip.addEventListener('dragstart', (e) => {
      const t = e.target.closest('.tab');
      if (!t) return;
      dragId = t.dataset.tabId;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', dragId);
      t.classList.add('dragging');
    });
    strip.addEventListener('dragover', (e) => {
      if (!dragId) return;
      e.preventDefault();
      const t = e.target.closest('.tab');
      strip.querySelectorAll('.drop-before, .drop-after').forEach((el) => el.classList.remove('drop-before', 'drop-after'));
      if (!t || t.dataset.tabId === dragId) return;
      const r = t.getBoundingClientRect();
      t.classList.add(e.clientX < r.left + r.width / 2 ? 'drop-before' : 'drop-after');
    });
    strip.addEventListener('drop', (e) => {
      e.preventDefault();
      const t = e.target.closest('.tab');
      const id = dragId;
      dragId = null;
      clearMarks();
      if (!id || !t || t.dataset.tabId === id) return;
      const r = t.getBoundingClientRect();
      const after = e.clientX >= r.left + r.width / 2;
      const from = TabManager.getTabIndex(state, id);
      let to = TabManager.getTabIndex(state, t.dataset.tabId) + (after ? 1 : 0);
      if (from < to) to -= 1;
      if (to !== from) moveTab(id, to);
    });
    strip.addEventListener('dragend', () => { dragId = null; clearMarks(); });

    // Delegated clicks for links rendered anywhere (pages, NTP, history, bookmarks, menus)
    document.addEventListener('click', (e) => {
      const t = e.target;
      const rmHist = t.closest('[data-remove-history]');
      if (rmHist) { e.stopPropagation(); removeHistory(rmHist.dataset.removeHistory); return; }
      const rmBm = t.closest('[data-remove-bookmark]');
      if (rmBm) { e.stopPropagation(); removeBookmark(rmBm.dataset.removeBookmark); return; }
      const forget = t.closest('[data-forget-closed]');
      if (forget) { e.stopPropagation(); forgetClosed(forget.dataset.forgetClosed); return; }
      const closedCmd = t.closest('[data-closed-cmd]');
      if (closedCmd) {
        closeMenus();
        if (closedCmd.dataset.closedCmd === 'reopen-all') reopenAll(); else clearClosed();
        return;
      }
      const reopenEl = t.closest('[data-reopen]');
      if (reopenEl) { closeMenus(); reopen(reopenEl.dataset.reopen); return; }
      const sw = t.closest('[data-switch-tab]');
      if (sw) { closeMenus(); switchTab(sw.dataset.switchTab); return; }
      const win = t.closest('[data-window]');
      if (win) { if (win.dataset.window === 'normal') switchToNormal(); else closeIncognito(); return; }
      const cdel = t.closest('[data-cookie-delete]');
      if (cdel) { e.stopPropagation(); deleteCookie(cdel.dataset.cookieDelete); return; }
      const cdom = t.closest('[data-cookie-clear-domain]');
      if (cdom) { e.stopPropagation(); clearCookieDomain(cdom.dataset.cookieClearDomain); return; }
      const ccmd = t.closest('[data-cookie-cmd]');
      if (ccmd) { clearAllCookies(); return; }
      const ctog = t.closest('[data-cookie-toggle]');
      if (ctog) {
        const d = ctog.dataset.cookieToggle;
        if (view.cookieOpen.has(d)) view.cookieOpen.delete(d); else view.cookieOpen.add(d);
        UI.renderCookies(state, view);
        return;
      }
      if (t.closest('#page')) {
        const handled = SiteRenderer.handleClick(e);
        if (handled) {
          if (typeof handled === 'string') UI.toast(handled, 'ok');
          if (handled.rerender) { view.reloadToken++; UI.updateCurrentPage(state, view); if (handled.message) UI.toast(handled.message, 'ok'); }
          return;
        }
      }
      const st = t.closest('[data-stack-index]');
      if (st) { jump(Number(st.dataset.stackIndex)); return; }
      const v = t.closest('[data-visit]');
      if (v) {
        e.preventDefault();
        const fromHistory = !!v.closest('#history-list');
        if (window.matchMedia('(max-width: 900px)').matches && v.closest('#sidebar')) toggleSidebar(false);
        visit(v.dataset.visit, fromHistory ? 'history' : 'link');
        return;
      }
      const cmd = t.closest('#settings-menu [data-cmd]');
      if (cmd) { closeMenus(); runCommand(cmd.dataset.cmd); return; }
      if (!t.closest('.menu') && !t.closest('[aria-haspopup]')) closeMenus();
    });

    document.addEventListener('submit', (e) => {
      const f = e.target;
      if (f.matches('[data-ntp-form]')) { e.preventDefault(); visit(f.q.value, 'address'); }
      if (f.matches('[data-search-url]')) {
        e.preventDefault();
        const q = f.q.value.trim();
        if (!q) { UI.toast('Type something to search for.', 'warn'); f.q.focus(); return; }
        visit(f.dataset.searchUrl.replace('{q}', encodeURIComponent(q)), 'link');
        return;
      }
      if (SiteRenderer.handleSubmit(e)) return;
    });

    $('settings-btn').addEventListener('click', () => toggleMenu('settings-btn', 'settings-menu'));
    $('tab-search-btn').addEventListener('click', () => toggleMenu('tab-search-btn', 'tab-search-menu'));
    $('closed-tabs-btn').addEventListener('click', () => toggleMenu('closed-tabs-btn', 'closed-tabs-menu'));
    ['closed-tabs-search', 'closed-panel-search'].forEach((id) => $(id).addEventListener('input', (e) => {
      view.closedQuery = e.target.value;
      $('closed-tabs-search').value = $('closed-panel-search').value = e.target.value;
      UI.renderClosedTabs(state, view.closedQuery);
    }));
    $('closed-tabs-search').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { const first = $('closed-tabs-list').querySelector('[data-reopen]'); if (first) { closeMenus(); reopen(first.dataset.reopen); } }
    });
    $('tab-search-input').addEventListener('input', (e) => UI.renderTabSearch(state, e.target.value));
    $('tab-search-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { const first = $('tab-search-results').querySelector('[data-switch-tab]'); if (first) { closeMenus(); switchTab(first.dataset.switchTab); } }
    });
    $('import-file').addEventListener('change', (e) => { importFile(e.target.files[0]); e.target.value = ''; });

    // Sidebar panels and filters
    document.querySelectorAll('.sidebar-tabs [role="tab"]').forEach((b) => b.addEventListener('click', () => openPanel(b.dataset.panel)));
    $('history-search').addEventListener('input', (e) => { view.historyFilter.query = e.target.value; UI.renderHistory(state, view.historyFilter); });
    $('history-range').addEventListener('change', (e) => {
      view.historyFilter.range = e.target.value;
      $('history-date').hidden = e.target.value !== 'date';
      if (e.target.value === 'date' && !$('history-date').value) $('history-date').valueAsDate = new Date(Date.now() - new Date().getTimezoneOffset() * 60000);
      view.historyFilter.date = $('history-date').value;
      UI.renderHistory(state, view.historyFilter);
    });
    $('history-date').addEventListener('change', (e) => { view.historyFilter.date = e.target.value; UI.renderHistory(state, view.historyFilter); });
    $('log-search').addEventListener('input', (e) => { view.logFilter.query = e.target.value; UI.renderActivityLogs(state, view.logFilter); });
    $('log-result').addEventListener('change', (e) => { view.logFilter.result = e.target.value; UI.renderActivityLogs(state, view.logFilter); });
    $('tabs-panel-search').addEventListener('input', (e) => { view.tabsQuery = e.target.value; UI.renderTabsPanel(state, view.tabsQuery); });
    $('clear-history-btn').addEventListener('click', clearHistory);
    $('clear-logs-btn').addEventListener('click', clearLogs);
    $('run-checks-btn').addEventListener('click', runChecksNow);
    $('repair-btn').addEventListener('click', repair);

    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('beforeunload', quietSave);
    window.addEventListener('resize', () => UI.hideContextMenu());
  }

  function runCommand(cmd) {
    switch (cmd) {
      case 'export': return exportData();
      case 'import': return state.incognito ? UI.toast('Import is not available in Incognito.', 'warn') : $('import-file').click();
      case 'incognito': return toggleIncognito();
      case 'cookies': return openPanel('cookies');
      case 'toggle-sidebar': return toggleSidebar();
      case 'shortcuts': return showShortcuts();
      case 'fault-index': return injectFault('index');
      case 'fault-active': return injectFault('active');
      case 'fault-shared': return injectFault('shared');
      case 'fault-ui': return injectFault('ui');
      case 'repair': return repair();
      case 'reset': return resetSimulation();
      default: return undefined;
    }
  }

  function showShortcuts() {
    const d = $('shortcuts-dialog');
    if (typeof d.showModal === 'function') { if (!d.open) d.showModal(); } else UI.toast('Alt+←/→ back/forward · Alt+T new tab · Alt+W close · Alt+Shift+T reopen');
  }

  // ======================================================================
  // Keyboard shortcuts
  // ======================================================================

  function isTyping(el) {
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
  }

  function onKeyDown(e) {
    const mod = e.ctrlKey || e.metaKey;
    const typing = isTyping(e.target);
    const code = e.code;
    const key = (e.key || '').toLowerCase();
    const dialogOpen = document.querySelector('dialog[open]');
    if (dialogOpen) return;

    const run = (fn) => { e.preventDefault(); e.stopPropagation(); closeMenus(); fn(); };

    if (e.key === 'Escape') { closeMenus(); return; }

    // Ctrl/Cmd shortcuts (work even while typing: they never insert text).
    if (mod && !e.altKey) {
      if (e.shiftKey && key === 't') return run(() => reopen());
      if (e.shiftKey && key === 'n') return run(toggleIncognito);
      if (!e.shiftKey && key === 't') return run(newTab);
      if (!e.shiftKey && key === 'w') return run(() => closeTab(state.activeTabId));
      if (!e.shiftKey && key === 'l') return run(focusAddress);
      if (!e.shiftKey && key === 'h' && !(typing && e.ctrlKey && !e.metaKey)) return run(() => { openPanel('history'); $('history-search').focus(); });
      return;
    }
    if (e.key === 'F6') return run(focusAddress);
    if (e.key === 'F5' && !mod) return run(refresh);

    // Alt shortcuts are skipped while typing, because Option+key types characters on macOS
    // and Option+Arrow moves the caret by word.
    if (e.altKey && !mod) {
      if (typing) return;
      if (e.shiftKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) return run(() => cycle(e.key === 'ArrowRight' ? 1 : -1));
      if (e.shiftKey && code === 'KeyT') return run(() => reopen());
      if (e.shiftKey && code === 'KeyN') return run(toggleIncognito);
      if (e.shiftKey && code === 'KeyC') { e.preventDefault(); toggleMenu('closed-tabs-btn', 'closed-tabs-menu'); return; }
      if (e.shiftKey) return;
      if (e.key === 'ArrowLeft') return run(back);
      if (e.key === 'ArrowRight') return run(forward);
      if (code === 'KeyT') return run(newTab);
      if (code === 'KeyW') return run(() => closeTab(state.activeTabId));
      if (code === 'KeyL') return run(focusAddress);
      if (code === 'KeyH') return run(() => { openPanel('history'); $('history-search').focus(); });
      if (code === 'KeyD') return run(() => duplicate(state.activeTabId));
      if (code === 'KeyR') return run(refresh);
      const digit = /^Digit([1-9])$/.exec(code);
      if (digit) return run(() => jumpToTab(Number(digit[1])));
      return;
    }

    if (!typing && !mod && e.key === '?') return run(showShortcuts);
  }

  // ======================================================================
  // Boot
  // ======================================================================

  function boot() {
    UI.init();
    UI.renderTheme(theme);
    const loaded = StorageManager.loadState();
    state = normalState = loaded.state;
    // On small screens the dashboard is an overlay, so start with it closed.
    if (window.matchMedia('(max-width: 900px)').matches) state.settings.sidebarOpen = false;
    // Saved panel may be cookies etc.; private windows never carry over (they only exist in memory).
    if (loaded.status === 'restored') {
      ActionLogger.logAction(state, A.RESTORE, state.tabs.length + ' tab(s)', 'Success', 'Previous session restored from LocalStorage', { countAsAction: false });
    } else if (loaded.status === 'recovered') {
      ActionLogger.logAction(state, A.RESTORE, state.tabs.length + ' tab(s)', 'Success', 'Restored with repairs: ' + loaded.errors.slice(0, 5).join(' '), { countAsAction: false });
      UI.toast('Saved session had problems and was repaired. See the Activity log.', 'warn');
    } else if (loaded.status === 'corrupt') {
      ActionLogger.logAction(state, A.RESTORE, 'LocalStorage', 'Failed', loaded.errors.slice(0, 5).join(' '), { countAsAction: false });
      UI.toast('Saved data was corrupted, so a fresh session was started.', 'error');
    }
    if (!StorageManager.isPersistent()) UI.toast('LocalStorage is unavailable; this session will not survive a refresh.', 'warn');
    bindEvents();
    commit();
    // Expose for debugging / demos in the console.
    window.BrowserApp = { get state() { return state; }, get lastReport() { return lastReport; }, get incognito() { return !!state.incognito; }, toggleIncognito, closeIncognito, visit, back, forward, newTab, closeTab, switchTab, duplicate, reopen };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
