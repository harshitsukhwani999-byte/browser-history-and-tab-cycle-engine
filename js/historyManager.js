/**
 * HistoryManager
 * --------------
 * Owns two kinds of history:
 *   1. Each tab's navigation stack  (tab.history + tab.currentIndex)
 *   2. The global browsing-history log shown in the History dashboard
 *      (state.globalHistory, newest first)
 *
 * Clearing the global log never touches a tab's back/forward stack, exactly
 * like a real browser, so tabs keep working after "Clear all history".
 */
(function (root) {
  'use strict';

  const LIMITS = { TAB_HISTORY: 50, GLOBAL_HISTORY: 1000 };
  const DAY = 24 * 60 * 60 * 1000;

  /** Monotonic id generator stored in state, so ids survive reloads. */
  function nextId(state, key, prefix) {
    if (!state.counters) state.counters = {};
    state.counters[key] = (Number(state.counters[key]) || 0) + 1;
    return prefix + state.counters[key];
  }

  /** Incognito sessions use their own id prefixes so their data is recognisable (and provably never persisted). */
  function entryPrefix(state) { return state.incognito ? 'pe' : 'e'; }

  function createEntry(state, url, title, now) {
    return { id: nextId(state, 'entry', entryPrefix(state)), url, title, visitedAt: now || Date.now() };
  }

  /**
   * Core of the engine: push a new entry onto a tab's stack.
   * Everything after currentIndex (the "forward" history) is removed first.
   */
  function addHistoryEntry(state, tab, entry) {
    const removed = tab.history.splice(tab.currentIndex + 1); // forward history replacement
    tab.history.push(entry);
    let trimmed = [];
    if (tab.history.length > LIMITS.TAB_HISTORY) {
      trimmed = tab.history.splice(0, tab.history.length - LIMITS.TAB_HISTORY);
    }
    tab.currentIndex = tab.history.length - 1;
    tab.title = entry.title;
    recordVisit(state, tab, entry);
    return { removed, trimmed };
  }

  function recordVisit(state, tab, entry) {
    if (state.incognito) return; // Incognito: nothing goes into browsing history.
    state.globalHistory.unshift({
      id: nextId(state, 'record', 'h'),
      entryId: entry.id,
      url: entry.url,
      title: entry.title,
      tabId: tab.id,
      visitedAt: entry.visitedAt
    });
    if (state.globalHistory.length > LIMITS.GLOBAL_HISTORY) state.globalHistory.length = LIMITS.GLOBAL_HISTORY;
  }

  function clearHistory(state) {
    const count = state.globalHistory.length;
    state.globalHistory = [];
    return count;
  }

  function removeHistoryEntry(state, recordId) {
    const i = state.globalHistory.findIndex((r) => r.id === recordId);
    if (i === -1) return null;
    return state.globalHistory.splice(i, 1)[0];
  }

  function startOfDay(ts) { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); }

  function inRange(ts, range, date, now) {
    const today = startOfDay(now);
    switch (range) {
      case 'today': return ts >= today;
      case 'yesterday': return ts >= today - DAY && ts < today;
      case 'week': return ts >= today - 6 * DAY;
      case 'month': return ts >= today - 29 * DAY;
      case 'date': {
        if (!date) return true;
        const parts = String(date).split('-').map(Number);
        if (parts.length !== 3 || parts.some(isNaN)) return true;
        const start = new Date(parts[0], parts[1] - 1, parts[2]).getTime();
        return ts >= start && ts < start + DAY;
      }
      default: return true;
    }
  }

  /** Search + date filter over the global log. Results stay newest first. */
  function searchHistory(state, opts) {
    const o = opts || {};
    const q = String(o.query || '').trim().toLowerCase();
    const now = o.now || Date.now();
    return state.globalHistory
      .filter((r) => inRange(r.visitedAt, o.range || 'all', o.date, now))
      .filter((r) => !q || r.title.toLowerCase().includes(q) || r.url.toLowerCase().includes(q))
      .sort((a, b) => b.visitedAt - a.visitedAt);
  }

  function dayLabel(ts, now) {
    const today = startOfDay(now || Date.now());
    const day = startOfDay(ts);
    if (day === today) return 'Today';
    if (day === today - DAY) return 'Yesterday';
    return new Date(ts).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });
  }

  function groupByDay(records, now) {
    const groups = [];
    records.forEach((r) => {
      const label = dayLabel(r.visitedAt, now);
      const last = groups[groups.length - 1];
      if (last && last.label === label) last.items.push(r);
      else groups.push({ label, items: [r] });
    });
    return groups;
  }

  /** Unique recently visited pages (for the New Tab page). */
  function recentUnique(state, limit) {
    const seen = new Set();
    const out = [];
    for (const r of state.globalHistory) {
      if (seen.has(r.url)) continue;
      seen.add(r.url);
      out.push(r);
      if (out.length >= limit) break;
    }
    return out;
  }

  const HistoryManager = {
    LIMITS, nextId, entryPrefix, createEntry, addHistoryEntry, recordVisit, clearHistory,
    removeHistoryEntry, searchHistory, groupByDay, recentUnique
  };

  root.HistoryManager = HistoryManager;
  if (typeof module !== 'undefined' && module.exports) module.exports = HistoryManager;
})(typeof window !== 'undefined' ? window : globalThis);
