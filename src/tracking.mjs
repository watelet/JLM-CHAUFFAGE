import {readFileSync} from 'node:fs';
import {validateAnalyticsConfig} from './assets/analytics.js';

const escape = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const copy = JSON.parse(readFileSync(new URL('./content/analytics-copy.json', import.meta.url), 'utf8'));
let active = null;
try {
  active = validateAnalyticsConfig(JSON.parse(readFileSync(new URL('../config/analytics.json', import.meta.url), 'utf8')));
} catch (error) {
  if (error.code !== 'ENOENT') throw new Error('Configuration des statistiques invalide. Vérifiez config/analytics.json.', {cause:error});
}

// Functions remain synchronous so every existing page renderer can use them.
// Only these public fields leave the build: no API, administration or database token.
export function analyticsMarkup(preview = true, config = active, labels = copy) {
  if (preview || !config?.enabled) return '';
  const publicConfig = validateAnalyticsConfig(config);
  const json = JSON.stringify(publicConfig).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return `<link rel="stylesheet" href="/assets/analytics.css">
<section class="analytics-panel" id="jlm-analytics-panel" aria-labelledby="jlm-analytics-title" hidden>
  <h2 id="jlm-analytics-title" tabindex="-1">${escape(labels.title)}</h2>
  <p>${escape(labels.description)}</p>
  <a href="/mentions-legales#donnees-personnelles">${escape(labels.privacyLink)}</a>
  <div class="analytics-choices"><button class="analytics-choice" type="button" data-analytics-accept>${escape(labels.accept)}</button><button class="analytics-choice" type="button" data-analytics-refuse>${escape(labels.refuse)}</button></div>
  <p class="analytics-status" role="status" aria-live="polite" data-analytics-status data-accepted="${escape(labels.statusAccepted)}" data-refused="${escape(labels.statusRefused)}" data-unavailable="${escape(labels.statusUnavailable)}" data-storage="${escape(labels.storageUnavailable)}"></p>
  <button class="analytics-close" type="button" data-analytics-close hidden>${escape(labels.close)}</button>
</section>
<script type="application/json" id="jlm-analytics-config">${json}</script>
<script src="/assets/analytics.js" type="module"></script>`;
}

export function analyticsFooterLink(preview = true, config = active, labels = copy) {
  if (preview || !config?.enabled) return '';
  validateAnalyticsConfig(config);
  return `<button type="button" class="analytics-settings" data-analytics-settings aria-controls="jlm-analytics-panel" aria-expanded="false" hidden>${escape(labels.settingsLink)}</button>`;
}
