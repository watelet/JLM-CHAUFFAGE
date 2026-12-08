import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ADMIN_VERSION = '3.19.0';
export const SITE_URL = 'https://www.jlm-chauffage.com';
export const REPOSITORY_URL = 'https://github.com/watelet/JLM-CHAUFFAGE';
const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
// Decap's image widget validates basename(value), not the stored /assets/ path.
// The full local path is independently enforced by the build's safeMediaPath.
const IMAGE_FILENAME_PATTERN = '^[A-Za-z0-9_-][A-Za-z0-9_.-]*\\.(?:[jJ][pP][eE]?[gG]|[pP][nN][gG]|[wW][eE][bB][pP])$';
const LINK_PATTERN = '^(?:/(?!/)[^\\s]*|#[^\\s]*|https://[^\\s]+|mailto:[^\\s]+|tel:[+0-9 ()-]+)$';
const LABELS = {
  business:'Coordonnées de l’entreprise',name:'Nom',telephone:'Téléphone',phoneDisplay:'Téléphone affiché',email:'Adresse email',address:'Adresse',streetAddress:'Rue',postalCode:'Code postal',addressLocality:'Commune',addressCountry:'Code du pays',
  brand:'Identité visuelle',headerLogo:'Logo de l’en-tête',footerLogo:'Logo du pied de page',homeAriaLabel:'Description du lien vers l’accueil',backTopAriaLabel:'Description du lien vers le haut de page',
  topline:'Bandeau supérieur',header:'En-tête et navigation',menuLabel:'Libellé du menu',navigationLabel:'Description du menu',links:'Liens',link:'Lien',action:'Bouton',actions:'Boutons',label:'Libellé',href:'Destination du lien',footer:'Pied de page',description:'Description',emphasis:'Texte mis en valeur',copyright:'Mention de copyright',
  servicesMenu:'Menu des prestations',groups:'Rubriques du menu',closeLabel:'Description du bouton de fermeture',overview:'Lien vers toutes les prestations',footerText:'Texte d’invitation à prendre contact',footerLink:'Lien de contact dans le menu',
  labels:'Libellés communs',skipLink:'Lien d’accès au contenu',mobileActions:'Description des actions sur mobile',call:'Bouton pour appeler',quote:'Bouton de devis',home:'Accueil',breadcrumb:'Fil d’Ariane',services:'Prestations',information:'Informations et conseils',pageSummary:'Sommaire de page',further:'Liens complémentaires',
  service:'Éléments communs aux pages intérieures',eyebrowService:'Surtitre des prestations',eyebrowInformation:'Surtitre des conseils',eyebrowLegal:'Surtitre des mentions légales',heroAction:'Bouton principal',aside:'Encadré de contact',heading:'Titre',text:'Texte',legalAside:'Encadré des mentions légales',
  title:'Titre',h1:'Titre principal de la page',intro:'Introduction',hero:'Bandeau principal',eyebrow:'Surtitre',lead:'Accroche',detail:'Texte complémentaire',image:'Image',captionHeading:'Titre de la légende',captionText:'Texte de la légende',
  reassurance:'Points de confiance',strong:'Texte principal',cards:'Cartes de prestations',number:'Numéro ou repère',otherHeading:'Titre des autres prestations',otherLinks:'Liens vers les autres prestations',gallery:'Galerie de photos',images:'Photos',company:'Présentation de l’entreprise',steps:'Étapes',professionals:'Prestations pour les professionnels',contact:'Contact',phoneLabel:'Libellé du téléphone',emailLabel:'Libellé de l’email',addressLabel:'Libellé de l’adresse',
  form:'Formulaire de demande de devis',nom:'Nom',commune:'Commune',besoin:'Besoin',message:'Message',replyLegend:'Titre des moyens de réponse',needPlaceholder:'Texte avant le choix de prestation',needs:'Prestations proposées',chauffage:'Chauffage',pac:'Pompe à chaleur',climatisation:'Climatisation',plomberie:'Plomberie',ventilation:'Ventilation',autre:'Autre demande',messageHelp:'Aide à la saisie du projet',privacyText:'Information sur les données personnelles',privacyLink:'Lien vers les données personnelles',submitLabel:'Bouton d’envoi',newLabel:'Bouton de nouvelle demande',noScriptBefore:'Texte sans JavaScript, avant le téléphone',noScriptAfter:'Texte sans JavaScript, après le téléphone',
  messages:'Messages de confirmation et d’erreur',sending:'Envoi en cours',retry:'Nouvelle tentative',newRequest:'Nouvelle demande',replyRequired:'Moyen de réponse manquant',retrying:'Nouvelle tentative en cours',unavailable:'Envoi indisponible',uncertain:'Envoi non confirmé',retained:'Demande conservée pour réessayer',communicateReference:'Référence à communiquer',reference:'Référence de la demande',successNext:'Suite après l’envoi',sent:'Confirmation de transmission',validation:'Erreur de validation',invalidText:'Texte invalide',invalidCharacters:'Caractères non autorisés',length:'Longueur du texte',replyRequiredServer:'Moyen de réponse manquant (serveur)',need:'Prestation manquante',invalidReference:'Référence invalide',invalidRequest:'Demande invalide',processing:'Traitement en cours',referenceConflict:'Conflit de référence',checkResult:'Résultat à vérifier',rateLimited:'Trop de tentatives',
  accept:'Bouton d’acceptation',refuse:'Bouton de refus',close:'Bouton de fermeture',settingsLink:'Lien de personnalisation',statusAccepted:'Confirmation de l’acceptation',statusRefused:'Confirmation du refus',statusUnavailable:'Statistiques indisponibles',storageUnavailable:'Choix non mémorisé par le navigateur',
  notFound:'Page introuvable (404)',sections:'Sections de la page',paragraphs:'Paragraphes',src:'Choisir une image',alt:'Description de l’image',caption:'Légende',fit:'Présentation de l’image',position:'Position dans le cadre',width:'Largeur calculée',height:'Hauteur calculée',srcset:'Variantes calculées',path:'Adresse de la page (conservée)',kind:'Type de page (conservé)',id:'Ancre de section (conservée)'
};

export function validateAdminSettings(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('La configuration de l’administration doit être un objet.');
  const allowed = new Set(['enabled', 'turboSiteId', 'branch', 'matomoUrl']);
  for (const key of Object.keys(input)) if (!allowed.has(key)) throw new Error(`Paramètre d’administration inconnu : ${key}`);
  if (input.enabled !== undefined && typeof input.enabled !== 'boolean') throw new Error('enabled doit être un booléen.');
  const enabled = input.enabled === true;
  const turboSiteId = input.turboSiteId ?? '';
  if (typeof turboSiteId !== 'string' || (turboSiteId && !UUID.test(turboSiteId))) throw new Error('L’identifiant du site Decap Turbo doit être un UUID réel.');
  if (enabled && !UUID.test(turboSiteId)) throw new Error('L’administration ne peut pas être activée sans identifiant Decap Turbo.');
  const branch = input.branch ?? 'main';
  if (branch !== 'main') throw new Error('La publication de ce site est configurée uniquement pour la branche main.');
  const matomoUrl = input.matomoUrl ?? '';
  if (typeof matomoUrl !== 'string') throw new Error('L’adresse des statistiques doit être une chaîne.');
  if (matomoUrl) {
    let url;
    try { url = new URL(matomoUrl); } catch { throw new Error('Adresse des statistiques invalide.'); }
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) throw new Error('Les statistiques nécessitent une adresse HTTPS sans identifiant, jeton ni paramètres.');
  }
  return {enabled, turboSiteId, branch, matomoUrl};
}

const labelFor = key => LABELS[key] || key.replace(/([a-z])([A-Z])/g, '$1 $2');
const isObject = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const isImage = value => isObject(value) && typeof value.src === 'string' && 'alt' in value;
const hiddenField = (name, value) => ({label:labelFor(name), name, widget:'hidden', required:false, ...(value === undefined ? {} : {default:value})});
const LINK_EXAMPLE = {label:'', href:'/contact'};
const IMAGE_EXAMPLE = {src:'/assets/logo-jlm.png', width:612, height:281, alt:''};

function imageFields(samples) {
  return [
    {label:'Choisir une image',name:'src',widget:'image',choose_url:true,required:true,
      hint:'Importez une photo JPG, PNG ou WebP, ou collez le chemin d’une image existante (/assets/…). Les nouvelles photos sont optimisées automatiquement.',
      pattern:[IMAGE_FILENAME_PATTERN,'Choisissez un fichier au nom simple, avec une extension JPG, PNG ou WebP.'],media_library:{allow_multiple:false,config:{max_file_size:15728640}}},
    {label:'Description de l’image',name:'alt',widget:'string',required:true,hint:'Décrivez ce que montre l’image pour l’accessibilité et le référencement.'},
    {label:'Légende',name:'caption',widget:'text',required:false},
    {label:'Présentation',name:'fit',widget:'select',required:false,options:[{label:'Image entière',value:'contain'},{label:'Remplir le cadre',value:'cover'}],hint:'« Image entière » conserve tout le visuel. Le fichier original n’est pas recadré.'},
    hiddenField('position'),
    hiddenField('revision'),
    {label:'Cadrage visuel',name:'framing',widget:'object',required:false,fields:[
      {label:'Position horizontale',name:'x',widget:'number',value_type:'float',min:0,max:100},
      {label:'Position verticale',name:'y',widget:'number',value_type:'float',min:0,max:100},
      {label:'Zoom',name:'zoom',widget:'number',value_type:'float',min:1,max:3}
    ]},
    {label:'Lien de l’image (facultatif)',name:'href',widget:'string',required:false,pattern:[LINK_PATTERN,'Utilisez un chemin /page, une adresse HTTPS, mailto: ou tel:.']},
    ...['width','height','srcset'].filter(key=>samples.some(s=>key in s)).map(key=>hiddenField(key))
  ];
}

function imageContext(trail, context) {
  if (trail.some(key=>['headerLogo','footerLogo'].includes(key))) return 'logo';
  if (context.page === '/') {
    if (trail.includes('hero')) return 'homehero';
    if (trail.includes('cards')) return 'homecard';
    if (trail.includes('professionals')) return 'pro';
  }
  if (trail.at(-1)==='hero') return context.heroStyle==='legacy'?'hero-legacy':'hero';
  return 'gallery';
}
function imageField(base, samples, trail, context) {
  return {...base,widget:'jlm-image',image_context:imageContext(trail,context),fields:imageFields(samples)};
}
function objectFields(samples, trail = [], context = {}) {
  if (samples.some(isImage)) return imageFields(samples);
  const keys = [...new Set(samples.flatMap(value=>Object.keys(value)))];
  return keys.map(key => {
    const values = samples.filter(value=>Object.hasOwn(value,key)).map(value=>value[key]);
    const optional = values.length < samples.length;
    return fieldFor(key, values, [...trail,key], optional, context);
  });
}

function fieldFor(name, values, trail, optional = false, context = {}) {
  const value = values[0];
  const base = {label:labelFor(name),name,required:!optional};
  if (['path','kind','id','width','height','srcset'].includes(name)) return hiddenField(name);
  if (Array.isArray(value)) {
    const entries = values.flat();
    const sample = entries[0] ?? (name === 'links' || name.endsWith('Links') ? LINK_EXAMPLE : name === 'images' ? IMAGE_EXAMPLE : '');
    const fixed = ['sections','cards','steps','reassurance','actions'].includes(name);
    const result = {...base,widget:'list',collapsed:true,default:[],required:false};
    if (fixed) Object.assign(result,{allow_add:false,allow_remove:false,allow_reorder:false,min:value.length,max:value.length,hint:'La structure est conservée pour protéger la présentation et les liens existants. Modifiez le contenu de chaque élément.'});
    if (isImage(sample)) {
      result.field = imageField({label:'Photo',name:'image',required:true},entries.length ? entries : [sample],trail,context);
      result.summary = '{{fields.image.alt}}';
    } else if (isObject(sample)) {
      result.fields = objectFields(entries.length ? entries : [sample],trail,context);
      const summaryKey = ['heading','label','strong','alt'].find(key=>Object.hasOwn(sample,key));
      if (summaryKey) result.summary = `{{fields.${summaryKey}}}`;
    } else result.field = {label:'Texte',name:'text',widget:'text',required:true};
    if (name==='images') result.label_singular='Photo';
    if (name==='paragraphs') result.label_singular='Paragraphe';
    return result;
  }
  if (isImage(value)) return imageField(base,values,trail,context);
  if (isObject(value)) return {...base,widget:'object',collapsed:true,fields:objectFields(values,trail,context)};
  if (typeof value === 'boolean') return {...base,widget:'boolean'};
  if (typeof value === 'number') return {...base,widget:'number',value_type:'int'};
  const isLong = String(value).length > 100 || String(value).includes('\n') || ['description','intro','text','lead','detail'].includes(name) || trail.includes('messages');
  const result = {...base,widget:isLong?'text':'string'};
  if (trail.includes('servicesMenu') && name==='heading') result.label=trail.includes('groups')?'Nom de la rubrique':'Titre du menu des prestations';
  if (['accept','refuse'].includes(name)) result.hint='Gardez un libellé court et explicite : la personne doit comprendre si elle accepte ou refuse les statistiques.';
  if (name==='href') Object.assign(result,{pattern:[LINK_PATTERN,'Utilisez un chemin /page, une adresse HTTPS, mailto: ou tel:.'],hint:'Conservez les liens existants sauf si leur destination change réellement.'});
  if (trail.length===1 && name==='title') result.hint='Titre affiché dans Google et dans l’onglet du navigateur. Décrivez précisément la page.';
  if (trail.length===1 && name==='description') result.hint='Résumé de la page proposé aux moteurs de recherche. Gardez un texte unique et utile.';
  const tokens = [...new Set(String(value).match(/\{[a-zA-Z]+\}/g) || [])];
  if (tokens.length) {
    result.hint=`Conservez ces repères, remplacés automatiquement : ${tokens.join(', ')}.`;
    result.pattern = [`^${tokens.map(token=>`(?=[\\s\\S]*${token.replace(/[{}]/g,'\\$&')})`).join('')}[\\s\\S]*$`,'Conservez les repères entre accolades indiqués sous ce champ.'];
  }
  return result;
}

function safeContentFile(file) {
  if (!/^(?:home|contact-page)\.json$|^pages\/[a-z0-9-]+\.json$/.test(file)) throw new Error(`Fichier de page non autorisé : ${file}`);
  return `src/content/${file}`;
}

export async function createAdminConfig({rootDir=DEFAULT_ROOT,settings={}}={}) {
  const active = validateAdminSettings(settings);
  const readJson = async file => JSON.parse(await readFile(path.join(rootDir,file),'utf8'));
  const registry = await readJson('src/content/page-registry.json');
  if (!Array.isArray(registry.pages) || registry.pages.length!==17) throw new Error('Le registre doit contenir les 17 pages du site.');
  const pageFiles = [];
  for (const page of registry.pages) {
    const file = safeContentFile(page.file);
    const data = await readJson(file);
    const name = page.path==='/'?'accueil':page.path.slice(1);
    pageFiles.push({name,label:page.path==='/'?'Accueil':page.path==='/contact'?'Contact et demande de devis':data.h1,
      file,description:`Adresse conservée : ${page.path}`,fields:objectFields([data],[],{page:page.path,heroStyle:page.heroStyle}),preview_path:page.path});
  }
  const common = await readJson('src/content/site-content.json');
  const system = await readJson('src/content/system-pages.json');
  const analyticsCopy = await readJson('src/content/analytics-copy.json');
  const config = {
    backend:{name:'turbo-github',turbo_site_id:active.turboSiteId || 'CONFIGURATION_REQUISE',branch:active.branch},
    publish_mode:'editorial_workflow',locale:'fr',site_url:SITE_URL,display_url:SITE_URL,
    logo:{src:`${SITE_URL}/assets/logo-jlm.png`,show_in_header:true},show_preview_links:false,media_folder:'src/assets/uploads',public_folder:'/assets/uploads',
    // Resizing here would upscale small files; the Sharp build sets the maximum size without enlargement.
    media_processing:{enabled:true,format:{enabled:true,default:'webp'},quality:82,strip_metadata:true,width:null,height:null},
    slug:{encoding:'ascii',clean_accents:true,sanitize_replacement:'-'},
    collections:[
      {name:'pages',label:'Pages du site',description:'Les 17 pages du site. Enregistrez vos changements en brouillon, puis choisissez Publier lorsque vous êtes prêt.',format:'json',delete:false,editor:{preview:true},files:pageFiles},
      {name:'site',label:'Éléments communs',description:'Coordonnées, logos, en-tête, navigation, pied de page et libellés partagés.',format:'json',delete:false,editor:{preview:true},files:[{name:'contenu-global',label:'Identité et éléments communs',file:'src/content/site-content.json',fields:objectFields([common])},{name:'statistiques-confidentialite',label:'Textes des statistiques et de confidentialité',file:'src/content/analytics-copy.json',fields:objectFields([analyticsCopy])}]},
      {name:'systeme',label:'Page introuvable',description:'Textes et liens de la page 404.',format:'json',delete:false,editor:{preview:true},files:[{name:'page-introuvable',label:'Page introuvable (404)',file:'src/content/system-pages.json',fields:objectFields([system])}]}
    ]
  };
  const runtime = {...active,decapVersion:ADMIN_VERSION,siteUrl:SITE_URL,repositoryUrl:REPOSITORY_URL};
  return {config,runtime};
}

/** Public configuration only: never put credentials or access tokens in settings. */
export async function generateAdminConfig({rootDir=DEFAULT_ROOT,outputDir=path.join(rootDir,'src/admin'),settings}={}) {
  if (settings===undefined) {
    try { settings=JSON.parse(await readFile(path.join(rootDir,'config/admin.json'),'utf8')); }
    catch (error) { if (error.code!=='ENOENT') throw error; settings={}; }
  }
  const result = await createAdminConfig({rootDir,settings});
  await mkdir(outputDir,{recursive:true});
  await writeFile(path.join(outputDir,'config.yml'),JSON.stringify(result.config,null,2)+'\n');
  await writeFile(path.join(outputDir,'runtime-config.json'),JSON.stringify(result.runtime,null,2)+'\n');
  return result;
}

if (process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const outputDir = process.argv[2] ? path.resolve(process.argv[2]) : path.join(DEFAULT_ROOT,'src/admin');
  const {runtime}=await generateAdminConfig({outputDir});
  process.stdout.write(`Configuration administration : ${runtime.enabled?'activée':'en attente de connexion sécurisée'}.\n`);
}
