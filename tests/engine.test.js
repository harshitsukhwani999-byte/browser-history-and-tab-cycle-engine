/**
 * Engine test suite – runs the core engine in Node, no browser needed.
 *   node tests/engine.test.js
 *
 * Covers the 7 required scenarios plus the edge cases from the spec.
 */
'use strict';

const path = require('path');
const js = (f) => require(path.join(__dirname, '..', 'js', f));
const SiteRegistry = js('siteRegistry.js');
const HistoryManager = js('historyManager.js');
const ActionLogger = js('actionLogger.js');
const TabManager = js('tabManager.js');
const BrowserEngine = js('browserEngine.js');
const ConsistencyChecker = js('consistencyChecker.js');
const StorageManager = js('storageManager.js');
const CookieManager = js('cookieManager.js');
const SiteContent = js('siteContent.js');

let passed = 0;
let failed = 0;
const failures = [];
let currentTest = '';

function test(name, fn) {
  currentTest = name;
  try { fn(); console.log('  ✓ ' + name); passed++; } catch (err) { console.log('  ✗ ' + name + '\n      ' + err.message); failed++; failures.push(name); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
function eq(actual, expected, msg) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a !== e) throw new Error((msg ? msg + ': ' : '') + 'expected ' + e + ' but got ' + a);
}

/** Fake "UI" derived the way the real UI renders it, so UI-dependent checks run too. */
function ui(state) {
  const tab = TabManager.getActiveTab(state);
  const entry = BrowserEngine.getCurrentEntry(tab);
  return {
    backDisabled: !BrowserEngine.canGoBack(tab),
    forwardDisabled: !BrowserEngine.canGoForward(tab),
    displayedUrl: entry ? entry.url : '',
    activeTabId: state.activeTabId,
    tabIds: state.tabs.map((t) => t.id)
  };
}
function healthy(state, label) {
  const r = ConsistencyChecker.runAllChecks(state, ui(state));
  if (r.failed) throw new Error((label || 'consistency') + ' failed: ' + r.issues.join(' | '));
  return r;
}
function urls(tab) { return tab.history.map((e) => e.url); }
function current(state) { return BrowserEngine.getCurrentEntry(TabManager.getActiveTab(state)); }
function visit(state, input) { const r = BrowserEngine.visitPage(state, input); assert(r.ok, 'visit ' + input + ' failed: ' + r.error); healthy(state, 'after visit ' + input); return r; }
function fresh() { return StorageManager.createDefaultState(); }
function memStore() { const d = {}; return { getItem: (k) => (k in d ? d[k] : null), setItem: (k, v) => { d[k] = String(v); }, removeItem: (k) => { delete d[k]; } }; }

const G = 'https://google.com', Y = 'https://youtube.com', I = 'https://instagram.com', F = 'https://facebook.com', W = 'https://whatsapp.com';

console.log('\nRequired scenarios');

test('Test 1: Basic navigation (Google → YouTube → Instagram → Back → Forward)', () => {
  const s = fresh();
  visit(s, 'Google'); visit(s, 'YouTube'); visit(s, 'Instagram');
  eq(current(s).url, I);
  assert(BrowserEngine.goBack(s).ok); healthy(s);
  eq(current(s).url, Y, 'after back');
  assert(BrowserEngine.canGoBack(TabManager.getActiveTab(s)) && BrowserEngine.canGoForward(TabManager.getActiveTab(s)), 'both buttons enabled on middle page');
  assert(BrowserEngine.goForward(s).ok); healthy(s);
  eq(current(s).url, I, 'after forward');
  eq(urls(TabManager.getActiveTab(s)), [G, Y, I], 'back/forward never delete entries');
  assert(!BrowserEngine.canGoForward(TabManager.getActiveTab(s)), 'forward disabled at end');
});

test('Test 2: Forward history replacement (… → Back → Facebook ⇒ Google → YouTube → Facebook)', () => {
  const s = fresh();
  visit(s, 'Google'); visit(s, 'YouTube'); visit(s, 'Instagram');
  BrowserEngine.goBack(s); healthy(s);
  const r = visit(s, 'Facebook');
  eq(urls(TabManager.getActiveTab(s)), [G, Y, F]);
  eq(r.removedForward.map((e) => e.url), [I], 'Instagram reported as removed');
  assert(!BrowserEngine.canGoForward(TabManager.getActiveTab(s)), 'no forward history left');
  eq(TabManager.getActiveTab(s).currentIndex, 2);
});

test('Test 3: Independent tabs', () => {
  const s = fresh();
  const t1 = TabManager.getActiveTab(s);
  visit(s, 'Google'); visit(s, 'YouTube');
  const t2 = TabManager.createTab(s); healthy(s);
  visit(s, 'Facebook'); visit(s, 'WhatsApp');
  TabManager.switchTab(s, t1.id); healthy(s);
  eq(current(s).url, Y, 'tab 1 still on YouTube');
  BrowserEngine.goBack(s); healthy(s);
  TabManager.switchTab(s, t2.id); healthy(s);
  eq(current(s).url, W, 'tab 2 unaffected by tab 1 back');
  eq(urls(t1), [G, Y]); eq(urls(t2), [F, W]);
  eq(t1.currentIndex, 0); eq(t2.currentIndex, 1);
  assert(t1.history !== t2.history, 'separate arrays');
});

test('Test 4: Tab closing (open three, close the second)', () => {
  const s = fresh();
  const a = TabManager.getActiveTab(s); visit(s, 'Google');
  const b = TabManager.createTab(s); visit(s, 'YouTube');
  const c = TabManager.createTab(s); visit(s, 'Amazon');
  TabManager.switchTab(s, b.id);
  const r = TabManager.closeTab(s, b.id); healthy(s);
  assert(r.ok && r.wasActive, 'closed active tab');
  eq(s.tabs.map((t) => t.id), [a.id, c.id]);
  eq(s.activeTabId, c.id, 'switched to the tab on the right');
  visit(s, 'Flipkart'); BrowserEngine.goBack(s); healthy(s);
  eq(current(s).url, 'https://amazon.com');
  TabManager.switchTab(s, a.id); visit(s, 'GitHub'); healthy(s);
  eq(urls(a), [G, 'https://github.com']);
  eq(s.closedTabs[0].tab.id, b.id, 'closed tab remembered');
});

test('Test 5: Duplicate tab, then navigate the copy', () => {
  const s = fresh();
  const orig = TabManager.getActiveTab(s);
  visit(s, 'Google'); visit(s, 'YouTube'); visit(s, 'Instagram'); BrowserEngine.goBack(s);
  const snapshot = JSON.stringify(orig);
  const d = TabManager.duplicateTab(s, orig.id); healthy(s);
  assert(d.ok && s.activeTabId === d.tab.id, 'copy is active');
  eq(urls(d.tab), [G, Y, I]); eq(d.tab.currentIndex, 1, 'same position as original');
  visit(s, 'Reddit');
  eq(urls(d.tab), [G, Y, 'https://reddit.com'], 'copy truncated its own forward history');
  eq(JSON.stringify(orig), snapshot, 'original unchanged');
  eq(s.tabs.indexOf(d.tab), s.tabs.indexOf(orig) + 1, 'copy opened next to original');
});

test('Test 6: Persistence (save → reload restores tabs and histories)', () => {
  const s = fresh();
  const store = memStore();
  visit(s, 'Google'); visit(s, 'YouTube');
  const t2 = TabManager.createTab(s); visit(s, 'Facebook'); visit(s, 'WhatsApp'); BrowserEngine.goBack(s);
  TabManager.createTab(s); visit(s, 'Amazon');
  TabManager.switchTab(s, t2.id);
  ActionLogger.logAction(s, 'Page Visited', 'x', 'Success');
  assert(StorageManager.saveState(s, store).ok, 'saved');
  const loaded = StorageManager.loadState(store);
  eq(loaded.status, 'restored', 'status (' + loaded.errors.join('; ') + ')');
  const r = loaded.state;
  eq(r.tabs.map((t) => urls(t)), s.tabs.map((t) => urls(t)));
  eq(r.tabs.map((t) => t.currentIndex), s.tabs.map((t) => t.currentIndex));
  eq(r.activeTabId, t2.id);
  eq(BrowserEngine.getCurrentEntry(TabManager.getActiveTab(r)).url, F);
  eq(r.globalHistory.length, s.globalHistory.length); eq(r.logs.length, s.logs.length);
  healthy(r, 'restored state');
  // New ids after reload must not collide with restored ones.
  const t4 = TabManager.createTab(r); visit(r, 'GitHub');
  assert(!s.tabs.some((t) => t.id === t4.id), 'fresh id after reload');
});

test('Test 7: Consistency checker runs and detects real problems', () => {
  const s = fresh();
  const before = s.stats.checksRun;
  visit(s, 'Google'); visit(s, 'YouTube');
  assert(s.stats.checksRun === before + 2, 'one check per action');
  let r = healthy(s);
  eq(r.label, 'System Healthy'); eq(r.headline, 'All Checks Passed'); eq(r.failed, 0); eq(r.passed, r.total);

  const tab = TabManager.getActiveTab(s);
  tab.currentIndex = 7;
  r = ConsistencyChecker.runAllChecks(s, ui(s));
  assert(r.failed > 0 && r.status === 'failed' && r.label === 'Validation Failed', 'out-of-bounds index detected');
  assert(r.results.find((x) => x.id === 'index-bounds').status === 'failed');
  tab.currentIndex = 1;

  const other = TabManager.createTab(s); other.history = tab.history; other.currentIndex = 1; other.title = tab.title;
  r = ConsistencyChecker.runAllChecks(s, ui(s));
  assert(r.results.find((x) => x.id === 'independent').status === 'failed', 'shared history detected');
  ConsistencyChecker.repairState(s); healthy(s, 'after repair');

  s.activeTabId = 'tab-999';
  r = ConsistencyChecker.runAllChecks(s, ui(s));
  assert(r.results.find((x) => x.id === 'active-tab').status === 'failed', 'dangling active tab detected');
  ConsistencyChecker.repairState(s); healthy(s);

  const fake = ui(s); fake.displayedUrl = 'https://wrong.example'; fake.backDisabled = !fake.backDisabled;
  r = ConsistencyChecker.runAllChecks(s, fake);
  eq(r.status, 'issues'); eq(r.label, 'Issues Detected');
  assert(r.results.find((x) => x.id === 'displayed-url').status === 'failed' && r.results.find((x) => x.id === 'nav-buttons').status === 'failed', 'UI desync detected');

  // Simulate a buggy visit that forgets to drop forward history.
  const s2 = fresh(); visit(s2, 'Google'); visit(s2, 'YouTube'); visit(s2, 'Instagram'); BrowserEngine.goBack(s2);
  const t = TabManager.getActiveTab(s2);
  const keptIds = t.history.slice(0, 2).map((e) => e.id); const discarded = t.history.slice(2).map((e) => e.id);
  const e = HistoryManager.createEntry(s2, F, 'Facebook');
  t.history.push(e); t.currentIndex = t.history.length - 1; t.title = 'Facebook';
  s2.lastNavigation = { type: 'visit', tabId: t.id, indexBefore: 1, keptIds, discardedIds: discarded, entryId: e.id };
  r = ConsistencyChecker.runAllChecks(s2, ui(s2));
  assert(r.results.find((x) => x.id === 'forward-truncation').status === 'failed', 'missing truncation detected');
});

console.log('\nEdge cases');

test('Back / Forward with nowhere to go fail gracefully', () => {
  const s = fresh();
  assert(!BrowserEngine.goBack(s).ok && !BrowserEngine.goForward(s).ok, 'new tab');
  visit(s, 'Google');
  assert(!BrowserEngine.goBack(s).ok && !BrowserEngine.goForward(s).ok, 'single page');
  eq(s.stats.backOps, 0); healthy(s);
});

test('Empty, invalid and unsafe URLs are rejected without changing state', () => {
  const s = fresh(); visit(s, 'Google');
  const before = JSON.stringify(s.tabs);
  ['', '   ', 'javascript:alert(1)', 'http://', 'foo..com', '-bad-', 'ftp://files.example.com', 'https://exa mple.com', 'data:text/html,hi'].forEach((bad) => {
    const r = BrowserEngine.visitPage(s, bad);
    assert(!r.ok && r.error, JSON.stringify(bad) + ' should be rejected');
  });
  eq(JSON.stringify(s.tabs), before); healthy(s);
});

test('URL normalisation', () => {
  const n = (x) => SiteRegistry.normalizeInput(x);
  eq(n('youtube').url, Y); eq(n('YT').url, Y); eq(n('www.google.com').url, G);
  eq(n('https://en.wikipedia.org/wiki/Stack/').url, 'https://en.wikipedia.org/wiki/Stack');
  eq(n('example').url, 'https://example.com'); eq(n('localhost:3000').url, 'https://localhost:3000');
  assert(n('how do browsers work').isSearch, 'spaces → search');
  eq(n('github.com/trending').title, 'Trending – GitHub');
});

test('Visiting the current URL again reloads instead of duplicating', () => {
  const s = fresh(); visit(s, 'Google'); visit(s, 'google.com');
  eq(urls(TabManager.getActiveTab(s)), [G]);
});

test('Closing the last tab opens a fresh New Tab', () => {
  const s = fresh(); visit(s, 'Google');
  const r = TabManager.closeTab(s, s.activeTabId); healthy(s);
  assert(r.replacement && s.tabs.length === 1 && s.tabs[0].currentIndex === -1, 'blank tab created');
  eq(s.activeTabId, s.tabs[0].id);
});

test('Reopen recently closed tab restores history and position', () => {
  const s = fresh(); visit(s, 'Google'); visit(s, 'YouTube'); visit(s, 'Instagram'); BrowserEngine.goBack(s);
  const id = s.activeTabId;
  TabManager.createTab(s); TabManager.closeTab(s, id); healthy(s);
  const r = TabManager.reopenClosedTab(s); healthy(s);
  assert(r.ok, r.error);
  eq(urls(r.tab), [G, Y, I]); eq(r.tab.currentIndex, 1); eq(s.activeTabId, r.tab.id);
  assert(!TabManager.reopenClosedTab(s).ok, 'nothing left to reopen');
});

test('Recently closed tabs: reopen any, reopen all, remove, clear', () => {
  const s = fresh();
  const a = TabManager.getActiveTab(s); visit(s, 'Google'); visit(s, 'YouTube'); BrowserEngine.goBack(s);
  const b = TabManager.createTab(s); visit(s, 'GitHub');
  const c = TabManager.createTab(s); visit(s, 'Amazon'); visit(s, 'Flipkart');
  const keep = TabManager.createTab(s); visit(s, 'Reddit');
  [a, b, c].forEach((t) => TabManager.closeTab(s, t.id)); healthy(s);
  eq(s.closedTabs.map((x) => x.tab.id), [c.id, b.id, a.id], 'newest first');
  const all = TabManager.reopenAllClosedTabs(s); healthy(s);
  assert(all.ok && all.tabs.length === 3, 'reopened all three');
  eq(s.closedTabs.length, 0); eq(s.activeTabId, c.id, 'most recently closed ends up active');
  eq(s.tabs.map((t) => t.id), [a.id, b.id, c.id, keep.id], 'restored to original positions');
  eq(urls(a), [G, Y]); eq(a.currentIndex, 0, 'a kept its back position');
  eq(urls(c), ['https://amazon.com', 'https://flipkart.com']);
  [a, b, c].forEach((t) => TabManager.closeTab(s, t.id));
  const mid = s.closedTabs[1].closedId;
  const r1 = TabManager.reopenClosedTab(s, mid); healthy(s);
  eq(r1.tab.id, b.id, 'reopened the chosen (middle) one, not the latest');
  eq(s.closedTabs.map((x) => x.tab.id), [c.id, a.id]);
  TabManager.closeTab(s, b.id);
  const forget = TabManager.removeClosedTab(s, s.closedTabs[0].closedId); healthy(s);
  assert(forget.ok && s.closedTabs.length === 2 && !TabManager.getTab(s, b.id), 'removed without reopening');
  eq(TabManager.clearClosedTabs(s), 2); eq(s.closedTabs.length, 0); healthy(s);
  assert(!TabManager.reopenAllClosedTabs(s).ok && !TabManager.removeClosedTab(s, 'c999').ok, 'nothing left');
});

test('Clearing browsing history keeps tabs navigable', () => {
  const s = fresh(); visit(s, 'Google'); visit(s, 'YouTube');
  HistoryManager.clearHistory(s); healthy(s);
  eq(s.globalHistory.length, 0);
  assert(BrowserEngine.goBack(s).ok); eq(current(s).url, G); healthy(s);
});

test('History search and removal', () => {
  const s = fresh(); visit(s, 'Google'); visit(s, 'YouTube'); visit(s, 'GitHub');
  eq(HistoryManager.searchHistory(s, { query: 'tube' }).map((r) => r.url), [Y]);
  eq(HistoryManager.searchHistory(s, { range: 'today' }).length, 3);
  eq(HistoryManager.searchHistory(s, { range: 'yesterday' }).length, 0);
  const rec = s.globalHistory[0];
  assert(HistoryManager.removeHistoryEntry(s, rec.id)); eq(s.globalHistory.length, 2); healthy(s);
});

test('Pinning and drag-reordering keep pinned tabs first', () => {
  const s = fresh(); const a = s.tabs[0]; const b = TabManager.createTab(s); const c = TabManager.createTab(s);
  TabManager.togglePin(s, c.id); healthy(s);
  eq(s.tabs.map((t) => t.id), [c.id, a.id, b.id]);
  TabManager.moveTab(s, b.id, 0); healthy(s);
  eq(s.tabs.map((t) => t.id), [c.id, b.id, a.id], 'unpinned tab cannot jump before pinned');
  TabManager.switchTab(s, a.id); TabManager.cycleTab(s, 1); eq(s.activeTabId, c.id, 'cycle wraps around'); TabManager.cycleTab(s, -1); eq(s.activeTabId, a.id, 'cycle backwards wraps');
});

test('Corrupted LocalStorage falls back to a fresh session', () => {
  const store = memStore();
  store.setItem(StorageManager.KEYS.STATE, '{not json');
  const r = StorageManager.loadState(store);
  eq(r.status, 'corrupt'); healthy(r.state);
  store.setItem(StorageManager.KEYS.STATE, JSON.stringify({ schemaVersion: 1, tabs: [{ id: 'tab-1', history: [{ id: 'e1', url: G, title: 'Google', visitedAt: 1 }], currentIndex: 9 }], activeTabId: 'nope' }));
  const r2 = StorageManager.loadState(store);
  eq(r2.status, 'recovered'); eq(r2.state.tabs[0].currentIndex, 0); eq(r2.state.activeTabId, 'tab-1'); healthy(r2.state);
});

test('Export → import round trip, and invalid imports are rejected', () => {
  const s = fresh(); visit(s, 'Google'); visit(s, 'YouTube'); TabManager.createTab(s); visit(s, 'GitHub');
  const r = StorageManager.importData(StorageManager.exportData(s));
  assert(r.ok, r.error); eq(r.state.tabs.map(urls), s.tabs.map(urls)); healthy(r.state);
  assert(!StorageManager.importData('{oops').ok, 'bad JSON');
  assert(!StorageManager.importData('{"hello":1}').ok, 'foreign JSON');
  const broken = JSON.parse(StorageManager.exportData(s)); broken.data.tabs[0].currentIndex = 42;
  assert(!StorageManager.importData(JSON.stringify(broken)).ok, 'out-of-bounds index');
  const broken2 = JSON.parse(StorageManager.exportData(s)); broken2.data.activeTabId = 'tab-77';
  assert(!StorageManager.importData(JSON.stringify(broken2)).ok, 'dangling active tab');
});

test('Per-tab history limit trims oldest entries but stays consistent', () => {
  const s = fresh();
  for (let i = 0; i < HistoryManager.LIMITS.TAB_HISTORY + 5; i++) visit(s, 'site' + i + '.com');
  const t = TabManager.getActiveTab(s);
  eq(t.history.length, HistoryManager.LIMITS.TAB_HISTORY); eq(t.currentIndex, t.history.length - 1);
});

test('Action logger records results and filters', () => {
  const s = fresh();
  ActionLogger.logAction(s, 'Back Navigation', 'Tab 1', 'Failed', 'nothing to go back to');
  ActionLogger.logAction(s, 'Page Visited', 'Google', 'Success');
  eq(s.logs[0].type, 'Page Visited', 'newest first');
  eq(ActionLogger.getRecentActions(s, { result: 'Failed' }).length, 1);
  eq(ActionLogger.getRecentActions(s, { query: 'google' }).length, 1);
  eq(ActionLogger.clearLogs(s), 2); eq(s.logs.length, 0);
});

console.log('\nCookies & Incognito');

test('Visiting sites sets cookies; counts, sizes, delete and clear work', () => {
  const s = fresh();
  const r = visit(s, 'YouTube');
  assert(r.cookies.created >= 4, 'youtube set its cookies');
  const yt = CookieManager.cookiesForHost(s, 'youtube.com');
  assert(yt.some((c) => c.thirdParty && c.domain === 'doubleclick.net'), 'third-party tracker cookie recorded');
  visit(s, 'Google'); visit(s, 'YouTube');
  eq(s.cookies.filter((c) => c.domain === 'youtube.com').length, 4, 'revisit does not duplicate cookies');
  const t = CookieManager.totals(s);
  eq(t.count, s.cookies.length); eq(t.size, s.cookies.reduce((a, c) => a + c.size, 0));
  assert(s.cookies.every((c) => c.size === c.name.length + c.value.length), 'sizes are name+value bytes');
  const groups = CookieManager.groupByDomain(s);
  assert(groups.length === t.domains && groups[0].cookies.length >= groups[groups.length - 1].cookies.length, 'grouped by site, biggest first');
  const one = s.cookies[0];
  assert(CookieManager.deleteCookie(s, one.id) && !s.cookies.includes(one)); healthy(s);
  assert(CookieManager.clearDomain(s, 'google.com') > 0 && !s.cookies.some((c) => c.domain === 'google.com')); healthy(s);
  assert(CookieManager.clearAll(s) > 0 && s.cookies.length === 0); healthy(s);
});

test('Blocking third-party cookies removes and prevents them', () => {
  const s = fresh(); visit(s, 'Amazon');
  assert(s.cookies.some((c) => c.thirdParty));
  const removed = CookieManager.setBlockThirdParty(s, true); healthy(s);
  assert(removed > 0 && !s.cookies.some((c) => c.thirdParty), 'existing third-party cookies removed');
  const r = visit(s, 'Facebook');
  assert(r.cookies.blocked > 0 && !s.cookies.some((c) => c.thirdParty), 'new ones blocked');
  s.cookies.push({ id: 'k999', domain: 'tracker.test', name: 'x', value: 'y', size: 2, firstSeen: 1, lastAccessed: 1, expiresAt: null, thirdParty: true, setBy: 'facebook.com' });
  const rep = ConsistencyChecker.runAllChecks(s, ui(s));
  assert(rep.results.find((x) => x.id === 'cookies').status === 'failed', 'checker catches a blocked cookie sneaking in');
});

test('Cookies survive a reload (normal window)', () => {
  const s = fresh(); const store = memStore(); visit(s, 'GitHub');
  StorageManager.saveState(s, store);
  const r = StorageManager.loadState(store).state;
  eq(r.cookies.map((c) => c.domain + c.name), s.cookies.map((c) => c.domain + c.name)); healthy(r);
});

test('Incognito: no history, no closed tabs, separate cookies, never saved', () => {
  const normal = fresh(); const store = memStore();
  visit(normal, 'Wikipedia');
  StorageManager.saveState(normal, store);
  const savedBefore = store.getItem(StorageManager.KEYS.STATE);
  const p = StorageManager.createIncognitoState();
  assert(p.incognito && p.settings.blockThirdPartyCookies, 'private + blocks third-party by default');
  eq(p.cookies.length, 0, 'starts with an empty cookie jar');
  const check = (st) => { const r = ConsistencyChecker.runAllChecks(st, ui(st), { persistedRaw: store.getItem(StorageManager.KEYS.STATE) }); if (r.failed) throw new Error(r.issues.join(' | ')); };
  const t1 = TabManager.getActiveTab(p);
  assert(/^incognito-/.test(t1.id) && TabManager.tabLabel(t1) === 'Private tab 1', 'private tab ids/labels');
  BrowserEngine.visitPage(p, 'YouTube'); BrowserEngine.visitPage(p, 'Netflix'); check(p);
  eq(p.globalHistory.length, 0, 'no browsing history');
  assert(p.cookies.length > 0 && p.cookies.every((c) => /^pk/.test(c.id) && !c.thirdParty), 'private first-party cookies only');
  BrowserEngine.goBack(p); check(p);
  eq(TabManager.getActiveTab(p).history.length, 2, 'back/forward still works inside incognito');
  const t2 = TabManager.createTab(p); BrowserEngine.visitPage(p, 'Reddit');
  TabManager.closeTab(p, t2.id); check(p);
  eq(p.closedTabs.length, 0, 'closed incognito tabs are not remembered');
  const save = StorageManager.saveState(p, store);
  assert(!save.ok && save.private, 'saving incognito is refused');
  eq(store.getItem(StorageManager.KEYS.STATE), savedBefore, 'LocalStorage untouched');
  eq(StorageManager.exportData(p), null, 'cannot export incognito');
  assert(!StorageManager.sanitizeState(JSON.parse(JSON.stringify(p))).ok, 'an incognito state can never be loaded or imported');
  eq(normal.globalHistory.map((r) => r.url), ['https://wikipedia.org'], 'normal window unaffected');
  assert(!normal.cookies.some((c) => c.domain === 'netflix.com'), 'no cookie leak into normal window');
  check(normal);
});

test('Privacy check catches leaks', () => {
  const p = StorageManager.createIncognitoState(); BrowserEngine.visitPage(p, 'YouTube');
  p.globalHistory.push({ id: 'h1', entryId: 'pe1', url: 'https://youtube.com', title: 'YouTube', tabId: p.activeTabId, visitedAt: Date.now() });
  let r = ConsistencyChecker.runAllChecks(p, ui(p));
  assert(r.results.find((x) => x.id === 'privacy').status === 'failed' && r.status === 'failed', 'history in incognito detected');
  ConsistencyChecker.repairState(p); healthy(p);
  const n = fresh(); visit(n, 'Google');
  r = ConsistencyChecker.runAllChecks(n, ui(n), { persistedRaw: '{"tabs":[{"id":"incognito-3"}]}' });
  assert(r.results.find((x) => x.id === 'privacy').status === 'failed', 'incognito data in storage detected');
});

console.log('\nWorking websites & search');

test('Search works for any query and ignores filler words', () => {
  const cookies = SiteContent.search('cookies privacy');
  assert(cookies.length > 0 && /cookie/i.test(cookies[0].title), 'cookie results ranked first');
  assert(SiteContent.search('lofi').some((x) => /Lo-fi/.test(x.title)), '"lofi" finds "Lo-fi"');
  assert(SiteContent.search('best pizza in jaipur').length === 0, 'filler words alone do not match everything');
  const r = BrowserEngine.visitPage(fresh(), 'best pizza in jaipur');
  assert(r.ok && r.isSearch && r.entry.url === 'https://google.com/search?q=best%20pizza%20in%20jaipur', 'free text becomes a Google search');
});

test('Pages inside sites get real titles and real history entries', () => {
  const s = fresh();
  visit(s, 'https://youtube.com/watch?v=lofi-coding');
  visit(s, 'https://spotify.com/playlist/focus-flow');
  visit(s, 'https://amazon.com/s?k=laptop');
  visit(s, 'https://wikipedia.org/wiki/Special:Search?search=http%20cookie');
  const t = TabManager.getActiveTab(s);
  eq(t.history.map((e) => e.title), ['Lo-fi Beats to Code To (3 Hour Mix) - YouTube', 'Focus Flow | Spotify', 'Amazon.com : laptop', 'HTTP cookie - Wikipedia'], 'titles');
  BrowserEngine.goBack(s); BrowserEngine.goBack(s);
  visit(s, 'https://netflix.com/title/the-last-tab');
  eq(t.history.length, 3, 'forward pages dropped after visiting from inside a site');
  healthy(s);
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed) { console.log('Failed: ' + failures.join(', ')); process.exit(1); }
