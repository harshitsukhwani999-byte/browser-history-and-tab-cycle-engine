# Browser History & Tab Cycle Engine

A browser simulation built with plain **HTML, CSS and vanilla JavaScript**. It reproduces how a real browser like Chrome manages back/forward history, multiple tabs with independent histories, recently closed tabs, cookies and a fully private Incognito mode. Every simulated website (YouTube, Spotify, Netflix, Amazon, GitHub and more) has working pages, players, carts and search. After every action, an automatic consistency checker validates the whole engine.

No frameworks, no build step, no backend. State is kept in **LocalStorage**.

---

## Problem statement

Browsers keep a separate navigation stack for every tab. That sounds simple, but it hides several easy-to-break rules:

- **Back** and **Forward** only move a pointer. They never delete entries.
- Visiting a new page after going back must **discard the forward history** first (Google → YouTube → Instagram, Back, visit Facebook ⇒ Google → YouTube → Facebook).
- Each tab's history must stay **independent**, even after duplicating, closing or reopening tabs.
- The UI (buttons, URL, highlighted tab) must always agree with the underlying data.

This project implements those rules as a small engine built on proper data structures, then proves they hold by validating the state after every single action.

## Technologies

| Layer | Used |
|---|---|
| Structure | HTML5 |
| Styling | CSS3 (custom properties, grid/flexbox, media queries, light/dark themes) |
| Logic | Vanilla JavaScript (ES2015+, no libraries) |
| Persistence | `localStorage` |
| Tests | Node.js (no dependencies) |

## How to run

**Option 1:** open `index.html` directly in any modern browser (double-click it).

**Option 2:** serve the folder locally, which some browsers prefer:

```bash
python3 -m http.server 8765
```

Then open <http://localhost:8765>.

**Run the engine tests** (Node 14+):

```bash
node tests/engine.test.js
```

## Features

### Core engine
- Address bar that accepts URLs (`https://github.com/trending`), bare domains (`wikipedia.org`), site names (`youtube`, `yt`, `insta`) and free-text searches (`how do browsers work` becomes a simulated Google search).
- Input validation: empty input, malformed hosts (`foo..com`), embedded credentials, URLs over 2048 characters and unsafe schemes (`javascript:`, `data:`, `file:` …) are rejected with a clear message and logged as **Failed**.
- Simulated web pages: no iframes and no network. See **Working websites** below. Unknown domains get a generated site with its own docs, blog and contact pages.
- Back / Forward buttons that disable themselves at the ends of the stack.
- **Forward history replacement**, with a toast and a strike-through animation showing which entries were removed.
- Visiting the URL you're already on reloads the page instead of adding a duplicate entry, the way real browsers behave.

### Working websites
Every link, card and search box inside a page is a real navigation: it adds an entry to the tab's history, so Back and Forward walk through the site just like a real browser. Content is original sample data (no real logos or copyrighted media).

| Site | What works |
|---|---|
| Google | Search **anything**: results from every simulated site, a video row, a knowledge panel, related searches, plus Images, Videos, News and Shopping tabs. Also Maps and News pages |
| YouTube | Home with category chips, Trending, Subscriptions, Shorts, search results, channel pages and a watch page with a **working player** (play, pause, seek), like, subscribe, comments and "Up next" |
| Spotify | Home, playlists and artist pages with a **now-playing bar** (play/pause, next/previous, seek, auto-advance), liked songs, Browse genres and song search |
| Netflix | Browse rows, TV Shows, Movies, title pages with episodes, a **player**, **My List** (add/remove) and search |
| Amazon / Flipkart | Categories, product search, product pages, **Add to Cart**, cart with remove and a simulated checkout |
| GitHub | Explore, Trending, Pull requests, user pages, repository pages with a file list, **code viewer**, issues and repository search |
| Wikipedia | Featured articles, any article, Random article and search |
| Stack Overflow | Questions, tags, users, question pages with answers and **voting**, search |
| Reddit | Subreddits, posts and comments |
| WhatsApp | Chats, status and calls; open a chat and **send messages** (you get a reply) |
| Instagram / Facebook / X / LinkedIn | Feeds with likes, profiles, explore grids, groups, marketplace, jobs and notifications |

Every page also has an **Open real site** button that opens the real address in a new browser tab.

### Cookies
- Each website sets its own **first-party cookies** when you visit it (for example a session id, preferences and analytics ids), and embedded ad networks can set **third-party cookies**.
- The 🍪 badge in the address bar shows how many cookies the current site has stored. Click it to jump to the **Cookies** panel.
- The Cookies panel shows totals (cookies, sites, total size, third-party, session) and a per-site list with a usage bar. Expand a site to see each cookie's name, value, size and expiry. Delete one cookie, clear one site or clear everything.
- **Block third-party cookies** removes existing tracker cookies and stops new ones.
- Cookies are saved with the session, survive a refresh, and are checked by the consistency checker.

### Incognito mode (completely private)
- Open it with the **Incognito** button in the header, *Settings → New Incognito window*, or **Alt+Shift+N**. The whole app switches to a dark purple Incognito theme with a banner.
- Incognito is a **separate in-memory window**. Its tabs are named *Private tab N*, and it has its own back/forward stacks and its own cookie jar.
- Nothing from it is ever kept: no browsing history, no recently closed tabs, no bookmarks, no exports, and **nothing is written to LocalStorage**. Third-party cookies are blocked.
- You can switch back to the normal window and return; Incognito stays open in the background. **Close Incognito** (or closing its last tab) deletes all of its tabs, cookies, carts and chats.
- A dedicated, critical **privacy check** proves it: it fails if Incognito ever records history or closed tabs, if a private tab appears in the normal window, or if any private data shows up in the raw LocalStorage text.

### Tabs
- New, switch, close, **duplicate**, **reopen recently closed** (last 10, with full history and position).
- Closing the active tab activates its right-hand neighbour, or the left one if there is none. Closing the last tab opens a fresh New Tab, so the app is never left empty.
- **Undo** button on the "tab closed" toast.
- **Pinned tabs** (compact, always kept on the left).
- **Drag-and-drop reordering**, which keeps pinned and unpinned tabs in their own groups.
- **Tab cycling** with the keyboard (Alt+Shift+←/→) and jump to tab 1–9 (Alt+1…9).
- Right-click a tab for a context menu: duplicate, pin, close, close others, reopen.
- Tab search dropdown (the ⌄ at the right of the tab bar) for open and recently closed tabs.

### Dashboard (collapsible sidebar)
- **History**: every visit with title, URL, time and tab. Grouped by day, newest first, with *Current* / *Open in Tab N* indicators. Search, filter by date (today, yesterday, 7 days, 30 days, or a specific date), remove single entries, clear all, and click to revisit.
- **Activity**: every action with its type, target, timestamp and Success/Failed result. Search, filter by result, clear.
- **Stats**: pages visited, tabs created, open tabs, back/forward operations, actions, consistency checks run, refreshes, history records, recently closed, cookies stored and sites with cookies. Includes a per-tab overview table.
- **Health**: live results of the 14 consistency checks, with a manual "Run now" and a "Repair state" button.
- **Tabs**: searchable open tabs and bookmarks.
- **Closed**: the recently closed tabs viewer (see below).
- **Cookies**: cookies per site, with delete, clear and third-party blocking.

### Recently closed tabs viewer
- A **Closed** button in the tab bar shows how many tabs are waiting to be reopened. Click it, or press **Alt+Shift+C**, to open the list. The same list is in the sidebar's **Closed** panel.
- Each closed tab is shown as a card with its title, tab number, page count, which page it was on and when it was closed. Its **whole history trail** is shown too (e.g. Google → YouTube → Instagram), with the page it was on highlighted and forward pages dashed.
- **Reopen** any tab from the list, not just the last one. It comes back where it was in the tab bar, with its full back/forward history and on the same page.
- **Reopen all** restores every closed tab in its original position. **Remove** (×) forgets a single tab without reopening it, and **Clear** empties the list.
- Search closed tabs by title or by any URL in their history.
- The last 10 closed tabs are kept, and the list survives a page refresh. Every reopen, removal and clear is written to the Activity log and validated by the consistency checker.

### Extras
- **History stack strip** under the toolbar. It visualises the active tab's stack, highlights the current pointer and dashes the forward entries. Click any node to jump there, and right-click Back/Forward for a Chrome-style history menu.
- **Bookmarks** (☆ in the address bar), a bookmarks bar, and bookmarks on the New Tab page.
- **New Tab page** with a greeting, URL box, shortcuts (Google, YouTube, GitHub, Wikipedia, Amazon and your bookmarks), recently visited pages, recently closed tabs, and tab counters.
- **Checker demo** (*Settings → Checker demo*): deliberately corrupt the engine (out-of-bounds index, dangling active tab, shared history, UI desync) and watch the checker catch it.
- **Light / dark theme**, saved in LocalStorage and applied before first paint so there is no flash.
- **Export / import** of the whole session as JSON, with strict validation before anything is loaded.
- Status bar showing the active tab, URL, health, last validation result and save status.
- Responsive layout. On narrow screens the dashboard becomes an overlay drawer.

## Keyboard shortcuts

Browsers reserve some Ctrl/Cmd shortcuts for themselves (Chrome never hands Ctrl/Cmd+T, W or Shift+T to a page), so every shortcut also has an **Alt / Option** version that always works. Alt shortcuts are ignored while you are typing in a field, because Option+key types characters on macOS.

| Action | Shortcut |
|---|---|
| Back / Forward | Alt + ← / → |
| New tab | Ctrl/Cmd + T · Alt + T |
| Close tab | Ctrl/Cmd + W · Alt + W |
| Reopen closed tab | Ctrl/Cmd + Shift + T · Alt + Shift + T |
| Show recently closed tabs | Alt + Shift + C |
| New Incognito window / switch to it | Ctrl/Cmd + Shift + N · Alt + Shift + N |
| Focus address bar | Ctrl/Cmd + L · Alt + L · F6 |
| Open history | Ctrl/Cmd + H · Alt + H |
| Duplicate tab | Alt + D |
| Cycle tabs | Alt + Shift + → / ← |
| Jump to tab 1–8 / last | Alt + 1…8 / 9 |
| Refresh | Alt + R · F5 |
| Visit entered URL | Enter |
| Show shortcut list | ? |

## Architecture

```
server/
├── index.html                 Layout: header, tab bar, toolbar, viewport, sidebar, status bar
├── css/style.css              Design tokens, light/dark themes, responsive rules
├── js/
│   ├── siteRegistry.js        URL normalisation/validation + simulated site profiles
│   ├── siteContent.js         Sample content (videos, playlists, shows, products, repos…), search index, page titles
│   ├── historyManager.js      Tab stacks (push with forward truncation) + global history log
│   ├── actionLogger.js        Activity log
│   ├── tabManager.js          Create / switch / close / duplicate / reopen (one or all) / move / pin / cycle
│   ├── cookieManager.js       Cookie jar: set on visit, third-party blocking, totals, delete/clear
│   ├── browserEngine.js       visitPage / goBack / goForward / goToIndex / refreshPage
│   ├── consistencyChecker.js  14 validation checks + repairState
│   ├── storageManager.js      LocalStorage save/load, sanitising, export/import, theme
│   ├── uiManager.js           Rendering only (reads state, never mutates it)
│   ├── siteRenderer.js        The simulated websites: pages, players, carts, chats
│   └── app.js                 Controller: events, shortcuts, the act → render → validate → save loop
└── tests/engine.test.js       Node test suite (required scenarios + edge cases)
```

The engine modules (everything except `uiManager.js`, `siteRenderer.js` and `app.js`) don't touch the DOM. They work both in the browser (as globals) and in Node (via `require`), which is how the test suite runs them.

### State shape

```js
{
  tabs: [{
    id: "tab-1",
    title: "Instagram",
    history: [
      { id: "e1", url: "https://google.com",    title: "Google",    visitedAt: 1764… },
      { id: "e2", url: "https://youtube.com",   title: "YouTube",   visitedAt: 1764… },
      { id: "e3", url: "https://instagram.com", title: "Instagram", visitedAt: 1764… }
    ],
    currentIndex: 2,          // -1 means "New Tab page" (empty history)
    createdAt: 1764…,
    pinned: false
  }],
  activeTabId: "tab-1",
  closedTabs:    [{ closedId, tab, index, closedAt }],   // max 10
  globalHistory: [{ id, entryId, url, title, tabId, visitedAt }],  // newest first
  logs:          [{ id, type, target, result, message, time }],    // newest first
  bookmarks:     [{ url, title, addedAt }],
  stats:    { pagesVisited, tabsCreated, backOps, forwardOps, actions, checksRun, refreshes },
  settings: { sidebarOpen, sidebarPanel },
  counters: { tab, entry, record, log, closed },   // monotonic id generators
  lastNavigation: { … }                            // "receipt" of the last navigation, used by the checker
}
```

### The action loop

Every state-changing action in `app.js` goes through `act()`:

1. Call the engine (for example `BrowserEngine.visitPage`).
2. Log the action with its result (`ActionLogger.logAction`).
3. Re-render the UI from state (`UIManager.renderAll`).
4. Run `ConsistencyChecker.runAllChecks(state, UIManager.snapshot())`. The snapshot is read back from the DOM, so the checks compare what is actually on screen with the data.
5. Save to LocalStorage, but **only if every check passed**. A corrupted state is never written over the last good save.

## How the history engine works

Each tab is a stack with a pointer:

```
history:      [Google, YouTube, Instagram]
currentIndex:              ^ 1
```

- **Back:** `currentIndex--` (only if `> 0`).
- **Forward:** `currentIndex++` (only if `< length - 1`).
- **Visit:** `history.splice(currentIndex + 1)` removes the forward entries, then `push(newEntry)` and set `currentIndex = length - 1`.

```js
function addHistoryEntry(state, tab, entry) {
  const removed = tab.history.splice(tab.currentIndex + 1); // forward history replacement
  tab.history.push(entry);
  tab.currentIndex = tab.history.length - 1;
  …
}
```

Each tab history is capped at 50 entries (the oldest are trimmed), and the global history log at 1000 records. Duplicated tabs receive **fresh entry objects with new ids**, so they share nothing with the original.

Clearing browsing history only clears the History dashboard, not the tabs' back/forward stacks. This matches real browsers and keeps every open tab fully navigable.

## How consistency validation works

`ConsistencyChecker.runAllChecks()` runs after every action and returns a report with a status (**System Healthy / All Checks Passed**, **Issues Detected**, or **Validation Failed** when a critical check fails), passed/failed counts, and a message for every problem found.

| # | Check | What it really verifies |
|---|---|---|
| 1 | Valid browsing history *(critical)* | Every tab has a history array of entries with an id, title and http(s) URL, with no duplicate entries |
| 2 | Valid current index *(critical)* | `currentIndex` is an integer |
| 3 | Index inside bounds *(critical)* | `-1` for an empty tab, otherwise `0 … length-1` |
| 4 | No invalid tab references *(critical)* | Unique tab ids, pinned tabs first, closed tabs not still listed as open |
| 5 | Active tab exists *(critical)* | `activeTabId` points at an open tab and at least one tab is open |
| 6 | Independent histories *(critical)* | No two tabs share a history array, an entry object or an entry id |
| 7 | Forward history removed | Uses the navigation *receipt* recorded before the last visit: the tab must now equal exactly the kept entries plus the new page, and none of the discarded forward ids may remain. Back/forward/jump must not have changed any entries |
| 8 | Back/Forward buttons | The real `disabled` state of the DOM buttons matches `canGoBack/canGoForward` |
| 9 | Displayed URL | The URL the page view shows matches the active tab's current entry |
| 10 | Tab bar | The tab strip shows exactly the open tabs, in order, with the active one highlighted |
| 11 | Tab titles | Each tab's title matches its current page |
| 12 | Statistics | All counters are non-negative integers, and no more tabs are open than were ever created |
| 13 | Cookies | Every cookie is well formed, ids are unique, limits are respected, and no third-party cookie exists while blocking is on |
| 14 | Incognito privacy *(critical)* | Incognito has no history or closed tabs and only private tabs; the normal window contains no private tab, entry or history; LocalStorage contains no Incognito data at all |

When a check fails, the header pill turns amber or red, the Health panel lists the exact problems, a **Consistency Check / Failed** entry is written to the Activity log, and saving is paused until the state is repaired. Try it from *Settings → Checker demo*.

Data loaded from LocalStorage or an imported file is never trusted. `StorageManager.sanitizeState` rebuilds it field by field. On reload, damaged data is repaired where possible, or a fresh session starts and a backup of the bad data is kept. Imports are **strict**: any structural problem or failed consistency check rejects the file and leaves the current session untouched.

## Test scenarios

`node tests/engine.test.js` runs every scenario below. After each step it also runs the full consistency checker with a simulated UI snapshot, and any failed check fails the test.

| Test | Scenario | Expected |
|---|---|---|
| 1 | Google → YouTube → Instagram → Back → Forward | Correct page at every step, buttons enabled/disabled correctly, no entries lost |
| 2 | Google → YouTube → Instagram → Back → Facebook | History is Google → YouTube → Facebook and Instagram is reported as removed |
| 3 | Tab 1: Google → YouTube, Tab 2: Facebook → WhatsApp, switch back and forth | Histories and positions stay independent |
| 4 | Open three tabs, close the second (active) one | Neighbour becomes active and remaining tabs keep working |
| 5 | Duplicate a tab mid-history, visit a page in the copy | Copy truncates its own forward history and the original is byte-for-byte unchanged |
| 6 | Several tabs and pages, save, reload | Tabs, histories, positions, active tab and logs restored, and new ids don't collide |
| 7 | Navigate and corrupt the state in four different ways | Checks run once per action, report *All Checks Passed* when healthy, and catch each corruption |

Cookies, Incognito and the websites are covered too: cookies set, counted, deleted and cleared; third-party blocking; cookies surviving a reload; Incognito keeping no history, closed tabs or saved data; the privacy check catching leaks; search for any query; and real page titles and history entries for pages inside sites.

Edge cases also covered: back/forward with nowhere to go, empty/invalid/unsafe URLs, URL normalisation, re-visiting the current page, closing the last tab, reopening closed tabs (any one, all at once, removing and clearing the list), clearing history with tabs open, history search and date filters, pinning and reordering, corrupted LocalStorage, export → import round trips with invalid files rejected, the per-tab history limit, and activity-log filtering.

```
Required scenarios
  ✓ Test 1: Basic navigation (Google → YouTube → Instagram → Back → Forward)
  ✓ Test 2: Forward history replacement (… → Back → Facebook ⇒ Google → YouTube → Facebook)
  ✓ Test 3: Independent tabs
  ✓ Test 4: Tab closing (open three, close the second)
  ✓ Test 5: Duplicate tab, then navigate the copy
  ✓ Test 6: Persistence (save → reload restores tabs and histories)
  ✓ Test 7: Consistency checker runs and detects real problems
  … edge cases, closed tabs, cookies, Incognito and websites …
28 passed, 0 failed
```
