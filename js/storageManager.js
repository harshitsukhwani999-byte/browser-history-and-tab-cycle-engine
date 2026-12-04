/**
 * StorageManager
 * --------------
 * Persists the whole engine state in LocalStorage and restores it on load.
 * Everything that comes from storage or from an imported file is treated as
 * untrusted: it is parsed, validated field by field and rebuilt into fresh
 * objects before the app touches it. Storage failures never crash the app.
 */
(function (root) {
  'use strict';

  const TabManager = root.TabManager || require('./tabManager.js');
  const HistoryManager = root.HistoryManager || require('./historyManager.js');
  const ConsistencyChecker = root.ConsistencyChecker || require('./consistencyChecker.js');

  const KEYS = { STATE: 'bhtce:state:v1', THEME: 'bhtce:theme', BACKUP: 'bhtce:state:corrupt-backup' };
  const SCHEMA_VERSION = 1;
  const APP_ID = 'browser-history-tab-cycle-engine';
  const STAT_KEYS = ['pagesVisited', 'tabsCreated', 'backOps', 'forwardOps', 'actions', 'checksRun', 'refreshes'];

  function createDefaultState(now, opts) {
    const incognito = !!(opts && opts.incognito);
    const state = createBlank();
    if (incognito) {
      state.incognito = true;                        // never saved, never exported
      state.settings.blockThirdPartyCookies = true;  // like real browsers do in private mode
    }
    TabManager.createTab(state, { now });
    return state;
  }

  /** A private (Incognito) session: lives only in memory and is thrown away when closed. */
  function createIncognitoState(now) { return createDefaultState(now, { incognito: true }); }

  // ---------- storage access (never throws) ----------

  const memoryStore = (function () {
    const data = {};
    return {
      getItem: (k) => (Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null),
      setItem: (k, v) => { data[k] = String(v); },
      removeItem: (k) => { delete data[k]; }
    };
  })();

  let cachedStorage = null;
  function getStorage() {
    if (cachedStorage) return cachedStorage;
    try {
      const ls = root.localStorage;
      const probe = '__bhtce_probe__';
      ls.setItem(probe, '1');
      ls.removeItem(probe);
      cachedStorage = { store: ls, persistent: true };
    } catch (e) {
      cachedStorage = { store: memoryStore, persistent: false };
    }
    return cachedStorage;
  }
  function store(custom) { return custom || getStorage().store; }
  function isPersistent() { return getStorage().persistent; }

  // ---------- validation ----------

  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const isStr = (v) => typeof v === 'string';
  const isNum = (v) => typeof v === 'number' && isFinite(v);
  const isUrl = (v) => isStr(v) && /^https?:\/\/[^\s]+$/.test(v) && v.length <= 2048;

  function cleanEntry(e) {
    if (!isObj(e) || !isStr(e.id) || !isUrl(e.url)) return null;
    return { id: e.id, url: e.url, title: isStr(e.title) ? e.title : e.url, visitedAt: isNum(e.visitedAt) ? e.visitedAt : Date.now() };
  }

  function cleanTab(t, errors, strict, where) {
    if (!isObj(t) || !isStr(t.id) || !t.id) { errors.push(where + ': tab is missing an id.'); return null; }
    if (!Array.isArray(t.history)) { errors.push(where + ': tab "' + t.id + '" has no history array.'); return null; }
    const history = [];
    t.history.forEach((e, i) => {
      const c = cleanEntry(e);
      if (c) history.push(c); else errors.push(where + ': tab "' + t.id + '" history[' + i + '] is invalid.');
    });
    let idx = t.currentIndex;
    const valid = Number.isInteger(idx) && (history.length === 0 ? idx === -1 : idx >= 0 && idx < history.length);
    if (!valid) {
      errors.push(where + ': tab "' + t.id + '" has an invalid currentIndex (' + String(idx) + ').');
      if (strict) return null;
      idx = history.length - 1;
    }
    const cur = history[idx];
    return {
      id: t.id,
      title: cur ? cur.title : 'New Tab',
      history,
      currentIndex: idx,
      createdAt: isNum(t.createdAt) ? t.createdAt : Date.now(),
      pinned: t.pinned === true
    };
  }

  function maxSuffix(list) {
    return list.reduce((m, id) => {
      const n = parseInt(String(id).replace(/^\D+/, ''), 10);
      return isNaN(n) ? m : Math.max(m, n);
    }, 0);
  }

  /**
   * Rebuild a state object from untrusted data.
   * strict=true (imports): any structural problem rejects the whole thing.
   * strict=false (restoring LocalStorage): salvage what is valid.
   */
  function sanitizeState(raw, opts) {
    const strict = !!(opts && opts.strict);
    const errors = [];
    if (!isObj(raw)) return { ok: false, errors: ['Data is not an object.'] };
    if (raw.incognito === true) return { ok: false, errors: ['Incognito sessions are private and can never be stored or imported.'] };
    if (raw.schemaVersion !== SCHEMA_VERSION) {
      errors.push('Unsupported schema version (' + String(raw.schemaVersion) + ').');
      if (strict) return { ok: false, errors };
    }
    if (!Array.isArray(raw.tabs)) return { ok: false, errors: errors.concat('"tabs" must be an array.') };

    const state = createBlank();
    const ids = new Set();
    raw.tabs.forEach((t, i) => {
      const tab = cleanTab(t, errors, strict, 'tabs[' + i + ']');
      if (!tab) return;
      if (TabManager.isPrivateId(tab.id)) { errors.push('tabs[' + i + '] is an Incognito tab and was discarded.'); return; }
      if (ids.has(tab.id)) { errors.push('Duplicate tab id "' + tab.id + '".'); return; }
      ids.add(tab.id);
      state.tabs.push(tab);
    });
    if (state.tabs.length === 0) errors.push('No valid open tabs were found.');
    if (state.tabs.length && !ids.has(raw.activeTabId)) errors.push('Active tab "' + String(raw.activeTabId) + '" is not an open tab.');
    state.activeTabId = ids.has(raw.activeTabId) ? raw.activeTabId : (state.tabs[0] ? state.tabs[0].id : null);

    const list = (key) => (Array.isArray(raw[key]) ? raw[key] : (raw[key] == null ? [] : (errors.push('"' + key + '" must be an array.'), [])));

    list('closedTabs').forEach((c, i) => {
      const tab = isObj(c) ? cleanTab(c.tab, errors, strict, 'closedTabs[' + i + ']') : null;
      if (!tab || !isStr(c.closedId) || ids.has(tab.id)) { if (!tab || !isStr(c.closedId)) errors.push('closedTabs[' + i + '] is invalid.'); return; }
      state.closedTabs.push({ closedId: c.closedId, tab, index: Number.isInteger(c.index) && c.index >= 0 ? c.index : 0, closedAt: isNum(c.closedAt) ? c.closedAt : Date.now() });
    });
    state.closedTabs = state.closedTabs.slice(0, TabManager.CLOSED_LIMIT);

    list('globalHistory').forEach((r, i) => {
      if (isObj(r) && isStr(r.id) && isUrl(r.url) && isNum(r.visitedAt)) {
        state.globalHistory.push({ id: r.id, entryId: isStr(r.entryId) ? r.entryId : '', url: r.url, title: isStr(r.title) ? r.title : r.url, tabId: isStr(r.tabId) ? r.tabId : '', visitedAt: r.visitedAt });
      } else errors.push('globalHistory[' + i + '] is invalid.');
    });
    state.globalHistory.sort((a, b) => b.visitedAt - a.visitedAt);
    state.globalHistory = state.globalHistory.slice(0, HistoryManager.LIMITS.GLOBAL_HISTORY);

    list('logs').forEach((l, i) => {
      if (isObj(l) && isStr(l.id) && isStr(l.type) && isNum(l.time)) {
        state.logs.push({ id: l.id, type: l.type, target: isStr(l.target) ? l.target : '', result: l.result === 'Failed' ? 'Failed' : 'Success', message: isStr(l.message) ? l.message : '', time: l.time });
      } else errors.push('logs[' + i + '] is invalid.');
    });
    state.logs = state.logs.slice(0, 500);

    list('bookmarks').forEach((b, i) => {
      if (isObj(b) && isUrl(b.url)) state.bookmarks.push({ url: b.url, title: isStr(b.title) ? b.title : b.url, addedAt: isNum(b.addedAt) ? b.addedAt : Date.now() });
      else errors.push('bookmarks[' + i + '] is invalid.');
    });

    const cookieKeys = new Set();
    list('cookies').forEach((c, i) => {
      const valid = isObj(c) && isStr(c.id) && isStr(c.domain) && isStr(c.name) && isStr(c.value) && isNum(c.lastAccessed) && (c.expiresAt === null || isNum(c.expiresAt));
      if (!valid) { errors.push('cookies[' + i + '] is invalid.'); return; }
      const key = c.domain + '|' + c.name;
      if (cookieKeys.has(key)) { errors.push('Duplicate cookie ' + key + '.'); return; }
      cookieKeys.add(key);
      state.cookies.push({
        id: c.id, domain: c.domain, name: c.name, value: c.value, size: c.name.length + c.value.length,
        firstSeen: isNum(c.firstSeen) ? c.firstSeen : c.lastAccessed, lastAccessed: c.lastAccessed, expiresAt: c.expiresAt,
        thirdParty: c.thirdParty === true, setBy: isStr(c.setBy) ? c.setBy : c.domain
      });
    });
    state.cookies = state.cookies.filter((c) => c.expiresAt === null || c.expiresAt > Date.now());

    const stats = isObj(raw.stats) ? raw.stats : {};
    STAT_KEYS.forEach((k) => {
      const v = stats[k];
      if (v === undefined) return;
      if (Number.isInteger(v) && v >= 0) state.stats[k] = v;
      else errors.push('Statistic "' + k + '" is invalid.');
    });
    state.stats.tabsCreated = Math.max(state.stats.tabsCreated, state.tabs.length);

    if (isObj(raw.settings)) {
      state.settings.sidebarOpen = raw.settings.sidebarOpen !== false;
      state.settings.blockThirdPartyCookies = raw.settings.blockThirdPartyCookies === true;
      if (['history', 'activity', 'stats', 'health', 'tabs', 'closed', 'cookies'].includes(raw.settings.sidebarPanel)) state.settings.sidebarPanel = raw.settings.sidebarPanel;
    }

    if (isObj(raw.lastNavigation) && isStr(raw.lastNavigation.tabId)) state.lastNavigation = JSON.parse(JSON.stringify(raw.lastNavigation));

    // Counters must stay ahead of every id already in use, or new ids could collide.
    const allTabs = state.tabs.concat(state.closedTabs.map((c) => c.tab));
    state.counters = {
      tab: maxSuffix(allTabs.map((t) => t.id)),
      entry: maxSuffix(allTabs.reduce((a, t) => a.concat(t.history.map((e) => e.id)), []).concat(state.globalHistory.map((r) => r.entryId))),
      record: maxSuffix(state.globalHistory.map((r) => r.id)),
      log: maxSuffix(state.logs.map((l) => l.id)),
      closed: maxSuffix(state.closedTabs.map((c) => c.closedId)),
      cookie: maxSuffix(state.cookies.map((c) => c.id))
    };
    if (isObj(raw.counters)) Object.keys(state.counters).forEach((k) => { if (Number.isInteger(raw.counters[k])) state.counters[k] = Math.max(state.counters[k], raw.counters[k]); });

    if (strict && errors.length) return { ok: false, errors };
    if (state.tabs.length === 0) {
      if (strict) return { ok: false, errors };
      TabManager.createTab(state);
    }
    return { ok: true, state, errors };
  }

  function createBlank() {
    return {
      schemaVersion: SCHEMA_VERSION, tabs: [], activeTabId: null, closedTabs: [], globalHistory: [], logs: [], bookmarks: [], cookies: [],
      stats: { pagesVisited: 0, tabsCreated: 0, backOps: 0, forwardOps: 0, actions: 0, checksRun: 0, refreshes: 0 },
      settings: { sidebarOpen: true, sidebarPanel: 'history', blockThirdPartyCookies: false },
      counters: { tab: 0, entry: 0, record: 0, log: 0, closed: 0, cookie: 0 },
      lastNavigation: null
    };
  }

  // ---------- save / load ----------

  function saveState(state, customStore) {
    if (state && state.incognito) return { ok: false, private: true, error: 'Incognito sessions are never saved.' };
    const s = store(customStore);
    try {
      s.setItem(KEYS.STATE, JSON.stringify(state));
      return { ok: true, persistent: customStore ? true : isPersistent() };
    } catch (err) {
      // Probably over quota: keep the important parts (tabs) and drop bulky logs.
      try {
        const slim = Object.assign({}, state, { logs: state.logs.slice(0, 50), globalHistory: state.globalHistory.slice(0, 200) });
        s.setItem(KEYS.STATE, JSON.stringify(slim));
        return { ok: true, trimmed: true, persistent: customStore ? true : isPersistent() };
      } catch (err2) {
        return { ok: false, error: 'Could not save to LocalStorage: ' + (err2 && err2.message ? err2.message : String(err2)) };
      }
    }
  }

  /** Returns { state, status: 'fresh' | 'restored' | 'recovered' | 'corrupt', errors } */
  function loadState(customStore) {
    const s = store(customStore);
    let raw = null;
    try { raw = s.getItem(KEYS.STATE); } catch (e) { return { state: createDefaultState(), status: 'fresh', errors: ['LocalStorage is not readable.'] }; }
    if (raw == null) return { state: createDefaultState(), status: 'fresh', errors: [] };

    let parsed;
    try { parsed = JSON.parse(raw); } catch (e) {
      try { s.setItem(KEYS.BACKUP, raw); } catch (e2) { /* ignore */ }
      return { state: createDefaultState(), status: 'corrupt', errors: ['Saved data was not valid JSON; started a fresh session (a backup was kept).'] };
    }
    const res = sanitizeState(parsed, { strict: false });
    if (!res.ok) {
      try { s.setItem(KEYS.BACKUP, raw); } catch (e2) { /* ignore */ }
      return { state: createDefaultState(), status: 'corrupt', errors: res.errors };
    }
    const fixes = ConsistencyChecker.repairState(res.state);
    const errors = res.errors.concat(fixes);
    return { state: res.state, status: errors.length ? 'recovered' : 'restored', errors };
  }

  /** The raw text currently in LocalStorage (used by the privacy check). */
  function readRaw(customStore) {
    try { return store(customStore).getItem(KEYS.STATE); } catch (e) { return null; }
  }

  function clearSaved(customStore) {
    try { store(customStore).removeItem(KEYS.STATE); return true; } catch (e) { return false; }
  }

  // ---------- export / import ----------

  function exportData(state) {
    if (state && state.incognito) return null; // private sessions can't be exported
    return JSON.stringify({ app: APP_ID, schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(), data: state }, null, 2);
  }

  /** Validate an exported file before it may replace the current state. */
  function importData(text) {
    let parsed;
    try { parsed = JSON.parse(String(text)); } catch (e) { return { ok: false, error: 'The file is not valid JSON (' + e.message + ').' }; }
    if (!isObj(parsed) || parsed.app !== APP_ID || !isObj(parsed.data)) {
      return { ok: false, error: 'This file was not exported from Browser History & Tab Cycle Engine.' };
    }
    const res = sanitizeState(parsed.data, { strict: true });
    if (!res.ok) return { ok: false, error: 'The file failed validation: ' + res.errors.slice(0, 3).join(' ') + (res.errors.length > 3 ? ' (+' + (res.errors.length - 3) + ' more)' : '') };
    const checksBefore = res.state.stats.checksRun;
    const report = ConsistencyChecker.runAllChecks(res.state, null);
    res.state.stats.checksRun = checksBefore;
    if (report.failed > 0) return { ok: false, error: 'The file failed consistency checks: ' + report.issues.slice(0, 3).join(' ') };
    return {
      ok: true,
      state: res.state,
      summary: res.state.tabs.length + ' tab(s), ' + res.state.globalHistory.length + ' history record(s), ' + res.state.logs.length + ' log entr' + (res.state.logs.length === 1 ? 'y' : 'ies')
    };
  }

  // ---------- theme ----------

  function loadTheme(customStore) {
    try {
      const t = store(customStore).getItem(KEYS.THEME);
      if (t === 'dark' || t === 'light') return t;
    } catch (e) { /* ignore */ }
    try { return root.matchMedia && root.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; } catch (e) { return 'light'; }
  }
  function saveTheme(theme, customStore) {
    try { store(customStore).setItem(KEYS.THEME, theme === 'dark' ? 'dark' : 'light'); return true; } catch (e) { return false; }
  }

  const StorageManager = {
    KEYS, SCHEMA_VERSION, APP_ID, createDefaultState, createIncognitoState, sanitizeState, saveState, loadState, readRaw, clearSaved,
    exportData, importData, loadTheme, saveTheme, isPersistent
  };

  root.StorageManager = StorageManager;
  if (typeof module !== 'undefined' && module.exports) module.exports = StorageManager;
})(typeof window !== 'undefined' ? window : globalThis);
