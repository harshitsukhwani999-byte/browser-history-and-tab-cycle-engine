/**
 * ActionLogger
 * ------------
 * Records every user action (and every failed consistency check) in
 * state.logs, newest first.
 */
(function (root) {
  'use strict';

  const HistoryManager = root.HistoryManager || require('./historyManager.js');

  const LOG_LIMIT = 500;

  const ACTIONS = {
    VISIT: 'Page Visited',
    REVISIT: 'Page Revisited',
    RELOAD: 'Page Refreshed',
    BACK: 'Back Navigation',
    FORWARD: 'Forward Navigation',
    JUMP: 'History Jump',
    NEW_TAB: 'New Tab Created',
    SWITCH_TAB: 'Tab Switched',
    CLOSE_TAB: 'Tab Closed',
    DUPLICATE_TAB: 'Tab Duplicated',
    REOPEN_TAB: 'Tab Reopened',
    REOPEN_ALL: 'All Closed Tabs Reopened',
    CLOSED_REMOVED: 'Closed Tab Removed',
    CLOSED_CLEARED: 'Closed Tabs Cleared',
    MOVE_TAB: 'Tab Moved',
    PIN_TAB: 'Tab Pinned',
    UNPIN_TAB: 'Tab Unpinned',
    HISTORY_CLEARED: 'History Cleared',
    HISTORY_REMOVED: 'History Entry Removed',
    LOGS_CLEARED: 'Logs Cleared',
    BOOKMARK_ADD: 'Bookmark Added',
    BOOKMARK_REMOVE: 'Bookmark Removed',
    EXPORT: 'Data Exported',
    IMPORT: 'Data Imported',
    RESET: 'Simulation Reset',
    RESTORE: 'Session Restored',
    COOKIE_DELETED: 'Cookie Deleted',
    COOKIES_CLEARED: 'Cookies Cleared',
    COOKIE_SETTING: 'Cookie Setting Changed',
    INCOGNITO_OPEN: 'Incognito Window Opened',
    INCOGNITO_CLOSE: 'Incognito Window Closed',
    WINDOW_SWITCH: 'Window Switched',
    THEME: 'Theme Changed',
    FAULT: 'Fault Injected',
    REPAIR: 'State Repaired',
    CHECK: 'Consistency Check'
  };

  /**
   * @param {object} opts  { countAsAction: boolean } – automatic events such
   *                       as failed checks don't inflate the action counter.
   */
  function logAction(state, type, target, result, message, opts) {
    const o = opts || {};
    const entry = {
      id: HistoryManager.nextId(state, 'log', 'log-'),
      type: String(type),
      target: String(target == null ? '' : target),
      result: result === 'Failed' ? 'Failed' : 'Success',
      message: String(message || ''),
      time: Date.now()
    };
    state.logs.unshift(entry);
    if (state.logs.length > LOG_LIMIT) state.logs.length = LOG_LIMIT;
    if (o.countAsAction !== false) state.stats.actions += 1;
    return entry;
  }

  function getRecentActions(state, opts) {
    const o = opts || {};
    const q = String(o.query || '').trim().toLowerCase();
    const result = o.result || 'all';
    let list = state.logs.filter((l) => result === 'all' || l.result === result);
    if (q) list = list.filter((l) => (l.type + ' ' + l.target + ' ' + l.message).toLowerCase().includes(q));
    return typeof o.limit === 'number' ? list.slice(0, o.limit) : list;
  }

  function clearLogs(state) {
    const n = state.logs.length;
    state.logs = [];
    return n;
  }

  const ActionLogger = { ACTIONS, LOG_LIMIT, logAction, getRecentActions, clearLogs };

  root.ActionLogger = ActionLogger;
  if (typeof module !== 'undefined' && module.exports) module.exports = ActionLogger;
})(typeof window !== 'undefined' ? window : globalThis);
