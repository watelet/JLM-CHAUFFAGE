import { normalizeFraming, framingStyle, imageFrameGeometry } from './image-framing.js';

const SOURCE = /^\/assets\/(?:uploads\/)?[a-zA-Z0-9][a-zA-Z0-9_.-]*\.(?:jpe?g|png|webp)$/i;
const REVISION = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONTEXTS = new Set(['homehero', 'homecard', 'pro', 'hero-legacy', 'hero', 'gallery', 'logo']);
const plain = value => value?.toJS ? value.toJS() : value || {};
const clamp = (value, min, max) => Math.min(max, Math.max(min, Number(value)));
const round = value => Math.round(value * 100) / 100;

export function updateImageValue(value, field, patch) {
  // Both the existing value and the field configuration are Immutable Maps
  // supplied by Decap. Keep that representation and every unrelated property.
  let next = value?.set ? value : field.clear().merge(value || {});
  for (const [key, item] of Object.entries(patch)) {
    next = next.set(key, key === 'framing' ? field.clear().merge(item) : item);
  }
  return next;
}
export function imageValidation(value) {
  const image = plain(value);
  let message = '';
  if (!SOURCE.test(image.src || '') || image.src.includes('..')) message = 'Choisissez une image JPG, PNG ou WebP de la médiathèque du site.';
  else if (typeof image.alt !== 'string' || !image.alt.trim()) message = 'Décrivez l’image pour l’accessibilité et le référencement.';
  else if (image.revision !== undefined && (typeof image.revision !== 'string' || !REVISION.test(image.revision))) message = 'La version de l’image est invalide. Sélectionnez à nouveau la photo.';
  else if (image.fit !== undefined && !['cover', 'contain'].includes(image.fit)) message = 'Choisissez « Remplir le cadre » ou « Image entière ».';
  else if (image.framing !== undefined && (!image.framing || typeof image.framing !== 'object' || Array.isArray(image.framing) || !['x','y','zoom'].every(key => typeof image.framing[key] === 'number' && Number.isFinite(image.framing[key])) || image.framing.x < 0 || image.framing.x > 100 || image.framing.y < 0 || image.framing.y > 100 || image.framing.zoom < 1 || image.framing.zoom > 3)) message = 'Le cadrage doit rester entre 0 et 100 %, avec un zoom de 1 à 3.';
  else if (image.href && (typeof image.href !== 'string' || !/^(?:\/(?!\/)[^\s]*|#[^\s]+|https:\/\/[^\s]+|mailto:[^\s]+|tel:[+0-9 ()-]+)$/.test(image.href))) message = 'Le lien doit utiliser une page du site, HTTPS, mailto: ou tel:.';
  return message ? {error:{type:'CUSTOM',message}} : {error:false};
}
export function pointFromPointer(event, rectangle) {
  if (!rectangle?.width || !rectangle?.height) return null;
  return {x:round(clamp((event.clientX - rectangle.left) / rectangle.width * 100,0,100)),y:round(clamp((event.clientY - rectangle.top) / rectangle.height * 100,0,100))};
}
function displayUrl(asset) {
  const value = String(asset || '');
  if (/^blob:https?:\/\//.test(value)) return value;
  if (/^\/assets\/(?!.*\.\.)[^?#]+\.(?:png|jpe?g|webp)$/i.test(value)) return value;
  if (/^https:\/\/www\.jlm-chauffage\.com\/assets\/(?!.*\.\.)[^?#]+\.(?:png|jpe?g|webp)$/i.test(value)) return value;
  return '';
}

export function registerImageEditor(CMS, h, {resolveAsset = (src,getAsset,field) => getAsset ? getAsset(src,field) : src, createClass = globalThis.createClass, createRevision = () => globalThis.crypto.randomUUID()} = {}) {
  if (typeof createClass !== 'function') throw new Error('Le composant de cadrage nécessite createClass de Decap.');
  const NativeImage = CMS.getWidget('image')?.control;
  if (!NativeImage) throw new Error('Le sélecteur d’images natif est indisponible.');
  const Control = createClass({
    displayName:'JLMImageControl',
    getInitialState() { return {viewport:'desktop',failedUrl:null,loadedImage:null}; },
    shouldComponentUpdate() { return true; },
    currentImage() { return plain(this.props.value); },
    contextOptions() {
      const context = this.props.field.get('image_context');
      return {context:CONTEXTS.has(context) ? context : 'gallery',viewportWidth:this.state.viewport==='mobile'?390:1440};
    },
    change(patch) {
      if (this.props.isDisabled) return;
      this.props.onChange(updateImageValue(this.props.value,this.props.field,patch));
    },
    openMediaLibrary(options) {
      if (this.props.isDisabled) return;
      // Reopening starts a new selection, even if its path will be unchanged.
      // Opening or cancelling alone never changes the entry.
      this.mediaControlID = options?.controlID;
      this.handledMediaInsertion = null;
      return this.props.onOpenMediaLibrary(options);
    },
    selectImageSource(src, insertion) {
      if (this.props.isDisabled) return;
      if (insertion && this.handledMediaInsertion?.controlID === insertion.controlID && this.handledMediaInsertion.src === insertion.src) return;
      // Set the guard before onChange: Redux can synchronously render the
      // native control again before its insertion has been consumed.
      if (insertion) this.handledMediaInsertion = insertion;
      const patch = {src};
      if (typeof src === 'string' && src) patch.revision = createRevision();
      this.change(patch);
    },
    nativeSourceChange(src) {
      const controlID = this.mediaControlID;
      const pending = controlID && this.props.mediaPaths?.get(controlID);
      this.selectImageSource(src,pending === src && src ? {controlID,src} : null);
    },
    consumeMediaInsertion(controlID) {
      const src = this.props.mediaPaths?.get(controlID);
      // Decap deliberately skips onChange when the selected path is equal.
      // Record that confirmed selection in the entry so a binary replacement
      // still enters the draft and triggers publication only after Publish.
      if (typeof src === 'string' && src && src === this.currentImage().src) this.selectImageSource(src,{controlID,src});
      return this.props.onRemoveInsertedMedia?.(controlID);
    },
    frameChange(patch) {
      const current = normalizeFraming(this.currentImage(),this.contextOptions());
      const framing = {x:current.x,y:current.y,zoom:current.zoom,...patch};
      this.change({framing:{x:round(clamp(framing.x,0,100)),y:round(clamp(framing.y,0,100)),zoom:round(clamp(framing.zoom,1,3))}});
    },
    fitChange(fit) {
      const current = normalizeFraming(this.currentImage(),this.contextOptions());
      this.change({fit,framing:{x:current.x,y:current.y,zoom:fit==='contain'?1:current.zoom}});
    },
    pointerPosition(event) {
      if (this.props.isDisabled || normalizeFraming(this.currentImage(),this.contextOptions()).fit==='contain') return;
      const point = pointFromPointer(event,event.currentTarget.getBoundingClientRect());
      if (point) this.frameChange(point);
    },
    pointerDown(event) {
      if (this.props.isDisabled || event.button > 0) return;
      event.preventDefault();
      this.dragging = event.pointerId;
      event.currentTarget.setPointerCapture?.(event.pointerId);
      this.pointerPosition(event);
    },
    pointerMove(event) { if (this.dragging === event.pointerId) this.pointerPosition(event); },
    pointerUp(event) {
      if (this.dragging === event.pointerId) this.dragging = null;
      if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    },
    keyPosition(event) {
      const changes = {ArrowLeft:['x',-1],ArrowRight:['x',1],ArrowUp:['y',-1],ArrowDown:['y',1]};
      if (!changes[event.key] || this.props.isDisabled) return;
      const current = normalizeFraming(this.currentImage(),this.contextOptions());
      if (current.fit==='contain') return;
      event.preventDefault();
      const [axis,direction] = changes[event.key];
      this.frameChange({[axis]:current[axis]+direction*(event.shiftKey?10:1)});
    },
    isValid() { return imageValidation(this.props.value); },
    focus() { this.firstInput?.focus(); },
    render() {
      const image = this.currentImage(), options = this.contextOptions();
      const framing = normalizeFraming(image,options), disabled = Boolean(this.props.isDisabled);
      const fields = this.props.field.get('fields'), nativeField = fields.find(field=>field.get('name')==='src');
      const nativeGetAsset = (src,field) => resolveAsset(src,this.props.getAsset,field);
      let url = '', asset = null;
      if (SOURCE.test(image.src || '') && !image.src.includes('..')) {
        try { asset = nativeGetAsset(image.src,nativeField); url = displayUrl(asset); } catch { /* An unresolved draft stays editable. */ }
      }
      const loading = asset?.path === 'empty.svg';
      const loaded = this.state.loadedImage?.url===url ? this.state.loadedImage : null;
      const measuredImage = loaded ? {...image,width:loaded.width,height:loaded.height} : image;
      const geometry = imageFrameGeometry(options.context,{...options,image:measuredImage});
      const ratio = Number.isFinite(geometry.ratio) && geometry.ratio>0 ? geometry.ratio : 1.6;
      const failed = this.state.failedUrl === url && Boolean(url);
      const forID = this.props.forID || 'jlm-image';
      const input = (key,label,{multiline=false,required=false}={}) => h('label',{className:'jlm-image-text-field',key,htmlFor:forID+'-'+key},h('span',null,label,required?' *':''),h(multiline?'textarea':'input',{id:forID+'-'+key,type:multiline?undefined:'text',value:image[key] || '',rows:multiline?2:undefined,disabled,required,ref:key==='alt'?node=>{this.firstInput=node;}:undefined,onChange:event=>this.change({[key]:event.target.value})}));
      const slider = (key,label,min,max,step) => {
        const inactive = disabled || framing.fit==='contain';
        return h('label',{className:'jlm-image-slider',key,htmlFor:forID+'-'+key},h('span',null,label,h('output',{htmlFor:forID+'-'+key},key==='zoom'?`${Math.round(framing[key]*100)} %`:`${Math.round(framing[key])} %`)),h('input',{id:forID+'-'+key,type:'range',min,max,step,value:framing[key],disabled:inactive,onChange:event=>this.frameChange({[key]:Number(event.target.value)}),'aria-valuetext':key==='zoom'?`${Math.round(framing[key]*100)} pour cent`:`${Math.round(framing[key])} pour cent`}));
      };
      return h('div',{className:'jlm-image-editor'},
        h('div',{className:'jlm-image-native'},h(NativeImage,{...this.props,field:nativeField,value:image.src || '',getAsset:nativeGetAsset,onChange:this.nativeSourceChange,onOpenMediaLibrary:this.openMediaLibrary,onRemoveInsertedMedia:this.consumeMediaInsertion,forID:forID+'-source'})),
        h('section',{className:'jlm-image-framing','aria-labelledby':forID+'-framing-title'},
          h('div',{className:'jlm-image-heading'},h('div',null,h('strong',{id:forID+'-framing-title'},'Ajuster l’image dans son cadre'),h('p',null,'Le fichier original reste intact. Le cadrage sera appliqué à la publication.'))),
          h('div',{className:'jlm-image-modes',role:'group','aria-label':'Présentation de l’image'},
            h('button',{type:'button',disabled,'aria-pressed':framing.fit==='cover',onClick:()=>this.fitChange('cover')},'Remplir le cadre'),
            h('button',{type:'button',disabled,'aria-pressed':framing.fit==='contain',onClick:()=>this.fitChange('contain')},'Image entière')),
          h('div',{className:'jlm-image-preview-tools'},h('span',null,'Aperçu du cadrage'),h('div',{role:'group','aria-label':'Format de l’aperçu'},
            h('button',{type:'button','aria-pressed':this.state.viewport==='desktop',onClick:()=>this.setState({viewport:'desktop'})},'Ordinateur'),
            h('button',{type:'button','aria-pressed':this.state.viewport==='mobile',onClick:()=>this.setState({viewport:'mobile'})},'Mobile'))),
          h('div',{className:'jlm-image-preview-stage'},h('div',{className:'jlm-image-frame'+(framing.fit==='contain'?' jlm-image-frame-contain':''),style:{aspectRatio:String(ratio),maxWidth:this.state.viewport==='mobile'?'290px':'100%'},tabIndex:disabled?-1:0,role:'group','aria-label':'Zone de cadrage : cliquez ou glissez pour déplacer le point de cadrage. Les flèches du clavier permettent aussi de le régler.',onPointerDown:this.pointerDown,onPointerMove:this.pointerMove,onPointerUp:this.pointerUp,onPointerCancel:this.pointerUp,onKeyDown:this.keyPosition},
            url && !failed?h('img',{src:url,alt:image.alt || '',draggable:false,style:framingStyle(image,options),onLoad:event=>{const width=event.currentTarget.naturalWidth,height=event.currentTarget.naturalHeight;if(width>0&&height>0&&(!loaded||loaded.width!==width||loaded.height!==height))this.setState({loadedImage:{url,width,height},failedUrl:null});},onError:()=>this.setState({failedUrl:url})}):h('p',{className:'jlm-image-unavailable',role:'status'},image.src?loading?'Chargement de l’image…':'L’aperçu de cette image est indisponible. Le fichier et ses réglages sont conservés.':'Choisissez une image pour préparer son cadrage.'),
            url && !failed && framing.fit==='cover'?h('span',{className:'jlm-image-focal-point',style:{left:framing.x+'%',top:framing.y+'%'},'aria-hidden':'true'}):null)),
          image.src && !loading && (!url || failed)?h('button',{type:'button',className:'jlm-image-reset',onClick:()=>this.setState({failedUrl:null})},'Réessayer l’aperçu'):null,
          h('p',{className:'jlm-image-hint'},framing.fit==='contain'?'Toute l’image est visible. Des espaces peuvent apparaître autour du visuel.':'Cliquez ou glissez sur l’aperçu, puis ajustez le zoom. Les réglages s’appliquent aux deux formats.'),
          h('div',{className:'jlm-image-sliders'},slider('x','Position horizontale',0,100,1),slider('y','Position verticale',0,100,1),slider('zoom','Zoom',1,3,.05)),
          h('button',{type:'button',className:'jlm-image-reset',disabled,onClick:()=>this.frameChange({x:50,y:50,zoom:1})},'Recentrer')),
        h('div',{className:'jlm-image-descriptions'},input('alt','Description de l’image',{multiline:true,required:true}),h('p',{className:'jlm-image-hint'},'Décrivez ce que montre l’image pour les personnes qui ne la voient pas et pour le référencement.'),input('caption','Légende (facultative)',{multiline:true}),input('href','Lien de l’image (facultatif)')));
    }
  });
  CMS.registerWidget({name:'jlm-image',controlComponent:Control,allowMapValue:true});
  return Control;
}
