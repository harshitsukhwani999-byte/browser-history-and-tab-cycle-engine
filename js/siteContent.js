/**
 * SiteContent
 * -----------
 * The data behind the simulated websites (videos, playlists, shows, products,
 * repositories, articles, questions…) plus a tiny search engine over it.
 *
 * All names here are fictional sample content made for this simulation.
 * Pure data + functions (no DOM), so it also runs in Node for the tests.
 */
(function (root) {
  'use strict';

  const slug = (s) => String(s).toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  // ---------------- YouTube ----------------
  const VIDEOS = [
    ['how-browsers-work', 'How Browsers Really Work (Back Button Explained)', 'DevSimplified', '12:41', '1.2M', 'Tech'],
    ['stacks-vs-queues', 'Stacks vs Queues in 5 Minutes', 'CodeCraft', '5:03', '860K', 'Tech'],
    ['lofi-coding', 'Lo-fi Beats to Code To (3 Hour Mix)', 'Midnight Tapes', '3:02:11', '4.1M', 'Music'],
    ['tab-manager-js', 'Build a Tab Manager in Vanilla JavaScript', 'CodeCraft', '28:19', '212K', 'Tech'],
    ['history-api', 'The History API, Finally Explained', 'WebWeekly', '16:55', '340K', 'Tech'],
    ['keyboard-shortcuts', '10 Browser Shortcuts You Should Know', 'QuickTips', '8:12', '2.3M', 'Tips'],
    ['dev-day', 'A Day in the Life of a Web Developer', 'Aarav Codes', '14:07', '598K', 'Vlog'],
    ['css-grid', 'CSS Grid Crash Course', 'WebWeekly', '22:40', '1.1M', 'Tech'],
    ['hackathon-vlog', '24-Hour Hackathon Vlog', 'Priya Builds', '19:33', '730K', 'Vlog'],
    ['cookies-explained', 'What Are Browser Cookies? Privacy Explained', 'SecureBytes', '11:20', '905K', 'Tech'],
    ['incognito-myths', 'Incognito Mode Myths Busted', 'SecureBytes', '9:45', '1.6M', 'Tech'],
    ['street-food', 'Street Food Tour: Old Delhi', 'Wander Plates', '17:52', '3.4M', 'Travel'],
    ['cricket-highlights', 'Last-Over Thriller: Match Highlights', 'Sports Daily', '10:02', '5.8M', 'Sports'],
    ['guitar-basics', 'Guitar Basics in 15 Minutes', 'StrumSchool', '15:00', '2.0M', 'Music'],
    ['space-docu', 'Journey to the Edge of the Solar System', 'Cosmos Lab', '41:18', '6.7M', 'Science'],
    ['chai-recipe', 'Perfect Masala Chai at Home', 'Kitchen Kahani', '6:30', '1.9M', 'Food']
  ].map(([id, title, channel, duration, views, category]) => ({ id, title, channel, channelId: slug(channel), duration, views, category }));

  // ---------------- Spotify ----------------
  const PLAYLISTS = [
    ['focus-flow', 'Focus Flow', 'Instrumental beats to keep you in the zone.', '#3b5bdb',
      [['Night Compiler', 'Low Orbit', '3:12'], ['Pointer Drift', 'Low Orbit', '2:58'], ['Stack Overflowing', 'Byte Lounge', '3:40'], ['Rain on the Terminal', 'Mellow Circuit', '4:05'], ['Midnight Merge', 'Byte Lounge', '3:27'], ['Soft Reboot', 'Mellow Circuit', '2:49']]],
    ['chill-vibes', 'Chill Vibes', 'Easy listening for slow evenings.', '#0ca678',
      [['Golden Hour Walk', 'Paper Lanterns', '3:33'], ['Balcony Breeze', 'Saffron Skies', '3:02'], ['Slow Sunday', 'Paper Lanterns', '4:11'], ['Tea Gets Cold', 'Kite Season', '2:55'], ['Window Seat', 'Saffron Skies', '3:48']]],
    ['workout-energy', 'Workout Energy', 'High-tempo tracks to push your limits.', '#e8590c',
      [['Run It Back', 'Volt Avenue', '2:51'], ['Heartbeat Sprint', 'The Reps', '3:05'], ['No Days Off', 'Volt Avenue', '2:44'], ['Final Set', 'Iron Echo', '3:19'], ['Overclocked', 'The Reps', '2:58']]],
    ['desi-beats', 'Desi Beats', 'Upbeat Indian pop and fusion hits.', '#c2255c',
      [['Dil Ki Dhadkan', 'Monsoon Collective', '3:44'], ['Chalo Mumbai', 'Rangeela Riders', '3:21'], ['Nimbu Paani', 'Kesari Sound', '2:59'], ['Raat Ka Safar', 'Monsoon Collective', '4:02'], ['Holi Hai', 'Rangeela Riders', '3:10']]],
    ['indie-discoveries', 'Indie Discoveries', 'Fresh finds from independent artists.', '#7048e8',
      [['Postcards from Nowhere', 'Small Hours', '3:37'], ['Static Hearts', 'Neon Orchard', '3:14'], ['Late Train Home', 'Small Hours', '4:20'], ['Polaroid Summer', 'Neon Orchard', '3:01']]],
    ['top-50', 'Top 50 (Simulated)', 'The most played tracks in this simulation.', '#1c7c54',
      [['Back Button Blues', 'The Forward Stack', '3:15'], ['Cookie Monster Money', 'Third Party', '2:47'], ['Incognito', 'Private Session', '3:30'], ['New Tab Energy', 'The Forward Stack', '2:59'], ['Ctrl Z My Heart', 'Undo Club', '3:23'], ['Refresh', 'Undo Club', '3:08']]]
  ].map(([id, name, desc, color, tracks]) => ({ id, name, desc, color, tracks: tracks.map(([title, artist, duration], i) => ({ id: id + '-' + (i + 1), title, artist, artistId: slug(artist), duration })) }));

  // ---------------- Netflix ----------------
  const SHOWS = [
    ['the-last-tab', 'The Last Tab', 'tv', 'Thriller', 2025, '2 Seasons', '16+', 'A programmer discovers that every closed browser tab opens a door to a different version of her life.'],
    ['stack-street', 'Stack Street', 'tv', 'Drama', 2024, '3 Seasons', '13+', 'Five friends run a tiny startup above a chai shop and try not to push to production on Fridays.'],
    ['cookie-crumbs', 'Cookie Crumbs', 'tv', 'Comedy', 2026, '1 Season', '13+', 'A bakery owner accidentally becomes the internet\'s most famous privacy expert.'],
    ['midnight-protocol', 'Midnight Protocol', 'tv', 'Sci-Fi', 2025, '2 Seasons', '16+', 'When the world\'s networks go dark at midnight, one engineer has eight hours to reboot civilisation.'],
    ['mumbai-monsoon', 'Mumbai Monsoon', 'movie', 'Romance', 2023, '2h 14m', 'U/A', 'Two strangers keep missing each other across one rainy season in Mumbai.'],
    ['deep-blue-code', 'Deep Blue Code', 'movie', 'Documentary', 2024, '1h 38m', 'U', 'Inside the undersea cables that carry the internet across the oceans.'],
    ['the-incognito-files', 'The Incognito Files', 'tv', 'Mystery', 2026, '1 Season', '16+', 'A detective investigates crimes that leave no history behind.'],
    ['forward-history', 'Forward History', 'movie', 'Sci-Fi', 2025, '1h 56m', '13+', 'A historian who can only travel forward in time must find a way back.'],
    ['chai-and-chaos', 'Chai & Chaos', 'tv', 'Comedy', 2023, '4 Seasons', '13+', 'A joint family, one kitchen, and absolutely no privacy.'],
    ['cricket-kings', 'Cricket Kings', 'movie', 'Sports', 2024, '1h 47m', 'U', 'The true-to-life story of a village team that made it to the national finals.']
  ].map(([id, title, type, genre, year, length, rating, desc]) => ({ id, title, type, genre, year, length, rating, desc }));

  // ---------------- Shopping ----------------
  const PRODUCTS = [
    ['wireless-earbuds', 'Wireless Earbuds Pro', 1999, 'Electronics', 'Active noise cancellation, 30-hour battery and fast charging.'],
    ['mechanical-keyboard', 'Mechanical Keyboard (Hot-Swap)', 3499, 'Electronics', 'Tactile switches, RGB backlight and a USB-C cable.'],
    ['usb-c-hub', 'USB-C Hub 7-in-1', 1299, 'Electronics', 'HDMI 4K, 3× USB 3.0, SD card reader and 100W pass-through charging.'],
    ['laptop-stand', 'Aluminium Laptop Stand', 899, 'Office', 'Adjustable height, foldable and fits 11–17" laptops.'],
    ['smart-watch', 'Smart Watch Active', 4999, 'Electronics', 'Heart-rate, SpO2, GPS and a 10-day battery.'],
    ['headphones', 'Over-Ear Headphones ANC', 7999, 'Electronics', 'Studio sound with 40-hour battery and adaptive noise cancelling.'],
    ['portable-ssd', 'Portable SSD 1TB', 6499, 'Electronics', 'Up to 1050 MB/s, shock-resistant and pocket-sized.'],
    ['webcam', 'Webcam 1080p with Mic', 2199, 'Electronics', 'Auto light correction and a privacy shutter.'],
    ['desk-lamp', 'LED Desk Lamp', 749, 'Home', 'Three colour modes, touch dimmer and USB charging port.'],
    ['running-shoes', 'Running Shoes Lite', 2499, 'Fashion', 'Breathable mesh with cushioned soles.'],
    ['backpack', 'Laptop Backpack 30L', 1599, 'Fashion', 'Water-resistant, with an anti-theft pocket and USB port.'],
    ['phone-x', 'Smartphone X (128 GB)', 18999, 'Mobiles', '6.5" AMOLED display, 50MP camera and a 5000 mAh battery.'],
    ['coffee-mug', 'Developer Coffee Mug', 349, 'Home', '"It works on my machine" — 350 ml ceramic.'],
    ['novel-tabs', 'Novel: The Hundred Open Tabs', 399, 'Books', 'A bestselling comedy about a man who never closes a browser tab.']
  ].map(([id, name, price, category, desc]) => ({ id, name, price, category, desc }));

  // ---------------- GitHub ----------------
  const REPOS = [
    ['harshit', 'browser-history-engine', 'Browser history & tab cycle engine in vanilla JS', 'JavaScript', 1284],
    ['codecraft', 'awesome-data-structures', 'A curated list of data-structure resources', 'Markdown', 8410],
    ['webweekly', 'tab-cycle', 'Keyboard-first tab switching library', 'TypeScript', 932],
    ['priya', 'stack-visualizer', 'Animate push and pop operations', 'JavaScript', 2051],
    ['securebytes', 'cookie-inspector', 'See every cookie a page sets', 'JavaScript', 3120],
    ['aarav', 'css-minimal', 'A classless CSS starter', 'CSS', 640],
    ['cosmoslab', 'orbit-sim', 'N-body orbit simulator', 'Python', 4402],
    ['quicktips', 'dotfiles', 'My terminal and editor setup', 'Shell', 215]
  ].map(([owner, name, desc, lang, stars]) => ({ owner, name, desc, lang, stars, full: owner + '/' + name }));

  // ---------------- Wikipedia ----------------
  const ARTICLES = {
    'Web browser': 'A web browser is an application for accessing websites. It fetches pages, renders them, and keeps a separate navigation history for every tab so the Back and Forward buttons work.',
    'Stack (data structure)': 'A stack is a collection that follows last-in, first-out (LIFO) order. The two main operations are push, which adds an element, and pop, which removes the most recently added one.',
    'Linked list': 'A linked list is a linear collection whose elements point to the next element. Insertions and deletions are cheap, but random access requires walking the list.',
    'Hash table': 'A hash table maps keys to values using a hash function to compute an index into an array of buckets, giving average constant-time lookups.',
    'HTTP cookie': 'An HTTP cookie is a small piece of data a website stores in the browser. Cookies remember logins, preferences and shopping carts, and third-party cookies are often used for advertising.',
    'Private browsing': 'Private browsing, or incognito mode, is a browser feature that does not keep browsing history, cookies or form data after the private session ends.',
    'URL': 'A Uniform Resource Locator (URL) is the address of a resource on the web, made of a scheme, a host, a path and optional query and fragment parts.',
    'JavaScript': 'JavaScript is the programming language of the web. It runs in every modern browser and lets pages react to user actions.',
    'Hackathon': 'A hackathon is an event where people build software projects in a short, intense period, often 24 to 48 hours, and present them to judges.',
    'India': 'India is a country in South Asia. It is the most populous country in the world and is known for its diverse languages, cultures and cuisines.'
  };

  // ---------------- Stack Overflow ----------------
  const QUESTIONS = [
    [101, 'How does the browser Back button decide where to go?', ['javascript', 'browser', 'history'], 42, 5],
    [102, 'Why does my forward history disappear after visiting a new page?', ['browser', 'history'], 31, 3],
    [103, 'How do I store an array in localStorage?', ['javascript', 'localstorage'], 118, 9],
    [104, 'What is the difference between first-party and third-party cookies?', ['cookies', 'privacy'], 76, 4],
    [105, 'Does incognito mode hide my activity from websites?', ['privacy', 'browser'], 59, 6],
    [106, 'Array splice vs slice in JavaScript?', ['javascript', 'arrays'], 204, 11]
  ].map(([id, title, tags, votes, answers]) => ({ id, title, tags, votes, answers, slug: slug(title) }));

  // ---------------- Social ----------------
  const PEOPLE = ['Aarav', 'Priya', 'Rohan', 'Ananya', 'Kabir', 'Meera', 'Ishaan', 'Diya', 'Vihaan', 'Sara', 'Arjun', 'Neha'];
  const POSTS = [
    'Just shipped my first browser engine project! 🚀', 'Sunset from the terrace tonight 🌇', 'Anyone else debugging at 2am? ☕',
    'Hackathon prep: day 3. Coffee count: too many.', 'Finally understood linked lists today 🤯', 'Weekend trek photos are up!',
    'Hot take: tabs > windows.', 'New blog post on stack data structures is live.', 'Cleared my cookies and the internet forgot me 🍪',
    'Incognito mode is not an invisibility cloak, people.'
  ];
  const SUBREDDITS = {
    javascript: ['Why is splice so confusing?', 'I built a browser simulator for a hackathon', 'Vanilla JS is underrated', 'Best way to persist state without a backend?'],
    webdev: ['Show off your portfolio', 'How do browsers handle back/forward caching?', 'Cookie banners are getting out of hand', 'Dark mode in 10 lines of CSS'],
    popular: ['TIL a browser keeps a separate history for every tab', 'My grandma discovered incognito mode', 'Rate my desk setup', 'This chai recipe changed my life'],
    india: ['Monsoon is here 🌧️', 'Best street food in your city?', 'Cricket finals tonight!', 'Show your city skyline']
  };

  // ---------------- search ----------------
  let INDEX = null;
  function buildIndex() {
    const items = [];
    VIDEOS.forEach((v) => items.push({ url: 'https://youtube.com/watch?v=' + v.id, title: v.title + ' - YouTube', snippet: v.channel + ' · ' + v.views + ' views · ' + v.category, kind: 'video', ref: v }));
    PLAYLISTS.forEach((p) => {
      items.push({ url: 'https://spotify.com/playlist/' + p.id, title: p.name + ' | Spotify Playlist', snippet: p.desc + ' ' + p.tracks.map((t) => t.title).join(', '), kind: 'music' });
    });
    SHOWS.forEach((s) => items.push({ url: 'https://netflix.com/title/' + s.id, title: s.title + ' | Netflix', snippet: s.genre + ' · ' + s.year + ' · ' + s.desc, kind: 'show' }));
    PRODUCTS.forEach((p) => items.push({ url: 'https://amazon.com/dp/' + p.id, title: p.name + ' : Amazon.com', snippet: '₹' + p.price.toLocaleString('en-IN') + ' · ' + p.category + ' · ' + p.desc, kind: 'product' }));
    REPOS.forEach((r) => items.push({ url: 'https://github.com/' + r.full, title: r.full + ' · GitHub', snippet: r.desc + ' · ' + r.lang + ' · ★ ' + r.stars, kind: 'code' }));
    Object.keys(ARTICLES).forEach((t) => items.push({ url: 'https://wikipedia.org/wiki/' + encodeURIComponent(t.replace(/ /g, '_')), title: t + ' - Wikipedia', snippet: ARTICLES[t], kind: 'article' }));
    QUESTIONS.forEach((q) => items.push({ url: 'https://stackoverflow.com/questions/' + q.id + '/' + q.slug, title: q.title + ' - Stack Overflow', snippet: q.tags.join(', ') + ' · ' + q.votes + ' votes · ' + q.answers + ' answers', kind: 'question' }));
    return items;
  }

  /** Score every indexed item against the query words (title matches count most). */
  const STOP = new Set(['the', 'and', 'for', 'with', 'how', 'what', 'why', 'who', 'are', 'was', 'you', 'your', 'can', 'does', 'into', 'from', 'about', 'best', 'top', 'near', 'this', 'that', 'is', 'in', 'of', 'to', 'a', 'an', 'on', 'at', 'by', 'or', 'do', 'my', 'me', 'it', 'vs']);
  /** Meaningful words of a query (stop words and 1-letter words removed). */
  function keywords(query) {
    return String(query || '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !STOP.has(w));
  }
  /** Whole-word match (a word may also match the start of a longer word, e.g. "cookie" → "cookies"). */
  function hasWord(text, w) {
    const re = new RegExp('(^|[^a-z0-9])' + w.replace(/[^a-z0-9]/g, '') + '[a-z]{0,3}($|[^a-z0-9])');
    return re.test(text) || re.test(text.replace(/-/g, '')); // "lofi" also finds "lo-fi"
  }
  function matches(text, query) {
    const t = String(text).toLowerCase();
    return keywords(query).some((w) => hasWord(t, w));
  }

  function search(query, opts) {
    const words = keywords(query);
    if (!words.length) return [];
    if (!INDEX) INDEX = buildIndex();
    const kind = opts && opts.kind;
    return INDEX.filter((it) => !kind || it.kind === kind).map((it) => {
      const title = it.title.toLowerCase();
      const body = it.snippet.toLowerCase();
      let score = 0;
      words.forEach((w) => { if (hasWord(title, w)) score += 3; if (hasWord(body, w)) score += 1; });
      return { item: it, score };
    }).filter((r) => r.score > 0).sort((a, b) => b.score - a.score).map((r) => r.item);
  }

  const capital = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  function decode(s) { try { return decodeURIComponent(String(s).replace(/\+/g, ' ')); } catch (e) { return String(s); } }

  /** A nice page title for catalog URLs, or null to fall back to the generic title. */
  function resolveTitle(urlString) {
    let u;
    try { u = new URL(urlString); } catch (e) { return null; }
    const host = u.hostname.replace(/^www\./, '');
    const parts = u.pathname.split('/').filter(Boolean).map(decode);
    const q = u.searchParams;
    switch (host) {
      case 'youtube.com': {
        if (parts[0] === 'watch') { const v = VIDEOS.find((x) => x.id === q.get('v')); return v ? v.title + ' - YouTube' : capital(String(q.get('v') || 'video').replace(/^q-/, '').replace(/-\d+$/, '').replace(/[-_]+/g, ' ')) + ' - YouTube'; }
        if (parts[0] === 'results') return (q.get('search_query') || '') + ' - YouTube';
        if (parts[0] && parts[0][0] === '@') { const v = VIDEOS.find((x) => '@' + x.channelId === parts[0]); return (v ? v.channel : parts[0].slice(1)) + ' - YouTube'; }
        return null;
      }
      case 'spotify.com': {
        if (parts[0] === 'playlist') { const p = PLAYLISTS.find((x) => x.id === parts[1]); return p ? p.name + ' | Spotify' : null; }
        if (parts[0] === 'artist') { const t = PLAYLISTS.reduce((a, p) => a.concat(p.tracks), []).find((x) => x.artistId === parts[1]); return t ? t.artist + ' | Spotify' : null; }
        if (parts[0] === 'search') { const term = parts[1] || q.get('q'); return term ? 'Search: ' + term + ' | Spotify' : 'Search | Spotify'; }
        return null;
      }
      case 'netflix.com': {
        const s = SHOWS.find((x) => x.id === parts[1]);
        if (parts[0] === 'title' && s) return s.title + ' | Netflix';
        if (parts[0] === 'watch' && s) return 'Watching: ' + s.title + ' | Netflix';
        if (parts[0] === 'search') return 'Search: ' + (q.get('q') || '') + ' | Netflix';
        return null;
      }
      case 'amazon.com':
      case 'flipkart.com': {
        const store = host === 'amazon.com' ? 'Amazon.com' : 'Flipkart';
        if (parts[0] === 'dp' || parts[0] === 'p') { const p = PRODUCTS.find((x) => x.id === parts[1]); return p ? p.name + ' : ' + store : null; }
        if (parts[0] === 's' || parts[0] === 'search') return store + ' : ' + (q.get('k') || q.get('q') || '');
        if (parts[0] === 'cart') return 'Shopping Cart : ' + store;
        return null;
      }
      case 'github.com': {
        if (parts[0] === 'search') return 'Search · ' + (q.get('q') || '') + ' · GitHub';
        if (parts.length >= 5 && parts[2] === 'blob') return parts.slice(4).join('/') + ' at main · ' + parts[0] + '/' + parts[1];
        if (parts.length >= 2 && !['explore', 'trending', 'pulls'].includes(parts[0])) return parts[0] + '/' + parts[1] + ' · GitHub';
        return null;
      }
      case 'wikipedia.org':
      case 'en.wikipedia.org': {
        if (parts[0] === 'wiki' && parts[1]) {
          if (parts[1] === 'Special:Random') return 'Random article - Wikipedia';
          if (parts[1] === 'Special:Search') {
            const term = q.get('search') || '';
            const exact = Object.keys(ARTICLES).find((t) => t.toLowerCase() === term.toLowerCase());
            return exact ? exact + ' - Wikipedia' : term + ' - Search results - Wikipedia';
          }
          return parts[1].replace(/_/g, ' ') + ' - Wikipedia';
        }
        return null;
      }
      case 'stackoverflow.com': {
        if (parts[0] === 'questions' && /^\d+$/.test(parts[1] || '')) { const x = QUESTIONS.find((y) => String(y.id) === parts[1]); return x ? x.title + ' - Stack Overflow' : null; }
        if (parts[0] === 'questions' && parts[1] === 'tagged') return 'Newest \'' + (parts[2] || '') + '\' Questions - Stack Overflow';
        if (parts[0] === 'search') return 'Search: ' + (q.get('q') || '') + ' - Stack Overflow';
        return null;
      }
      case 'reddit.com': {
        if (parts[0] === 'r' && parts[1]) return 'r/' + parts[1] + (parts[2] === 'comments' ? ' · post' : '') + ' - Reddit';
        if (parts[0] === 'search') return 'Search: ' + (q.get('q') || '') + ' - Reddit';
        return null;
      }
      case 'whatsapp.com':
        if (parts[0] === 'chat' && parts[1]) return capital(parts[1]) + ' · WhatsApp';
        return null;
      default:
        return null;
    }
  }

  const SiteContent = { VIDEOS, PLAYLISTS, SHOWS, PRODUCTS, REPOS, ARTICLES, QUESTIONS, PEOPLE, POSTS, SUBREDDITS, search, matches, keywords, resolveTitle, slug, decode };

  root.SiteContent = SiteContent;
  if (typeof module !== 'undefined' && module.exports) module.exports = SiteContent;
})(typeof window !== 'undefined' ? window : globalThis);
