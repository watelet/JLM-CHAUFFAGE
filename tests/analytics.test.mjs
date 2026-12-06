import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {analyticsMarkup, analyticsFooterLink} from '../src/tracking.mjs';
import {CONSENT_KEY, CONSENT_DAYS, PUBLIC_PATHS, validateAnalyticsConfig, publicPageUrl, referrerOrigin, parseChoice, sanitiseRequest, initialiseAnalytics} from '../src/assets/analytics.js';

const config = {enabled:true, baseUrl:'https://stats.jlm-chauffage.com/', siteId:'1'};
const remembered = value => JSON.stringify({version:1, value, at:Date.now()});

function fixture({choice = null, href = 'https://www.jlm-chauffage.com/contact?email=private%40example.invalid#secret', noindex = false, configValue = config, storageFails = false} = {}) {
  const scripts = [], requests = [], calls = [], storageReads = [], storageWrites = [], storage = new Map();
  if (choice) storage.set(CONSENT_KEY, choice);
  let focused = null, reloads = 0, trackers = 0;
  const element = name => ({name, hidden:true, textContent:'', attributes:{}, listeners:{}, dataset:{},
    setAttribute(key, value) { this.attributes[key] = value; },
    addEventListener(type, handler) { this.listeners[type] = handler; },
    dispatch(type, data = {}) { return this.listeners[type]?.(data); },
    focus() { focused = name; }, remove() { this.removed = true; }
  });
  const panel = element('panel'), accept = element('accept'), refuse = element('refuse'), close = element('close'), status = element('status'), settings = element('settings'), title = element('title');
  status.dataset = {accepted:'accepted', refused:'refused', unavailable:'unavailable', storage:'storage-unavailable'};
  panel.querySelector = selector => ({'[data-analytics-accept]':accept, '[data-analytics-refuse]':refuse, '[data-analytics-close]':close, '[data-analytics-status]':status})[selector];
  const configuration = {...element('config'), textContent:JSON.stringify(configValue)};
  const doc = {...element('document'),
    referrer:'https://search.example.org/person/private-person?email=private%40example.invalid#secret',
    title:'PRIVATE PERSON private@example.invalid',
    getElementById(id) { return {'jlm-analytics-config':configuration, 'jlm-analytics-panel':panel, 'jlm-analytics-title':title}[id]; },
    querySelector(selector) { assert.equal(selector, 'meta[name="robots"]'); return {content:noindex?'noindex, nofollow':'index, follow'}; },
    querySelectorAll(selector) { assert.equal(selector, '[data-analytics-settings]'); return [settings]; },
    createElement(tag) { assert.equal(tag, 'script'); return element('script'); },
    head:{appendChild(script) { scripts.push(script); }}
  };
  const win = {...element('window'),
    location:{href, reload() { reloads++; }},
    localStorage:{
      getItem(key) { storageReads.push(key); if (storageFails) throw Error('Storage disabled'); return storage.get(key) || null; },
      setItem(key, value) { storageWrites.push({key, value}); if (storageFails) throw Error('Storage disabled'); storage.set(key, value); }
    },
    Matomo:{getTracker(url, siteId) {
      trackers++;
      let processor, consent = false;
      const state = {url, siteId};
      return new Proxy({}, {get(_target, method) { return (...args) => {
        calls.push([method, ...args]);
        if (method === 'setConsentGiven') consent = true;
        if (method === 'forgetConsentGiven' || method === 'requireConsent') consent = false;
        if (method === 'setCustomRequestProcessing') processor = args[0];
        if (method === 'setCustomUrl') state.page = args[0];
        if (method === 'setReferrerUrl') state.source = args[0];
        if ((method === 'trackPageView' || method === 'trackEvent') && consent) {
          const query = new URLSearchParams({idsite:siteId, rec:'1', url:href, urlref:doc.referrer, uid:'PRIVATE PERSON', dimension1:'private@example.invalid', action_name:doc.title, utm_campaign:'PRIVATE CAMPAIGN'});
          if (method === 'trackEvent') { query.set('e_c', args[0]); query.set('e_a', args[1]); }
          requests.push({url, data:processor(query.toString())});
        }
      }; }});
    }}
  };
  win.top = win;
  initialiseAnalytics(win, doc);
  return {win, doc, panel, accept, refuse, close, status, settings, scripts, calls, requests, storage, storageReads, storageWrites,
    get focused() { return focused; }, get reloads() { return reloads; }, get trackers() { return trackers; },
    finishLoad() { scripts.at(-1)?.onload(); },
    clickLink(hrefValue) { doc.dispatch('click', {target:{closest() { return {getAttribute() { return hrefValue; }}; }}}); },
    quote() { win.dispatch('jlm:quote-sent', {detail:{nom:'PRIVATE PERSON', reference:'PRIVATE REFERENCE', email:'private@example.invalid'}}); }
  };
}

test('Configuration inactive par défaut, activation stricte et seulement un hôte HTTPS dédié', () => {
  assert.equal(validateAnalyticsConfig(null), null);
  assert.equal(validateAnalyticsConfig({enabled:false}), null);
  assert.deepEqual(validateAnalyticsConfig({...config, token_auth:'PRIVATE TOKEN'}), config);
  for (const invalid of [
    {...config, enabled:'true'}, {...config, siteId:0}, {...config, siteId:'1<script>'},
    {...config, baseUrl:'http://stats.jlm-chauffage.com/'},
    {...config, baseUrl:'https://stats.jlm-chauffage.com.evil.invalid/'},
    {...config, baseUrl:'https://user:password@stats.jlm-chauffage.com/'},
    {...config, baseUrl:'https://stats.jlm-chauffage.com:444/'},
    {...config, baseUrl:'https://stats.jlm-chauffage.com/path/'},
    {...config, baseUrl:'https://stats.jlm-chauffage.com/?token_auth=secret'}
  ]) assert.throws(() => validateAnalyticsConfig(invalid));
});

test('Aucun balisage en aperçu ou sans activation, aucun secret exporté au navigateur', () => {
  assert.equal(analyticsMarkup(true, config), '');
  assert.equal(analyticsFooterLink(true, config), '');
  assert.equal(analyticsMarkup(false, null), '');
  assert.equal(analyticsFooterLink(false, {enabled:false}), '');
  const markup = analyticsMarkup(false, {...config, token_auth:'PRIVATE TOKEN', password:'PRIVATE PASSWORD'});
  assert.equal(typeof markup, 'string');
  assert.match(markup, /type="application\/json"/);
  assert.match(markup, /data-analytics-accept/);
  assert.match(markup, /data-analytics-refuse/);
  assert.equal((markup.match(/class="analytics-choice"/g) || []).length, 2);
  assert.doesNotMatch(markup, /PRIVATE|matomo\.js|<iframe|token_auth/);
  assert.match(analyticsFooterLink(false, config), /data-analytics-settings/);
});

test('Les 17 routes historiques sont autorisées, les chemins privés et paramètres ne le sont pas', async () => {
  const registry = JSON.parse(await readFile(new URL('../src/content/page-registry.json', import.meta.url)));
  assert.deepEqual([...PUBLIC_PATHS].sort(), registry.pages.map(page => page.path).sort());
  assert.equal(publicPageUrl('https://jlm-chauffage.com/contact?email=private@example.invalid#nom'), 'https://www.jlm-chauffage.com/contact');
  for (const suffix of ['/admin', '/api/contact.php', '/private/nom', '/404', '/contact/private-person']) assert.equal(publicPageUrl('https://www.jlm-chauffage.com' + suffix), null);
  assert.equal(publicPageUrl('https://preview.jlm-chauffage.com/'), null);
  assert.equal(publicPageUrl('http://www.jlm-chauffage.com/'), null);
  assert.equal(referrerOrigin('https://search.example.org/person/name?q=secret'), 'https://search.example.org/');
  assert.equal(referrerOrigin('https://private:password@search.example.org/'), '');
});

test('Avant choix et après refus initial : aucun chargement Matomo, aucune collecte', () => {
  const f = fixture();
  assert.equal(f.panel.hidden, false);
  assert.equal(f.settings.hidden, false);
  assert.deepEqual(f.storageReads, [CONSENT_KEY]);
  assert.equal(f.storageWrites.length, 0);
  f.clickLink('tel:PRIVATE NUMBER'); f.quote();
  assert.equal(f.scripts.length, 0);
  assert.equal(f.calls.length, 0);
  f.refuse.dispatch('click');
  f.clickLink('mailto:private@example.invalid'); f.quote();
  assert.equal(f.scripts.length, 0);
  assert.equal(f.trackers, 0);
  assert.equal(f.requests.length, 0);
  assert.equal(parseChoice(f.storage.get(CONSENT_KEY)), 'refused');
  assert.equal(f.panel.hidden, true);
});

test('Accord : chargement différé et aucun champ, référence, titre ou paramètre privé transmis', () => {
  const f = fixture(); f.accept.dispatch('click');
  assert.equal(f.scripts.length, 1);
  assert.equal(f.scripts[0].src, 'https://stats.jlm-chauffage.com/matomo.js');
  assert.equal(f.scripts[0].referrerPolicy, 'no-referrer');
  assert.equal(f.requests.length, 0);
  f.finishLoad(); f.clickLink('tel:PRIVATE NUMBER'); f.clickLink('mailto:private@example.invalid'); f.quote();
  assert.equal(f.requests.length, 4);
  assert.deepEqual(f.calls.filter(call => call[0] === 'trackEvent').map(call => call.slice(1)), [
    ['Contact', 'telephone'], ['Contact', 'email'], ['Contact', 'demande-transmise-au-service-envoi']
  ]);
  for (const request of f.requests) {
    const data = new URLSearchParams(request.data);
    assert.equal(data.get('url'), 'https://www.jlm-chauffage.com/contact');
    assert.equal(data.get('urlref'), 'https://search.example.org/');
    assert.equal(data.get('action_name'), 'JLM Chauffage /contact');
    assert.doesNotMatch(decodeURIComponent(request.data), /PRIVATE|private|secret|utm_|dimension|uid=/);
  }
  assert.ok(f.calls.findIndex(call => call[0] === 'requireConsent') < f.calls.findIndex(call => call[0] === 'trackPageView'));
  assert.ok(f.calls.some(call => call[0] === 'disableCampaignParameters'));
});

test('Retrait : arrêt immédiat, suppression des cookies Matomo et rechargement sans traqueur', () => {
  const f = fixture({choice:remembered('accepted')}); f.finishLoad();
  f.settings.dispatch('click');
  assert.equal(f.focused, 'title');
  f.refuse.dispatch('click');
  const count = f.requests.length;
  f.clickLink('tel:PRIVATE NUMBER'); f.quote();
  assert.equal(f.requests.length, count);
  assert.deepEqual(f.calls.slice(-4).map(call => call[0]), ['forgetConsentGiven', 'disableHeartBeatTimer', 'deleteCookies', 'disableCookies']);
  assert.equal(f.reloads, 1);
  assert.equal(parseChoice(f.storage.get(CONSENT_KEY)), 'refused');
  const reloaded = fixture({choice:f.storage.get(CONSENT_KEY)});
  assert.equal(reloaded.scripts.length, 0);
});

test('Refus pendant le chargement : une réponse tardive ne peut pas commencer la collecte', () => {
  const f = fixture(); f.accept.dispatch('click'); f.refuse.dispatch('click'); f.finishLoad();
  assert.equal(f.trackers, 0);
  assert.equal(f.requests.length, 0);
  assert.equal(f.reloads, 1);
  assert.equal(f.scripts[0].removed, true);
});

test('Un retrait dans un autre onglet arrête aussi le traqueur courant', () => {
  const f = fixture({choice:remembered('accepted')}); f.finishLoad();
  f.win.dispatch('storage', {key:CONSENT_KEY, newValue:remembered('refused')});
  const count = f.requests.length; f.quote();
  assert.equal(f.requests.length, count);
  assert.equal(f.reloads, 1);
  assert.ok(f.calls.some(call => call[0] === 'deleteCookies'));
});

test('Un choix expiré, modifié ou futur ne vaut jamais consentement', () => {
  const now = Date.now();
  for (const raw of ['invalid', '{}', JSON.stringify({version:1,value:'yes',at:now}), JSON.stringify({version:1,value:'accepted',at:now+60000}), JSON.stringify({version:1,value:'accepted',at:now-CONSENT_DAYS*86400000})]) {
    assert.equal(parseChoice(raw, now), null);
    const f = fixture({choice:raw}); assert.equal(f.scripts.length, 0); assert.equal(f.panel.hidden, false);
  }
});

test('Aperçu, administration et hôte étranger : aucune lecture du choix ni appel réseau', () => {
  for (const options of [{noindex:true}, {href:'https://www.jlm-chauffage.com/admin/'}, {href:'https://preview.jlm-chauffage.com/'}, {configValue:{...config, baseUrl:'https://evil.invalid/'}}]) {
    const f = fixture({...options, choice:remembered('accepted')});
    assert.equal(f.storageReads.length, 0);
    assert.equal(f.scripts.length, 0);
    assert.equal(f.trackers, 0);
  }
});

test('Échec du stockage ou chargement Matomo : le site reste utilisable et aucun faux succès', () => {
  const f = fixture({storageFails:true}); f.accept.dispatch('click');
  assert.equal(f.panel.hidden, false);
  assert.equal(f.status.textContent, 'storage-unavailable');
  f.scripts[0].onerror();
  assert.equal(f.requests.length, 0);
  assert.equal(f.status.textContent, 'unavailable');
  f.refuse.dispatch('click'); f.quote();
  assert.equal(f.requests.length, 0);
});

test('Sans stockage disponible, un nouvel accord explicite ne réactive pas un ancien chargement', () => {
  const f = fixture({storageFails:true});
  f.accept.dispatch('click');
  const earlierScript = f.scripts[0];
  f.refuse.dispatch('click');
  f.accept.dispatch('click');
  assert.equal(f.scripts.length, 2);
  earlierScript.onload();
  assert.equal(f.trackers, 0);
  f.finishLoad();
  assert.equal(f.trackers, 1);
  assert.equal(f.requests.length, 1);
  assert.equal(f.reloads, 0);
});

test('Filtre final : seuls les paramètres techniques et événements génériques autorisés sortent', () => {
  const query = new URLSearchParams({idsite:'987', rec:'1', uid:'private@example.invalid', _id:'0123456789abcdef', res:'1280x720', url:'https://other.invalid/private', urlref:'https://search.invalid/private', _ref:'https://search.invalid/private', action_name:'PRIVATE NAME', cvar:'PRIVATE', dimension1:'PRIVATE', token_auth:'PRIVATE', e_c:'Contact', e_a:'telephone', e_n:'PRIVATE NUMBER', utm_campaign:'PRIVATE'});
  const result = new URLSearchParams(sanitiseRequest(query.toString(), 'https://www.jlm-chauffage.com/', 'https://search.invalid/', '1'));
  assert.equal(result.get('idsite'), '1');
  assert.equal(result.get('_id'), '0123456789abcdef');
  assert.equal(result.get('res'), '1280x720');
  assert.equal(result.get('e_a'), 'telephone');
  assert.equal(result.get('_ref'), 'https://search.invalid/');
  assert.doesNotMatch(decodeURIComponent(result.toString()), /PRIVATE|private|token_auth|utm_campaign|e_n=|uid=|dimension/);
});
