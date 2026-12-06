import { readFile } from 'node:fs/promises';

export const origin = 'https://www.jlm-chauffage.com';
export const esc = value => String(value).replace(/[&<>"']/g, x => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
export const priority = (await Promise.all(['priority-pages','remaining-services','remaining-information'].map(async name => JSON.parse(await readFile(new URL(`./content/${name}.json`, import.meta.url), 'utf8')).pages))).flat();
export const paths = ['/', '/contact', ...priority.map(p => p.path)];
const siteSettings = JSON.parse(await readFile(new URL('./content/site-settings.json', import.meta.url), 'utf8'));
const templates = Object.fromEntries(await Promise.all(['header','home','footer'].map(async name => [name, await readFile(new URL(`./templates/${name}.html`, import.meta.url),'utf8')])));
const pageMedia = JSON.parse(await readFile(new URL('./content/page-media.json', import.meta.url), 'utf8').catch(error => {
  if (error.code === 'ENOENT') return '{"pages":{}}';
  throw error;
})).pages;

function mediaFigure(image, { hero = false, sizes = '(max-width: 800px) calc(100vw - 40px), (max-width: 1100px) 50vw, 600px' } = {}) {
  const width = Number(image.width);
  const height = Number(image.height);
  if (!Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0) {
    throw new Error(`Dimensions manquantes ou invalides pour ${image.src}`);
  }
  const fit = image.fit === 'contain' ? 'contain' : 'cover';
  const variants = image.srcset?.length ? ` srcset="${esc(image.srcset.map(item => `${item.src} ${item.width}w`).join(', '))}" sizes="${esc(sizes)}"` : '';
  const picture = `<img src="${esc(image.src)}" width="${width}" height="${height}" alt="${esc(image.alt || '')}"${variants}${image.position ? ` data-position="${esc(image.position)}"` : ''} loading="${hero ? 'eager' : 'lazy'}" decoding="async"${hero ? ' fetchpriority="high"' : ''}>`;
  const frame = `<span class="media-frame">${picture}</span>`;
  return `<figure class="media-figure media-figure--${fit}${hero ? ' media-figure--hero' : ''}">${image.href ? `<a class="media-link" href="${esc(localLink(image.href))}">${frame}</a>` : frame}${image.caption ? `<figcaption>${esc(image.caption)}</figcaption>` : ''}</figure>`;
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

export function localLink(path) {
  if (/^(https?:|mailto:|tel:)/.test(path)) return path.startsWith(origin + '/') ? localLink(path.slice(origin.length)) : path;
  const [clean] = path.split('#');
  return paths.includes(clean) ? path : origin + path;
}
function rewrite(html, {homeAnchors = true} = {}) {
  return html.replace(/(?:href|src)="([^"]+)"/g, (whole, value) => {
    if (value.startsWith('assets/')) return whole.replace(value, '/' + value);
    if (value.startsWith(origin + '/')) return whole.replace(value, localLink(value.slice(origin.length)));
    if (value.startsWith('#') && homeAnchors) return whole.replace(value, '/'+value);
    return whole;
  });
}
export function pageShell({ title, description, path, body, preview = true, contact = false, noindex = false }) {
  const canonical = origin + path;
  const verification = `<meta name="google-site-verification" content="${esc(siteSettings.googleSiteVerification)}">`;
  const business = {'@context':'https://schema.org','@type':'HVACBusiness','@id':origin+'/#entreprise',name:'JLM CHAUFFAGE',url:origin+'/',telephone:'+33383257200',email:'info@jlm-chauffage.fr',logo:origin+'/assets/logo-jlm.png',address:{'@type':'PostalAddress',streetAddress:'772 route de Fléville',postalCode:'54710',addressLocality:'Ludres',addressCountry:'FR'}};
  const schema = JSON.stringify(business).replace(/</g,'\\u003c');
  let header = rewrite(templates.header).replace('href="/#prestations"','href="/prestations"').replace('href="/#contact"','href="/contact"');
  let footer = rewrite(templates.footer, {homeAnchors:false}).replace('<span>Maquette d’accueil · Les liens métiers et devis ouvrent le site actuel.</span>','');
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(description)}"><meta name="robots" content="${preview||noindex?'noindex, nofollow':'index, follow'}">${verification}<link rel="canonical" href="${esc(canonical)}"><meta property="og:type" content="website"><meta property="og:locale" content="fr_FR"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(canonical)}"><script src="/assets/navigation.js"></script><link rel="stylesheet" href="/assets/styles.css"><link rel="stylesheet" href="/assets/pages.css"><link rel="stylesheet" href="/assets/illustrations.css">${contact?'<script src="/assets/contact.js" type="module"></script>':''}<script type="application/ld+json">${schema}</script></head><body id="haut"><a class="skip-link" href="#contenu">Aller au contenu</a>${preview?'<div class="prototype-note">Version de travail · Site de test non publié</div>':''}<div class="topline"><div class="container"><span>À Ludres, près de Nancy · Depuis 1995</span><a href="tel:+33383257200">03 83 25 72 00</a></div></div>${header}${body}${footer}<div class="mobile-actions" aria-label="Contact rapide"><a href="tel:+33383257200">Appeler</a><a href="/contact">Demander un devis</a></div></body></html>`;
}
export function home(preview) {
  const gallery = mediaGallery(pageMedia?.['/']?.gallery, { home: true });
  const companyMarker = '<section class="company section-space"';
  if (gallery && !templates.home.includes(companyMarker)) throw new Error('Repère entreprise manquant pour la galerie de l’accueil');
  const body = gallery ? templates.home.replace(companyMarker, `${gallery}${companyMarker}`) : templates.home;
  return pageShell({title:'Chauffagiste à Ludres et Nancy – JLM Chauffage',description:'Depuis 1995, JLM Chauffage installe chaudières, pompes à chaleur et climatisations à Ludres et Nancy. Présentez-nous votre projet pour un devis.',path:'/',preview,body:rewrite(body)});
}
export function service(page,preview) {
  const images={'/climatisation':['climatisation-salon.jpg','Unité de climatisation dans une pièce de vie'], '/les-pompes-a-chaleur-pac':['installation-pac.jpg','Équipement et raccordements de chauffage'], '/les-chaudieres-gaz':['chaudiere-murale.jpg','Chaudière murale'], '/prestations':['technicien-chaufferie.jpg','Intervention technique sur une installation de chauffage']};
  const information=['article','legal','directory'].includes(page.kind);
  const legal=page.kind==='legal';
  const image=images[page.path];
  const media=legal?{}:(pageMedia?.[page.path] || {});
  const hasHero=Boolean(media.hero || image);
  const sectionId=(s,i)=>s.id||`s${i}`;
  const sections=page.sections.map((s,i)=>`<section class="article-section" id="${esc(sectionId(s,i))}"><h2>${esc(s.heading)}</h2>${s.paragraphs.map(p=>`<p>${esc(p)}</p>`).join('')}${mediaGrid(media.sections?.[i])}${s.links.length?`<ul class="related-links">${s.links.map(l=>`<li><a href="${esc(localLink(l.href))}">${esc(l.label)}</a></li>`).join('')}</ul>`:''}</section>`).join('');
  const summary=`<nav class="article-summary" aria-label="Sur cette page"><p class="eyebrow">Sur cette page</p><ol>${page.sections.map((s,i)=>`<li><a href="#${esc(sectionId(s,i))}">${esc(s.heading)}</a></li>`).join('')}</ol></nav>`;
  const heroSide=media.hero?mediaFigure(media.hero,{hero:true}):image?`<img src="/assets/${image[0]}" width="500" height="500" alt="${esc(image[1])}" fetchpriority="high">`:summary;
  const aside=legal?`<aside class="project-aside"><h2>Nous contacter</h2><p>Une question concernant le site ou vos données personnelles ?</p><a href="mailto:info@jlm-chauffage.fr">info@jlm-chauffage.fr</a><a href="tel:+33383257200">03 83 25 72 00</a></aside>`:`<aside class="project-aside"><h2>Un projet à étudier ?</h2><p>Votre équipement, votre bâtiment et votre commune nous aident à préparer le premier échange.</p><a class="button" href="/contact">Demander un devis</a><a href="tel:+33383257200">03 83 25 72 00</a><nav class="aside-links" aria-label="Pour aller plus loin"><a href="/prestations">Toutes nos prestations</a><a href="/notion-bruit-acoustique">Nos conseils techniques</a></nav></aside>`;
  return pageShell({...page,preview,body:`<main id="contenu"><section class="service-hero${hasHero?'':' service-hero-editorial'}"><div class="container service-hero-grid"><div><nav class="breadcrumb" aria-label="Fil d’Ariane"><a href="/">Accueil</a> / ${information?'Informations et conseils':'<a href="/prestations">Prestations</a>'}</nav><p class="eyebrow">JLM CHAUFFAGE · ${legal?'Informations légales':information?'Conseils et repères':'Ludres et Nancy'}</p><h1>${esc(page.h1)}</h1><p class="hero-lead">${esc(page.intro)}</p>${legal?'':'<a class="button" href="/contact">Parlons de votre projet</a>'}</div>${heroSide}</div></section><div class="container article-layout"><article>${sections}${mediaGallery(media.gallery)}</article>${aside}</div></main>`});
}
export function contactPage(preview) {
  const field=(id,label,type='text',extra='')=>`<div class="field"><label for="${id}">${label}</label><input id="${id}" name="${id}" type="${type}" ${extra} aria-describedby="${id}-error"><p class="field-error" id="${id}-error"></p></div>`;
  return pageShell({title:'Devis chauffage et climatisation à Ludres – Contact JLM',description:'Contactez JLM Chauffage à Ludres au 03 83 25 72 00 pour un projet de chaudière, pompe à chaleur ou climatisation à Nancy et ses environs.',path:'/contact',preview,contact:true,body:`<main id="contenu"><section class="contact-intro container"><nav class="breadcrumb" aria-label="Fil d’Ariane"><a href="/">Accueil</a> / Contact</nav><p class="eyebrow">JLM CHAUFFAGE · Votre projet</p><h1>Parlons de votre installation.</h1><p class="hero-lead">Chauffage, pompe à chaleur, climatisation ou plomberie : décrivez votre besoin et le lieu d’intervention.</p></section><div class="container form-layout"><form id="contact-form" action="/api/contact.php" method="post"><h2>Demander un devis</h2><p>Les champs marqués d’un astérisque sont obligatoires. Indiquez au moins un moyen de vous répondre : email ou téléphone.</p><div id="form-status" role="status" aria-live="polite" tabindex="-1"></div>${field('nom','Nom *','text','autocomplete="name" required minlength="2" maxlength="100"')}<fieldset><legend>Comment vous répondre ?</legend><div class="form-row">${field('email','Adresse email','email','autocomplete="email" maxlength="254"')}${field('telephone','Téléphone','tel','autocomplete="tel" maxlength="30"')}</div></fieldset>${field('commune','Commune ou code postal *','text','autocomplete="address-level2" required minlength="2" maxlength="100"')}<div class="field"><label for="besoin">Votre besoin *</label><select name="besoin" id="besoin" required aria-describedby="besoin-error"><option value="">Choisir une prestation</option><option value="chauffage">Chauffage et entretien</option><option value="pac">Pompe à chaleur</option><option value="climatisation">Climatisation</option><option value="plomberie">Plomberie</option><option value="ventilation">Ventilation</option><option value="autre">Autre demande</option></select><p class="field-error" id="besoin-error"></p></div><div class="field"><label for="message">Votre projet *</label><textarea name="message" id="message" rows="6" required minlength="20" maxlength="5000" aria-describedby="message-help message-error"></textarea><p id="message-help" class="form-help">Précisez le type d’équipement et les travaux souhaités.</p><p class="field-error" id="message-error"></p></div><div class="honeypot" aria-hidden="true"><label for="website">Laisser ce champ vide</label><input id="website" name="website" type="text" tabindex="-1" autocomplete="off"></div><p class="privacy-note">Ces informations sont destinées à JLM CHAUFFAGE pour répondre à votre demande. <a href="/mentions-legales#donnees-personnelles">Consulter les informations sur les données personnelles</a>.</p><button class="button" id="send-contact" type="submit">Envoyer ma demande</button><button class="button button-secondary" id="new-contact" type="button" hidden>Faire une nouvelle demande</button><noscript><p>Pour utiliser ce formulaire, activez JavaScript, ou appelez-nous au <a href="tel:+33383257200">03 83 25 72 00</a>.</p></noscript></form><aside class="contact-aside"><h2>Un échange direct</h2><a class="contact-phone" href="tel:+33383257200">03 83 25 72 00</a><a href="mailto:info@jlm-chauffage.fr">info@jlm-chauffage.fr</a><address>772 route de Fléville<br>54710 Ludres</address><p>Pour préparer votre échange, indiquez votre commune et votre besoin. Les possibilités d’intervention seront précisées avec vous.</p></aside></div></main>`});
}
export function notFound(preview=true) {return pageShell({title:'Page introuvable — JLM CHAUFFAGE',description:'Retrouvez les prestations et les coordonnées de JLM CHAUFFAGE.',path:'/404',preview,noindex:true,body:'<main id="contenu" class="container section-space"><p class="eyebrow">Erreur 404</p><h1>Cette page est introuvable.</h1><p class="hero-lead">Retrouvez nos prestations ou contactez-nous pour votre projet.</p><p class="hero-actions"><a class="button" href="/">Revenir à l’accueil</a><a href="/contact">Nous contacter</a></p></main>'});}
