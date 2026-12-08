import { normalizeFraming, framingStyle } from './image-framing.js';

/** Content previews use React's escaping: no editable HTML is injected. */
export function registerPreviews(CMS, h, config, { resolveAsset } = {}) {
  CMS.registerPreviewStyle('/admin/preview.css');
  const children=value=>Array.isArray(value)?value:[];
  const text=(tag,value,props={})=>value?h(tag,props,value):null;
  const links=(items,cls='preview-actions')=>h('div',{className:cls},...children(items).map((link,index)=>link?.label?h('span',{key:index,className:'preview-link',title:link.href || ''},link.label):null));
  const image=(item,getAsset,key,context='gallery')=>{
    if(!item?.src)return null;
    // Only local site media and Decap's authenticated upload assets are displayed.
    if(!/^\/assets\/(?:uploads\/)?[a-zA-Z0-9][a-zA-Z0-9_.-]*\.(?:jpe?g|png|webp)$/i.test(item.src)||item.src.includes('..'))return h('p',{key,className:'preview-image-error'},'Image à vérifier : choisissez un fichier JPG, PNG ou WebP du site.');
    const asset=resolveAsset ? resolveAsset(item.src,getAsset) : getAsset ? getAsset(item.src) : item.src;
    if(!asset)return h('p',{key,className:'preview-image-error'},'Aperçu de l’image en cours de chargement.');
    const framing=normalizeFraming(item,{context});
    const adjusted=framing.explicit || item.fit==='contain' || Boolean(item.position);
    return h('figure',{key,className:`preview-image preview-image-${context} preview-image-${framing.fit}`},h('span',{className:'preview-image-frame'},h('img',{src:String(asset),alt:item.alt || '',style:adjusted?framingStyle(item,{context}):undefined})),text('figcaption',item.caption));
  };
  const imageGrid=(items,getAsset,home=false)=>h('div',{className:`preview-gallery${home?' preview-gallery-home':''} preview-gallery-count-${Math.min(children(items).length,home?3:2)}`},...children(items).map((item,i)=>image(item,getAsset,i)));
  const gallery=(data,getAsset,home=false)=>data?h('section',{className:'preview-section'},text('h2',data.title),text('p',data.intro),imageGrid(data.images,getAsset,home)):null;
  const seo=data=>h('aside',{className:'preview-seo'},h('strong',null,'Référencement'),text('p',data.title,{className:'preview-seo-title'}),text('p',data.description));
  const banner=h('div',{className:'preview-notice'},'Aperçu du contenu en cours d’édition. Le site publié reste inchangé tant que vous ne choisissez pas « Publier ».');
  const wrap=(content,data)=>h('main',{className:'jlm-preview'},banner,h('div',{className:'preview-container'},...content,seo(data)));
  const section=(data,getAsset,key)=>h('section',{key,className:'preview-section'},text('h2',data.heading),...children(data.paragraphs).map((p,i)=>text('p',p,{key:i})),links(data.links,'preview-related'),imageGrid(data.images,getAsset));

  function page(data,getAsset) {
    return wrap([
      h('header',{key:'hero',className:'preview-hero preview-hero-page'},h('div',null,text('h1',data.h1),text('p',data.intro,{className:'preview-intro'})),image(data.hero,getAsset,'hero',['/prestations','/climatisation','/les-chaudieres-gaz'].includes(data.path)?'hero-legacy':'hero')),
      h('div',{key:'sections',className:'preview-article'},...children(data.sections).map((s,i)=>section(s,getAsset,i)),gallery(data.gallery,getAsset))
    ],data);
  }
  function home(data,getAsset) {
    const hero=data.hero || {}, services=data.services || {}, company=data.company || {}, professionals=data.professionals || {}, contact=data.contact || {};
    return wrap([
      h('header',{key:'hero',className:'preview-hero preview-hero-home'},h('div',null,text('p',hero.eyebrow,{className:'preview-eyebrow'}),h('h1',null,hero.heading,h('span',{className:'preview-emphasis'},hero.emphasis)),text('p',hero.lead,{className:'preview-intro'}),text('p',hero.detail),links(hero.actions)),h('div',{className:'preview-home-visual'},image(hero.image,getAsset,'hero','homehero'),text('h3',hero.captionHeading),text('p',hero.captionText))),
      h('div',{key:'trust',className:'preview-reassurance'},...children(data.reassurance).map((item,i)=>h('div',{key:i},text('strong',item.strong),text('p',item.text)))),
      h('section',{key:'services',className:'preview-section'},text('p',services.eyebrow,{className:'preview-eyebrow'}),text('h2',services.heading),text('p',services.intro),h('div',{className:'preview-cards preview-service-cards'},...children(services.cards).map((card,i)=>h('article',{key:i,className:'preview-card'},image(card.image,getAsset,'image','homecard'),text('small',card.number),text('h3',card.heading),text('p',card.text),links([card.link])))),text('h3',services.otherHeading),links(services.otherLinks,'preview-related')),
      gallery(data.gallery,getAsset,true),
      h('section',{key:'company',className:'preview-section'},text('p',company.eyebrow,{className:'preview-eyebrow'}),text('h2',company.heading),text('p',company.text),links([company.link]),h('div',{className:'preview-cards'},...children(company.steps).map((step,i)=>h('article',{key:i,className:'preview-card'},text('small',step.number),text('h3',step.heading),text('p',step.text))))),
      h('section',{key:'professionals',className:'preview-hero preview-hero-pro'},image(professionals.image,getAsset,'image','pro'),h('div',null,text('p',professionals.eyebrow,{className:'preview-eyebrow'}),text('h2',professionals.heading),text('p',professionals.text),links([professionals.link]))),
      h('section',{key:'contact',className:'preview-section'},text('p',contact.eyebrow,{className:'preview-eyebrow'}),text('h2',contact.heading),text('p',contact.text),links([contact.link]),h('div',{className:'preview-related'},text('span',contact.phoneLabel),text('span',contact.emailLabel),text('span',contact.addressLabel)))
    ],data);
  }
  function contactPage(data) {
    const form=data.form || {}, labels=form.labels || {};
    return wrap([
      h('header',{key:'hero',className:'preview-section'},text('p',data.breadcrumb),text('p',data.eyebrow,{className:'preview-eyebrow'}),text('h1',data.heading),text('p',data.intro,{className:'preview-intro'})),
      h('section',{key:'form',className:'preview-form'},text('h2',form.heading),text('p',form.intro),...['nom','email','telephone','commune'].map(key=>h('div',{key,className:'preview-field'},text('label',labels[key]),h('input',{disabled:true,placeholder:'', 'aria-label':labels[key] || key}))),text('p',form.replyLegend),h('div',{className:'preview-field'},text('label',labels.besoin),h('select',{disabled:true,'aria-label':labels.besoin || 'Besoin'},h('option',null,form.needPlaceholder),...Object.entries(form.needs || {}).map(([key,label])=>h('option',{key},label)))),h('div',{className:'preview-field'},text('label',labels.message),h('textarea',{disabled:true,'aria-label':labels.message || 'Projet'}),text('p',form.messageHelp)),text('p',form.privacyText),links([form.privacyLink],'preview-related'),h('button',{disabled:true,type:'button'},form.submitLabel),h('p',{className:'preview-muted'},'Le formulaire est désactivé dans cet aperçu.')),
      h('section',{key:'aside',className:'preview-section'},text('h2',data.aside?.heading),text('p',data.aside?.text)),
      h('details',{key:'messages',className:'preview-section'},h('summary',null,'Messages du formulaire'),...Object.entries(data.messages || {}).map(([key,value])=>text('p',value,{key})))
    ],data);
  }
  function commonBlock(value,getAsset,key='content') {
    if(value===null || value===undefined)return null;
    if(typeof value==='string')return text('p',value,{key});
    if(Array.isArray(value))return h('div',{key,className:'preview-group'},...value.map((item,i)=>commonBlock(item,getAsset,i)));
    if(typeof value==='object') {
      if('src' in value)return image(value,getAsset,key,key==='headerLogo'?'logo':key==='footerLogo'?'footer-logo':'gallery');
      if('label' in value && 'href' in value)return links([value]);
      return h('section',{key,className:'preview-section'},...Object.entries(value).filter(([name])=>!['width','height','srcset','id','path','kind'].includes(name)).map(([name,item])=>commonBlock(item,getAsset,name)));
    }
    return null;
  }
  for(const collection of config.collections)for(const file of collection.files) {
    const Preview=({entry,getAsset})=>{
      const source=entry.getIn(['data']);
      const data=source?.toJS?source.toJS():source || {};
      if(file.name==='accueil')return home(data,getAsset);
      if(file.name==='contact')return contactPage(data);
      if(file.name==='page-introuvable') {
        const content=data.notFound || {};
        return wrap([h('section',{key:'404',className:'preview-section'},text('p',content.eyebrow,{className:'preview-eyebrow'}),text('h1',content.heading),text('p',content.intro),links(content.actions))],content);
      }
      if(['contenu-global','statistiques-confidentialite'].includes(file.name))return wrap([commonBlock(data,getAsset)],{});
      return page(data,getAsset);
    };
    CMS.registerPreviewTemplate(file.name,Preview);
  }
}
