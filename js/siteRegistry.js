/**
 * SiteRegistry
 * ------------
 * Turns whatever the user types into the address bar into a normalised,
 * validated URL, and describes how each simulated website should look.
 *
 * No real network requests are made: this is a browser *simulation*.
 */
(function (root) {
  'use strict';

  // Known websites. Each one gets a profile used to render a simulated page.
  const SITES = {
    'google.com':        { name: 'Google',         color: '#4285F4', category: 'search',    tagline: "Search the world's information.",            links: [['Images', '/imghp'], ['News', '/news'], ['Maps', '/maps']] },
    'youtube.com':       { name: 'YouTube',        color: '#FF0033', category: 'video',     tagline: 'Watch, listen and share videos.',           links: [['Trending', '/feed/trending'], ['Subscriptions', '/feed/subscriptions'], ['Shorts', '/shorts']] },
    'instagram.com':     { name: 'Instagram',      color: '#E1306C', category: 'social',    tagline: 'Capture and share the moments.',            links: [['Explore', '/explore'], ['Reels', '/reels'], ['Profile', '/profile']] },
    'facebook.com':      { name: 'Facebook',       color: '#1877F2', category: 'social',    tagline: 'Connect with friends and the world.',       links: [['Feed', '/feed'], ['Groups', '/groups'], ['Marketplace', '/marketplace']] },
    'whatsapp.com':      { name: 'WhatsApp',       color: '#25D366', category: 'chat',      tagline: 'Simple. Reliable. Private.',                links: [['Chats', '/chats'], ['Status', '/status'], ['Calls', '/calls']] },
    'amazon.com':        { name: 'Amazon',         color: '#FF9900', category: 'shop',      tagline: 'Spend less. Smile more.',                   links: [["Today's Deals", '/deals'], ['Electronics', '/electronics'], ['Cart', '/cart']] },
    'flipkart.com':      { name: 'Flipkart',       color: '#2874F0', category: 'shop',      tagline: 'Big savings, every day.',                   links: [['Mobiles', '/mobiles'], ['Fashion', '/fashion'], ['Cart', '/cart']] },
    'github.com':        { name: 'GitHub',         color: '#24292F', category: 'code',      tagline: 'Where the world builds software.',          links: [['Explore', '/explore'], ['Trending', '/trending'], ['Pull requests', '/pulls']] },
    'wikipedia.org':     { name: 'Wikipedia',      color: '#54595D', category: 'reference', tagline: 'The free encyclopedia.',                    links: [['Web browser', '/wiki/Web_browser'], ['Stack (data structure)', '/wiki/Stack_(data_structure)'], ['Random article', '/wiki/Special:Random']] },
    'x.com':             { name: 'X',              color: '#0F1419', category: 'social',    tagline: "See what's happening.",                     links: [['For you', '/home'], ['Explore', '/explore'], ['Notifications', '/notifications']] },
    'linkedin.com':      { name: 'LinkedIn',       color: '#0A66C2', category: 'social',    tagline: 'Welcome to your professional community.',   links: [['Jobs', '/jobs'], ['My network', '/mynetwork'], ['Messaging', '/messaging']] },
    'reddit.com':        { name: 'Reddit',         color: '#FF4500', category: 'social',    tagline: 'Dive into anything.',                       links: [['Popular', '/r/popular'], ['r/javascript', '/r/javascript'], ['r/webdev', '/r/webdev']] },
    'netflix.com':       { name: 'Netflix',        color: '#E50914', category: 'video',     tagline: 'Unlimited movies, TV shows, and more.',     links: [['TV Shows', '/browse/tv'], ['Movies', '/browse/movies'], ['My List', '/browse/my-list']] },
    'stackoverflow.com': { name: 'Stack Overflow', color: '#F48024', category: 'code',      tagline: 'Every developer has a tab open to us.',     links: [['Questions', '/questions'], ['Tags', '/tags'], ['Users', '/users']] },
    'spotify.com':       { name: 'Spotify',        color: '#1DB954', category: 'video',     tagline: 'Music for everyone.',                       links: [['Home', '/home'], ['Search', '/search'], ['Your Library', '/collection']] }
  };

  // Words people commonly type instead of a full address.
  const ALIASES = {
    google: 'google.com', youtube: 'youtube.com', yt: 'youtube.com', instagram: 'instagram.com', insta: 'instagram.com', ig: 'instagram.com',
    facebook: 'facebook.com', fb: 'facebook.com', whatsapp: 'whatsapp.com', wa: 'whatsapp.com', amazon: 'amazon.com', flipkart: 'flipkart.com',
    github: 'github.com', gh: 'github.com', wikipedia: 'wikipedia.org', wiki: 'wikipedia.org', twitter: 'x.com', x: 'x.com',
    linkedin: 'linkedin.com', reddit: 'reddit.com', netflix: 'netflix.com', stackoverflow: 'stackoverflow.com', so: 'stackoverflow.com', spotify: 'spotify.com'
  };

  const SHORTCUTS = ['google.com', 'youtube.com', 'github.com', 'wikipedia.org', 'amazon.com'];
  const BLOCKED_SCHEMES = /^(javascript|data|file|ftp|mailto|about|chrome|vbscript|blob|ws|wss):/i;
  const MAX_URL_LENGTH = 2048;

  function fail(code, error) { return { ok: false, code, error }; }

  // Optional: richer page titles from the simulated sites' content catalog.
  function siteContent() {
    if (root.SiteContent) return root.SiteContent;
    try { return typeof require === 'function' ? require('./siteContent.js') : null; } catch (e) { return null; }
  }

  function isValidHost(host) {
    if (!host || host.length > 253) return false;
    if (host === 'localhost') return true;
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return host.split('.').every((n) => Number(n) <= 255);
    const labels = host.split('.');
    if (labels.length < 2) return false;
    const tld = labels[labels.length - 1];
    if (!/^([a-z]{2,63}|xn--[a-z0-9-]{1,59})$/.test(tld)) return false;
    return labels.every((l) => /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(l));
  }

  function capitalize(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

  function prettySegment(path) {
    const segs = path.split('/').filter(Boolean);
    if (!segs.length) return '';
    let last = segs[segs.length - 1];
    try { last = decodeURIComponent(last); } catch (e) { /* keep raw */ }
    return capitalize(last.replace(/[-_]+/g, ' ').trim());
  }

  function siteNameForHost(bareHost) {
    const site = SITES[bareHost];
    if (site) return site.name;
    if (/^\d/.test(bareHost) || bareHost === 'localhost') return bareHost;
    return capitalize(bareHost.split('.')[0]);
  }

  function searchResult(query) {
    return {
      ok: true,
      isSearch: true,
      url: 'https://google.com/search?q=' + encodeURIComponent(query),
      host: 'google.com',
      title: query + ' - Google Search'
    };
  }

  /**
   * normalizeInput("youtube")            -> https://youtube.com
   * normalizeInput("en.wikipedia.org/x") -> https://en.wikipedia.org/x
   * normalizeInput("best laptops 2026")  -> a simulated Google search
   * normalizeInput("javascript:alert()") -> { ok:false, error }
   */
  function normalizeInput(raw) {
    const input = String(raw == null ? '' : raw).trim();
    if (!input) return fail('empty', 'Please enter a URL or website name.');
    if (input.length > MAX_URL_LENGTH) return fail('too-long', 'That address is too long (max ' + MAX_URL_LENGTH + ' characters).');

    const lower = input.toLowerCase();
    let candidate;

    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(input)) {
      if (!/^https?:\/\//i.test(input)) return fail('protocol', 'Unsupported protocol "' + input.split(':')[0] + ':". Only http and https pages can be simulated.');
      if (/\s/.test(input)) return fail('invalid', 'A URL cannot contain spaces.');
      candidate = input;
    } else if (BLOCKED_SCHEMES.test(input)) {
      return fail('protocol', 'Unsupported protocol "' + input.split(':')[0] + ':". Only http and https pages can be simulated.');
    } else if (/\s/.test(input)) {
      return searchResult(input);
    } else if (Object.prototype.hasOwnProperty.call(ALIASES, lower)) {
      candidate = 'https://' + ALIASES[lower];
    } else if (/^[a-z0-9-]+$/i.test(input)) {
      if (/^-|-$/.test(input) || input.length > 63) return fail('invalid', '"' + input + '" is not a valid website name.');
      candidate = 'https://' + lower + '.com';
    } else {
      candidate = 'https://' + input;
    }

    let parsed;
    try { parsed = new URL(candidate); } catch (e) { return fail('invalid', '"' + input + '" is not a valid URL.'); }
    if (parsed.username || parsed.password) return fail('invalid', 'URLs with embedded credentials are not allowed.');

    const host = parsed.hostname.toLowerCase();
    if (!isValidHost(host)) return fail('invalid', '"' + input + '" is not a valid web address.');

    const bareHost = host.replace(/^www\./, '');
    const site = SITES[bareHost];
    const path = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '');
    const shownHost = site ? bareHost : host;
    const url = parsed.protocol + '//' + shownHost + (parsed.port ? ':' + parsed.port : '') + path + parsed.search + parsed.hash;

    if (bareHost === 'google.com' && path === '/search') {
      const q = parsed.searchParams.get('q');
      if (q) return { ok: true, isSearch: true, url, host: bareHost, title: q + ' - Google Search' };
    }

    const content = siteContent();
    const nice = content ? content.resolveTitle(url) : null;
    if (nice) return { ok: true, isSearch: false, url, host: bareHost, title: nice };

    const name = siteNameForHost(bareHost);
    const seg = prettySegment(path);
    return { ok: true, isSearch: false, url, host: bareHost, title: seg ? seg + ' – ' + name : name };
  }

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  function hostOf(url) {
    try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
  }

  /** Visual profile for a URL (known site, or a generated one). */
  function getProfile(url) {
    const host = hostOf(url);
    const site = SITES[host];
    if (site) return Object.assign({ host, known: true }, site);
    const hue = hashString(host) % 360;
    return {
      host,
      known: false,
      name: siteNameForHost(host),
      color: 'hsl(' + hue + ', 55%, 45%)',
      category: 'generic',
      tagline: 'A simulated page for ' + host,
      links: [['About', '/about'], ['Blog', '/blog'], ['Contact', '/contact']]
    };
  }

  const SiteRegistry = { SITES, ALIASES, SHORTCUTS, normalizeInput, getProfile, hostOf, hashString, isValidHost };

  root.SiteRegistry = SiteRegistry;
  if (typeof module !== 'undefined' && module.exports) module.exports = SiteRegistry;
})(typeof window !== 'undefined' ? window : globalThis);
