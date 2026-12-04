/**
 * CookieManager
 * -------------
 * Simulates the cookies websites set when you visit them.
 *
 * Each cookie: { id, domain, name, value, size, firstSeen, lastAccessed,
 *                expiresAt (null = session cookie), thirdParty, setBy }
 *
 * Cookies live in state.cookies, so the normal window and an Incognito
 * window each have their own separate cookie jar. The Incognito jar only
 * exists in memory and disappears when Incognito is closed.
 */
(function (root) {
  'use strict';

  const SiteRegistry = root.SiteRegistry || require('./siteRegistry.js');
  const HistoryManager = root.HistoryManager || require('./historyManager.js');

  const LIMITS = { PER_DOMAIN: 30, TOTAL: 400 };
  const DAY = 24 * 60 * 60 * 1000;

  // [name, lifetime in days (0 = session cookie)]
  const SITE_COOKIES = {
    'google.com': [['NID', 183], ['SID', 730], ['1P_JAR', 30], ['AEC', 180]],
    'youtube.com': [['VISITOR_INFO1_LIVE', 180], ['YSC', 0], ['PREF', 400], ['LOGIN_INFO', 400]],
    'instagram.com': [['csrftoken', 365], ['mid', 400], ['ig_did', 400], ['sessionid', 365]],
    'facebook.com': [['c_user', 365], ['xs', 365], ['datr', 400], ['fr', 90]],
    'whatsapp.com': [['wa_lang_pref', 30], ['wa_ul', 0]],
    'amazon.com': [['session-id', 365], ['ubid-main', 365], ['i18n-prefs', 365], ['csm-hit', 400]],
    'flipkart.com': [['T', 365], ['SN', 0], ['AMCV_flipkart', 730]],
    'github.com': [['_gh_sess', 0], ['_octo', 365], ['logged_in', 365], ['color_mode', 365]],
    'wikipedia.org': [['WMF-Last-Access', 30], ['GeoIP', 0]],
    'x.com': [['guest_id', 400], ['ct0', 180], ['personalization_id', 400]],
    'linkedin.com': [['bcookie', 365], ['lidc', 1], ['li_gc', 180]],
    'reddit.com': [['loid', 730], ['session_tracker', 0], ['csv', 730]],
    'netflix.com': [['NetflixId', 365], ['SecureNetflixId', 365], ['nfvdid', 365]],
    'stackoverflow.com': [['prov', 730], ['OptanonConsent', 365]],
    'spotify.com': [['sp_t', 365], ['sp_landing', 1], ['sp_dc', 365]]
  };
  const GENERIC_COOKIES = [['session_id', 0], ['_ga', 730], ['cookie_consent', 365]];

  // Third-party (advertising / tracking) cookies some sites trigger.
  const THIRD_PARTY = {
    'google.com': [['doubleclick.net', 'IDE', 390]],
    'youtube.com': [['doubleclick.net', 'IDE', 390], ['googleadservices.com', 'test_cookie', 1]],
    'instagram.com': [['facebook.net', '_fbp', 90]],
    'facebook.com': [['facebook.net', '_fbp', 90]],
    'amazon.com': [['amazon-adsystem.com', 'ad-id', 270]],
    'flipkart.com': [['doubleclick.net', 'IDE', 390]],
    'reddit.com': [['redditmedia.com', 'edgebucket', 180]],
    'x.com': [['ads-twitter.com', 'muc_ads', 400]],
    'linkedin.com': [['ads.linkedin.com', 'UserMatchHistory', 30]]
  };
  const GENERIC_THIRD_PARTY = [['analytics-tracker.test', '_trk', 365]];

  function randomValue(seed, length) {
    let h = SiteRegistry.hashString(seed);
    let out = '';
    const chars = 'abcdef0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    while (out.length < length) {
      h = Math.imul(h ^ (h >>> 13), 1597334677) >>> 0;
      out += chars[h % chars.length];
    }
    return out;
  }

  function purgeExpired(state, now) {
    const t = now || Date.now();
    const before = state.cookies.length;
    state.cookies = state.cookies.filter((c) => c.expiresAt === null || c.expiresAt > t);
    return before - state.cookies.length;
  }

  function upsert(state, domain, name, days, opts, now) {
    const existing = state.cookies.find((c) => c.domain === domain && c.name === name);
    if (existing) { existing.lastAccessed = now; return { cookie: existing, created: false }; }
    const value = randomValue(domain + name + now + (state.incognito ? 'p' : ''), 12 + (SiteRegistry.hashString(name) % 20));
    const cookie = {
      id: HistoryManager.nextId(state, 'cookie', state.incognito ? 'pk' : 'k'),
      domain,
      name,
      value,
      size: name.length + value.length,
      firstSeen: now,
      lastAccessed: now,
      expiresAt: days > 0 ? now + days * DAY : null,
      thirdParty: !!opts.thirdParty,
      setBy: opts.setBy || domain
    };
    state.cookies.push(cookie);
    return { cookie, created: true };
  }

  function enforceLimits(state) {
    const byDomain = {};
    state.cookies.forEach((c) => { (byDomain[c.domain] = byDomain[c.domain] || []).push(c); });
    const drop = new Set();
    Object.keys(byDomain).forEach((d) => {
      const list = byDomain[d].sort((a, b) => a.lastAccessed - b.lastAccessed);
      list.slice(0, Math.max(0, list.length - LIMITS.PER_DOMAIN)).forEach((c) => drop.add(c));
    });
    let kept = state.cookies.filter((c) => !drop.has(c));
    if (kept.length > LIMITS.TOTAL) kept = kept.sort((a, b) => b.lastAccessed - a.lastAccessed).slice(0, LIMITS.TOTAL);
    state.cookies = kept;
  }

  /** Called on every page visit: the simulated site sets its cookies. */
  function setCookiesForVisit(state, url, now) {
    if (!Array.isArray(state.cookies)) state.cookies = [];
    const t = now || Date.now();
    purgeExpired(state, t);
    const host = SiteRegistry.hostOf(url);
    if (!host) return { set: 0, created: 0, blocked: 0 };
    const first = SITE_COOKIES[host] || GENERIC_COOKIES;
    let created = 0;
    let set = 0;
    first.forEach(([name, days]) => { const r = upsert(state, host, name, days, {}, t); set++; if (r.created) created++; });
    const third = THIRD_PARTY[host] || (SITE_COOKIES[host] ? [] : GENERIC_THIRD_PARTY);
    let blocked = 0;
    third.forEach(([domain, name, days]) => {
      if (state.settings && state.settings.blockThirdPartyCookies) { blocked++; return; }
      const r = upsert(state, domain, name, days, { thirdParty: true, setBy: host }, t);
      set++;
      if (r.created) created++;
    });
    enforceLimits(state);
    return { set, created, blocked };
  }

  /** Cookies a given site uses: its own, plus third-party cookies it triggered. */
  function cookiesForHost(state, host) {
    return state.cookies.filter((c) => c.domain === host || (c.thirdParty && c.setBy === host));
  }

  function groupByDomain(state, query) {
    const q = String(query || '').trim().toLowerCase();
    const groups = {};
    state.cookies.forEach((c) => {
      if (q && !(c.domain + ' ' + c.name + ' ' + c.setBy).toLowerCase().includes(q)) return;
      const g = groups[c.domain] || (groups[c.domain] = { domain: c.domain, cookies: [], size: 0, thirdParty: c.thirdParty, lastAccessed: 0 });
      g.cookies.push(c);
      g.size += c.size;
      g.lastAccessed = Math.max(g.lastAccessed, c.lastAccessed);
    });
    return Object.values(groups).sort((a, b) => b.cookies.length - a.cookies.length || b.lastAccessed - a.lastAccessed);
  }

  function totals(state) {
    const domains = new Set(state.cookies.map((c) => c.domain));
    return {
      count: state.cookies.length,
      size: state.cookies.reduce((s, c) => s + c.size, 0),
      domains: domains.size,
      thirdParty: state.cookies.filter((c) => c.thirdParty).length,
      session: state.cookies.filter((c) => c.expiresAt === null).length
    };
  }

  function deleteCookie(state, id) {
    const i = state.cookies.findIndex((c) => c.id === id);
    return i === -1 ? null : state.cookies.splice(i, 1)[0];
  }

  function clearDomain(state, domain) {
    const before = state.cookies.length;
    state.cookies = state.cookies.filter((c) => c.domain !== domain);
    return before - state.cookies.length;
  }

  function clearAll(state) {
    const n = state.cookies.length;
    state.cookies = [];
    return n;
  }

  /** Turning blocking on also removes third-party cookies already stored. */
  function setBlockThirdParty(state, on) {
    state.settings.blockThirdPartyCookies = !!on;
    if (!on) return 0;
    const before = state.cookies.length;
    state.cookies = state.cookies.filter((c) => !c.thirdParty);
    return before - state.cookies.length;
  }

  const CookieManager = {
    LIMITS, setCookiesForVisit, cookiesForHost, groupByDomain, totals, deleteCookie, clearDomain, clearAll,
    setBlockThirdParty, purgeExpired
  };

  root.CookieManager = CookieManager;
  if (typeof module !== 'undefined' && module.exports) module.exports = CookieManager;
})(typeof window !== 'undefined' ? window : globalThis);
