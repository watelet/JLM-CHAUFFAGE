import test from 'node:test';
import assert from 'node:assert/strict';
import {request} from 'node:http';
import {startAuditServer} from '../scripts/audit-local.mjs';
import {lighthouseVersion, metrics, requireHostedRunner, summarizeRuns} from '../scripts/performance.mjs';

test('Lighthouse ne démarre pas dans le navigateur local ou sur un runner personnel', () => {
  assert.throws(() => requireHostedRunner({}, 'darwin'));
  assert.throws(() => requireHostedRunner({GITHUB_ACTIONS:'true', RUNNER_ENVIRONMENT:'self-hosted'}, 'linux'));
  assert.throws(() => requireHostedRunner({GITHUB_ACTIONS:'true', RUNNER_ENVIRONMENT:'github-hosted'}, 'darwin'));
  assert.doesNotThrow(() => requireHostedRunner({GITHUB_ACTIONS:'true', RUNNER_ENVIRONMENT:'github-hosted'}, 'linux'));
});

test('Une médiane ne masque ni une donnée absente ni un seuil franchi avant arrondi', () => {
  const good = {performance:91, accessibility:95, seo:100, lcp:2400, cls:0.08, tbt:150};
  const noisy = {...good, lcp:7000, tbt:500};
  assert.equal(summarizeRuns([good, noisy, good]).passed, true);
  assert.equal(summarizeRuns([good, {...good, performance:89.999}, {...good, performance:89.999}]).passed, false);
  assert.throws(() => summarizeRuns([good, good]));
  assert.throws(() => summarizeRuns([good, good, {...good, cls:undefined}]));
});

test('Un rapport vide, hors cible ou en erreur ne valide jamais les seuils', () => {
  const url = 'http://127.0.0.1:8767/contact';
  const lhr = {lighthouseVersion, requestedUrl:url, finalDisplayedUrl:url, categories:{performance:{score:0.91}, accessibility:{score:1}, seo:{score:1}}, audits:{'largest-contentful-paint':{numericValue:2300}, 'cumulative-layout-shift':{numericValue:0.03}, 'total-blocking-time':{numericValue:100}}};
  assert.equal(metrics(lhr, url).performance, 91);
  assert.throws(() => metrics({...lhr, finalDisplayedUrl:'https://www.jlm-chauffage.com/contact'}, url));
  assert.throws(() => metrics({...lhr, runtimeError:{code:'NO_FCP'}}, url));
  assert.throws(() => metrics({...lhr, audits:{}}, url));
  assert.throws(() => metrics({...lhr, categories:{...lhr.categories, seo:{score:null}}}, url));
});

test('La fixture sert le rendu final uniquement en boucle locale et refuse tout envoi', async () => {
  const instance = await startAuditServer();
  try {
    assert.equal(instance.server.address().address, '127.0.0.1');
    for (const route of ['/', '/climatisation', '/contact']) {
      const response = await fetch(instance.origin + route);
      assert.equal(response.status, 200);
      const html = await response.text();
      assert.ok(html.includes('name="robots" content="index, follow"'));
      assert.ok(!html.includes('Version de travail'));
      assert.match(response.headers.get('content-security-policy'), /connect-src 'self'/);
      if (route === '/contact') assert.match(html, /action="\/api\/contact.php"/);
    }
    const refused = await fetch(instance.origin + '/api/contact.php', {method:'POST', body:'{"message":"TEST LOCAL SANS ENVOI"}'});
    assert.equal(refused.status, 503);
    assert.equal((await refused.json()).ok, false);
    for (const route of ['/private/contact.php', '/config/release.json', '/.git/config', '/api/contact-lib.php', '/inconnue']) assert.equal((await fetch(instance.origin + route)).status, 404);
    const redirect = await fetch(instance.origin + '/home', {redirect:'manual'});
    assert.equal(redirect.status, 301);
    assert.equal(redirect.headers.get('location'), '/');
    const foreignHost = await new Promise((accept, reject) => {
      const call = request(instance.origin, {headers:{Host:'www.jlm-chauffage.com'}}, response => { response.resume(); response.on('end', () => accept(response.statusCode)); });
      call.on('error', reject); call.end();
    });
    assert.equal(foreignHost, 421);
  } finally { await instance.close(); }
});
