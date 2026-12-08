import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const script = await readFile(new URL('../src/assets/navigation.js', import.meta.url), 'utf8');

function fixture({ enhance = true, withServices = true, hideBlurs = false } = {}) {
  const listeners = new Map(), mediaListeners = [], telephoneEvents = [];
  const document = {
    activeElement: null,
    addEventListener(type, handler) { const list=listeners.get(type)||[];list.push(handler);listeners.set(type,list); },
    querySelector(selector) { return all.find(node=>node.matches(selector)) || null; },
  };
  const all=[];
  class Element {
    constructor(tag, attrs = {}, parent = null) {
      this.tag=tag;this.attrs=new Map(Object.entries(attrs));this.parent=parent;
      const classes=new Set((attrs.class||'').split(' ').filter(Boolean));
      this.classList={
        add:value=>classes.add(value),remove:value=>classes.delete(value),contains:value=>classes.has(value),
        toggle(value,force){const next=force===undefined?!classes.has(value):Boolean(force);if(next)classes.add(value);else classes.delete(value);return next;},
      };
      all.push(this);
    }
    getAttribute(name){return this.attrs.get(name)??null;}
    setAttribute(name,value){this.attrs.set(name,String(value));}
    get hidden(){return this.attrs.has('hidden');}
    set hidden(value){
      if(value)this.attrs.set('hidden','');else this.attrs.delete('hidden');
      if(value && hideBlurs && this.contains(document.activeElement)){
        const previous=document.activeElement;document.activeElement=document.documentElement;
        emit('focusout',previous,{relatedTarget:null});
      }
    }
    contains(target){for(let node=target;node;node=node.parent)if(node===this)return true;return false;}
    matches(selector){
      if(selector==='#navigation a')return this.tag==='a' && Boolean(this.parent?.closest('#navigation'));
      if(selector==='a[href^="tel:"]')return this.tag==='a' && (this.getAttribute('href')||'').startsWith('tel:');
      if(selector.startsWith('.'))return this.classList.contains(selector.slice(1));
      if(selector.startsWith('#'))return this.getAttribute('id')===selector.slice(1);
      return this.tag===selector;
    }
    closest(selector){for(let node=this;node;node=node.parent)if(node.matches(selector))return node;return null;}
    focus(){
      if(document.activeElement===this)return;
      const previous=document.activeElement;
      if(previous)emit('focusout',previous,{relatedTarget:this});
      document.activeElement=this;
      emit('focusin',this,{relatedTarget:previous});
    }
  }
  function emit(type,target,props={}) {
    const event={type,target,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},...props};
    for(const handler of listeners.get(type)||[])handler(event);
    return event;
  }
  function click(target){
    // Buttons/links receive native pointer focus before their click bubbles.
    (target.closest('button')||target.closest('a'))?.focus();
    return emit('click',target);
  }
  const html=new Element('html');document.documentElement=html;
  const context=vm.createContext({
    document,
    window:{dispatchEvent:event=>telephoneEvents.push(event)},
    CustomEvent:class {constructor(type){this.type=type;}},
    matchMedia:query=>{
      assert.equal(query,'(min-width: 801px)');
      return {addEventListener(type,handler){assert.equal(type,'change');mediaListeners.push(handler);}};
    },
  });
  // Deliberately load in the head, before any navigation elements exist.
  if(enhance)vm.runInContext(script,context);
  const body=new Element('body',{},html),header=new Element('header',{},body);
  const menuButton=new Element('button',{class:'menu-toggle','aria-expanded':'false','aria-controls':'navigation'},header);
  const menuIcon=new Element('span',{},menuButton);
  const navigation=new Element('nav',{id:'navigation'},header);
  let overview,servicesButton,chevron,panel,closeButton,closeIcon,heading,firstLink,lastLink,servicePhone;
  if(withServices){
    const group=new Element('div',{class:'services-nav'},navigation);
    overview=new Element('a',{class:'services-overview',href:'/prestations'},group);
    servicesButton=new Element('button',{class:'services-toggle','aria-expanded':'false','aria-controls':'services-menu-panel'},group);
    chevron=new Element('span',{class:'services-chevron'},servicesButton);
    panel=new Element('div',{class:'services-menu',id:'services-menu-panel',hidden:''},group);
    heading=new Element('h2',{id:'services-menu-title'},panel);
    closeButton=new Element('button',{class:'services-close'},panel);
    closeIcon=new Element('span',{},closeButton);
    firstLink=new Element('a',{href:'/les-pompes-a-chaleur-pac'},panel);
    lastLink=new Element('a',{href:'/climatisation'},panel);
    servicePhone=new Element('a',{href:'tel:+33383257200'},panel);
  }
  const otherLink=new Element('a',{href:'/contact'},navigation),navSpace=new Element('span',{},navigation);
  const main=new Element('main',{},body),outsideButton=new Element('button',{},main),outsideText=new Element('p',{},main);
  const outsidePhone=new Element('a',{href:'tel:+33383257200'},main),phoneText=new Element('span',{},outsidePhone);
  document.activeElement=body;
  return {document,html,body,menuButton,menuIcon,navigation,overview,servicesButton,chevron,panel,closeButton,closeIcon,heading,firstLink,lastLink,servicePhone,otherLink,navSpace,outsideButton,outsideText,outsidePhone,phoneText,telephoneEvents,
    click,emit,key:(key,target=document.activeElement)=>emit('keydown',target,{key}),
    resize:matches=>mediaListeners.forEach(handler=>handler({matches})),
  };
}
function assertServices(ui,open) {
  assert.equal(ui.servicesButton.getAttribute('aria-expanded'),String(open));
  assert.equal(ui.panel.classList.contains('is-open'),open);
  assert.equal(ui.panel.hidden,!open);
}
function assertMenu(ui,open) {
  assert.equal(ui.menuButton.getAttribute('aria-expanded'),String(open));
  assert.equal(ui.navigation.classList.contains('is-open'),open);
}
function openBoth(ui){ui.click(ui.menuIcon);ui.click(ui.chevron);assertMenu(ui,true);assertServices(ui,true);}

test('la délégation fonctionne avant parsing du header et garde le lien de secours sans JavaScript',()=>{
  const plain=fixture({enhance:false});
  assert.equal(plain.html.classList.contains('navigation-ready'),false);
  assert.equal(plain.overview.getAttribute('href'),'/prestations');assert.equal(plain.overview.hidden,false);
  assertServices(plain,false);
  const ui=fixture();
  assert.equal(ui.html.classList.contains('navigation-ready'),true);
  openBoth(ui);assert.equal(ui.document.activeElement,ui.servicesButton);
  ui.click(ui.chevron);assertServices(ui,false);assertMenu(ui,true);
});

test('Entrée et Espace conservent leur activation native sans double basculement',()=>{
  const ui=fixture();ui.click(ui.menuButton);ui.servicesButton.focus();
  for(const key of ['Enter',' ']){
    const wasOpen=ui.servicesButton.getAttribute('aria-expanded')==='true';
    assert.equal(ui.key(key).defaultPrevented,false);assertServices(ui,wasOpen);
    ui.click(ui.servicesButton);assertServices(ui,!wasOpen);
  }
});

test('Escape ferme d’abord les prestations puis le parent mobile avec retour du focus au bon bouton',()=>{
  const ui=fixture();openBoth(ui);ui.firstLink.focus();
  assert.equal(ui.key('Escape').defaultPrevented,true);
  assertServices(ui,false);assertMenu(ui,true);assert.equal(ui.document.activeElement,ui.servicesButton);
  assert.equal(ui.key('Escape').defaultPrevented,true);
  assertServices(ui,false);assertMenu(ui,false);assert.equal(ui.document.activeElement,ui.menuButton);
  assert.equal(ui.key('Escape').defaultPrevented,false);
});

test('Fermer rend le focus au déclencheur et fermer le parent réinitialise également les prestations',()=>{
  const ui=fixture();openBoth(ui);ui.firstLink.focus();ui.click(ui.closeIcon);
  assertServices(ui,false);assertMenu(ui,true);assert.equal(ui.document.activeElement,ui.servicesButton);
  ui.click(ui.servicesButton);ui.click(ui.menuIcon);
  assertServices(ui,false);assertMenu(ui,false);
  ui.click(ui.menuButton);assertServices(ui,false);assertMenu(ui,true);
});

test('le blur provoqué par le masquage du panneau ne ferme pas son parent lors du premier Escape',()=>{
  const ui=fixture({hideBlurs:true});openBoth(ui);ui.firstLink.focus();
  ui.key('Escape');assertServices(ui,false);assertMenu(ui,true);assert.equal(ui.document.activeElement,ui.servicesButton);
  ui.click(ui.servicesButton);ui.lastLink.focus();ui.click(ui.closeButton);
  assertServices(ui,false);assertMenu(ui,true);assert.equal(ui.document.activeElement,ui.servicesButton);
});

test('le clic extérieur ferme les panneaux sans déplacer le focus de la destination',()=>{
  const ui=fixture();openBoth(ui);ui.click(ui.heading);assertServices(ui,true);
  ui.click(ui.navSpace);assertServices(ui,false);assertMenu(ui,true);
  ui.click(ui.servicesButton);ui.click(ui.outsideButton);
  assertServices(ui,false);assertMenu(ui,false);assert.equal(ui.document.activeElement,ui.outsideButton);
  openBoth(ui);ui.click(ui.outsideText);assertServices(ui,false);assertMenu(ui,false);
});

test('choisir un lien ferme les menus et conserve le comportement de navigation natif',()=>{
  const ui=fixture();openBoth(ui);
  const event=ui.click(ui.lastLink);
  assert.equal(event.defaultPrevented,false);assertServices(ui,false);assertMenu(ui,false);
  assert.equal(ui.lastLink.getAttribute('href'),'/climatisation');
});

test('Tab reste libre et quitter la navigation au clavier referme sans piège de focus',()=>{
  const ui=fixture();openBoth(ui);
  assert.equal(ui.key('Tab').defaultPrevented,false);
  ui.firstLink.focus();assertServices(ui,true);
  assert.equal(ui.key('Tab').defaultPrevented,false);ui.lastLink.focus();assertServices(ui,true);
  ui.otherLink.focus();assertServices(ui,false);assertMenu(ui,true);assert.equal(ui.document.activeElement,ui.otherLink);
  ui.outsideButton.focus();assertMenu(ui,false);assert.equal(ui.document.activeElement,ui.outsideButton);
  openBoth(ui);ui.firstLink.focus();
  assert.equal(ui.emit('keydown',ui.firstLink,{key:'Tab',shiftKey:true}).defaultPrevented,false);
  ui.servicesButton.focus();assert.equal(ui.document.activeElement,ui.servicesButton);
  ui.menuButton.focus();assertServices(ui,false);assertMenu(ui,true);
});

test('sortir vers les contrôles du navigateur referme sans réimposer un focus dans la page',()=>{
  const ui=fixture();openBoth(ui);ui.lastLink.focus();
  ui.document.activeElement=ui.body;ui.emit('focusout',ui.lastLink,{relatedTarget:null});
  assertServices(ui,false);assertMenu(ui,false);assert.equal(ui.document.activeElement,ui.body);
});

test('les deux franchissements du seuil801px réinitialisent états et focus devenu invisible',()=>{
  const ui=fixture();openBoth(ui);ui.lastLink.focus();ui.resize(true);
  assertServices(ui,false);assertMenu(ui,false);assert.equal(ui.document.activeElement,ui.servicesButton);
  ui.click(ui.servicesButton);assertServices(ui,true);ui.firstLink.focus();ui.resize(false);
  assertServices(ui,false);assertMenu(ui,false);assert.equal(ui.document.activeElement,ui.menuButton);
  ui.outsideButton.focus();ui.resize(true);assert.equal(ui.document.activeElement,ui.outsideButton);
});

test('les appels téléphoniques émettent toujours un événement unique sans donnée personnelle',()=>{
  const ui=fixture();openBoth(ui);
  assert.equal(ui.click(ui.servicePhone).defaultPrevented,false);assertServices(ui,false);assertMenu(ui,false);
  assert.equal(ui.telephoneEvents.length,1);assert.equal(ui.telephoneEvents[0].type,'clic_telephone');
  assert.equal(ui.telephoneEvents[0].detail,undefined);
  ui.click(ui.phoneText);assert.equal(ui.telephoneEvents.length,2);
  assert.deepEqual(Object.keys(ui.telephoneEvents[1]),['type']);
});

test('un ancien header sans sous-menu conserve son menu mobile et ses appels',()=>{
  const ui=fixture({withServices:false});
  ui.click(ui.menuButton);assertMenu(ui,true);
  ui.key('Escape');assertMenu(ui,false);assert.equal(ui.document.activeElement,ui.menuButton);
  ui.click(ui.phoneText);assert.equal(ui.telephoneEvents.length,1);
  assert.doesNotThrow(()=>ui.resize(true));
});
