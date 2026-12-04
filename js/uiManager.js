/**
 * UIManager
 * ---------
 * Pure rendering: reads the engine state and paints the DOM. It never changes
 * state itself; app.js handles events and calls the engine.
 */
(function (root) {
  'use strict';

  const { SiteRegistry, HistoryManager, TabManager, BrowserEngine, ActionLogger } = root;

  // ---------- icons ----------
  const P = {
    back: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
    forward: '<path d="M5 12h14M12 5l7 7-7 7"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    close: '<path d="M18 6 6 18M6 6l12 12"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
    sidebar: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    alert: '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    play: '<path d="M8 5v14l11-7z" fill="currentColor"/>',
    pin: '<path d="M12 17v5M9 10.8V4h6v6.8l3 3.2H6z"/>',
    cart: '<circle cx="9" cy="20" r="1"/><circle cx="18" cy="20" r="1"/><path d="M1 1h4l2.7 12.4a2 2 0 0 0 2 1.6h8.6a2 2 0 0 0 2-1.6L23 6H6"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
    code: '<path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5V21h16"/>',
    globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20"/>',
    reopen: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-15-6.7L3 13"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>'
  };
  const icon = (name) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + (P[name] || '') + '</svg>';

  // ---------- helpers ----------
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtTime = (ts) => new Date(ts).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const fmtDateTime = (ts) => new Date(ts).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });

  function favicon(url, extraClass) {
    if (!url) return '<span class="favicon blank ' + (extraClass || '') + '">' + icon('globe') + '</span>';
    const p = SiteRegistry.getProfile(url);
    return '<span class="favicon ' + (extraClass || '') + '" style="background:' + esc(p.color) + '">' + esc(p.name.charAt(0)) + '</span>';
  }

  function rng(seedStr) {
    let a = SiteRegistry.hashString(seedStr) || 1;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function pick(r, list, n) {
    const copy = list.slice();
    const out = [];
    while (out.length < n && copy.length) out.push(copy.splice(Math.floor(r() * copy.length), 1)[0]);
    return out;
  }
  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const visitAttr = (url) => ' data-visit="' + esc(url) + '"';

  const els = {};
  const memo = { tabIds: new Set(), pageKey: null, stats: {} };

  // ---------- init ----------
  function init() {
    ['app', 'tab-strip', 'back-btn', 'forward-btn', 'refresh-btn', 'address-input', 'address-icon', 'address-form', 'bookmark-btn',
      'history-btn', 'sidebar-toggle', 'sidebar-close', 'new-tab-btn', 'tab-search-btn', 'theme-toggle', 'settings-btn', 'page', 'page-info',
      'stack-strip', 'bookmarks-bar', 'sidebar', 'history-list', 'log-list', 'stats-grid', 'tab-overview', 'health-summary', 'health-list',
      'repair-btn', 'system-status', 'system-status-text', 'system-status-count', 'sb-tab', 'sb-url', 'sb-health', 'sb-validation', 'sb-saved',
      'tab-search-results', 'tab-search-closed', 'tabs-panel-open', 'closed-tabs-list', 'closed-panel-list', 'closed-tabs-count', 'closed-tabs-btn', 'closed-tabs-sub', 'closed-panel-badge', 'closed-tabs-icon', 'tabs-panel-bookmarks', 'address-suggestions',
      'toast-host', 'context-menu', 'history-date'].forEach((id) => { els[id] = $(id); });

    els['back-btn'].innerHTML = icon('back');
    els['forward-btn'].innerHTML = icon('forward');
    els['refresh-btn'].innerHTML = icon('refresh');
    els['new-tab-btn'].innerHTML = icon('plus');
    els['history-btn'].innerHTML = icon('history');
    els['sidebar-toggle'].innerHTML = icon('sidebar');
    els['sidebar-close'].innerHTML = icon('close');
    els['tab-search-btn'].innerHTML = icon('chevron');
    els['settings-btn'].innerHTML = icon('gear');
    els['bookmark-btn'].innerHTML = icon('star');
    els['closed-tabs-icon'].innerHTML = icon('reopen');
  }

  // ---------- tabs ----------
  function renderTabs(state) {
    const html = state.tabs.map((t) => {
      const entry = BrowserEngine.getCurrentEntry(t);
      const active = t.id === state.activeTabId;
      const isNew = memo.booted && !memo.tabIds.has(t.id);
      return '<div class="tab' + (active ? ' active' : '') + (t.pinned ? ' pinned' : '') + (isNew ? ' tab-enter' : '') + '" role="tab" tabindex="' + (active ? 0 : -1) + '"' +
        ' aria-selected="' + active + '" data-tab-id="' + esc(t.id) + '" draggable="true" title="' + esc(TabManager.tabLabel(t) + ' · ' + t.title + (entry ? '\n' + entry.url : '')) + '">' +
        favicon(entry && entry.url) +
        '<span class="tab-title">' + esc(t.title) + '</span>' +
        '<span class="tab-actions">' +
        '<button type="button" class="icon-btn small tab-dup" data-action="duplicate" aria-label="Duplicate tab" title="Duplicate tab (Alt+D)">' + icon('copy') + '</button>' +
        '<button type="button" class="icon-btn small" data-action="close" aria-label="Close tab" title="Close tab">' + icon('close') + '</button>' +
        '</span></div>';
    }).join('');
    els['tab-strip'].innerHTML = html;
    memo.tabIds = new Set(state.tabs.map((t) => t.id));
    memo.booted = true;
    const activeEl = els['tab-strip'].querySelector('.tab.active');
    if (activeEl && activeEl.scrollIntoView) activeEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  // ---------- toolbar ----------
  function updateNavigationButtons(state, view) {
    const tab = TabManager.getActiveTab(state);
    const entry = BrowserEngine.getCurrentEntry(tab);
    els['back-btn'].disabled = !BrowserEngine.canGoBack(tab);
    els['forward-btn'].disabled = !BrowserEngine.canGoForward(tab);
    const input = els['address-input'];
    if (!(view && view.addressDirty)) input.value = entry ? entry.url : '';
    els['address-icon'].innerHTML = icon(!entry ? 'search' : entry.url.startsWith('https://') ? 'lock' : 'info');
    els['address-icon'].title = !entry ? 'New Tab' : entry.url.startsWith('https://') ? 'Connection is secure (simulated)' : 'Not secure (simulated http)';
    const marked = !!entry && state.bookmarks.some((b) => b.url === entry.url);
    els['bookmark-btn'].disabled = !entry;
    els['bookmark-btn'].classList.toggle('on', marked);
    els['bookmark-btn'].title = marked ? 'Remove bookmark' : 'Bookmark this page';
  }

  function renderSuggestions(state) {
    const urls = new Set();
    HistoryManager.recentUnique(state, 25).forEach((r) => urls.add(r.url));
    state.bookmarks.forEach((b) => urls.add(b.url));
    Object.keys(SiteRegistry.SITES).forEach((h) => urls.add('https://' + h));
    els['address-suggestions'].innerHTML = Array.from(urls).slice(0, 60).map((u) => '<option value="' + esc(u) + '"></option>').join('');
  }

  function renderBookmarksBar(state) {
    const bar = els['bookmarks-bar'];
    bar.hidden = state.bookmarks.length === 0;
    bar.innerHTML = state.bookmarks.map((b) =>
      '<button type="button" class="bookmark-chip"' + visitAttr(b.url) + ' title="' + esc(b.title + '\n' + b.url) + '">' + favicon(b.url) + '<span>' + esc(b.title) + '</span></button>').join('');
  }

  // ---------- history stack strip ----------
  function renderStack(state, view) {
    const tab = TabManager.getActiveTab(state);
    const strip = els['stack-strip'];
    if (!tab) { strip.innerHTML = ''; return; }
    let html = '<span class="stack-label">' + esc(TabManager.tabLabel(tab)) + ' stack</span>';
    if (!tab.history.length) html += '<span class="stack-empty">empty — this tab is on the New Tab page</span>';
    html += tab.history.map((e, i) => {
      const cls = i === tab.currentIndex ? ' current' : i > tab.currentIndex ? ' forward' : '';
      return (i ? '<span class="stack-arrow">→</span>' : '') +
        '<button type="button" class="stack-node' + cls + '" data-stack-index="' + i + '" title="' + esc(e.title + '\n' + e.url + (i === tab.currentIndex ? '\n(current position)' : '')) + '">' +
        '<span class="idx">' + i + '</span>' + esc(SiteRegistry.getProfile(e.url).name) + '</button>';
    }).join('');
    const removed = view && view.removed && view.removed.tabId === tab.id ? view.removed.entries : [];
    html += removed.map((e) => '<span class="stack-arrow">→</span><span class="stack-node removed" title="Removed from forward history">' + esc(SiteRegistry.getProfile(e.url).name) + '</span>').join('');
    strip.innerHTML = html;
    const cur = strip.querySelector('.current');
    if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  // ---------- main page ----------
  function updateCurrentPage(state, opts) {
    const tab = TabManager.getActiveTab(state);
    const entry = BrowserEngine.getCurrentEntry(tab);
    const info = els['page-info'];
    info.dataset.url = entry ? entry.url : '';
    if (entry) {
      info.innerHTML = favicon(entry.url) + '<div class="pi-text"><div class="pi-title">' + esc(entry.title) + '</div><div class="pi-url" id="page-url">' + esc(entry.url) + '</div></div>' +
        '<span class="pi-badge">' + esc(TabManager.tabLabel(tab)) + ' · page ' + (tab.currentIndex + 1) + ' of ' + tab.history.length + '</span>';
    } else {
      info.innerHTML = favicon(null) + '<div class="pi-text"><div class="pi-title">New Tab</div><div class="pi-url" id="page-url">No page loaded</div></div>' +
        '<span class="pi-badge">' + esc(tab ? TabManager.tabLabel(tab) : 'No tab') + ' · empty history</span>';
    }
    const key = (tab ? tab.id : '') + '|' + (entry ? entry.id : 'ntp') + '|' + ((opts && opts.reloadToken) || '');
    const page = els['page'];
    if (key !== memo.pageKey || (opts && opts.forcePage)) {
      page.innerHTML = entry ? renderSite(entry) : renderNewTab(state);
      page.scrollTop = 0;
      page.classList.remove('page-enter');
      void page.offsetWidth; // restart the animation
      page.classList.add('page-enter');
      memo.pageKey = key;
    } else if (!entry) {
      page.innerHTML = renderNewTab(state); // keep NTP lists fresh
    }
  }

  function renderNewTab(state) {
    const hour = new Date().getHours();
    const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    const shortcuts = SiteRegistry.SHORTCUTS.map((h) => 'https://' + h)
      .concat(state.bookmarks.map((b) => b.url).filter((u) => !SiteRegistry.SHORTCUTS.some((h) => 'https://' + h === u)))
      .slice(0, 10);
    const recent = HistoryManager.recentUnique(state, 6);
    const closed = state.closedTabs.slice(0, 4);
    return '<div class="ntp">' +
      '<div class="ntp-greeting">' + greet + '</div>' +
      '<h2>Welcome to your new tab</h2>' +
      '<p class="lead">Type a website name or URL. Every tab keeps its own back / forward history.</p>' +
      '<form class="search-form" data-ntp-form><input class="input" name="q" placeholder="Try “youtube”, “github.com/trending” or a search" aria-label="Enter a URL" autocomplete="off"><button class="btn primary" type="submit">Visit</button></form>' +
      '<div class="ntp-stats">' +
      '<span class="chip">Tabs opened <b>' + state.stats.tabsCreated + '</b></span>' +
      '<span class="chip">Open now <b>' + state.tabs.length + '</b></span>' +
      '<span class="chip">Pages visited <b>' + state.stats.pagesVisited + '</b></span>' +
      '</div>' +
      '<div class="shortcuts">' + shortcuts.map((u) => {
        const p = SiteRegistry.getProfile(u);
        return '<button type="button" class="shortcut"' + visitAttr(u) + ' title="' + esc(u) + '">' + favicon(u) + '<span>' + esc(p.name) + '</span></button>';
      }).join('') + '</div>' +
      '<div class="ntp-cols">' +
      '<div class="ntp-box"><h3>Recently visited</h3>' + (recent.length ? recent.map((r) =>
        '<div class="row clickable"' + visitAttr(r.url) + '>' + favicon(r.url) + '<div class="row-main"><div class="row-title">' + esc(r.title) + '</div><div class="row-sub">' + esc(r.url) + '</div></div></div>').join('') : '<p class="muted">Nothing yet. Pages you visit will appear here.</p>') + '</div>' +
      '<div class="ntp-box"><h3>Recently closed tabs</h3>' + (closed.length ? closed.map((c) => closedRow(c)).join('') : '<p class="muted">Closed tabs can be reopened from here or with Alt+Shift+T.</p>') + '</div>' +
      '</div></div>';
  }

  function closedRow(c) {
    const e = BrowserEngine.getCurrentEntry(c.tab);
    return '<div class="row clickable" data-reopen="' + esc(c.closedId) + '" title="Reopen with its ' + c.tab.history.length + '-page history">' + favicon(e && e.url) +
      '<div class="row-main"><div class="row-title">' + esc(c.tab.title) + '</div><div class="row-sub">' + c.tab.history.length + ' page' + (c.tab.history.length === 1 ? '' : 's') + ' · closed ' + esc(fmtTime(c.closedAt)) + '</div></div>' +
      '<span class="row-meta">' + icon('reopen') + '</span></div>';
  }

  function relTime(ts) {
    const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if (s < 45) return 'just now';
    if (s < 3600) return Math.round(s / 60) + ' min ago';
    if (s < 86400) return Math.round(s / 3600) + ' h ago';
    return fmtDateTime(ts);
  }

  /** A closed tab as a card: title, when it was closed, and its whole history trail. */
  function closedCard(c, n) {
    const t = c.tab;
    const e = BrowserEngine.getCurrentEntry(t);
    const trail = t.history.map((h, i) => {
      const cls = i === t.currentIndex ? 'cur' : i > t.currentIndex ? 'fwd' : '';
      return '<span class="trail-node ' + cls + '" title="' + esc(h.title + '\n' + h.url) + '">' + esc(SiteRegistry.getProfile(h.url).name) + '</span>';
    }).join('<span class="trail-arrow">→</span>');
    return '<div class="closed-card" data-reopen="' + esc(c.closedId) + '" title="Click to reopen ' + esc(t.title) + '">' +
      '<div class="closed-card-top">' + favicon(e && e.url) +
      '<div class="row-main"><div class="row-title">' + (n === 0 ? '<span class="badge current">Latest</span> ' : '') + esc(t.title) + '</div>' +
      '<div class="row-sub">' + esc(TabManager.tabLabel(t)) + ' · ' + t.history.length + ' page' + (t.history.length === 1 ? '' : 's') + ' · was on page ' + (t.currentIndex + 1) + ' · closed ' + esc(relTime(c.closedAt)) + '</div></div>' +
      '<button type="button" class="btn small primary" data-reopen="' + esc(c.closedId) + '">Reopen</button>' +
      '<button type="button" class="icon-btn small" data-forget-closed="' + esc(c.closedId) + '" aria-label="Remove from list" title="Remove from list without reopening">' + icon('close') + '</button>' +
      '</div><div class="closed-trail">' + trail + '</div></div>';
  }

  function renderClosedTabs(state, query) {
    const q = String(query || '').trim().toLowerCase();
    const all = state.closedTabs;
    const list = all.filter((c) => !q || c.tab.title.toLowerCase().includes(q) || c.tab.history.some((h) => (h.url + ' ' + h.title).toLowerCase().includes(q)));
    const empty = all.length
      ? '<p class="muted">No closed tab matches “' + esc(query) + '”.</p>'
      : '<div class="closed-empty">' + icon('reopen') + '<p>No recently closed tabs.</p><p class="hint">Close a tab that has pages in it and it will appear here, ready to reopen with its full history.</p></div>';
    const html = list.length ? list.map((c) => closedCard(c, all.indexOf(c))).join('') : empty;
    els['closed-tabs-list'].innerHTML = html;
    els['closed-panel-list'].innerHTML = html;
    els['closed-tabs-count'].textContent = all.length;
    els['closed-tabs-btn'].classList.toggle('has-closed', all.length > 0);
    els['closed-panel-badge'].textContent = all.length || '';
    els['closed-tabs-sub'].textContent = all.length ? all.length + ' of ' + TabManager.CLOSED_LIMIT + ' slots used · each comes back with its full history' : 'Each tab comes back with its full history';
    document.querySelectorAll('[data-closed-cmd]').forEach((b) => { b.disabled = all.length === 0; });
  }

  // ---------- simulated websites ----------
  const POOLS = {
    videos: ['How browsers really work', 'Stacks vs queues in 5 minutes', 'Lo-fi beats to code to', 'Build a tab manager in vanilla JS', 'The History API explained', 'Top 10 keyboard shortcuts', 'A day in the life of a web developer', 'CSS Grid crash course', 'Why the back button breaks SPAs', 'Data structures for beginners', 'Hackathon vlog: 24 hours', 'LocalStorage vs IndexedDB'],
    people: ['Aarav', 'Priya', 'Rohan', 'Ananya', 'Kabir', 'Meera', 'Ishaan', 'Diya', 'Vihaan', 'Sara', 'Arjun', 'Neha'],
    posts: ['Just shipped my first browser engine project! 🚀', 'Sunset from the terrace tonight 🌇', 'Anyone else debugging at 2am? ☕', 'Hackathon prep: day 3. Coffee count: too many.', 'Finally understood linked lists today 🤯', 'Weekend trek photos are up!', 'Hot take: tabs > windows.', 'New blog post on stack data structures is live.'],
    products: [['Wireless Earbuds', 1999], ['Mechanical Keyboard', 3499], ['USB-C Hub 7-in-1', 1299], ['Laptop Stand', 899], ['Smart Watch', 4999], ['Noise-cancelling Headphones', 7999], ['Portable SSD 1TB', 6499], ['Webcam 1080p', 2199], ['Desk Lamp LED', 749], ['Phone Tripod', 599]],
    repos: [['vanilla-browser-engine', 'A tiny browser history simulator in plain JS', 'JavaScript'], ['awesome-data-structures', 'Curated list of data structure resources', 'Markdown'], ['tab-cycle', 'Keyboard-first tab switching', 'TypeScript'], ['stack-visualizer', 'Animate push/pop operations', 'JavaScript'], ['localstorage-kit', 'Safe wrappers around Web Storage', 'JavaScript'], ['css-minimal', 'A classless CSS starter', 'CSS']],
    chats: ['See you at the hackathon!', 'Sent the slides 👍', 'Can you push the latest build?', 'Lunch at 1?', 'The demo went great 🎉', 'Voice message (0:42)']
  };

  function siteNav(p, url) {
    const origin = (function () { try { return new URL(url).origin; } catch (e) { return 'https://' + p.host; } })();
    return '<nav class="site-nav"><span class="site-brand"' + visitAttr(origin) + ' style="cursor:pointer">' + esc(p.name) + '</span>' +
      p.links.map((l) => '<a' + visitAttr(origin + l[1]) + '>' + esc(l[0]) + '</a>').join('') + '</nav>';
  }

  function hero(entry, sub) {
    return '<div class="site-hero"><div class="crumb">' + esc(entry.url) + '</div><h2>' + esc(entry.title) + '</h2><p>' + esc(sub) + '</p></div>';
  }

  function renderSite(entry) {
    const p = SiteRegistry.getProfile(entry.url);
    const r = rng(entry.url);
    let url;
    try { url = new URL(entry.url); } catch (e) { url = { pathname: '/', searchParams: new Map(), origin: 'https://' + p.host }; }
    const origin = url.origin;
    let body;

    if (p.host === 'google.com' && url.pathname === '/search') {
      const q = url.searchParams.get('q') || '';
      const s = slug(q) || 'topic';
      const results = [
        ['https://wikipedia.org/wiki/' + encodeURIComponent(q.replace(/ /g, '_')), q + ' - Wikipedia', 'An overview of ' + q + ', its history and key concepts.'],
        ['https://youtube.com/results?search_query=' + encodeURIComponent(q), q + ' - YouTube', 'Videos about ' + q + ' from creators around the world.'],
        ['https://stackoverflow.com/questions/tagged/' + s, 'Questions tagged [' + s + '] - Stack Overflow', 'Developers discussing ' + q + '.'],
        ['https://github.com/search?q=' + encodeURIComponent(q), 'Search results for ' + q + ' · GitHub', 'Repositories, code and issues mentioning ' + q + '.'],
        ['https://' + s.slice(0, 40) + '.com', capital(q) + ' — Official site', 'Everything you need to know about ' + q + '.']
      ];
      body = '<div class="site-body"><p class="muted">About ' + (Math.floor(r() * 900) + 100) + ',000,000 results (0.' + Math.floor(r() * 90 + 10) + ' seconds) — simulated</p>' +
        results.map((x) => '<div class="result"' + visitAttr(x[0]) + '><span class="r-url">' + esc(x[0]) + '</span><b>' + esc(x[1]) + '</b><p>' + esc(x[2]) + '</p></div>').join('') + '</div>';
    } else if (p.category === 'search') {
      body = '<div class="google-home"><div><div class="google-logo"><span>G</span><span>o</span><span>o</span><span>g</span><span>l</span><span>e</span></div>' +
        '<form class="search-form" data-site-search="google"><input class="input" name="q" placeholder="Search Google (simulated)" aria-label="Search"><button class="btn primary" type="submit">Search</button></form>' +
        '<p class="muted" style="margin-top:18px">' + esc(p.tagline) + '</p></div></div>';
    } else if (p.category === 'video') {
      body = '<div class="site-body">' + hero(entry, p.tagline) + '<div class="site-grid">' + pick(r, POOLS.videos, 8).map((v, i) => {
        const id = slug(v).slice(0, 11);
        return '<div class="card link"' + visitAttr(origin + '/watch?v=' + id) + '><div class="thumb">' + icon('play') + '</div><div class="card-body"><div class="card-title">' + esc(v) + '</div><div class="card-sub">' + esc(pick(r, POOLS.people, 1)[0]) + ' · ' + (Math.floor(r() * 900) + 10) + 'K views · ' + (i + 1) + 'd ago</div></div></div>';
      }).join('') + '</div></div>';
    } else if (p.category === 'social') {
      body = '<div class="site-body"><div class="feed">' + hero(entry, p.tagline) + pick(r, POOLS.posts, 4).map((txt) => {
        const who = pick(r, POOLS.people, 1)[0];
        return '<div class="card post"><div class="post-head"><span class="avatar">' + esc(who.charAt(0)) + '</span><div><b>' + esc(who) + '</b><div class="card-sub">' + (Math.floor(r() * 23) + 1) + 'h · Public</div></div></div>' +
          '<div>' + esc(txt) + '</div>' + (r() > 0.4 ? '<div class="thumb">' + icon('image') + '</div>' : '') +
          '<div class="post-actions"><span>♥ ' + Math.floor(r() * 900) + '</span><span>💬 ' + Math.floor(r() * 90) + '</span><a' + visitAttr(origin + '/' + slug(who)) + ' style="cursor:pointer;color:var(--accent)">View profile</a></div></div>';
      }).join('') + '</div></div>';
    } else if (p.category === 'shop') {
      body = '<div class="site-body">' + hero(entry, p.tagline) + '<div class="site-grid">' + pick(r, POOLS.products, 8).map((x) =>
        '<div class="card link"' + visitAttr(origin + '/dp/' + slug(x[0])) + '><div class="thumb square">' + icon('cart') + '</div><div class="card-body"><div class="card-title">' + esc(x[0]) + '</div><div class="card-sub">★ ' + (3.5 + r() * 1.5).toFixed(1) + ' · Free delivery</div><div class="price">₹' + x[1].toLocaleString('en-IN') + '</div></div></div>').join('') + '</div></div>';
    } else if (p.category === 'code') {
      body = '<div class="site-body">' + hero(entry, p.tagline) + pick(r, POOLS.repos, 5).map((x) => {
        const owner = slug(pick(r, POOLS.people, 1)[0]);
        return '<div class="repo-row"' + visitAttr(origin + '/' + owner + '/' + x[0]) + '>' + icon('code') + '<div><b>' + esc(owner + ' / ' + x[0]) + '</b><div class="card-sub">' + esc(x[1]) + '</div><div style="margin-top:6px"><span class="tag">' + esc(x[2]) + '</span><span class="tag">★ ' + Math.floor(r() * 9000 + 100) + '</span></div></div></div>';
      }).join('') + '</div>';
    } else if (p.category === 'reference') {
      const topic = entry.title.replace(/ – .*$/, '');
      body = '<div class="site-body"><div class="article">' + hero(entry, 'From Wikipedia, the free encyclopedia (simulated)') +
        '<p><b>' + esc(topic) + '</b> is a topic with a long and interesting history. This simulated article exists so you can practise navigating between pages and watch the history stack grow.</p>' +
        '<h3>Overview</h3><p>A browser keeps a <a' + visitAttr('https://wikipedia.org/wiki/Stack_(data_structure)') + '>stack</a> of visited pages for every tab. Going back moves a pointer, it does not delete anything, while visiting a new page discards the forward entries.</p>' +
        '<h3>See also</h3><p>' + ['Web browser', 'Hyperlink', 'URL', 'Tab (interface)', 'Linked list'].map((t) => '<a' + visitAttr('https://wikipedia.org/wiki/' + t.replace(/ /g, '_')) + '>' + esc(t) + '</a>').join(' · ') + '</p></div></div>';
    } else if (p.category === 'chat') {
      body = '<div class="site-body"><div class="feed">' + hero(entry, p.tagline) + pick(r, POOLS.people, 6).map((who) =>
        '<div class="chat-row"' + visitAttr(origin + '/chat/' + slug(who)) + '><span class="avatar">' + esc(who.charAt(0)) + '</span><div style="flex:1"><b>' + esc(who) + '</b><div class="card-sub">' + esc(pick(r, POOLS.chats, 1)[0]) + '</div></div><span class="card-sub">' + (Math.floor(r() * 12) + 1) + ':' + String(Math.floor(r() * 60)).padStart(2, '0') + '</span></div>').join('') + '</div></div>';
    } else {
      body = '<div class="site-body">' + hero(entry, p.tagline + ' — this is a simulated page; no real network request was made.') + '<div class="site-grid">' +
        [['Getting started', '/docs'], ['Latest news', '/news'], ['Pricing', '/pricing'], ['Community', '/community']].map((x) =>
          '<div class="card link"' + visitAttr(origin + x[1]) + '><div class="thumb">' + icon('globe') + '</div><div class="card-body"><div class="card-title">' + esc(x[0]) + '</div><div class="card-sub">' + esc(p.host + x[1]) + '</div></div></div>').join('') + '</div></div>';
    }
    return '<div class="site" style="--site:' + esc(p.color) + '">' + siteNav(p, entry.url) + body + '</div>';
  }
  function capital(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

  // ---------- sidebar panels ----------
  function renderHistory(state, filter) {
    const list = HistoryManager.searchHistory(state, filter || {});
    const host = els['history-list'];
    if (!list.length) {
      host.innerHTML = '<p class="muted">' + (state.globalHistory.length ? 'No history matches your search or date filter.' : 'No browsing history yet. Visit a page to start.') + '</p>';
      return;
    }
    const active = TabManager.getActiveTab(state);
    const activeEntry = BrowserEngine.getCurrentEntry(active);
    const currentByEntry = new Map();
    state.tabs.forEach((t) => { const e = BrowserEngine.getCurrentEntry(t); if (e) currentByEntry.set(e.id, t); });
    host.innerHTML = HistoryManager.groupByDay(list).map((g) =>
      '<div class="group-label">' + esc(g.label) + ' · ' + g.items.length + '</div>' + g.items.map((r) => {
        const tab = TabManager.getTab(state, r.tabId);
        const tabText = 'Tab ' + String(r.tabId).replace(/^tab-/, '') + (tab ? '' : ' (closed)');
        let badge = '';
        if (activeEntry && r.entryId === activeEntry.id) badge = '<span class="badge current">Current</span> ';
        else if (currentByEntry.has(r.entryId)) badge = '<span class="badge">Open in ' + esc(TabManager.tabLabel(currentByEntry.get(r.entryId))) + '</span> ';
        return '<div class="row clickable" data-history-id="' + esc(r.id) + '"' + visitAttr(r.url) + ' title="Revisit ' + esc(r.url) + '">' + favicon(r.url) +
          '<div class="row-main"><div class="row-title">' + badge + esc(r.title) + '</div><div class="row-sub">' + esc(r.url) + '</div></div>' +
          '<div class="row-meta">' + esc(fmtTime(r.visitedAt)) + '<br>' + esc(tabText) + '</div>' +
          '<button type="button" class="icon-btn small" data-remove-history="' + esc(r.id) + '" aria-label="Remove from history" title="Remove from history">' + icon('close') + '</button></div>';
      }).join('')).join('');
  }

  function renderActivityLogs(state, filter) {
    const list = ActionLogger.getRecentActions(state, Object.assign({ limit: 300 }, filter || {}));
    const host = els['log-list'];
    if (!list.length) { host.innerHTML = '<p class="muted">' + (state.logs.length ? 'No actions match your filter.' : 'No actions recorded yet.') + '</p>'; return; }
    host.innerHTML = list.map((l) =>
      '<div class="row log-row' + (l.result === 'Failed' ? ' failed' : '') + '"><span class="log-dot"></span><div class="row-main">' +
      '<div class="row-title">' + esc(l.type) + ' <span class="badge ' + (l.result === 'Failed' ? 'failed' : 'success') + '">' + esc(l.result) + '</span></div>' +
      '<div class="row-sub">' + esc(l.target) + (l.message ? ' — ' + esc(l.message) : '') + '</div></div>' +
      '<div class="row-meta">' + esc(fmtDateTime(l.time)) + '</div></div>').join('');
  }

  function renderStats(state) {
    const s = state.stats;
    const items = [
      ['Pages visited', s.pagesVisited], ['Tabs created', s.tabsCreated], ['Open tabs', state.tabs.length], ['Back operations', s.backOps],
      ['Forward operations', s.forwardOps], ['Actions performed', s.actions], ['Consistency checks', s.checksRun], ['Refreshes', s.refreshes],
      ['History records', state.globalHistory.length], ['Recently closed', state.closedTabs.length]
    ];
    els['stats-grid'].innerHTML = items.map((it) => {
      const changed = memo.stats[it[0]] !== undefined && memo.stats[it[0]] !== it[1];
      memo.stats[it[0]] = it[1];
      return '<div class="stat' + (changed ? ' bump' : '') + '"><div class="v">' + it[1] + '</div><div class="k">' + esc(it[0]) + '</div></div>';
    }).join('');
    els['tab-overview'].innerHTML = '<table class="overview"><thead><tr><th>Tab</th><th>Current page</th><th>Position</th></tr></thead><tbody>' +
      state.tabs.map((t) => '<tr class="' + (t.id === state.activeTabId ? 'active' : '') + '"><td>' + esc(TabManager.tabLabel(t)) + (t.pinned ? ' 📌' : '') + '</td><td title="' + esc(t.title) + '">' + esc(t.title) + '</td><td>' +
        (t.history.length ? (t.currentIndex + 1) + ' / ' + t.history.length : '—') + '</td></tr>').join('') + '</tbody></table>';
  }

  function renderTabsPanel(state, query) {
    const q = String(query || '').trim().toLowerCase();
    const match = (t) => {
      if (!q) return true;
      const e = BrowserEngine.getCurrentEntry(t);
      return (t.title + ' ' + (e ? e.url : '') + ' ' + TabManager.tabLabel(t)).toLowerCase().includes(q) || t.history.some((h) => h.url.toLowerCase().includes(q));
    };
    const tabRow = (t) => {
      const e = BrowserEngine.getCurrentEntry(t);
      return '<div class="row clickable" data-switch-tab="' + esc(t.id) + '">' + favicon(e && e.url) + '<div class="row-main"><div class="row-title">' +
        (t.id === state.activeTabId ? '<span class="badge current">Active</span> ' : '') + (t.pinned ? '📌 ' : '') + esc(t.title) + '</div><div class="row-sub">' + esc(TabManager.tabLabel(t) + ' · ' + (e ? e.url : 'New Tab')) + '</div></div>' +
        '<span class="row-meta">' + t.history.length + ' pg</span></div>';
    };
    const open = state.tabs.filter(match);
    els['tabs-panel-open'].innerHTML = open.length ? open.map(tabRow).join('') : '<p class="muted">No open tab matches “' + esc(query) + '”.</p>';
    els['tabs-panel-bookmarks'].innerHTML = state.bookmarks.length ? state.bookmarks.map((b) =>
      '<div class="row clickable"' + visitAttr(b.url) + '>' + favicon(b.url) + '<div class="row-main"><div class="row-title">' + esc(b.title) + '</div><div class="row-sub">' + esc(b.url) + '</div></div>' +
      '<button type="button" class="icon-btn small" data-remove-bookmark="' + esc(b.url) + '" aria-label="Remove bookmark" title="Remove bookmark">' + icon('close') + '</button></div>').join('') :
      '<p class="muted">Click the ☆ in the address bar to bookmark a page.</p>';
  }

  function renderTabSearch(state, query) {
    const q = String(query || '').trim().toLowerCase();
    const open = state.tabs.filter((t) => {
      const e = BrowserEngine.getCurrentEntry(t);
      return !q || (t.title + ' ' + (e ? e.url : '')).toLowerCase().includes(q);
    });
    $('tab-search-results').innerHTML = open.length ? open.map((t) => {
      const e = BrowserEngine.getCurrentEntry(t);
      return '<button type="button" data-switch-tab="' + esc(t.id) + '">' + favicon(e && e.url) + '<span class="menu-item-text"><b>' + esc(t.title) + '</b><small>' + esc(TabManager.tabLabel(t) + ' · ' + (e ? e.url : 'New Tab')) + '</small></span></button>';
    }).join('') : '<div class="muted">No matching tabs.</div>';
    const closed = state.closedTabs.filter((c) => !q || c.tab.title.toLowerCase().includes(q) || c.tab.history.some((h) => h.url.includes(q)));
    $('tab-search-closed').innerHTML = closed.length ? closed.map((c) => {
      const e = BrowserEngine.getCurrentEntry(c.tab);
      return '<button type="button" data-reopen="' + esc(c.closedId) + '">' + favicon(e && e.url) + '<span class="menu-item-text"><b>' + esc(c.tab.title) + '</b><small>' + c.tab.history.length + ' pages · closed ' + esc(fmtTime(c.closedAt)) + '</small></span></button>';
    }).join('') : '<div class="muted">Nothing recently closed.</div>';
  }

  // ---------- health ----------
  function renderChecker(state, report, saveInfo) {
    if (!report) return;
    const ic = report.status === 'healthy' ? 'shield' : 'alert';
    const summary = els['health-summary'];
    summary.className = 'health-summary ' + report.status;
    summary.innerHTML = '<span class="health-icon">' + icon(ic) + '</span><div><div class="health-title">' + esc(report.status === 'healthy' ? report.headline : report.label) + '</div>' +
      '<div class="health-sub">' + report.passed + ' passed · ' + report.failed + ' failed' + (report.skipped ? ' · ' + report.skipped + ' skipped' : '') +
      ' · run #' + state.stats.checksRun + ' at ' + esc(fmtTime(report.timestamp)) + '</div></div>';
    els['health-list'].innerHTML = report.results.map((r) =>
      '<div class="check ' + r.status + '"><span class="ci">' + icon(r.status === 'failed' ? 'close' : r.status === 'skipped' ? 'info' : 'check') + '</span><div>' + esc(r.label) +
      (r.critical ? '<span class="crit">critical</span>' : '') +
      (r.issues.length ? '<ul class="check-issues">' + r.issues.map((i) => '<li>' + esc(i) + '</li>').join('') + '</ul>' : '') + '</div></div>').join('');
    els['repair-btn'].hidden = report.failed === 0;

    const pill = els['system-status'];
    const prev = pill.dataset.status;
    pill.className = 'status-pill ' + report.status;
    pill.dataset.status = report.status;
    if (prev && prev !== report.status) { void pill.offsetWidth; pill.classList.add('flash'); }
    els['system-status-text'].textContent = report.label;
    els['system-status-count'].textContent = report.passed + '/' + (report.total - report.skipped);
    pill.title = report.status === 'healthy' ? 'All ' + report.passed + ' checks passed. Click for details.' : report.issues.join('\n');

    const cls = report.status === 'healthy' ? 'sb-ok' : report.status === 'issues' ? 'sb-warn' : 'sb-bad';
    els['sb-health'].innerHTML = '<span class="' + cls + '">' + esc(report.label) + '</span>';
    els['sb-validation'].textContent = (report.status === 'healthy' ? 'All Checks Passed' : report.headline) + ' · ' + fmtTime(report.timestamp);
    if (saveInfo) els['sb-saved'].textContent = saveInfo;
  }

  function renderStatusBar(state) {
    const tab = TabManager.getActiveTab(state);
    const e = BrowserEngine.getCurrentEntry(tab);
    els['sb-tab'].textContent = tab ? TabManager.tabLabel(tab) + ' — ' + tab.title : 'none';
    els['sb-url'].textContent = e ? e.url : 'New Tab';
  }

  function renderSidebar(state) {
    const open = state.settings.sidebarOpen;
    els['app'].classList.toggle('sidebar-collapsed', !open);
    els['sidebar-toggle'].classList.toggle('on', open);
    const panel = state.settings.sidebarPanel;
    document.querySelectorAll('.sidebar-tabs [role="tab"]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.panel === panel)));
    document.querySelectorAll('.sidebar .panel').forEach((p) => { p.hidden = p.dataset.panel !== panel; });
  }

  function renderTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    $('theme-toggle').innerHTML = icon(theme === 'dark' ? 'sun' : 'moon');
    $('theme-toggle').title = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
  }

  /** Paint everything from state. `view` carries UI-only info (filters, flags). */
  function renderAll(state, view) {
    const v = view || {};
    renderTabs(state);
    updateNavigationButtons(state, v);
    renderBookmarksBar(state);
    renderStack(state, v);
    updateCurrentPage(state, v);
    renderStatusBar(state);
    renderSidebar(state);
    renderHistory(state, v.historyFilter);
    renderActivityLogs(state, v.logFilter);
    renderStats(state);
    renderTabsPanel(state, v.tabsQuery);
    renderClosedTabs(state, v.closedQuery);
    renderSuggestions(state);
  }

  /** What the UI is actually showing, read back from the DOM for the consistency checker. */
  function snapshot() {
    const activeEl = els['tab-strip'].querySelector('.tab.active');
    return {
      backDisabled: els['back-btn'].disabled,
      forwardDisabled: els['forward-btn'].disabled,
      displayedUrl: els['page-info'].dataset.url || '',
      activeTabId: activeEl ? activeEl.dataset.tabId : null,
      tabIds: Array.from(els['tab-strip'].querySelectorAll('.tab')).map((t) => t.dataset.tabId)
    };
  }

  // ---------- toasts, menus, dialogs ----------
  function toast(message, type, action) {
    const t = document.createElement('div');
    t.className = 'toast ' + (type || '');
    t.setAttribute('role', type === 'error' ? 'alert' : 'status');
    t.innerHTML = '<span>' + esc(message) + '</span>';
    if (action) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = action.label;
      b.addEventListener('click', () => { action.onClick(); dismiss(); });
      t.appendChild(b);
    }
    els['toast-host'].appendChild(t);
    while (els['toast-host'].children.length > 3) els['toast-host'].firstChild.remove();
    let gone = false;
    function dismiss() { if (gone) return; gone = true; t.classList.add('out'); setTimeout(() => t.remove(), 220); }
    setTimeout(dismiss, action ? 6000 : 3600);
  }

  function showContextMenu(x, y, items) {
    const m = els['context-menu'];
    m.innerHTML = '';
    items.forEach((it) => {
      if (it === 'sep') { const s = document.createElement('div'); s.className = 'menu-sep'; m.appendChild(s); return; }
      if (it.label && it.header) { const l = document.createElement('div'); l.className = 'menu-label'; l.textContent = it.label; m.appendChild(l); return; }
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'menuitem');
      b.innerHTML = (it.icon ? icon(it.icon) : '') + '<span class="menu-item-text"><b>' + esc(it.label) + '</b>' + (it.sub ? '<small>' + esc(it.sub) + '</small>' : '') + '</span>';
      if (it.danger) b.classList.add('danger');
      b.disabled = !!it.disabled;
      b.addEventListener('click', () => { hideContextMenu(); it.onClick(); });
      m.appendChild(b);
    });
    m.hidden = false;
    const r = m.getBoundingClientRect();
    m.style.left = Math.max(8, Math.min(x, window.innerWidth - r.width - 8)) + 'px';
    m.style.top = Math.max(8, Math.min(y, window.innerHeight - r.height - 8)) + 'px';
    const first = m.querySelector('button:not(:disabled)');
    if (first) first.focus();
  }
  function hideContextMenu() { els['context-menu'].hidden = true; }

  function confirmDialog(title, text, okLabel) {
    const d = $('confirm-dialog');
    $('confirm-title').textContent = title;
    $('confirm-text').textContent = text;
    $('confirm-ok').textContent = okLabel || 'Confirm';
    return new Promise((resolve) => {
      if (typeof d.showModal !== 'function') { resolve(window.confirm(title + '\n\n' + text)); return; }
      d.returnValue = '';
      d.addEventListener('close', () => resolve(d.returnValue === 'ok'), { once: true });
      d.showModal();
    });
  }

  function flashAddressError() {
    const f = els['address-form'];
    f.classList.remove('error');
    void f.offsetWidth;
    f.classList.add('error');
    setTimeout(() => f.classList.remove('error'), 1500);
  }

  const UIManager = {
    icon, esc, init, renderAll, renderTabs, renderHistory, renderActivityLogs, renderStats, renderStack, renderTabsPanel, renderTabSearch, renderClosedTabs,
    updateNavigationButtons, updateCurrentPage, renderChecker, updateSystemStatus: renderChecker, renderStatusBar, renderSidebar, renderTheme,
    snapshot, toast, showContextMenu, hideContextMenu, confirmDialog, flashAddressError
  };

  root.UIManager = UIManager;
})(window);
