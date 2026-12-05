import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {appendFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {startAuditServer} from './audit-local.mjs';

const exec = promisify(execFile);
export const lighthouseVersion = '13.7.0';
export const auditRoutes = ['/', '/climatisation', '/contact'];
export const passes = 3;
export const limits = {performance:90, accessibility:95, seo:95, lcp:2500, cls:0.1, tbt:200};
const minimums = new Set(['performance', 'accessibility', 'seo']);

export function requireHostedRunner(env = process.env, platform = process.platform) {
  if (env.GITHUB_ACTIONS !== 'true' || env.RUNNER_ENVIRONMENT !== 'github-hosted' || platform !== 'linux') {
    throw Error('Lighthouse est réservé au runner Linux hébergé par GitHub ; aucun navigateur utilisateur ne sera lancé.');
  }
}

export function metrics(lhr, expectedUrl) {
  if (lhr.runtimeError) throw Error(`Lighthouse : ${lhr.runtimeError.code || 'erreur de mesure'}`);
  if (lhr.lighthouseVersion !== lighthouseVersion) throw Error('Version Lighthouse inattendue.');
  if (lhr.requestedUrl !== expectedUrl || (lhr.finalDisplayedUrl || lhr.finalUrl) !== expectedUrl) throw Error('La page mesurée a quitté son URL locale prévue.');
  const result = {
    performance:lhr.categories?.performance?.score,
    accessibility:lhr.categories?.accessibility?.score,
    seo:lhr.categories?.seo?.score,
    lcp:lhr.audits?.['largest-contentful-paint']?.numericValue,
    cls:lhr.audits?.['cumulative-layout-shift']?.numericValue,
    tbt:lhr.audits?.['total-blocking-time']?.numericValue,
  };
  for (const [key, value] of Object.entries(result)) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || (minimums.has(key) && value > 1)) throw Error(`Mesure ${key} absente ou invalide.`);
    if (minimums.has(key)) result[key] = value * 100;
  }
  return result;
}

export function summarizeRuns(runs) {
  if (runs.length !== passes) throw Error('Trois passages réussis sont nécessaires par page.');
  const medians = {};
  for (const key of Object.keys(limits)) {
    const values = runs.map(run => run[key]);
    if (values.some(value => typeof value !== 'number' || !Number.isFinite(value) || value < 0)) throw Error(`Mesure ${key} absente ou invalide.`);
    medians[key] = values.sort((a,b) => a-b)[1];
  }
  const failures = Object.entries(limits).filter(([key, threshold]) => minimums.has(key) ? medians[key] < threshold : medians[key] > threshold).map(([key]) => key);
  return {medians, failures, passed:failures.length === 0};
}

export function markdownSummary(summary) {
  const lines = ['## Lighthouse — mesure locale CI', '', '**Ce résultat ne valide ni le futur hébergement, ni le HTTPS public, ni la réception des devis.**', '', `Lighthouse ${summary.lighthouseVersion} · ${summary.chromeVersion} · Node ${summary.nodeVersion} · ${passes} passages mobiles par page.`, '', '| Page | Performance ≥90 | Accessibilité ≥95 | SEO ≥95 | LCP ≤2 500 ms | CLS ≤0,1 | TBT ≤200 ms | Résultat |', '|---|---:|---:|---:|---:|---:|---:|---|'];
  for (const page of summary.pages) {
    const m = page.medians;
    lines.push(m ? `| ${page.route} | ${m.performance.toFixed(1)} | ${m.accessibility.toFixed(1)} | ${m.seo.toFixed(1)} | ${m.lcp.toFixed(0)} | ${m.cls.toFixed(4)} | ${m.tbt.toFixed(0)} | ${page.passed ? 'Conforme' : 'Échec : '+page.failures.join(', ')} |` : `| ${page.route} | — | — | — | — | — | — | Mesure incomplète |`);
  }
  lines.push('', 'Médianes calculées séparément pour chaque indicateur ; seuils évalués sur les valeurs non arrondies. Les neuf rapports conservent les passages individuels.', '', 'Simulation mobile Lighthouse (réseau et CPU ralentis), cache remis à zéro ; serveur Node en mémoire sur 127.0.0.1, compression gzip et ressources locales. Ce n’est pas un test Apache/PHP, un test TLS, une mesure utilisateurs réels ou un audit d’accessibilité manuel.', '', 'Les versions du runner peuvent évoluer : comparer aussi Chrome, Node et l’image Ubuntu consignés dans `summary.json`.');
  if (summary.pages.some(page => page.errors.length)) lines.push('', '### Mesures impossibles', '', ...summary.pages.flatMap(page => page.errors.map(error => `- ${page.route}, passage ${error.pass} : ${error.message}`)));
  return lines.join('\n') + '\n';
}

export async function runPerformance() {
  requireHostedRunner();
  const chromePath = process.env.CHROME_PATH;
  if (!chromePath?.startsWith('/')) throw Error('CHROME_PATH doit désigner le Chrome du runner.');
  const output = resolve('.local/performance');
  await mkdir(output, {recursive:true});
  const chromeVersion = (await exec(chromePath, ['--version'])).stdout.trim();
  const packagePath = new URL('./performance-deps/node_modules/lighthouse/package.json', import.meta.url);
  const installed = JSON.parse(await readFile(packagePath, 'utf8'));
  if (installed.version !== lighthouseVersion) throw Error('Installer les dépendances verrouillées avant la mesure.');
  const cli = new URL('./performance-deps/node_modules/lighthouse/cli/index.js', import.meta.url);
  const instance = await startAuditServer();
  const summary = {
    scope:'local-ci-fixture-not-a-production-acceptance',
    lighthouseVersion, chromeVersion, nodeVersion:process.version,
    runnerImage:process.env.ImageOS || null, runnerImageVersion:process.env.ImageVersion || null,
    commit:process.env.GITHUB_SHA || null, origin:instance.origin, passes,
    settings:{formFactor:'mobile', throttlingMethod:'simulate', rttMs:150, throughputKbps:1638.4, cpuSlowdownMultiplier:4, width:412, height:823, deviceScaleFactor:1.75},
    limits, pages:[], passed:false,
  };
  const chromeFlags = '--headless --no-sandbox --disable-dev-shm-usage --disable-background-networking --host-resolver-rules="MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"';
  try {
    for (const route of auditRoutes) {
      const page = {route, runs:[], errors:[], medians:null, failures:[], passed:false};
      const url = instance.origin + route;
      for (let pass = 1; pass <= passes; pass++) {
        const prefix = resolve(output, `${route === '/' ? 'accueil' : route.slice(1)}-${pass}`);
        console.log(`Lighthouse local : ${route}, passage ${pass}/${passes}`);
        try {
          await exec(process.execPath, [fileURLToPath(cli), url, '--quiet', '--only-categories=performance,accessibility,seo', '--form-factor=mobile', '--throttling-method=simulate', '--throttling.rttMs=150', '--throttling.throughputKbps=1638.4', '--throttling.cpuSlowdownMultiplier=4', '--screenEmulation.mobile=true', '--screenEmulation.width=412', '--screenEmulation.height=823', '--screenEmulation.deviceScaleFactor=1.75', '--locale=fr', '--output=json', '--output=html', `--output-path=${prefix}`, `--chrome-flags=${chromeFlags}`, '--blocked-url-patterns=https://*', '--blocked-url-patterns=http://*.jlm-chauffage.com/*', '--blocked-url-patterns=http://jlm-chauffage.com/*', '--blocked-url-patterns=http://*.jlm-chauffage.fr/*'], {timeout:180000, maxBuffer:4*1024*1024, env:{...process.env, CHROME_PATH:chromePath}});
          const lhr = JSON.parse(await readFile(prefix + '.report.json', 'utf8'));
          page.runs.push(metrics(lhr, url));
        } catch (error) {
          page.errors.push({pass, message:String(error.message).split('\n')[0].slice(0, 500)});
        }
      }
      if (page.runs.length === passes) Object.assign(page, summarizeRuns(page.runs));
      summary.pages.push(page);
    }
    summary.passed = summary.pages.length === auditRoutes.length && summary.pages.every(page => page.passed);
    const markdown = markdownSummary(summary);
    await writeFile(resolve(output, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
    await writeFile(resolve(output, 'summary.md'), markdown);
    if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, markdown);
    console.log(markdown);
  } finally { await instance.close(); }
  return summary;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try { const result = await runPerformance(); if (!result.passed) process.exitCode = 1; }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
