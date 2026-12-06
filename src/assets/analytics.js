// Consent is handled locally. Matomo itself is never loaded before agreement.
// APIs: https://developer.matomo.org/guides/tracking-javascript
export const CONSENT_KEY = 'jlm-statistics-choice-v1';
export const CONSENT_DAYS = 180;
export const PUBLIC_ORIGIN = 'https://www.jlm-chauffage.com';
export const PUBLIC_PATHS = Object.freeze([
  '/', '/contact', '/prestations', '/climatisation', '/les-pompes-a-chaleur-pac',
  '/les-chaudieres-gaz', '/les-chaudieres-fioul', '/les-centrales-dair',
  '/reseaux-incendie', '/le-traitement-de-leau', '/les-poeles-a-gaz', '/newpage',
  '/newpage25da59e1', '/notion-bruit-acoustique', '/newpageff6c84e2', '/partenaires', '/mentions-legales'
]);
const hosts = new Set(['stats.jlm-chauffage.com', 'statistiques.jlm-chauffage.com']);
const productionHosts = new Set(['jlm-chauffage.com', 'www.jlm-chauffage.com']);
const eventActions = new Set(['telephone', 'email', 'demande-transmise-au-service-envoi']);

export function validateAnalyticsConfig(input) {
  if (!input || input.enabled === false) return null;
  if (input.enabled !== true) throw new Error('Statistiques : activation explicite requise.');
  const endpoint = new URL(input.baseUrl);
  if (endpoint.protocol !== 'https:' || !hosts.has(endpoint.hostname) || endpoint.port || endpoint.username || endpoint.password || endpoint.pathname !== '/' || endpoint.search || endpoint.hash) {
    throw new Error('Statistiques : adresse HTTPS dédiée JLM requise.');
  }
  const siteId = String(input.siteId);
  if (!/^[1-9]\d{0,8}$/.test(siteId)) throw new Error('Statistiques : identifiant numérique positif requis.');
  return {enabled:true, baseUrl:endpoint.href, siteId};
}

export function publicPageUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || !productionHosts.has(url.hostname) || url.port || url.username || url.password || !PUBLIC_PATHS.includes(url.pathname)) return null;
    return PUBLIC_ORIGIN + url.pathname;
  } catch { return null; }
}

export function referrerOrigin(value) {
  try {
    const url = new URL(value);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.port) return '';
    return url.origin + '/';
  } catch { return ''; }
}

export function parseChoice(raw, now = Date.now()) {
  try {
    const choice = JSON.parse(raw);
    if (!choice || choice.version !== 1 || !['accepted', 'refused'].includes(choice.value) || !Number.isFinite(choice.at) || choice.at > now || now - choice.at >= CONSENT_DAYS * 86400000) return null;
    return choice.value;
  } catch { return null; }
}

// Drop plugin/custom parameters as well as form content, campaign query strings,
// previous referral paths and any User ID before a request can leave the tracker.
export function sanitiseRequest(query, pageUrl, sourceOrigin, siteId) {
  const input = new URLSearchParams(query), output = new URLSearchParams();
  const numeric = /^(?:rec|r|h|m|s|_idn|_idts|_idvc|_viewts|_refts|send_image|cookie|pdf|qt|realp|wma|dir|fla|java|gears|ag|pf_net|pf_srv|pf_tfr|pf_dm1|pf_dm2|pf_onl|ping|consent)$/;
  for (const [key, value] of input) {
    if (numeric.test(key) && /^\d{1,20}(?:\.\d{1,6})?$/.test(value)) output.set(key, value);
    else if (['_id', 'pv_id', 'pf_id'].includes(key) && /^[a-zA-Z0-9]{1,32}$/.test(value)) output.set(key, value);
    else if (key === 'res' && /^\d{1,5}x\d{1,5}$/.test(value)) output.set(key, value);
  }
  output.set('idsite', siteId);
  output.set('url', pageUrl);
  output.set('urlref', sourceOrigin);
  output.set('_ref', sourceOrigin);
  output.set('action_name', `JLM Chauffage ${new URL(pageUrl).pathname}`);
  if (input.get('e_c') === 'Contact' && eventActions.has(input.get('e_a'))) {
    output.set('e_c', 'Contact');
    output.set('e_a', input.get('e_a'));
  }
  return output.toString();
}

export function initialiseAnalytics(win = window, doc = document) {
  const configElement = doc.getElementById('jlm-analytics-config');
  const panel = doc.getElementById('jlm-analytics-panel');
  if (!configElement || !panel) return;
  let config;
  try { config = validateAnalyticsConfig(JSON.parse(configElement.textContent)); } catch { return; }
  const pageUrl = publicPageUrl(win.location.href);
  if (!config || !pageUrl || win.top !== win || /noindex/i.test(doc.querySelector('meta[name="robots"]')?.content || '')) return;
  const accept = panel.querySelector('[data-analytics-accept]');
  const refuse = panel.querySelector('[data-analytics-refuse]');
  const close = panel.querySelector('[data-analytics-close]');
  const status = panel.querySelector('[data-analytics-status]');
  const settings = [...doc.querySelectorAll('[data-analytics-settings]')];
  if (!accept || !refuse || !close || !status) return;
  const sourceOrigin = referrerOrigin(doc.referrer);
  let choice = null, tracker = null, script = null, loading = false, opener = null;
  let pageTracked = false, withdrawn = false, loadEpoch = 0;
  try { choice = parseChoice(win.localStorage.getItem(CONSENT_KEY)); } catch { /* No persistent choice: ask again. */ }
  const persist = value => {
    try { win.localStorage.setItem(CONSENT_KEY, JSON.stringify({version:1, value, at:Date.now()})); return true; }
    catch { return false; }
  };
  const show = (visible, focus = false) => {
    panel.hidden = !visible;
    close.hidden = choice === null;
    for (const button of settings) button.setAttribute('aria-expanded', String(visible));
    if (visible && focus) doc.getElementById('jlm-analytics-title')?.focus();
    else if (!visible && opener) { opener.focus(); opener = null; }
  };
  const stop = () => {
    // Close our event gate first, then Matomo's own gate before deleting cookies.
    choice = 'refused'; withdrawn = true; loadEpoch++;
    if (tracker) {
      tracker.forgetConsentGiven();
      tracker.disableHeartBeatTimer();
      tracker.deleteCookies();
      tracker.disableCookies();
    }
    if (script) script.remove();
  };
  const start = () => {
    if (choice !== 'accepted' || tracker || loading || withdrawn) return;
    loading = true;
    const epoch = ++loadEpoch;
    script = doc.createElement('script');
    script.src = new URL('matomo.js', config.baseUrl).href;
    script.async = true;
    script.referrerPolicy = 'no-referrer';
    script.onload = () => {
      if (epoch !== loadEpoch) return;
      loading = false;
      if (choice !== 'accepted' || withdrawn) return;
      try {
        tracker = win.Matomo.getTracker(new URL('matomo.php', config.baseUrl).href, Number(config.siteId));
        tracker.requireConsent();
        tracker.setCookieNamePrefix('_jlm_mt_');
        tracker.setCookiePath('/');
        tracker.setSecureCookie(true);
        tracker.setCookieSameSite('Lax');
        tracker.setVisitorCookieTimeout(CONSENT_DAYS * 86400);
        tracker.setReferralCookieTimeout(CONSENT_DAYS * 86400);
        tracker.disableCampaignParameters();
        tracker.resetUserId();
        tracker.setCustomUrl(pageUrl);
        tracker.setReferrerUrl(sourceOrigin);
        tracker.setDocumentTitle(`JLM Chauffage ${new URL(pageUrl).pathname}`);
        tracker.setCustomRequestProcessing(query => sanitiseRequest(query, pageUrl, sourceOrigin, config.siteId));
        tracker.setConsentGiven();
        if (!pageTracked) { tracker.trackPageView(); pageTracked = true; }
        tracker.enableHeartBeatTimer(30);
      } catch {
        if (tracker) { try { tracker.forgetConsentGiven(); } catch { /* Failed before tracking. */ } }
        tracker = null;
        status.textContent = status.dataset.unavailable;
      }
    };
    script.onerror = () => {
      if (epoch !== loadEpoch) return;
      loading = false; status.textContent = status.dataset.unavailable;
    };
    doc.head.appendChild(script);
  };
  for (const button of settings) {
    button.hidden = false;
    button.addEventListener('click', () => {
      opener = button;
      status.textContent = choice === 'accepted' ? status.dataset.accepted : choice === 'refused' ? status.dataset.refused : '';
      show(true, true);
    });
  }
  accept.addEventListener('click', () => {
    choice = 'accepted';
    const saved = persist(choice);
    status.textContent = saved ? status.dataset.accepted : status.dataset.storage;
    // A withdrawn tracker is never reactivated with an old queue.
    if (withdrawn) {
      if (saved) { win.location.reload(); return; }
      // Storage can be disabled. Keep this explicit agreement in memory only,
      // use a fresh tracker, and invalidate any earlier script load callback.
      tracker = null; script = null; loading = false; withdrawn = false; pageTracked = false;
    }
    show(!saved); start();
  });
  refuse.addEventListener('click', () => {
    const wasRunning = Boolean(tracker || loading);
    stop();
    const saved = persist('refused');
    status.textContent = saved ? status.dataset.refused : status.dataset.storage;
    show(!saved);
    // Ends any Matomo timer/queued request; the next page has no tracker at all.
    if (wasRunning && saved) win.location.reload();
  });
  close.addEventListener('click', () => { if (choice !== null) show(false); });
  panel.addEventListener('keydown', event => { if (event.key === 'Escape' && choice !== null) show(false); });
  doc.addEventListener('click', event => {
    if (choice !== 'accepted' || !tracker || withdrawn) return;
    const link = event.target?.closest?.('a[href]');
    const href = link?.getAttribute('href') || '';
    if (/^tel:/i.test(href)) tracker.trackEvent('Contact', 'telephone');
    else if (/^mailto:/i.test(href)) tracker.trackEvent('Contact', 'email');
  });
  win.addEventListener('jlm:quote-sent', () => {
    if (choice === 'accepted' && tracker && !withdrawn) tracker.trackEvent('Contact', 'demande-transmise-au-service-envoi');
  });
  win.addEventListener('storage', event => {
    if ((event.key === CONSENT_KEY || event.key === null) && choice === 'accepted' && parseChoice(event.newValue) !== 'accepted') {
      stop(); win.location.reload();
    }
  });
  show(choice === null);
  if (choice === 'accepted') start();
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') initialiseAnalytics();
