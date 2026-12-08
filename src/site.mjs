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
function footerMarkup(preview) {
  const { brand, footer } = siteContent;
  return `<footer class="footer"><div class="container footer-main"><a class="brand" href="#haut" aria-label="${esc(brand.backTopAriaLabel)}"><span class="logo-frame">${imageTag(brand.footerLogo, { context: 'footer-logo', sizes: '208px' })}</span></a><p>${multiline(footer.description)}<br><strong>${esc(footer.emphasis)}</strong></p><nav aria-label="${esc(footer.navigationLabel)}">${footer.links.map(link => anchor(link)).join('')}</nav></div><div class="container footer-bottom"><span>${esc(footer.copyright)}</span>${analyticsFooterLink(preview)}</div></footer>`;
}
export function pageShell({ title, description, path, body, preview = true, contact = false, noindex = false }) {
  const canonical = origin + path;
  const verification = `<meta name="google-site-verification" content="${esc(siteSettings.googleSiteVerification)}">`;
  const schema = JSON.stringify({'@context':'https://schema.org','@type':'HVACBusiness','@id':origin+'/#entreprise',name:business.name,url:origin+'/',telephone:business.telephone,email:business.email,logo:origin+resolveMedia(siteContent.brand.headerLogo).src,address:{'@type':'PostalAddress',...business.address}}).replace(/</g,'\\u003c');
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(description)}"><meta name="robots" content="${preview||noindex?'noindex, nofollow':'index, follow'}">${verification}<link rel="canonical" href="${esc(canonical)}"><meta property="og:type" content="website"><meta property="og:locale" content="fr_FR"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(canonical)}"><script src="/assets/navigation.js"></script><link rel="stylesheet" href="/assets/styles.css"><link rel="stylesheet" href="/assets/pages.css"><link rel="stylesheet" href="/assets/illustrations.css">${contact?'<script src="/assets/contact.js" type="module"></script>':''}<script type="application/ld+json">${schema}</script></head><body id="haut"><a class="skip-link" href="#contenu">${esc(labels.skipLink)}</a>${preview?'<div class="prototype-note">Version de travail · Site de test non publié</div>':''}<div class="topline"><div class="container"><span>${esc(siteContent.topline)}</span><a href="${esc(phoneHref())}">${esc(business.phoneDisplay)}</a></div></div>${headerMarkup()}${body}${footerMarkup(preview)}<div class="mobile-actions" aria-label="${esc(labels.mobileActions)}"><a href="${esc(phoneHref())}">${esc(labels.call)}</a><a href="/contact">${esc(labels.quote)}</a></div>${analyticsMarkup(preview)}</body></html>`;
}
export function home(preview) {
  const c = homeContent;
  const hero = c.hero, services = c.services, company = c.company, professionals = c.professionals, contact = c.contact;
  const body = `<main id="contenu">
<section class="hero" id="accueil" aria-labelledby="hero-title"><div class="container hero-grid"><div class="hero-copy"><p class="eyebrow"><span></span> ${esc(hero.eyebrow)}</p><h1 id="hero-title">${multiline(hero.heading)}<br><em>${esc(hero.emphasis)}</em></h1><p class="hero-lead">${esc(hero.lead)}</p><p class="hero-detail">${esc(hero.detail)}</p><div class="hero-actions">${hero.actions.map((link,i) => anchor(link, i ? 'text-link' : 'button')).join('')}</div></div><div class="hero-visual"><div class="photo-frame">${imageTag(hero.image,{hero:true,context:'homehero'})}</div><div class="photo-caption"><span class="caption-marker" aria-hidden="true"></span><p><strong>${esc(hero.captionHeading)}</strong><span>${esc(hero.captionText)}</span></p></div></div></div><div class="container reassurance">${c.reassurance.map(item => `<span><b>${esc(item.strong)}</b>${esc(item.text)}</span>`).join('')}</div></section>
<section class="services section-space" id="prestations" aria-labelledby="services-title"><div class="container"><div class="section-heading"><div><p class="eyebrow">${esc(services.eyebrow)}</p><h2 id="services-title">${multiline(services.heading)}</h2></div><p>${multiline(services.intro)}</p></div><div class="service-grid">${services.cards.map((card,cardIndex)=>`<article class="service-card"><div class="service-picture">${imageTag(card.image,{context:'homecard',cardIndex,sizes:'(max-width: 800px) calc(100vw - 40px), 380px'})}</div><div class="service-copy"><p class="service-number">${esc(card.number)}</p><h3>${esc(card.heading)}</h3><p>${esc(card.text)}</p>${anchor(card.link,'text-link')}</div></article>`).join('')}</div><div class="other-services"><p>${esc(services.otherHeading)}</p><div>${services.otherLinks.map(link=>anchor(link)).join('')}</div></div></div></section>
${mediaGallery(c.gallery,{home:true})}<section class="company section-space" id="entreprise" aria-labelledby="company-title"><div class="container company-grid"><div class="company-intro"><p class="eyebrow">${esc(company.eyebrow)}</p><h2 id="company-title">${multiline(company.heading)}</h2><p>${esc(company.text)}</p>${anchor(company.link,'text-link')}</div><ol class="steps">${company.steps.map(step=>`<li><span>${esc(step.number)}</span><div><h3>${esc(step.heading)}</h3><p>${esc(step.text)}</p></div></li>`).join('')}</ol></div></section>
<section class="professionals section-space" aria-labelledby="pro-title"><div class="container pro-grid"><div class="pro-photo">${imageTag(professionals.image,{context:'pro'})}</div><div class="pro-copy"><p class="eyebrow">${esc(professionals.eyebrow)}</p><h2 id="pro-title">${multiline(professionals.heading)}</h2><p>${esc(professionals.text)}</p>${anchor(professionals.link,'button button-light')}</div></div></section>
<section class="contact section-space" id="contact" aria-labelledby="contact-title"><div class="container contact-grid"><div><p class="eyebrow">${esc(contact.eyebrow)}</p><h2 id="contact-title">${multiline(contact.heading)}</h2><p>${esc(contact.text)}</p>${anchor(contact.link,'button')}</div><address class="contact-details"><div><span>${esc(contact.phoneLabel)}</span><a class="contact-phone" href="${esc(phoneHref())}">${esc(business.phoneDisplay)}</a></div><div><span>${esc(contact.emailLabel)}</span><a href="${esc(emailHref())}">${esc(business.email)}</a></div><div><span>${esc(contact.addressLabel)}</span><p>${esc(business.address.streetAddress)}<br>${esc(business.address.postalCode)} ${esc(business.address.addressLocality)}</p></div></address></div></section></main>`;
  return pageShell({...c,path:'/',preview,body});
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
