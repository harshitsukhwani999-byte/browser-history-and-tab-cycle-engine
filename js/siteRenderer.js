/**
 * SiteRenderer
 * ------------
 * Renders the simulated websites. Every site has several working pages
 * (home, search results, detail pages…) and every link inside a page is a
 * real navigation that goes through the engine and into the tab's history.
 *
 * Interactive bits that are NOT navigation (play/pause, likes, add to cart,
 * chat messages) are handled here by handleClick / handleSubmit and only
 * live in memory: they never touch browsing history or storage.
 */
(function (root) {
  'use strict';

  const SR = root.SiteRegistry;
  const C = root.SiteContent;

  // ---------- helpers ----------
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const go = (url) => ' data-visit="' + esc(url) + '"';
  const slug = C.slug;
  const capital = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  const unslug = (s) => capital(String(s || '').replace(/[-_]+/g, ' '));
  const rupees = (n) => '₹' + Number(n).toLocaleString('en-IN');
  const ICONS = {
    play: '<path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/>',
    pause: '<path d="M7 5h3v14H7zM14 5h3v14h-3z" fill="currentColor" stroke="none"/>',
    next: '<path d="M6 5l9 7-9 7zM17 5v14"/>',
    prev: '<path d="M18 5l-9 7 9 7zM7 5v14"/>',
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    cart: '<circle cx="9" cy="20" r="1"/><circle cx="18" cy="20" r="1"/><path d="M1 1h4l2.7 12.4a2 2 0 0 0 2 1.6h8.6a2 2 0 0 0 2-1.6L23 6H6"/>',
    comment: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    share: '<path d="M4 12v8h16v-8M16 6l-4-4-4 4M12 2v14"/>',
    star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    send: '<path d="m22 2-7 20-4-9-9-4z"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
    folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
    pin: '<path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
    globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20"/>',
    up: '<path d="m18 15-6-6-6 6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0"/>',
    news: '<path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M18 14h-8M15 18h-5M10 6h8v4h-8z"/>'
  };
  const ic = (n) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[n] || '') + '</svg>';

  function rng(seed) {
    let a = SR.hashString(String(seed)) || 1;
    return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const pick = (r, list, n) => { const c = list.slice(); const o = []; while (o.length < n && c.length) o.push(c.splice(Math.floor(r() * c.length), 1)[0]); return o; };
  const between = (r, a, b) => a + Math.floor(r() * (b - a + 1));
  function toSeconds(d) { return String(d).split(':').map(Number).reduce((a, n) => a * 60 + n, 0); }
  function fmt(sec) {
    sec = Math.max(0, Math.floor(sec));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0');
  }
  const matches = (text, q) => C.matches(text, q);
  function gradient(seed) { const h = SR.hashString(String(seed)) % 360; return 'linear-gradient(135deg, hsl(' + h + ',62%,42%), hsl(' + ((h + 50) % 360) + ',70%,58%))'; }

  function searchForm(urlTemplate, placeholder, value) {
    return '<form class="site-search" data-search-url="' + esc(urlTemplate) + '"><input name="q" value="' + esc(value || '') + '" placeholder="' + esc(placeholder) + '" aria-label="' + esc(placeholder) + '" autocomplete="off"><button type="submit" aria-label="Search">' + ic('search') + '</button></form>';
  }

  function nav(p, origin, extra, search) {
    return '<nav class="site-nav"><span class="site-brand"' + go(origin) + '>' + esc(p.name) + '</span>' +
      (search || '') +
      '<span class="site-links">' + p.links.map((l) => '<a' + go(origin + l[1]) + '>' + esc(l[0]) + '</a>').join('') + (extra || '') + '</span></nav>';
  }

  function hero(title, sub, crumb) {
    return '<div class="site-hero">' + (crumb ? '<div class="crumb">' + esc(crumb) + '</div>' : '') + '<h2>' + esc(title) + '</h2>' + (sub ? '<p>' + esc(sub) + '</p>' : '') + '</div>';
  }

  function player(seconds, label, seed, big) {
    return '<div class="player' + (big ? ' big' : '') + '" data-player data-duration="' + seconds + '" data-t="0">' +
      '<div class="player-screen" style="background:' + gradient(seed) + '" data-player-toggle><span class="player-label">' + esc(label) + '</span><span class="player-big">' + ic('play') + '</span><div class="player-eq"><i></i><i></i><i></i><i></i><i></i></div></div>' +
      '<div class="player-bar"><button type="button" class="pbtn" data-player-toggle aria-label="Play">' + ic('play') + '</button>' +
      '<div class="player-progress" data-player-seek><span></span></div><span class="player-time">0:00 / ' + fmt(seconds) + '</span></div></div>';
  }

  function likeBtn(count, label) {
    return '<button type="button" class="like-btn" data-like data-count="' + count + '">' + ic('heart') + '<span>' + count.toLocaleString('en-IN') + '</span>' + (label ? ' ' + esc(label) : '') + '</button>';
  }

  // ---------- in-memory interactive state (never persisted) ----------
  const carts = {};      // cart per store (and per window type)
  const myList = {};     // Netflix "My List"
  const chats = {};      // WhatsApp messages typed this session
  let ctx = { incognito: false };
  const cartKey = (host) => (ctx.incognito ? 'private:' : '') + host;
  const cartOf = (host) => (carts[cartKey(host)] = carts[cartKey(host)] || []);
  const cartCount = (host) => cartOf(host).reduce((s, i) => s + i.qty, 0);

  // ======================================================================
  // Google
  // ======================================================================
  function google(p, u, origin) {
    const path = u.pathname;
    const q = u.searchParams.get('q') || '';
    if (path === '/search' && q) return googleResults(q, u.searchParams.get('tbm') || '', origin);
    if (path === '/imghp') return '<div class="google-home">' + logo() + searchForm('https://google.com/search?q={q}&tbm=isch', 'Search images', '') + '<p class="muted">Search any topic to see image results.</p></div>';
    if (path === '/news') return '<div class="site-body">' + hero('Top stories', 'Simulated headlines') + newsList(rng('news'), 8) + '</div>';
    if (path === '/maps') {
      const place = q || 'Connaught Place, New Delhi';
      return '<div class="site-body">' + searchForm('https://google.com/maps?q={q}', 'Search Google Maps', q) +
        '<div class="map"><div class="map-pin" style="left:48%;top:42%">' + ic('pin') + '<span>' + esc(place) + '</span></div>' +
        ['Cafe', 'Metro station', 'Park', 'Library', 'Hospital'].map((x, i) => '<div class="map-poi" style="left:' + (15 + i * 17) + '%;top:' + (20 + (i % 3) * 22) + '%">' + esc(x) + '</div>').join('') + '</div></div>';
    }
    return '<div class="google-home">' + logo() + searchForm('https://google.com/search?q={q}', 'Search Google or type a URL', '') +
      '<div class="lucky"><button type="button" class="btn"' + go('https://google.com/search?q=' + encodeURIComponent('how do browsers work')) + '>Google Search</button>' +
      '<button type="button" class="btn"' + go('https://wikipedia.org/wiki/Special:Random') + '>I\'m Feeling Lucky</button></div>' +
      '<p class="muted">Try searching “cookies”, “lofi”, “laptop”, “stack” or anything you like.</p></div>';
  }
  function logo() { return '<div class="google-logo"><span>G</span><span>o</span><span>o</span><span>g</span><span>l</span><span>e</span></div>'; }

  function newsList(r, n) {
    const heads = ['Hackathon teams race to finish browser projects', 'Monsoon arrives early across the west coast', 'New study: most people keep 20+ tabs open', 'Cricket finals set for a thrilling weekend', 'Privacy laws push websites to rethink cookies', 'Startups bet big on vanilla JavaScript', 'Scientists map the edge of the solar system', 'Chai prices steady despite record demand', 'Browsers add new protections for private mode', 'Students build apps without any backend'];
    return pick(r, heads, n).map((h, i) => '<div class="news-row"' + go('https://news.example.com/story/' + slug(h)) + '><span class="news-icon">' + ic('news') + '</span><div><b>' + esc(h) + '</b><div class="card-sub">' + ['Daily Byte', 'The Tab Times', 'Metro Post', 'Tech Today'][i % 4] + ' · ' + (i + 1) + 'h ago</div></div></div>').join('');
  }

  function googleResults(q, tbm, origin) {
    const enc = encodeURIComponent(q);
    const s = slug(q) || 'topic';
    const tabs = [['', 'All'], ['isch', 'Images'], ['vid', 'Videos'], ['nws', 'News'], ['shop', 'Shopping']].map(([t, l]) =>
      '<a class="gtab' + (t === tbm ? ' on' : '') + '"' + go('https://google.com/search?q=' + enc + (t ? '&tbm=' + t : '')) + '>' + l + '</a>').join('');
    const head = '<div class="site-body gresults">' + searchForm('https://google.com/search?q={q}', 'Search', q) + '<div class="gtabs">' + tabs + '</div>';
    const r = rng(q);
    if (tbm === 'isch') {
      return head + '<div class="img-grid">' + Array.from({ length: 12 }, (_, i) => '<div class="img-tile"' + go('https://images.example.com/' + s + '-' + (i + 1)) + ' style="background:' + gradient(q + i) + ';height:' + between(r, 110, 190) + 'px"><span>' + esc(q) + ' ' + (i + 1) + '</span></div>').join('') + '</div></div>';
    }
    if (tbm === 'vid') return head + videoGrid(videoSearch(q), 'https://youtube.com') + '</div>';
    if (tbm === 'nws') return head + newsList(rng(q), 6).replace(/news\.example\.com\/story\//g, 'news.example.com/story/' + s + '-') + '</div>';
    if (tbm === 'shop') return head + productGrid(productSearch(q), 'https://amazon.com') + '</div>';

    const found = C.search(q).slice(0, 7);
    const wikiTitle = Object.keys(C.ARTICLES).find((t) => matches(t, q));
    const fallback = [
      ['https://wikipedia.org/wiki/' + encodeURIComponent(capital(q).replace(/ /g, '_')), capital(q) + ' - Wikipedia', 'Read the encyclopedia article about ' + q + '.'],
      ['https://youtube.com/results?search_query=' + enc, q + ' - YouTube', 'Watch videos about ' + q + '.'],
      ['https://stackoverflow.com/search?q=' + enc, 'Questions about ' + q + ' - Stack Overflow', 'See what developers are asking about ' + q + '.'],
      ['https://github.com/search?q=' + enc, 'Repositories for ' + q + ' · GitHub', 'Open-source code related to ' + q + '.'],
      ['https://amazon.com/s?k=' + enc, 'Amazon.com : ' + q, 'Shop for ' + q + ' at great prices.'],
      ['https://' + s.slice(0, 40) + '.com', capital(q) + ' — Official site', 'Everything you need to know about ' + q + '.']
    ];
    const results = found.map((it) => [it.url, it.title, it.snippet]).concat(fallback.filter((f) => !found.some((x) => x.url === f[0])));
    const vids = videoSearch(q).slice(0, 3);
    const panelTitle = wikiTitle || capital(q);
    return head + '<p class="muted">About ' + (between(r, 2, 900)) + ',' + between(r, 100, 999) + ',000 results (0.' + between(r, 21, 79) + ' seconds)</p>' +
      '<div class="gcols"><div class="gmain">' +
      results.slice(0, 4).map(resultRow).join('') +
      '<div class="gvideos"><h4>Videos</h4><div class="gvid-row">' + vids.map((v) => '<div class="gvid"' + go('https://youtube.com/watch?v=' + v.id) + '><div class="thumb" style="background:' + gradient(v.id) + '">' + ic('play') + '<em>' + esc(v.duration) + '</em></div><b>' + esc(v.title) + '</b><span class="card-sub">YouTube · ' + esc(v.channel) + '</span></div>').join('') + '</div></div>' +
      results.slice(4).map(resultRow).join('') +
      '<div class="related"><h4>People also search for</h4>' + [q + ' tutorial', q + ' meaning', 'best ' + q, q + ' vs alternatives'].map((x) => '<a class="chip"' + go('https://google.com/search?q=' + encodeURIComponent(x)) + '>' + esc(x) + '</a>').join('') + '</div>' +
      '</div><aside class="kpanel"><div class="kthumb" style="background:' + gradient(panelTitle) + '"></div><h3>' + esc(panelTitle) + '</h3>' +
      '<p>' + esc(C.ARTICLES[wikiTitle] || (capital(q) + ' is a topic many people search for. Open the Wikipedia article for a full overview.')) + '</p>' +
      '<a' + go('https://wikipedia.org/wiki/' + encodeURIComponent(panelTitle.replace(/ /g, '_'))) + '>Wikipedia ›</a></aside></div></div>';
  }
  function resultRow(x) { return '<div class="result"' + go(x[0]) + '><span class="r-url">' + esc(x[0]) + '</span><b>' + esc(x[1]) + '</b><p>' + esc(x[2]) + '</p></div>'; }

  // ======================================================================
  // YouTube
  // ======================================================================
  function videoFromId(id) {
    return C.VIDEOS.find((v) => v.id === id) || (function () {
      const r = rng(id);
      return { id, title: unslug(String(id).replace(/^q-/, '').replace(/-\d+$/, '')) || 'Untitled video', channel: pick(r, ['TopicHub', 'Learn Daily', 'Explained Simply', 'The Curious Lab'], 1)[0], duration: between(r, 3, 25) + ':' + String(between(r, 0, 59)).padStart(2, '0'), views: between(r, 10, 990) + 'K', category: 'Search' };
    })();
  }
  function videoSearch(q) {
    const hits = C.VIDEOS.filter((v) => matches(v.title + ' ' + v.channel + ' ' + v.category, q));
    if (hits.length >= 4) return hits;
    const s = slug(q) || 'video';
    const made = [q + ' explained', q + ' in 10 minutes', 'Top 5 ' + q + ' moments', q + ' for beginners', 'Everything about ' + q].map((t, i) => videoFromId('q-' + slug(t) + '-' + (i + 1)));
    return hits.concat(made).slice(0, 8);
  }
  function videoGrid(list, origin) {
    return '<div class="site-grid">' + list.map((v) => '<div class="card link vcard"' + go(origin + '/watch?v=' + v.id) + '><div class="thumb" style="background:' + gradient(v.id) + '">' + ic('play') + '<em>' + esc(v.duration) + '</em></div><div class="card-body"><div class="card-title">' + esc(v.title) + '</div><div class="card-sub">' + esc(v.channel) + ' · ' + esc(v.views) + ' views</div></div></div>').join('') + '</div>';
  }
  function youtube(p, u, origin) {
    const parts = u.pathname.split('/').filter(Boolean);
    const sq = u.searchParams.get('search_query') || '';
    const head = nav(p, origin, '', searchForm(origin + '/results?search_query={q}', 'Search YouTube', sq));
    if (parts[0] === 'watch') {
      const v = videoFromId(u.searchParams.get('v') || '');
      const r = rng(v.id);
      const upNext = C.VIDEOS.filter((x) => x.id !== v.id).slice(0, 6);
      return head + '<div class="site-body watch"><div class="watch-main">' + player(toSeconds(v.duration), v.title, v.id, true) +
        '<h2 class="watch-title">' + esc(v.title) + '</h2>' +
        '<div class="watch-meta"><span class="avatar">' + esc(v.channel.charAt(0)) + '</span><div><b' + go(origin + '/@' + slug(v.channel)) + ' class="link-text">' + esc(v.channel) + '</b><div class="card-sub">' + between(r, 10, 900) + 'K subscribers</div></div>' +
        '<button type="button" class="btn subscribe" data-toggle-text="Subscribed ✓">Subscribe</button><span class="spacer"></span>' + likeBtn(between(r, 1000, 90000)) + '</div>' +
        '<div class="desc-box"><b>' + esc(v.views) + ' views</b> · ' + esc(v.category) + '<p>In this video we cover ' + esc(v.title.toLowerCase()) + '. Like and subscribe for more! (Simulated video page.)</p></div>' +
        '<h4>Comments</h4>' + pick(r, C.PEOPLE, 3).map((n) => '<div class="comment"><span class="avatar sm">' + n[0] + '</span><div><b>@' + n.toLowerCase() + '</b><p>' + esc(pick(r, ['This helped so much!', 'Watching this at 2am before my exam.', 'Best explanation on the internet.', 'Can you make a part 2?'], 1)[0]) + '</p></div></div>').join('') +
        '</div><aside class="watch-side"><h4>Up next</h4>' + upNext.map((x) => '<div class="upnext"' + go(origin + '/watch?v=' + x.id) + '><div class="thumb" style="background:' + gradient(x.id) + '"><em>' + esc(x.duration) + '</em></div><div><b>' + esc(x.title) + '</b><div class="card-sub">' + esc(x.channel) + ' · ' + esc(x.views) + '</div></div></div>').join('') + '</aside></div>';
    }
    if (parts[0] === 'results') return head + '<div class="site-body">' + hero('Results for “' + sq + '”', videoSearch(sq).length + ' videos') + videoGrid(videoSearch(sq), origin) + '</div>';
    if (parts[0] && parts[0][0] === '@') {
      const vids = C.VIDEOS.filter((x) => '@' + x.channelId === parts[0]);
      const name = vids[0] ? vids[0].channel : unslug(parts[0].slice(1));
      return head + '<div class="channel-banner" style="background:' + gradient(name) + '"></div><div class="site-body"><div class="watch-meta"><span class="avatar lg">' + esc(name[0]) + '</span><div><h2 style="margin:0">' + esc(name) + '</h2><div class="card-sub">' + parts[0] + ' · ' + (vids.length || 3) + ' videos</div></div><button type="button" class="btn subscribe" data-toggle-text="Subscribed ✓">Subscribe</button></div>' + videoGrid(vids.length ? vids : videoSearch(name).slice(0, 4), origin) + '</div>';
    }
    const chips = ['All', 'Tech', 'Music', 'Vlog', 'Sports', 'Food', 'Science', 'Travel'];
    let list = C.VIDEOS;
    let title = 'Recommended';
    if (parts[1] === 'trending') { list = C.VIDEOS.slice().sort((a, b) => parseFloat(b.views) * (b.views.endsWith('M') ? 1000 : 1) - parseFloat(a.views) * (a.views.endsWith('M') ? 1000 : 1)); title = 'Trending'; }
    if (parts[1] === 'subscriptions') { list = C.VIDEOS.filter((v, i) => i % 2 === 0); title = 'Subscriptions'; }
    if (parts[0] === 'shorts') { list = C.VIDEOS.filter((v) => toSeconds(v.duration) < 700); title = 'Shorts'; }
    return head + '<div class="site-body"><div class="chips">' + chips.map((c) => '<a class="chip"' + go(c === 'All' ? origin : origin + '/results?search_query=' + encodeURIComponent(c)) + '>' + c + '</a>').join('') + '</div>' + hero(title, '') + videoGrid(list, origin) + '</div>';
  }

  // ======================================================================
  // Spotify
  // ======================================================================
  function allTracks() { return C.PLAYLISTS.reduce((a, p) => a.concat(p.tracks.map((t) => Object.assign({ playlist: p }, t))), []); }
  function trackRows(tracks) {
    return '<div class="tracks">' + tracks.map((t, i) => '<div class="track" data-track-play data-title="' + esc(t.title) + '" data-artist="' + esc(t.artist) + '" data-duration="' + toSeconds(t.duration) + '"><span class="tnum">' + (i + 1) + '</span><span class="tplay">' + ic('play') + '</span><div class="tmain"><b>' + esc(t.title) + '</b><a class="card-sub link-text"' + go('https://spotify.com/artist/' + t.artistId) + '>' + esc(t.artist) + '</a></div>' + likeBtn(0) + '<span class="card-sub">' + esc(t.duration) + '</span></div>').join('') + '</div>' + nowPlaying(tracks[0]);
  }
  function nowPlaying(t) {
    if (!t) return '';
    return '<div class="now-playing" data-player data-duration="' + toSeconds(t.duration) + '" data-t="0"><div class="np-art" style="background:' + gradient(t.title) + '"></div><div class="np-info"><b class="np-title">' + esc(t.title) + '</b><span class="card-sub np-artist">' + esc(t.artist) + '</span></div>' +
      '<div class="np-controls"><button type="button" class="pbtn" data-track-step="-1" aria-label="Previous">' + ic('prev') + '</button><button type="button" class="pbtn main" data-player-toggle aria-label="Play">' + ic('play') + '</button><button type="button" class="pbtn" data-track-step="1" aria-label="Next">' + ic('next') + '</button></div>' +
      '<div class="player-progress" data-player-seek><span></span></div><span class="player-time">0:00 / ' + esc(t.duration) + '</span></div>';
  }
  function playlistCard(p) { return '<div class="card link pl-card"' + go('https://spotify.com/playlist/' + p.id) + '><div class="thumb square" style="background:linear-gradient(135deg,' + p.color + ',#111)"><b>' + esc(p.name) + '</b></div><div class="card-body"><div class="card-title">' + esc(p.name) + '</div><div class="card-sub">' + esc(p.desc) + '</div></div></div>'; }
  function spotify(p, u, origin) {
    const parts = u.pathname.split('/').filter(Boolean).map(C.decode);
    const term = parts[0] === 'search' ? (parts[1] || u.searchParams.get('q') || '') : '';
    const head = nav(p, origin, '', searchForm(origin + '/search/{q}', 'What do you want to listen to?', term));
    if (parts[0] === 'playlist') {
      const pl = C.PLAYLISTS.find((x) => x.id === parts[1]) || { id: parts[1], name: unslug(parts[1]), desc: 'A playlist made for you.', color: '#495057', tracks: allTracks().slice(0, 5) };
      const total = pl.tracks.reduce((s, t) => s + toSeconds(t.duration), 0);
      return head + '<div class="pl-hero" style="background:linear-gradient(180deg,' + pl.color + ',transparent)"><div class="pl-art" style="background:linear-gradient(135deg,' + pl.color + ',#111)">' + esc(pl.name) + '</div><div><span class="card-sub">Playlist</span><h2>' + esc(pl.name) + '</h2><p>' + esc(pl.desc) + '</p><span class="card-sub">' + pl.tracks.length + ' songs · ' + Math.round(total / 60) + ' min</span></div></div><div class="site-body">' + trackRows(pl.tracks) + '</div>';
    }
    if (parts[0] === 'artist') {
      const tracks = allTracks().filter((t) => t.artistId === parts[1]);
      const name = tracks[0] ? tracks[0].artist : unslug(parts[1]);
      return head + '<div class="pl-hero" style="background:' + gradient(name) + '"><div class="pl-art round" style="background:' + gradient(name + 'x') + '">' + esc(name[0]) + '</div><div><span class="card-sub">Artist</span><h2>' + esc(name) + '</h2><button type="button" class="btn subscribe" data-toggle-text="Following ✓">Follow</button></div></div><div class="site-body"><h3>Popular</h3>' + trackRows(tracks.length ? tracks : allTracks().slice(0, 4)) + '</div>';
    }
    if (parts[0] === 'search') {
      if (!term) return head + '<div class="site-body">' + hero('Browse all', '') + '<div class="genre-grid">' + ['Pop', 'Bollywood', 'Lo-fi', 'Workout', 'Indie', 'Chill', 'Focus', 'Party'].map((g) => '<div class="genre"' + go(origin + '/search/' + encodeURIComponent(g)) + ' style="background:' + gradient(g) + '">' + g + '</div>').join('') + '</div></div>';
      let tracks = allTracks().filter((t) => matches(t.title + ' ' + t.artist + ' ' + t.playlist.name + ' ' + t.playlist.desc, term));
      if (!tracks.length) tracks = [term, term + ' (Acoustic)', term + ' Remix', 'Songs like ' + term].map((t, i) => ({ id: 's' + i, title: capital(t), artist: pick(rng(term + i), ['Small Hours', 'Volt Avenue', 'Paper Lanterns', 'Byte Lounge'], 1)[0], artistId: slug(pick(rng(term + i), ['Small Hours', 'Volt Avenue', 'Paper Lanterns', 'Byte Lounge'], 1)[0]), duration: between(rng(term + i), 2, 4) + ':' + String(between(rng(term), 10, 59)) }));
      const pls = C.PLAYLISTS.filter((x) => matches(x.name + ' ' + x.desc + ' ' + x.tracks.map((t) => t.title + ' ' + t.artist).join(' '), term));
      return head + '<div class="site-body">' + hero('Results for “' + term + '”', tracks.length + ' songs') + trackRows(tracks) + (pls.length ? '<h3>Playlists</h3><div class="site-grid">' + pls.map(playlistCard).join('') + '</div>' : '') + '</div>';
    }
    if (parts[0] === 'collection') return head + '<div class="site-body">' + hero('Your Library', 'Playlists you follow') + '<div class="site-grid">' + C.PLAYLISTS.slice(0, 3).map(playlistCard).join('') + '</div><h3>Liked songs</h3>' + trackRows(allTracks().filter((t, i) => i % 4 === 0)) + '</div>';
    const hour = new Date().getHours();
    return head + '<div class="site-body">' + hero(hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening', 'Made for you') + '<div class="site-grid">' + C.PLAYLISTS.map(playlistCard).join('') + '</div><h3>Recently played</h3>' + trackRows(allTracks().slice(0, 5)) + '</div>';
  }

  // ======================================================================
  // Netflix
  // ======================================================================
  function showCard(s, origin) { return '<div class="nf-card"' + go(origin + '/title/' + s.id) + ' style="background:' + gradient(s.id) + '"><b>' + esc(s.title) + '</b><span>' + esc(s.genre) + ' · ' + s.year + '</span></div>'; }
  function netflix(p, u, origin) {
    const parts = u.pathname.split('/').filter(Boolean);
    const q = u.searchParams.get('q') || '';
    const listKey = (ctx.incognito ? 'p' : 'n');
    const mine = (myList[listKey] = myList[listKey] || new Set());
    const head = nav(p, origin, '', searchForm(origin + '/search?q={q}', 'Titles, people, genres', q));
    const row = (title, list) => list.length ? '<h3 class="nf-row-title">' + esc(title) + '</h3><div class="nf-row">' + list.map((s) => showCard(s, origin)).join('') + '</div>' : '';
    const show = C.SHOWS.find((x) => x.id === parts[1]);
    if (parts[0] === 'watch' && show) {
      const ep = Number(u.searchParams.get('ep')) || 1;
      const len = show.type === 'tv' ? between(rng(show.id + ep), 38, 58) * 60 : toSeconds(show.length.replace(/h /, ':').replace('m', '')) * 60;
      return '<div class="nf"><div class="site-body">' + player(len, show.title + (show.type === 'tv' ? ' · Episode ' + ep : ''), show.id, true) + '<p class="card-sub">You are watching a simulated stream. Use the controls to play, pause or seek.</p><button type="button" class="btn"' + go(origin + '/title/' + show.id) + '>← Back to details</button></div></div>';
    }
    if (parts[0] === 'title' && show) {
      const inList = mine.has(show.id);
      return '<div class="nf">' + head + '<div class="nf-hero" style="background:' + gradient(show.id) + '"><div><span class="nf-badge">' + (show.type === 'tv' ? 'SERIES' : 'FILM') + '</span><h2>' + esc(show.title) + '</h2><p>' + show.year + ' · ' + esc(show.rating) + ' · ' + esc(show.length) + ' · ' + esc(show.genre) + '</p><p>' + esc(show.desc) + '</p>' +
        '<button type="button" class="btn primary"' + go(origin + '/watch/' + show.id) + '>' + ic('play') + ' Play</button> <button type="button" class="btn" data-mylist="' + show.id + '">' + (inList ? '✓ In My List' : '+ My List') + '</button></div></div>' +
        '<div class="site-body">' + (show.type === 'tv' ? '<h3>Episodes</h3>' + Array.from({ length: 6 }, (_, i) => '<div class="episode"' + go(origin + '/watch/' + show.id + '?ep=' + (i + 1)) + '><span class="ep-num">' + (i + 1) + '</span><div class="thumb" style="background:' + gradient(show.id + i) + '">' + ic('play') + '</div><div><b>Episode ' + (i + 1) + '</b><p class="card-sub">' + between(rng(show.id + (i + 1)), 38, 58) + 'm · The story continues.</p></div></div>').join('') : '') +
        row('More like this', C.SHOWS.filter((x) => x.id !== show.id && (x.genre === show.genre || x.type === show.type)).slice(0, 6)) + '</div></div>';
    }
    if (parts[0] === 'search') {
      const hits = C.SHOWS.filter((s) => matches(s.title + ' ' + s.genre + ' ' + s.desc + ' ' + s.type, q));
      return '<div class="nf">' + head + '<div class="site-body">' + hero(hits.length ? 'Results for “' + q + '”' : 'No exact matches for “' + q + '”', hits.length ? hits.length + ' titles' : 'Explore titles related to your search') + '<div class="nf-grid">' + (hits.length ? hits : C.SHOWS).map((s) => showCard(s, origin)).join('') + '</div></div></div>';
    }
    let list = C.SHOWS;
    let title = 'Home';
    if (parts[1] === 'tv') { list = C.SHOWS.filter((s) => s.type === 'tv'); title = 'TV Shows'; }
    if (parts[1] === 'movies') { list = C.SHOWS.filter((s) => s.type === 'movie'); title = 'Movies'; }
    if (parts[1] === 'my-list') {
      const items = C.SHOWS.filter((s) => mine.has(s.id));
      return '<div class="nf">' + head + '<div class="site-body">' + hero('My List', items.length ? items.length + ' titles' : 'Add shows with “+ My List” on any title page.') + '<div class="nf-grid">' + items.map((s) => showCard(s, origin)).join('') + '</div></div></div>';
    }
    const top = list[0];
    return '<div class="nf">' + head + '<div class="nf-hero" style="background:' + gradient(top.id) + '"><div><span class="nf-badge">' + esc(title.toUpperCase()) + '</span><h2>' + esc(top.title) + '</h2><p>' + esc(top.desc) + '</p><button type="button" class="btn primary"' + go(origin + '/watch/' + top.id) + '>' + ic('play') + ' Play</button> <button type="button" class="btn"' + go(origin + '/title/' + top.id) + '>More info</button></div></div><div class="site-body">' +
      row('Trending Now', list.slice(0, 6)) + row('Comedies', list.filter((s) => s.genre === 'Comedy')) + row('Sci-Fi & Mystery', list.filter((s) => /Sci-Fi|Mystery|Thriller/.test(s.genre))) + row('Documentaries & Sports', list.filter((s) => /Documentary|Sports/.test(s.genre))) + row('Romance & Drama', list.filter((s) => /Romance|Drama/.test(s.genre))) + '</div></div>';
  }

  // ======================================================================
  // Shopping (Amazon / Flipkart)
  // ======================================================================
  function productFromId(id) {
    return C.PRODUCTS.find((x) => x.id === id) || (function () {
      const r = rng(id);
      return { id, name: unslug(String(id).replace(/^gen-/, '').replace(/-\d+$/, '')), price: between(r, 3, 400) * 50 - 1, category: 'Search', desc: 'Popular choice with great reviews.' };
    })();
  }
  function productSearch(q) {
    const hits = C.PRODUCTS.filter((x) => matches(x.name + ' ' + x.category + ' ' + x.desc, q));
    if (hits.length >= 3) return hits;
    return hits.concat(['', ' Pro', ' Lite', ' Max'].map((v, i) => productFromId('gen-' + slug(q + v) + '-' + (i + 1)))).slice(0, 8);
  }
  function stars(r) { const n = (3.6 + r * 1.4).toFixed(1); return '<span class="stars">★ ' + n + '</span>'; }
  function productGrid(list, origin) {
    return '<div class="site-grid">' + list.map((x) => '<div class="card link"' + go(origin + (origin.includes('flipkart') ? '/p/' : '/dp/') + x.id) + '><div class="thumb square" style="background:' + gradient(x.id) + '">' + ic('cart') + '</div><div class="card-body"><div class="card-title">' + esc(x.name) + '</div><div class="card-sub">' + stars(rng(x.id)()) + ' · ' + esc(x.category) + '</div><div class="price">' + rupees(x.price) + '</div></div></div>').join('') + '</div>';
  }
  function shop(p, u, origin, host) {
    const parts = u.pathname.split('/').filter(Boolean);
    const q = u.searchParams.get('k') || u.searchParams.get('q') || '';
    const searchPath = host === 'amazon.com' ? '/s?k={q}' : '/search?q={q}';
    const cartLink = '<a class="cart-link"' + go(origin + '/cart') + '>' + ic('cart') + ' Cart <span class="cart-count" data-cart-count="' + host + '">' + cartCount(host) + '</span></a>';
    const head = nav(p, origin, cartLink, searchForm(origin + searchPath, 'Search ' + p.name, q));
    if ((parts[0] === 'dp' || parts[0] === 'p') && parts[1]) {
      const x = productFromId(parts[1]);
      const r = rng(x.id);
      return head + '<div class="site-body product"><div class="product-img" style="background:' + gradient(x.id) + '">' + ic('cart') + '</div><div class="product-info"><span class="card-sub">' + esc(x.category) + '</span><h2>' + esc(x.name) + '</h2>' + stars(r()) + ' <span class="card-sub">' + between(r, 120, 9800) + ' ratings</span>' +
        '<div class="price big">' + rupees(x.price) + ' <s class="card-sub">' + rupees(Math.round(x.price * 1.35)) + '</s> <span class="deal">-' + between(r, 15, 40) + '%</span></div><p>' + esc(x.desc) + '</p><p class="card-sub">Free delivery by tomorrow · In stock</p>' +
        '<div class="buy-row"><button type="button" class="btn primary" data-cart-add="' + host + '|' + x.id + '">Add to Cart</button><button type="button" class="btn" data-cart-add="' + host + '|' + x.id + '"' + go(origin + '/cart') + '>Buy Now</button></div></div></div>' +
        '<div class="site-body"><h3>Customers also viewed</h3>' + productGrid(C.PRODUCTS.filter((y) => y.id !== x.id && y.category === x.category).slice(0, 4).concat(C.PRODUCTS.slice(0, 2)).slice(0, 4), origin) + '</div>';
    }
    if (parts[0] === 'cart') {
      const items = cartOf(host);
      const total = items.reduce((s, i) => s + productFromId(i.id).price * i.qty, 0);
      return head + '<div class="site-body">' + hero('Shopping Cart', items.length ? cartCount(host) + ' item(s)' : 'Your cart is empty. Add something from a product page.') +
        items.map((i) => { const x = productFromId(i.id); return '<div class="cart-row"><div class="thumb" style="background:' + gradient(x.id) + '"></div><div class="tmain"><b class="link-text"' + go(origin + '/dp/' + x.id) + '>' + esc(x.name) + '</b><span class="card-sub">Qty ' + i.qty + ' · ' + rupees(x.price) + ' each</span></div><b>' + rupees(x.price * i.qty) + '</b><button type="button" class="btn small" data-cart-remove="' + host + '|' + x.id + '">Remove</button></div>'; }).join('') +
        (items.length ? '<div class="cart-total">Subtotal: <b>' + rupees(total) + '</b> <button type="button" class="btn primary" data-checkout="' + host + '">Proceed to checkout</button></div>' : '<button type="button" class="btn"' + go(origin) + '>Continue shopping</button>') + '</div>';
    }
    if ((parts[0] === 's' || parts[0] === 'search') && q) { const list = productSearch(q); return head + '<div class="site-body">' + hero('Results for “' + q + '”', list.length + ' products') + productGrid(list, origin) + '</div>'; }
    const cat = { deals: null, electronics: 'Electronics', mobiles: 'Mobiles', fashion: 'Fashion' }[parts[0]];
    const list = cat ? C.PRODUCTS.filter((x) => x.category === cat) : C.PRODUCTS;
    return head + '<div class="site-body"><div class="chips">' + ['Electronics', 'Mobiles', 'Fashion', 'Home', 'Books', 'Office'].map((c) => '<a class="chip"' + go(origin + searchPath.replace('{q}', encodeURIComponent(c))) + '>' + c + '</a>').join('') + '</div>' +
      hero(parts[0] === 'deals' ? "Today's Deals" : cat || p.tagline, list.length + ' products') + productGrid(list, origin) + '</div>';
  }

  // ======================================================================
  // GitHub
  // ======================================================================
  function repoRow(r, origin) { return '<div class="repo-row"' + go(origin + '/' + r.full) + '>' + ic('folder') + '<div><b>' + esc(r.owner + ' / ' + r.name) + '</b><div class="card-sub">' + esc(r.desc) + '</div><div style="margin-top:6px"><span class="tag">' + esc(r.lang) + '</span><span class="tag">★ ' + r.stars.toLocaleString() + '</span></div></div></div>'; }
  const FILES = { 'README.md': '# {name}\n\n{desc}\n\n## Getting started\n\n```bash\ngit clone https://github.com/{full}.git\n```', 'index.html': '<!DOCTYPE html>\n<html>\n  <head><title>{name}</title></head>\n  <body>\n    <script src="js/app.js"></script>\n  </body>\n</html>', 'js/app.js': '// {name}\nconst tabs = [];\nfunction visit(url) {\n  tab.history.splice(tab.currentIndex + 1);\n  tab.history.push(url);\n  tab.currentIndex++;\n}', 'css/style.css': 'body {\n  font-family: system-ui;\n  margin: 0;\n}', 'LICENSE': 'MIT License' };
  function github(p, u, origin) {
    const parts = u.pathname.split('/').filter(Boolean).map(C.decode);
    const q = u.searchParams.get('q') || '';
    const head = nav(p, origin, '', searchForm(origin + '/search?q={q}', 'Search GitHub', q));
    if (parts[0] === 'search') {
      let hits = C.REPOS.filter((r) => matches(r.full + ' ' + r.desc + ' ' + r.lang, q));
      if (!hits.length) hits = ['awesome-', '', '-js', '-starter'].map((pre, i) => ({ owner: pick(rng(q + i), C.PEOPLE, 1)[0].toLowerCase(), name: (i === 1 ? '' : pre) + (slug(q) || 'project') + (i === 1 ? '' : ''), desc: 'A project about ' + q, lang: ['JavaScript', 'Python', 'TypeScript', 'Go'][i], stars: between(rng(q + i), 5, 5000) })).map((r) => Object.assign(r, { full: r.owner + '/' + r.name }));
      return head + '<div class="site-body">' + hero(hits.length + ' repository results for “' + q + '”', '') + hits.map((r) => repoRow(r, origin)).join('') + '</div>';
    }
    if (parts.length === 0 || ['explore', 'trending', 'pulls'].includes(parts[0])) {
      if (parts[0] === 'pulls') return head + '<div class="site-body">' + hero('Pull requests', 'Created by you (simulated)') + ['Fix forward history after back navigation', 'Add incognito mode', 'Show cookies per site', 'Keyboard shortcuts for tab cycling'].map((t, i) => '<div class="repo-row"' + go(origin + '/' + C.REPOS[0].full + '/pull/' + (i + 1)) + '><span class="pr-dot ' + (i ? 'open' : 'merged') + '"></span><div><b>' + esc(t) + '</b><div class="card-sub">#' + (i + 1) + ' · ' + (i ? 'Open' : 'Merged') + '</div></div></div>').join('') + '</div>';
      const list = parts[0] === 'trending' ? C.REPOS.slice().sort((a, b) => b.stars - a.stars) : C.REPOS;
      return head + '<div class="site-body">' + hero(parts[0] === 'trending' ? 'Trending repositories' : parts[0] === 'explore' ? 'Explore' : 'Home', 'Discover open-source projects') + list.map((r) => repoRow(r, origin)).join('') + '</div>';
    }
    const owner = parts[0];
    if (parts.length === 1) {
      const repos = C.REPOS.filter((r) => r.owner === owner);
      return head + '<div class="site-body"><div class="watch-meta"><span class="avatar lg">' + esc(owner[0].toUpperCase()) + '</span><div><h2 style="margin:0">' + esc(owner) + '</h2><div class="card-sub">' + (repos.length || 2) + ' repositories · ' + between(rng(owner), 3, 900) + ' followers</div></div><button type="button" class="btn subscribe" data-toggle-text="Following ✓">Follow</button></div>' + (repos.length ? repos : C.REPOS.slice(0, 2)).map((r) => repoRow(r, origin)).join('') + '</div>';
    }
    const repo = C.REPOS.find((r) => r.full === owner + '/' + parts[1]) || { owner, name: parts[1], full: owner + '/' + parts[1], desc: 'Repository ' + parts[1], lang: 'JavaScript', stars: between(rng(parts[1]), 1, 999) };
    const base = origin + '/' + repo.full;
    const fill = (s) => s.replace(/\{name\}/g, repo.name).replace(/\{desc\}/g, repo.desc).replace(/\{full\}/g, repo.full);
    const top = '<div class="repo-head"><h2>' + ic('folder') + ' <a class="link-text"' + go(origin + '/' + repo.owner) + '>' + esc(repo.owner) + '</a> / <a class="link-text"' + go(base) + '><b>' + esc(repo.name) + '</b></a></h2><button type="button" class="btn small" data-like data-count="' + repo.stars + '">' + ic('star') + '<span>' + repo.stars.toLocaleString() + '</span> Star</button></div>' +
      '<div class="repo-tabs"><a' + go(base) + '>Code</a><a' + go(base + '/issues') + '>Issues</a><a' + go(base + '/pulls') + '>Pull requests</a></div>';
    if (parts[2] === 'blob') {
      const file = parts.slice(4).join('/');
      return head + '<div class="site-body">' + top + '<div class="code-file"><div class="code-head">' + ic('file') + ' ' + esc(file) + '</div><pre><code>' + esc(fill(FILES[file] || '// ' + file)) + '</code></pre></div></div>';
    }
    if (parts[2] === 'issues' || parts[2] === 'pulls' || parts[2] === 'pull') {
      const kind = parts[2] === 'issues' ? 'Issue' : 'Pull request';
      return head + '<div class="site-body">' + top + ['Back button skips a page', 'Add dark mode', 'Cookies panel shows wrong size', 'Support pinned tabs'].map((t, i) => '<div class="repo-row"><span class="pr-dot open"></span><div><b>' + esc(t) + '</b><div class="card-sub">' + kind + ' #' + (i + 10) + ' opened ' + (i + 1) + ' days ago</div></div></div>').join('') + '</div>';
    }
    return head + '<div class="site-body">' + top + '<div class="file-list">' + Object.keys(FILES).map((f) => '<div class="file-row"' + go(base + '/blob/main/' + f) + '>' + ic(f.includes('/') ? 'folder' : 'file') + ' ' + esc(f) + '<span class="card-sub">Update ' + esc(f) + '</span></div>').join('') + '</div>' +
      '<div class="readme"><h3>' + esc(repo.name) + '</h3><p>' + esc(repo.desc) + '</p><pre><code>git clone https://github.com/' + esc(repo.full) + '.git</code></pre></div></div>';
  }

  // ======================================================================
  // Wikipedia
  // ======================================================================
  function wikipedia(p, u, origin) {
    const parts = u.pathname.split('/').filter(Boolean).map(C.decode);
    const head = nav(p, origin, '', searchForm(origin + '/wiki/Special:Search?search={q}', 'Search Wikipedia', ''));
    const link = (t) => '<a' + go(origin + '/wiki/' + encodeURIComponent(t.replace(/ /g, '_'))) + '>' + esc(t) + '</a>';
    if (parts[0] === 'wiki' && parts[1] === 'Special:Search') {
      const q = u.searchParams.get('search') || '';
      const exact = Object.keys(C.ARTICLES).find((t) => t.toLowerCase() === q.toLowerCase());
      if (exact) return head + article(exact, origin, link);
      const hits = C.search(q, { kind: 'article' });
      return head + '<div class="site-body article">' + hero('Search results for “' + q + '”', '') + '<p>Article: ' + link(capital(q)) + '</p>' + hits.map((h) => '<div class="result"' + go(h.url) + '><b>' + esc(h.title) + '</b><p>' + esc(h.snippet) + '</p></div>').join('') + '</div>';
    }
    if (parts[0] === 'wiki' && parts[1]) {
      let title = parts[1].replace(/_/g, ' ');
      if (title === 'Special:Random') { const keys = Object.keys(C.ARTICLES); title = keys[Math.floor(Math.random() * keys.length)]; }
      return head + article(title, origin, link);
    }
    return head + '<div class="site-body wiki-home"><h2>Welcome to Wikipedia</h2><p>the free encyclopedia (simulated) · ' + Object.keys(C.ARTICLES).length + ' featured articles</p>' + searchForm(origin + '/wiki/Special:Search?search={q}', 'Search any topic', '') +
      '<div class="wiki-cols"><div class="ntp-box"><h3>Featured article</h3><p><b>' + link('Web browser') + '</b>: ' + esc(C.ARTICLES['Web browser']) + '</p></div><div class="ntp-box"><h3>All articles</h3><p>' + Object.keys(C.ARTICLES).map(link).join(' · ') + '</p></div></div></div>';
  }
  function article(title, origin, link) {
    const text = C.ARTICLES[title] || (title + ' is a subject with a rich history and many perspectives. This simulated article gives a short overview so you can keep exploring and watch the history stack grow.');
    const r = rng(title);
    return '<div class="site-body article"><h2 class="wiki-title">' + esc(title) + '</h2><p class="card-sub">From Wikipedia, the free encyclopedia (simulated)</p><div class="infobox"><div class="kthumb" style="background:' + gradient(title) + '"></div><b>' + esc(title) + '</b><span class="card-sub">Last edited ' + between(r, 1, 28) + ' days ago</span></div>' +
      '<p><b>' + esc(title) + '</b>: ' + esc(text) + '</p><h3>History</h3><p>Interest in ' + esc(title.toLowerCase()) + ' grew steadily, and today it is studied and discussed around the world.</p>' +
      '<h3>See also</h3><p>' + pick(r, Object.keys(C.ARTICLES).filter((t) => t !== title), 5).map(link).join(' · ') + '</p></div>';
  }

  // ======================================================================
  // Stack Overflow
  // ======================================================================
  function qRow(q, origin) { return '<div class="q-row"' + go(origin + '/questions/' + q.id + '/' + q.slug) + '><div class="q-stats"><b>' + q.votes + '</b><span>votes</span><b class="ans">' + q.answers + '</b><span>answers</span></div><div><b class="link-text">' + esc(q.title) + '</b><div>' + q.tags.map((t) => '<a class="tag"' + go(origin + '/questions/tagged/' + t) + '>' + t + '</a>').join('') + '</div></div></div>'; }
  function stackoverflow(p, u, origin) {
    const parts = u.pathname.split('/').filter(Boolean);
    const q = u.searchParams.get('q') || '';
    const head = nav(p, origin, '', searchForm(origin + '/search?q={q}', 'Search questions', q));
    if (parts[0] === 'questions' && /^\d+$/.test(parts[1] || '')) {
      const item = C.QUESTIONS.find((x) => String(x.id) === parts[1]) || { id: parts[1], title: unslug(parts[2] || 'question'), tags: ['general'], votes: 3, answers: 2 };
      const r = rng(item.id);
      return head + '<div class="site-body"><h2>' + esc(item.title) + '</h2><div class="card-sub">Asked ' + between(r, 2, 30) + ' days ago · Viewed ' + between(r, 1, 90) + 'k times</div><div class="q-body"><div class="votes"><button type="button" data-vote="1">' + ic('up') + '</button><b>' + item.votes + '</b><button type="button" data-vote="-1">' + ic('down') + '</button></div><p>I\'m building a browser simulation and I\'m stuck on this. ' + esc(item.title) + ' Any help is appreciated!</p></div>' +
        '<h3>' + item.answers + ' Answers</h3>' + Array.from({ length: Math.min(3, item.answers) }, (_, i) => '<div class="q-body answer' + (i === 0 ? ' accepted' : '') + '"><div class="votes"><button type="button" data-vote="1">' + ic('up') + '</button><b>' + between(r, 1, 80) + '</b><button type="button" data-vote="-1">' + ic('down') + '</button>' + (i === 0 ? '<span class="accept">' + ic('check') + '</span>' : '') + '</div><p>' + esc(['Keep an array of pages and an index. Back decrements the index, Forward increments it, and visiting a new page splices off everything after the index before pushing.', 'Use localStorage.setItem(key, JSON.stringify(data)) and JSON.parse when you read it back. Wrap it in try/catch.', 'First-party cookies are set by the site you visit; third-party cookies are set by other domains embedded in that page, usually ad networks.'][i]) + '</p></div>').join('') + '</div>';
    }
    let list = C.QUESTIONS;
    let title = 'Newest Questions';
    if (parts[0] === 'questions' && parts[1] === 'tagged') { list = C.QUESTIONS.filter((x) => x.tags.includes(parts[2])); title = 'Questions tagged [' + parts[2] + ']'; }
    if (parts[0] === 'search') { list = C.QUESTIONS.filter((x) => matches(x.title + ' ' + x.tags.join(' '), q)); title = list.length + ' results for “' + q + '”'; if (!list.length) list = C.QUESTIONS.slice(0, 3); }
    if (parts[0] === 'tags') return head + '<div class="site-body">' + hero('Tags', '') + '<div class="chips">' + Array.from(new Set(C.QUESTIONS.reduce((a, x) => a.concat(x.tags), []))).map((t) => '<a class="chip"' + go(origin + '/questions/tagged/' + t) + '>' + t + '</a>').join('') + '</div></div>';
    if (parts[0] === 'users') return head + '<div class="site-body">' + hero('Users', '') + '<div class="site-grid">' + C.PEOPLE.slice(0, 8).map((n) => '<div class="card"><div class="card-body"><b>' + n + '</b><div class="card-sub">' + between(rng(n), 100, 99000).toLocaleString() + ' reputation</div></div></div>').join('') + '</div></div>';
    return head + '<div class="site-body">' + hero(title, '') + list.map((x) => qRow(x, origin)).join('') + '</div>';
  }

  // ======================================================================
  // Social: Instagram, Facebook, X, LinkedIn, Reddit, WhatsApp
  // ======================================================================
  function postCard(r, who, text, origin, withImage) {
    return '<div class="card post"><div class="post-head"><span class="avatar">' + esc(who[0]) + '</span><div><b class="link-text"' + go(origin + '/' + slug(who)) + '>' + esc(who) + '</b><div class="card-sub">' + between(r, 1, 23) + 'h · Public</div></div></div><div>' + esc(text) + '</div>' +
      (withImage ? '<div class="thumb" style="background:' + gradient(text) + '"></div>' : '') +
      '<div class="post-actions">' + likeBtn(between(r, 5, 900)) + '<span>' + ic('comment') + ' ' + between(r, 0, 90) + '</span><span>' + ic('share') + ' Share</span></div></div>';
  }
  function social(p, u, origin, host) {
    const parts = u.pathname.split('/').filter(Boolean);
    const r = rng(u.href);
    const head = nav(p, origin, '', searchForm(origin + '/search?q={q}', 'Search ' + p.name, u.searchParams.get('q') || ''));
    const section = parts[0] || 'feed';
    if (section === 'search') {
      const q = u.searchParams.get('q') || '';
      const people = C.PEOPLE.filter((n) => matches(n, q));
      return head + '<div class="site-body feed">' + hero('Results for “' + q + '”', '') + (people.length ? people : C.PEOPLE.slice(0, 3)).map((n) => '<div class="chat-row"' + go(origin + '/' + slug(n)) + '><span class="avatar">' + n[0] + '</span><div><b>' + n + '</b><div class="card-sub">@' + slug(n) + '</div></div></div>').join('') + C.POSTS.filter((t) => matches(t, q)).map((t) => postCard(r, pick(r, C.PEOPLE, 1)[0], t, origin, false)).join('') + '</div>';
    }
    const person = C.PEOPLE.find((n) => slug(n) === section);
    if (person || section === 'profile' || section === 'me' || section === 'mynetwork' && false) {
      const name = person || 'You';
      return head + '<div class="channel-banner" style="background:' + gradient(name) + '"></div><div class="site-body feed"><div class="watch-meta"><span class="avatar lg">' + esc(name[0]) + '</span><div><h2 style="margin:0">' + esc(name) + '</h2><div class="card-sub">' + between(r, 50, 9000) + ' followers · ' + between(r, 20, 900) + ' following</div></div>' + (person ? '<button type="button" class="btn subscribe" data-toggle-text="Following ✓">Follow</button>' : '') + '</div>' +
        '<div class="img-grid">' + Array.from({ length: 9 }, (_, i) => '<div class="img-tile square"' + (host === 'instagram.com' ? go(origin + '/p/' + slug(name) + '-' + (i + 1)) : '') + ' style="background:' + gradient(name + i) + '"></div>').join('') + '</div></div>';
    }
    if (section === 'p' && parts[1]) return head + '<div class="site-body feed">' + postCard(rng(parts[1]), unslug(parts[1].split('-')[0]), pick(rng(parts[1]), C.POSTS, 1)[0], origin, true) + '</div>';
    if (section === 'explore' || section === 'reels' || section === 'marketplace' || section === 'groups') {
      if (section === 'marketplace') return head + '<div class="site-body">' + hero('Marketplace', 'Items for sale near you') + productGrid(C.PRODUCTS.slice(0, 8), 'https://amazon.com') + '</div>';
      if (section === 'groups') return head + '<div class="site-body feed">' + hero('Groups', '') + ['Web Developers India', 'Hackathon Hustlers', 'Chai Lovers Club', 'Cricket Fans'].map((g) => '<div class="chat-row"><span class="avatar" style="background:' + gradient(g) + '">' + g[0] + '</span><div><b>' + g + '</b><div class="card-sub">' + between(rng(g), 1, 90) + 'K members</div></div><button type="button" class="btn small subscribe" data-toggle-text="Joined ✓">Join</button></div>').join('') + '</div>';
      return head + '<div class="site-body">' + hero(capital(section), 'Discover posts from people you don\'t follow yet') + '<div class="img-grid">' + Array.from({ length: 12 }, (_, i) => '<div class="img-tile square"' + go(origin + '/p/' + slug(C.PEOPLE[i % C.PEOPLE.length]) + '-' + (i + 1)) + ' style="background:' + gradient(section + i) + '"></div>').join('') + '</div></div>';
    }
    if (host === 'linkedin.com' && section === 'jobs') return head + '<div class="site-body feed">' + hero('Jobs for you', '') + [['Frontend Developer (JavaScript)', 'Byte Labs', 'Bengaluru'], ['Software Engineer Intern', 'Stack Street', 'Remote'], ['UI Engineer', 'Tab Times', 'Pune'], ['Web Developer', 'Chai Tech', 'Mumbai']].map((j) => '<div class="chat-row"><span class="avatar">' + j[1][0] + '</span><div style="flex:1"><b>' + j[0] + '</b><div class="card-sub">' + j[1] + ' · ' + j[2] + '</div></div><button type="button" class="btn small subscribe" data-toggle-text="Applied ✓">Easy Apply</button></div>').join('') + '</div>';
    if (host === 'x.com' && section === 'notifications') return head + '<div class="site-body feed">' + hero('Notifications', '') + pick(r, C.PEOPLE, 5).map((n) => '<div class="chat-row"><span class="avatar">' + n[0] + '</span><div><b>' + n + '</b> liked your post</div></div>').join('') + '</div>';
    if (host === 'reddit.com') return reddit(p, u, origin, head);
    return head + '<div class="site-body feed">' + hero(p.name, p.tagline) + pick(r, C.POSTS, 5).map((t) => postCard(rng(t), pick(rng(t), C.PEOPLE, 1)[0], t, origin, r() > 0.4)).join('') + '</div>';
  }
  function reddit(p, u, origin, head) {
    const parts = u.pathname.split('/').filter(Boolean);
    const sub = parts[0] === 'r' && parts[1] ? parts[1] : 'popular';
    const posts = C.SUBREDDITS[sub] || ['Welcome to r/' + sub, 'Weekly discussion thread', 'Show us what you are working on'];
    if (parts[2] === 'comments') {
      const title = posts[Number(parts[3]) - 1] || unslug(parts[4] || 'post');
      const r = rng(title);
      return head + '<div class="site-body feed"><div class="card post"><div class="card-sub">r/' + esc(sub) + ' · Posted by u/' + pick(r, C.PEOPLE, 1)[0].toLowerCase() + '</div><h2>' + esc(title) + '</h2>' + likeBtn(between(r, 10, 9000), 'upvotes') + '</div>' +
        pick(r, C.PEOPLE, 4).map((n) => '<div class="comment"><span class="avatar sm">' + n[0] + '</span><div><b>u/' + n.toLowerCase() + '</b><p>' + esc(pick(r, ['This is the way.', 'Underrated post.', 'Came here to say this.', 'Take my upvote!', 'Source?'], 1)[0]) + '</p></div></div>').join('') + '</div>';
    }
    return head + '<div class="site-body feed">' + hero('r/' + sub, '') + '<div class="chips">' + Object.keys(C.SUBREDDITS).map((s) => '<a class="chip"' + go(origin + '/r/' + s) + '>r/' + s + '</a>').join('') + '</div>' +
      posts.map((t, i) => '<div class="card post link"' + go(origin + '/r/' + sub + '/comments/' + (i + 1) + '/' + slug(t)) + '><div class="card-sub">r/' + esc(sub) + ' · ' + (i + 2) + 'h</div><b>' + esc(t) + '</b><div class="post-actions"><span>▲ ' + between(rng(t), 10, 9000) + '</span><span>' + ic('comment') + ' ' + between(rng(t), 1, 400) + ' comments</span></div></div>').join('') + '</div>';
  }
  function whatsapp(p, u, origin) {
    const parts = u.pathname.split('/').filter(Boolean);
    const head = nav(p, origin, '', '');
    if (parts[0] === 'chat' && parts[1]) {
      const name = capital(parts[1]);
      const key = (ctx.incognito ? 'p:' : '') + parts[1];
      const r = rng(parts[1]);
      const base = [['in', 'Hey! Are you coming to the hackathon?'], ['out', 'Yes! Our browser engine is almost done 😄'], ['in', pick(r, ['Send me the GitHub link', 'Does the back button work?', 'Can I try incognito mode?'], 1)[0]]];
      const msgs = base.concat(chats[key] || []);
      return head + '<div class="chat-view"><div class="chat-top"><span class="avatar">' + esc(name[0]) + '</span><b>' + esc(name) + '</b><span class="card-sub">online</span></div><div class="chat-msgs" data-chat-msgs>' + msgs.map((m) => '<div class="bubble ' + m[0] + '">' + esc(m[1]) + '</div>').join('') + '</div>' +
        '<form class="chat-input" data-chat-send="' + esc(key) + '"><input name="msg" placeholder="Type a message" autocomplete="off" aria-label="Message"><button type="submit" aria-label="Send">' + ic('send') + '</button></form></div>';
    }
    const r = rng(u.href);
    if (parts[0] === 'status') return head + '<div class="site-body feed">' + hero('Status', 'Recent updates') + pick(r, C.PEOPLE, 5).map((n) => '<div class="chat-row"><span class="avatar ring">' + n[0] + '</span><div><b>' + n + '</b><div class="card-sub">' + between(r, 1, 59) + ' minutes ago</div></div></div>').join('') + '</div>';
    if (parts[0] === 'calls') return head + '<div class="site-body feed">' + hero('Calls', '') + pick(r, C.PEOPLE, 5).map((n, i) => '<div class="chat-row"' + go(origin + '/chat/' + slug(n)) + '><span class="avatar">' + n[0] + '</span><div><b>' + n + '</b><div class="card-sub">' + (i % 2 ? '↙ Missed' : '↗ Outgoing') + ' · ' + (i + 1) + 'h ago</div></div></div>').join('') + '</div>';
    return head + '<div class="site-body feed">' + hero('Chats', 'Click a chat to open it') + C.PEOPLE.slice(0, 8).map((n, i) => '<div class="chat-row"' + go(origin + '/chat/' + slug(n)) + '><span class="avatar">' + n[0] + '</span><div style="flex:1"><b>' + n + '</b><div class="card-sub">' + esc(pick(rng(n), ['See you at the hackathon!', 'Sent the slides 👍', 'Lunch at 1?', 'The demo went great 🎉', 'Voice message (0:42)'], 1)[0]) + '</div></div><span class="card-sub">' + (9 + i) + ':' + String(between(rng(n), 0, 59)).padStart(2, '0') + '</span></div>').join('') + '</div>';
  }

  // ======================================================================
  // Generic sites
  // ======================================================================
  function generic(p, u, origin) {
    const parts = u.pathname.split('/').filter(Boolean);
    const head = nav(p, origin, '<a' + go(origin + '/docs') + '>Docs</a>', '');
    const page = parts[0] || '';
    if (page === 'contact') return head + '<div class="site-body article">' + hero('Contact ' + p.name, 'We usually reply within a day (simulated).') + '<form class="contact-form" data-fake-form="Thanks! Your message was sent (simulated)."><input class="input" placeholder="Your name" required><input class="input" type="email" placeholder="Email" required><textarea class="input" rows="4" placeholder="Message" required></textarea><button class="btn primary" type="submit">Send</button></form></div>';
    if (page === 'blog' && parts[1]) return head + '<div class="site-body article">' + hero(unslug(parts[1]), 'Posted on the ' + p.name + ' blog', u.href) + '<p>This is a simulated blog post on ' + esc(p.host) + '. Use Back to return to the blog index, or follow the links below.</p><p><a' + go(origin + '/blog') + '>← All posts</a></p></div>';
    if (page === 'blog') return head + '<div class="site-body">' + hero(p.name + ' Blog', '') + ['Announcing our new website', 'Five tips for productive browsing', 'Behind the scenes', 'Year in review'].map((t) => '<div class="repo-row"' + go(origin + '/blog/' + slug(t)) + '>' + ic('file') + '<div><b>' + esc(t) + '</b><div class="card-sub">' + between(rng(t), 2, 9) + ' min read</div></div></div>').join('') + '</div>';
    if (page) return head + '<div class="site-body article">' + hero(unslug(page) + ' – ' + p.name, 'Simulated page on ' + p.host, u.href) + '<p>You are viewing <b>' + esc(u.pathname) + '</b> on ' + esc(p.host) + '. Every link here creates a real entry in this tab\'s history.</p><p><a' + go(origin) + '>Home</a> · <a' + go(origin + '/blog') + '>Blog</a> · <a' + go(origin + '/contact') + '>Contact</a></p></div>';
    return head + '<div class="site-body">' + hero(p.name, p.tagline + '. This page is simulated: no real network request was made.', u.href) + '<div class="site-grid">' +
      [['Getting started', '/docs'], ['Blog', '/blog'], ['About us', '/about'], ['Contact', '/contact']].map((x) => '<div class="card link"' + go(origin + x[1]) + '><div class="thumb" style="background:' + gradient(p.host + x[0]) + '">' + ic('globe') + '</div><div class="card-body"><div class="card-title">' + esc(x[0]) + '</div><div class="card-sub">' + esc(p.host + x[1]) + '</div></div></div>').join('') + '</div></div>';
  }

  // ======================================================================
  // Entry point
  // ======================================================================
  function render(entry, context) {
    ctx = context || { incognito: false };
    const p = SR.getProfile(entry.url);
    let u;
    try { u = new URL(entry.url); } catch (e) { u = new URL('https://' + p.host); }
    const origin = u.origin;
    const host = p.host;
    let body;
    switch (host) {
      case 'google.com': body = google(p, u, origin); break;
      case 'youtube.com': body = youtube(p, u, origin); break;
      case 'spotify.com': body = spotify(p, u, origin); break;
      case 'netflix.com': body = netflix(p, u, origin); break;
      case 'amazon.com': case 'flipkart.com': body = shop(p, u, origin, host); break;
      case 'github.com': body = github(p, u, origin); break;
      case 'wikipedia.org': case 'en.wikipedia.org': body = wikipedia(p, u, origin); break;
      case 'stackoverflow.com': body = stackoverflow(p, u, origin); break;
      case 'whatsapp.com': body = whatsapp(p, u, origin); break;
      case 'instagram.com': case 'facebook.com': case 'x.com': case 'linkedin.com': case 'reddit.com': body = social(p, u, origin, host); break;
      default: body = generic(p, u, origin);
    }
    return '<div class="site site-' + esc(p.category) + ' host-' + esc(slug(host)) + '" style="--site:' + esc(p.color) + '">' + body + '</div>';
  }

  // ---------- media players ----------
  let timer = null;
  function setPlaying(el, on) {
    el.classList.toggle('playing', on);
    el.querySelectorAll('[data-player-toggle].pbtn, .player-big').forEach((b) => { b.innerHTML = ic(on ? 'pause' : 'play'); });
    if (on && !timer) timer = setInterval(tick, 250);
  }
  function paint(el) {
    const d = Number(el.dataset.duration) || 1;
    const t = Number(el.dataset.t) || 0;
    const bar = el.querySelector('.player-progress span');
    if (bar) bar.style.width = Math.min(100, (t / d) * 100) + '%';
    const time = el.querySelector('.player-time');
    if (time) time.textContent = fmt(t) + ' / ' + fmt(d);
  }
  function tick() {
    const playing = document.querySelectorAll('[data-player].playing');
    if (!playing.length) { clearInterval(timer); timer = null; return; }
    playing.forEach((el) => {
      // Speed up time a little so progress is visible during a demo.
      const t = Number(el.dataset.t) + 1;
      el.dataset.t = Math.min(t, Number(el.dataset.duration));
      paint(el);
      if (t >= Number(el.dataset.duration)) { setPlaying(el, false); stepTrack(el, 1); }
    });
  }
  function loadTrack(np, row, autoplay) {
    if (!np || !row) return;
    np.querySelector('.np-title').textContent = row.dataset.title;
    np.querySelector('.np-artist').textContent = row.dataset.artist;
    np.dataset.duration = row.dataset.duration;
    np.dataset.t = 0;
    np.querySelector('.np-art').style.background = gradient(row.dataset.title);
    document.querySelectorAll('.track.current').forEach((t) => t.classList.remove('current'));
    row.classList.add('current');
    paint(np);
    if (autoplay) setPlaying(np, true);
  }
  function stepTrack(np, dir) {
    if (!np || !np.classList.contains('now-playing')) return;
    const rows = Array.from(document.querySelectorAll('.track'));
    const cur = rows.findIndex((r) => r.classList.contains('current'));
    const next = rows[(Math.max(cur, 0) + dir + rows.length) % rows.length];
    loadTrack(np, next, true);
  }

  /** Non-navigation interactions inside simulated pages. Returns a message to toast, true if handled, or false. */
  function handleClick(e) {
    const t = e.target;
    const seek = t.closest('[data-player-seek]');
    if (seek) {
      const el = seek.closest('[data-player]');
      const rect = seek.getBoundingClientRect();
      el.dataset.t = Math.round(((e.clientX - rect.left) / rect.width) * Number(el.dataset.duration));
      paint(el);
      return true;
    }
    const toggle = t.closest('[data-player-toggle]');
    if (toggle) { const el = toggle.closest('[data-player]'); setPlaying(el, !el.classList.contains('playing')); return true; }
    const row = t.closest('[data-track-play]');
    if (row && !t.closest('[data-visit]') && !t.closest('[data-like]')) { loadTrack(document.querySelector('.now-playing'), row, true); return true; }
    const step = t.closest('[data-track-step]');
    if (step) { stepTrack(step.closest('[data-player]'), Number(step.dataset.trackStep)); return true; }
    const like = t.closest('[data-like]');
    if (like) {
      const on = !like.classList.contains('liked');
      like.classList.toggle('liked', on);
      const n = Number(like.dataset.count) + (on ? 1 : 0);
      like.querySelector('span').textContent = n.toLocaleString('en-IN');
      return true;
    }
    const vote = t.closest('[data-vote]');
    if (vote) { const b = vote.parentElement.querySelector('b'); b.textContent = Number(b.textContent) + Number(vote.dataset.vote); return true; }
    const tog = t.closest('[data-toggle-text]');
    if (tog) {
      if (!tog.dataset.original) tog.dataset.original = tog.textContent;
      const on = !tog.classList.contains('on');
      tog.classList.toggle('on', on);
      tog.textContent = on ? tog.dataset.toggleText : tog.dataset.original;
      return true;
    }
    const add = t.closest('[data-cart-add]');
    if (add) {
      const [host, id] = add.dataset.cartAdd.split('|');
      const cart = cartOf(host);
      const item = cart.find((i) => i.id === id);
      if (item) item.qty++; else cart.push({ id, qty: 1 });
      document.querySelectorAll('[data-cart-count="' + host + '"]').forEach((c) => { c.textContent = cartCount(host); });
      return add.hasAttribute('data-visit') ? false : 'Added “' + productFromId(id).name + '” to your cart';
    }
    const rm = t.closest('[data-cart-remove]');
    if (rm) {
      const [host, id] = rm.dataset.cartRemove.split('|');
      carts[cartKey(host)] = cartOf(host).filter((i) => i.id !== id);
      return { rerender: true, message: 'Removed from cart' };
    }
    const co = t.closest('[data-checkout]');
    if (co) { carts[cartKey(co.dataset.checkout)] = []; return { rerender: true, message: 'Order placed! (simulated: no payment was taken)' }; }
    const ml = t.closest('[data-mylist]');
    if (ml) {
      const key = ctx.incognito ? 'p' : 'n';
      const set = (myList[key] = myList[key] || new Set());
      if (set.has(ml.dataset.mylist)) set.delete(ml.dataset.mylist); else set.add(ml.dataset.mylist);
      ml.textContent = set.has(ml.dataset.mylist) ? '✓ In My List' : '+ My List';
      return true;
    }
    return false;
  }

  function handleSubmit(e) {
    const f = e.target;
    if (f.matches('[data-chat-send]')) {
      e.preventDefault();
      const text = f.msg.value.trim();
      if (!text) return true;
      const key = f.dataset.chatSend;
      (chats[key] = chats[key] || []).push(['out', text]);
      const box = document.querySelector('[data-chat-msgs]');
      const add = (cls, msg) => { if (!box || !box.isConnected) return; const b = document.createElement('div'); b.className = 'bubble ' + cls; b.textContent = msg; box.appendChild(b); box.scrollTop = box.scrollHeight; };
      add('out', text);
      f.msg.value = '';
      setTimeout(() => { const reply = pick(rng(text), ['Haha nice 😄', 'Sounds good!', 'Okay, see you there 👍', 'Wow, that works?!', 'Send me a screenshot'], 1)[0]; chats[key].push(['in', reply]); add('in', reply); }, 900);
      return true;
    }
    if (f.matches('[data-fake-form]')) {
      e.preventDefault();
      f.innerHTML = '<p class="sent-note">' + esc(f.dataset.fakeForm) + '</p>';
      return true;
    }
    return false;
  }

  /** Incognito closed: throw away its carts, list and chats too. */
  function forgetPrivate() {
    Object.keys(carts).forEach((k) => { if (k.startsWith('private:')) delete carts[k]; });
    delete myList.p;
    Object.keys(chats).forEach((k) => { if (k.startsWith('p:')) delete chats[k]; });
  }

  const SiteRenderer = { render, handleClick, handleSubmit, forgetPrivate };
  root.SiteRenderer = SiteRenderer;
})(window);
