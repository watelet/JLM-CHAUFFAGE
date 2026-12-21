import { readFile } from 'node:fs/promises';
import { resolveMedia } from './media.mjs';
import { analyticsMarkup, analyticsFooterLink } from './tracking.mjs';
import { normalizeFraming, framingStyle } from './admin/image-framing.js';

export const origin = 'https://www.jlm-chauffage.com';
export const esc = value => String(value ?? '').replace(/[&<>"']/g, x => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const readContent = async name => JSON.parse(await readFile(new URL(`./content/${name}`, import.meta.url), 'utf8'));
export const registry = (await readContent('page-registry.json')).pages;
export const paths = registry.map(page => page.path);
export const priority = await Promise.all(registry.filter(page => page.file.startsWith('pages/')).map(async entry => {
  const page = await readContent(entry.file);
  if (page.path !== entry.path || page.kind !== entry.kind) throw new Error(`Identité de page modifiée : ${entry.file}`);
  const ids = page.sections.map(section => section.id);
  if (new Set(ids).size !== ids.length || entry.anchors.some(id => !ids.includes(id))) throw new Error(`Ancres historiques manquantes : ${entry.path}`);
  return page;
}));
export const siteContent = await readContent('site-content.json');
export const homeContent = await readContent('home.json');
export const contactContent = await readContent('contact-page.json');
export const systemContent = await readContent('system-pages.json');
const siteSettings = await readContent('site-settings.json');
const business = siteContent.business;
const labels = siteContent.labels;
const multiline = value => esc(value).replace(/\r?\n/g, '<br>');
const phoneHref = () => `tel:${business.telephone}`;
const emailHref = () => `mailto:${business.email}`;

/** Only navigational addresses are accepted; editorial values never become executable HTML. */
export function localLink(value) {
  const path = String(value ?? '');
  if (/[\u0000-\u0020\u007f]/.test(path)) throw new Error(`Lien invalide : ${path}`);
  if (path.startsWith(origin + '/')) return localLink(path.slice(origin.length));
  if (/^(https?:\/\/|mailto:|tel:)/.test(path)) return path;
  if (path.startsWith('#')) return path;
  if (/^\/(?!\/)/.test(path)) {
    const clean = path.split(/[?#]/)[0];
    if (paths.includes(clean) || clean.startsWith('/assets/')) return path;
    throw new Error(`Adresse interne non déclarée : ${path}`);
  }
  throw new Error(`Protocole de lien non autorisé : ${path}`);
}
function anchor(link, className = '') {
  return `<a${className ? ` class="${esc(className)}"` : ''} href="${esc(localLink(link.href))}">${esc(link.label)}</a>`;
}
function imageTag(input, { hero = false, lazy = true, context, cardIndex, sizes = '(max-width: 800px) calc(100vw - 40px), (max-width: 1100px) 50vw, 600px' } = {}) {
  const image = resolveMedia(input);
  const width = Number(image.width), height = Number(image.height);
  if (!Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0) throw new Error(`Dimensions manquantes ou invalides pour ${image.src}`);
  if (!/^\/assets\/[a-zA-Z0-9_./-]+\.(?:png|jpe?g|webp|avif)$/i.test(image.src) || image.src.includes('..')) throw new Error(`Image locale invalide : ${image.src}`);
  const variants = image.srcset?.length ? ` srcset="${esc(image.srcset.map(item => `${item.src} ${item.width}w`).join(', '))}" sizes="${esc(sizes)}"` : '';
  const adjusted = normalizeFraming(image, {context,cardIndex}).explicit || image.fit === 'contain' || Boolean(image.position);
  const style = adjusted ? ` style="${esc(Object.entries(framingStyle(image, {context,cardIndex})).map(([key,value]) => `${key.replace(/[A-Z]/g,letter=>'-'+letter.toLowerCase())}:${value}`).join(';'))}"` : '';
  return `<img src="${esc(image.src)}" width="${width}" height="${height}" alt="${esc(image.alt)}"${variants}${image.position ? ` data-position="${esc(image.position)}"` : ''}${style}${hero ? ' loading="eager" decoding="async" fetchpriority="high"' : lazy ? ' loading="lazy" decoding="async"' : ' decoding="async"'}>`;
}
function mediaFigure(image, options = {}) {
  const fit = image.fit === 'contain' ? 'contain' : 'cover';
  const frame = `<span class="media-frame">${imageTag(image, {context:options.hero?'hero':'gallery',...options})}</span>`;
  return `<figure class="media-figure media-figure--${fit}${options.hero ? ' media-figure--hero' : ''}">${image.href ? `<a class="media-link" href="${esc(localLink(image.href))}">${frame}</a>` : frame}${image.caption ? `<figcaption>${esc(image.caption)}</figcaption>` : ''}</figure>`;
}
function mediaGrid(images, { home = false } = {}) {
  if (!images?.length) return '';
  const columns = Math.min(images.length, 3);
  const sizes = home
    ? `(max-width: 800px) calc(100vw - 40px), (max-width: 1100px) calc((100vw - ${64 + (columns - 1) * 24}px) / ${columns}), ${Math.ceil((1200 - (columns - 1) * 24) / columns)}px`
    : images.length === 1
      ? '(max-width: 800px) calc(100vw - 40px), (max-width: 1100px) calc(100vw - 444px), 820px'
      : '(max-width: 800px) calc(100vw - 40px), (max-width: 1100px) calc((100vw - 468px) / 2), 398px';
  return `<div class="media-grid media-grid--${columns}${images.length === 1 ? ' media-grid--single' : ''}">${images.map(image => mediaFigure(image, { sizes })).join('')}</div>`;
}
function mediaGallery(gallery, { home = false } = {}) {
  if (!gallery?.images?.length) return '';
  const heading = gallery.title ? `<h2 id="media-gallery-title">${esc(gallery.title)}</h2>` : '';
  const intro = gallery.intro ? `<p>${esc(gallery.intro)}</p>` : '';
  const content = `${heading || intro ? `<div class="media-gallery-heading">${heading}${intro}</div>` : ''}${mediaGrid(gallery.images, { home })}`;
  return `<section class="media-gallery${home ? ' media-gallery--home section-space' : ''}"${heading ? ' aria-labelledby="media-gallery-title"' : ''}>${home ? `<div class="container">${content}</div>` : content}</section>`;
}
function servicesMenuMarkup(link, menu) {
  const groups = menu.groups.map((group,index) => `<section class="services-menu-group" aria-labelledby="services-group-${index+1}"><h3 id="services-group-${index+1}">${esc(group.heading)}</h3><ul>${group.links.map(item => `<li>${anchor(item)}</li>`).join('')}</ul></section>`).join('');
  return `<div class="services-nav">${anchor(link,'services-overview')}<button class="services-toggle" type="button" aria-expanded="false" aria-controls="services-menu-panel"><span>${esc(link.label)}</span><span class="services-chevron" aria-hidden="true"></span></button><div class="services-menu" id="services-menu-panel" aria-labelledby="services-menu-title" hidden><div class="services-menu-heading"><h2 id="services-menu-title">${esc(menu.heading)}</h2><button class="services-close" type="button" aria-label="${esc(menu.closeLabel)}"><span aria-hidden="true">×</span></button></div><div class="services-menu-columns">${groups}</div><div class="services-menu-footer">${anchor(menu.overview,'services-all')}<p class="services-menu-project">${esc(menu.footerText)} ${anchor(menu.footerLink)}</p></div></div></div>`;
}
function headerMarkup() {
  const { brand, header } = siteContent;
  let servicesPlaced = false;
  const navigationLinks = header.links.map(link => {
    if (!servicesPlaced && link.href === '/prestations' && header.servicesMenu) {
      servicesPlaced = true;
      return servicesMenuMarkup(link,header.servicesMenu);
    }
    return anchor(link);
  }).join('');
  return `<header class="header"><div class="container header-inner"><a class="brand" href="/" aria-label="${esc(brand.homeAriaLabel)}"><span class="logo-frame">${imageTag(brand.headerLogo, { lazy: false, context: 'logo', sizes: '208px' })}</span></a><button class="menu-toggle" aria-expanded="false" aria-controls="navigation"><span class="menu-bars" aria-hidden="true"></span><span>${esc(header.menuLabel)}</span></button><nav class="navigation" id="navigation" aria-label="${esc(header.navigationLabel)}">${navigationLinks}${anchor(header.action, 'button button-small')}</nav></div></header>`;
}
const privateLink = '<a href="/espace-prive.php" rel="nofollow" aria-label="Espace privé HydroPlan"><svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px; margin-right:5px"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3M12 14v3"/></svg>Espace privé</a>';

function footerMarkup(preview) {
  const { brand, footer } = siteContent;
  return `<footer class="footer"><div class="container footer-main"><a class="brand" href="#haut" aria-label="${esc(brand.backTopAriaLabel)}"><span class="logo-frame">${imageTag(brand.footerLogo, { context: 'footer-logo', sizes: '208px' })}</span></a><p>${multiline(footer.description)}<br><strong>${esc(footer.emphasis)}</strong></p><nav aria-label="${esc(footer.navigationLabel)}">${footer.links.map(link => anchor(link)).join('')}</nav></div><div class="container footer-bottom"><span>${esc(footer.copyright)}</span>${privateLink}${analyticsFooterLink(preview)}</div></footer>`;
}
export function pageShell({ title, description, path, body, preview = true, contact = false, noindex = false }) {
  const canonical = origin + path;
  const verification = `<meta name="google-site-verification" content="${esc(siteSettings.googleSiteVerification)}">`;
  const schema = JSON.stringify({'@context':'https://schema.org','@type':'HVACBusiness','@id':origin+'/#entreprise',name:business.name,url:origin+'/',telephone:business.telephone,email:business.email,logo:origin+resolveMedia(siteContent.brand.headerLogo).src,address:{'@type':'PostalAddress',...business.address}}).replace(/</g,'\\u003c');
  const start = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(description)}"><meta name="robots" content="${preview||noindex?'noindex, nofollow':'index, follow'}">${verification}<link rel="canonical" href="${esc(canonical)}"><meta property="og:type" content="website"><meta property="og:locale" content="fr_FR"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(canonical)}"><script src="/assets/navigation.js"></script>`;
  if(path==='/') return `${start}${homeHead}<script type="application/ld+json">${schema}</script></head><body id="haut">${preview?'<div class="prototype-note">Version de travail · Site de test non publié</div>':''}${body}${analyticsMarkup(preview)}</body></html>`;
  return `${start}<link rel="stylesheet" href="/assets/styles.css"><link rel="stylesheet" href="/assets/pages.css"><link rel="stylesheet" href="/assets/illustrations.css">${contact?'<script src="/assets/contact.js" type="module"></script>':''}<script type="application/ld+json">${schema}</script></head><body id="haut"><a class="skip-link" href="#contenu">${esc(labels.skipLink)}</a>${preview?'<div class="prototype-note">Version de travail · Site de test non publié</div>':''}<div class="topline"><div class="container"><span>${esc(siteContent.topline)}</span><a href="${esc(phoneHref())}">${esc(business.phoneDisplay)}</a></div></div>${headerMarkup()}${body}${footerMarkup(preview)}<div class="mobile-actions" aria-label="${esc(labels.mobileActions)}"><a href="${esc(phoneHref())}">${esc(labels.call)}</a><a href="/contact">${esc(labels.quote)}</a></div>${analyticsMarkup(preview)}</body></html>`;
}

const homeHead = `<link rel="preload" href="/assets/simulateur/fonts/DMSans_700Bold.woff" as="font" type="font/woff" crossorigin>
<link rel="stylesheet" href="/assets/accueil.css">
<script defer src="/assets/calcul-chauffage.js"></script><script defer src="/assets/accueil.js"></script>`;
const homeIcons = `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" class="icons"><defs>
<symbol id="pin" viewBox="0 0 24 24"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1116 0Z"/><circle cx="12" cy="10" r="2.7"/></symbol>
<symbol id="phone" viewBox="0 0 24 24"><path d="M5 3h3l2 5-2.6 2.4a15 15 0 006.2 6.2L16 14l5 2v3c0 1.6-.9 2.5-2.6 2.2C10 20 4 14 2.8 5.6 2.5 4 3.4 3 5 3Z"/></symbol>
<symbol id="mail" viewBox="0 0 24 24"><rect x="2" y="4.5" width="20" height="15" rx="2"/><path d="m3 6 9 7 9-7"/></symbol>
<symbol id="calc" viewBox="0 0 24 24"><rect x="4" y="2" width="16" height="20" rx="2.3"/><path d="M8 6h8v3H8zM8 13h.12M12 13h.12M16 13h.12M8 17h.12M12 17h.12M16 17h.12" stroke-width="2"/></symbol>
<symbol id="check" viewBox="0 0 24 24"><path d="m4.5 12 5 5L20 6.5" stroke-width="2.7"/></symbol>
<symbol id="house" viewBox="0 0 24 24"><path d="m2 11 10-8.5L22 11m-17-2v12h14V9M9.5 21v-7h5v7"/></symbol>
<symbol id="flat" viewBox="0 0 24 24"><path d="M2 21h20M4 21V3h11v18M15 9h5v12M8 7h.5M11 7h.5M8 11h.5M11 11h.5M8 15h.5M11 15h.5"/></symbol>
<symbol id="down" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></symbol>
<symbol id="menu" viewBox="0 0 24 24"><path d="M2 5h20M2 12h20M2 19h20"/></symbol>
<symbol id="close" viewBox="0 0 24 24"><path d="M5 5l14 14m0-14L5 19"/></symbol>
<symbol id="leaf" viewBox="0 0 24 24"><path d="M5.5 18C-2 4 13 6 21 2c1 16-6 21-15.5 16ZM2 22l13-13"/></symbol>
<symbol id="euro" viewBox="0 0 24 24"><path d="M19 5a8.6 8.6 0 0 0-5.3-2C4.3 3 4.3 21 13.7 21c2 0 3.8-.7 5.3-2M3 10h12M3 14h10"/></symbol>
<symbol id="chart" viewBox="0 0 24 24"><path d="M3 3v18h18M8 16v-4m5 4V5m5 11V9" stroke-width="2"/></symbol>
<symbol id="sliders" viewBox="0 0 24 24"><path d="M3 6h3m5 0h10M3 12h10m5 0h3M3 18h4m5 0h9"/><circle cx="8.5" cy="6" r="2.2"/><circle cx="15.5" cy="12" r="2.2"/><circle cx="9.5" cy="18" r="2.2"/></symbol>
<symbol id="clock" viewBox="0 0 24 24"><path d="M3 4v6h6M3 10a9 9 0 1 1 1 7M12 7v5l3 2"/></symbol>
<symbol id="file" viewBox="0 0 24 24"><path d="M5 2h10l4 4v16H5ZM14 2v5h5M9 11h6m-6 4h6"/></symbol>
<symbol id="lock" viewBox="0 0 24 24"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></symbol>
</defs></svg>`;
const simulator = `<div class="soft"><noscript>Activez JavaScript pour comparer les chauffages ou <a href="/contact">demandez un devis à JLM</a>.</noscript>
<section class="wrap calc" id="simulateur" aria-label="Simulateur chauffage et CO₂">
<div class="config">
<div class="titre"><svg><use href="#house"/></svg><h2>Mon logement</h2><button class="reset" id="reset" hidden>Réinitialiser</button></div>
<form id="home" novalidate>
<div class="seg types" role="group" aria-label="Type de logement">
<button type="button" aria-pressed="true" data-type="house"><svg><use href="#house"/></svg>Maison</button>
<button type="button" aria-pressed="false" data-type="flat"><svg><use href="#flat"/></svg>Appartement</button>
</div>
<div class="profile">
<label>Code postal<input type="text" inputmode="numeric" id="postal" value="54000" maxlength="5" autocomplete="off"></label>
<label>Surface<span class="unit"><input type="text" inputmode="decimal" id="area" value="100" maxlength="7" aria-label="Surface chauffée en m²"><span>m²</span></span></label>
<label>Construction<input type="text" inputmode="numeric" id="year" value="1985" maxlength="4" aria-label="Année de construction"></label>
</div>
<label id="corselabel" hidden>Département<span class="select"><select id="corse"><option value="">Choisir</option><option value="2A">Corse-du-Sud</option><option value="2B">Haute-Corse</option></select><svg><use href="#down"/></svg></span></label>
<label>Mon chauffage actuel<span class="select"><select id="chauffage"></select><svg><use href="#down"/></svg></span></label>
<p id="error" role="alert" hidden></p>
<button type="button" class="textLink edit" data-open="housing"><svg><use href="#sliders"/></svg>Préciser l’isolation et la configuration</button>
</form>
</div>
<div class="compare">
<div class="ctop"><div class="titre"><svg><use href="#chart"/></svg><h2>Comparatif annuel</h2></div>
<div class="seg toggle" role="group" aria-label="Indicateur à comparer">
<button type="button" aria-pressed="true" data-mode="cost"><svg><use href="#euro"/></svg>Coût</button>
<button type="button" aria-pressed="false" data-mode="life"><svg><use href="#leaf"/></svg>CO₂</button>
</div></div>
<div id="activeCompare">
<div class="desc"><span id="example">Exemple à Nancy</span><span id="scenario"></span></div>
<div id="bars"></div>
<div id="insight" aria-live="polite"></div>
<div class="chartactions"><button id="all" type="button" class="textLink" aria-expanded="false" aria-controls="bars">Afficher les 9 systèmes</button>
<button data-open="result" type="button" class="button details">Voir mon bilan détaillé</button></div>
</div><p id="unavailable" hidden>Complétez les informations de votre logement pour afficher le comparatif.</p>
</div>
<div class="disclaimer">
<span id="perimetre">Chauffage seul · Énergie TTC hors abonnements, pose et entretien. Tarifs indicatifs.</span>
<button class="subLink" data-open="method">Hypothèses et sources</button>
</div></section>
<div class="wrap extras"><button data-open="bill"><svg><use href="#file"/></svg>Utiliser ma consommation réelle</button><button data-open="prices"><svg><use href="#euro"/></svg>Modifier les prix de l’énergie</button><button data-open="history"><svg><use href="#clock"/></svg>Historique des prix</button></div>
</div>`;
const faq = `<section class="wrap faq"><div><div class="labels">Questions fréquentes</div><h2>Comprendre votre simulation</h2></div>
<div><details><summary>Faut-il avoir sa facture sous la main&nbsp;?</summary><p>Non. Pour commencer, indiquez votre code postal, votre surface et l’année de construction. Le calcul utilise un climat de référence par département et estime l’isolation d’après l’année de construction. Vous pouvez aussi saisir vos consommations sur douze mois en retirant l’eau chaude et les autres usages.</p></details>
<details><summary>Les économies sont-elles garanties&nbsp;?</summary><p>Les montants sont des estimations pour un même besoin de chaleur. Votre consommation dépendra de l’isolation, de la météo, de vos habitudes et du rendement de l’appareil. Le coût affiché exclut les abonnements, l’achat du matériel, la pose, l’entretien et les autres frais fixes.</p></details>
<details><summary>Que mesurent les émissions de CO₂&nbsp;?</summary><p>Le comparatif estime en kilogrammes d’équivalent CO₂ les émissions liées au cycle de vie de l’énergie utilisée pour le chauffage. Il exclut notamment la fabrication des appareils et les fuites de fluide frigorigène.</p></details>
<details><summary>Le bilan remplace-t-il un DPE&nbsp;?</summary><p>Non. Chaque lettre affichée dans le bilan détaillé est une estimation sur cinq usages. Elle ne remplace pas un diagnostic réalisé par un diagnostiqueur certifié.</p></details>
<details><summary>Mes données sont-elles transmises à JLM&nbsp;?</summary><p>La simulation s’effectue dans votre navigateur, sans inscription. Vos données de calcul ne sont pas envoyées à JLM. Vous pouvez imprimer votre bilan et choisir ensuite de nous contacter.</p></details>
</div></section>`;
const detailsDialog = `<dialog id="bilan" aria-label="Simulateur complet de coût du chauffage et CO₂"><div class="modalbar"><button id="back"><svg><use href="#close"/></svg>Retour à l’accueil</button><a href="/contact" target="_blank" rel="noopener">Demander un devis</a></div><div id="framewrap"></div></dialog>`;

export function home(preview) {
  const {brand,header,footer}=siteContent;
  const {hero,services,company,contact,professionals,gallery,reassurance}=homeContent;
  const logo=(image,lazy)=>`<span class="logo-frame">${imageTag(image,{lazy,context:lazy?'footer-logo':'logo',sizes:'(max-width:740px) 110px, 153px'})}</span>`;
  const lead=esc(hero.lead).replace('9 systèmes de chauffage','<strong>9 systèmes de chauffage</strong>');
  const body=`${homeIcons}
<a class="skip" href="#simulateur">Aller au simulateur</a>
<header id="accueil"><div class="wrap head">
<a href="#accueil" class="logo" aria-label="${esc(brand.homeAriaLabel)}">${logo(brand.headerLogo,false)}</a>
<nav id="navigation" aria-label="${esc(header.navigationLabel)}">
${header.servicesMenu?servicesMenuMarkup({label:services.eyebrow,href:'/prestations'},header.servicesMenu):anchor({label:services.eyebrow,href:'/#prestations'})}
<a href="#simulateur" class="sel">Simulateur</a>
${header.links.filter(link=>link.href!=='/prestations').map(link=>anchor(link)).join('')}
</nav>
<div class="tools"><a class="phone" href="${esc(phoneHref())}" aria-label="Appeler le ${esc(business.phoneDisplay)}"><svg><use href="#phone"/></svg><span>${esc(business.phoneDisplay)}</span></a>
${anchor(header.action,'button quote')}
<button id="burger" class="menu-toggle" aria-controls="navigation" aria-expanded="false" aria-label="${esc(header.menuLabel)}"><svg><use href="#menu"/></svg><svg><use href="#close"/></svg></button></div>
</div></header>
<main id="contenu">
<section class="hero" aria-labelledby="hero-title">
<div class="scene"><div class="photo-frame">${imageTag(hero.image,{hero:true,context:'homehero',sizes:'(max-width: 740px) 100vw, 68vw'})}</div></div>
<div class="wrap"><div class="intro">
<p class="kicker"><svg><use href="#pin"/></svg> ${esc(hero.eyebrow)}</p>
<h1 id="hero-title">${multiline(hero.heading)}<br><em>${esc(hero.emphasis)}</em></h1>
<p class="lead">${lead}</p>
<div class="start">${hero.actions.map((link,i)=>i?anchor(link,'heroAlt'):`<a class="button primary" href="${esc(localLink(link.href))}" id="start"><svg><use href="#calc"/></svg>${esc(link.label)}</a>`).join('')}</div>
<div class="proof">${reassurance.map(item=>`<span><svg><use href="#check"/></svg>${esc(item.strong)}${item.text?' '+esc(item.text):''}</span>`).join('')}</div>
</div></div></section>
${simulator}
<section class="wrap services" id="prestations">
<div class="labels">${esc(services.eyebrow)}</div>
<div class="sheader"><h2>${multiline(services.heading)}</h2><a href="/prestations">Toutes nos prestations</a></div>
<div class="cards">
${services.cards.map((card,cardIndex)=>`<a href="${esc(localLink(card.link.href))}"><div class="card-photo">${imageTag(card.image,{context:'homecard',cardIndex,sizes:'(max-width:740px) 90vw, 390px'})}</div><h3>${esc(card.heading)}</h3><p>${esc(card.text)}</p><span>${esc(card.link.label)}</span></a>`).join('')}
</div></section>
<section class="team" id="entreprise"><div class="wrap story">
<div class="technicien">${imageTag(professionals.image,{context:'pro'})}</div>
<div><div class="labels">${esc(company.eyebrow)}</div>
<h2>${multiline(company.heading)}</h2><p>${esc(company.text)}</p>
<ul>${company.steps.map(step=>`<li><b>${esc(step.heading)}</b> ${esc(step.text)}</li>`).join('')}</ul>
${anchor(company.link,'button primary')}</div></div></section>
${faq}
${mediaGallery(gallery,{home:true})}
</main>
<footer id="contact"><div class="wrap">
<div class="footrow"><div><h2>${multiline(contact.heading)}</h2><p>${esc(business.address.streetAddress)}, ${esc(business.address.postalCode)} ${esc(business.address.addressLocality)}</p></div>
<div class="reach"><a href="${esc(phoneHref())}"><svg><use href="#phone"/></svg>${esc(business.phoneDisplay)}</a><a href="${esc(emailHref())}"><svg><use href="#mail"/></svg>${esc(business.email)}</a></div>
${anchor(contact.link,'button light')}</div>
<div class="bottom"><a class="footer-logo" href="#haut" aria-label="${esc(brand.backTopAriaLabel)}">${logo(brand.footerLogo,true)}</a><span>${esc(footer.copyright)}</span>${anchor(professionals.link)}${footer.links.map(link=>anchor(link)).join('')}${privateLink}${analyticsFooterLink(preview)}
<span>Simulateur développé pour <a href="https://monimmozen.fr/" target="_blank" rel="noopener">MonImmoZen</a> avec JLM Chauffage</span></div>
</div></footer>
${detailsDialog}`;
  return pageShell({...homeContent,path:'/',preview,body});
}
export function service(page,preview) {
  const information=['article','legal','directory'].includes(page.kind), legal=page.kind==='legal';
  const common=siteContent.service;
  const sections=page.sections.map(s=>`<section class="article-section" id="${esc(s.id)}"><h2>${esc(s.heading)}</h2>${s.paragraphs.map(p=>`<p>${esc(p)}</p>`).join('')}${mediaGrid(s.images)}${s.links.length?`<ul class="related-links">${s.links.map(l=>`<li>${anchor(l)}</li>`).join('')}</ul>`:''}</section>`).join('');
  const summary=`<nav class="article-summary" aria-label="${esc(labels.pageSummary)}"><p class="eyebrow">${esc(labels.pageSummary)}</p><ol>${page.sections.map(s=>`<li><a href="#${esc(s.id)}">${esc(s.heading)}</a></li>`).join('')}</ol></nav>`;
  const legacy=registry.find(entry=>entry.path===page.path)?.heroStyle==='legacy';
  const heroSide=page.hero?(legacy?`<div class="legacy-hero-frame">${imageTag(page.hero,{hero:true,context:'hero-legacy'})}</div>`:mediaFigure(page.hero,{hero:true})):summary;
  const side=legal?common.legalAside:common.aside;
  const aside=legal?`<aside class="project-aside"><h2>${esc(side.heading)}</h2><p>${esc(side.text)}</p><a href="${esc(emailHref())}">${esc(business.email)}</a><a href="${esc(phoneHref())}">${esc(business.phoneDisplay)}</a></aside>`:`<aside class="project-aside"><h2>${esc(side.heading)}</h2><p>${esc(side.text)}</p>${anchor(side.action,'button')}<a href="${esc(phoneHref())}">${esc(business.phoneDisplay)}</a><nav class="aside-links" aria-label="${esc(labels.further)}">${side.links.map(link=>anchor(link)).join('')}</nav></aside>`;
  return pageShell({...page,preview,body:`<main id="contenu"><section class="service-hero${page.hero?'':' service-hero-editorial'}"><div class="container service-hero-grid"><div><nav class="breadcrumb" aria-label="${esc(labels.breadcrumb)}"><a href="/">${esc(labels.home)}</a> / ${information?esc(labels.information):`<a href="/prestations">${esc(labels.services)}</a>`}</nav><p class="eyebrow">${esc(business.name)} · ${esc(legal?common.eyebrowLegal:information?common.eyebrowInformation:common.eyebrowService)}</p><h1>${esc(page.h1)}</h1><p class="hero-lead">${esc(page.intro)}</p>${legal?'':anchor(common.heroAction,'button')}</div>${heroSide}</div></section><div class="container article-layout"><article>${sections}${mediaGallery(page.gallery)}</article>${aside}</div></main>`});
}
export function contactPage(preview) {
  const c=contactContent, f=c.form;
  const field=(id,type='text',extra='')=>`<div class="field"><label for="${id}">${esc(f.labels[id])}</label><input id="${id}" name="${id}" type="${type}" ${extra} aria-describedby="${id}-error"><p class="field-error" id="${id}-error"></p></div>`;
  const messages={...c.messages,submitLabel:f.submitLabel,newLabel:f.newLabel,phoneDisplay:business.phoneDisplay};
  return pageShell({...c,path:'/contact',preview,contact:true,body:`<main id="contenu"><section class="contact-intro container"><nav class="breadcrumb" aria-label="${esc(labels.breadcrumb)}"><a href="/">${esc(labels.home)}</a> / ${esc(c.breadcrumb)}</nav><p class="eyebrow">${esc(c.eyebrow)}</p><h1>${esc(c.heading)}</h1><p class="hero-lead">${esc(c.intro)}</p></section><div class="container form-layout"><form id="contact-form" action="/api/contact.php" method="post" data-messages="${esc(JSON.stringify(messages))}"><h2>${esc(f.heading)}</h2><p>${esc(f.intro)}</p><div id="form-status" role="status" aria-live="polite" tabindex="-1"></div>${field('nom','text','autocomplete="name" required minlength="2" maxlength="100"')}<fieldset><legend>${esc(f.replyLegend)}</legend><div class="form-row">${field('email','email','autocomplete="email" maxlength="254"')}${field('telephone','tel','autocomplete="tel" maxlength="30"')}</div></fieldset>${field('commune','text','autocomplete="address-level2" required minlength="2" maxlength="100"')}<div class="field"><label for="besoin">${esc(f.labels.besoin)}</label><select name="besoin" id="besoin" required aria-describedby="besoin-error"><option value="">${esc(f.needPlaceholder)}</option>${['chauffage','pac','climatisation','plomberie','ventilation','autre'].map(value=>`<option value="${value}">${esc(f.needs[value])}</option>`).join('')}</select><p class="field-error" id="besoin-error"></p></div><div class="field"><label for="message">${esc(f.labels.message)}</label><textarea name="message" id="message" rows="6" required minlength="20" maxlength="5000" aria-describedby="message-help message-error"></textarea><p id="message-help" class="form-help">${esc(f.messageHelp)}</p><p class="field-error" id="message-error"></p></div><div class="honeypot" aria-hidden="true"><label for="website">Laisser ce champ vide</label><input id="website" name="website" type="text" tabindex="-1" autocomplete="off"></div><p class="privacy-note">${esc(f.privacyText)} ${anchor(f.privacyLink)}.</p><button class="button" id="send-contact" type="submit">${esc(f.submitLabel)}</button><button class="button button-secondary" id="new-contact" type="button" hidden>${esc(f.newLabel)}</button><noscript><p>${esc(f.noScriptBefore)} <a href="${esc(phoneHref())}">${esc(business.phoneDisplay)}</a>${esc(f.noScriptAfter)}</p></noscript></form><aside class="contact-aside"><h2>${esc(c.aside.heading)}</h2><a class="contact-phone" href="${esc(phoneHref())}">${esc(business.phoneDisplay)}</a><a href="${esc(emailHref())}">${esc(business.email)}</a><address>${esc(business.address.streetAddress)}<br>${esc(business.address.postalCode)} ${esc(business.address.addressLocality)}</address><p>${esc(c.aside.text)}</p></aside></div></main>`});
}
export function notFound(preview=true) {
  const c=systemContent.notFound;
  return pageShell({...c,path:'/404',preview,noindex:true,body:`<main id="contenu" class="container section-space"><p class="eyebrow">${esc(c.eyebrow)}</p><h1>${esc(c.heading)}</h1><p class="hero-lead">${esc(c.intro)}</p><p class="hero-actions">${c.actions.map((link,i)=>anchor(link,i?'':'button')).join('')}</p></main>`});
}
