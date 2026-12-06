import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

// Exercise the real event handlers with a small DOM boundary. Fetch never reaches a network.
const source = await readFile(new URL('../src/assets/contact.js', import.meta.url), 'utf8');
const initial = {nom:'Test technique',email:'test@example.invalid',telephone:'',commune:'Ludres',besoin:'chauffage',message:'TEST AUTOMATIQUE sans envoi réel.',website:''};
const answer = (status, body) => ({status,ok:status>=200&&status<300,json:async()=>body});
const success = () => answer(200,{ok:true,message:'Votre demande a été transmise au service d’envoi.',reference:'JLM-20261205-ABCDEF012345'});
const unavailable = () => answer(503,{ok:false,message:'Le formulaire est temporairement indisponible.'});
function fixture(transport = async()=>unavailable(), messages) {
  const data = {...initial},calls=[],events=[],eventRecords=[],timers=new Map();
  let focus=null,uuid=0,submitHandler,newHandler;
  const element = (id, tagName='INPUT') => ({id,tagName,disabled:false,readOnly:false,hidden:false,textContent:'',className:'',attributes:new Map(),setAttribute(k,v){this.attributes.set(k,v);},removeAttribute(k){this.attributes.delete(k);},focus(){focus=id;}});
  const fields=Object.fromEntries(Object.keys(data).map(k=>[k,element(k,k==='besoin'?'SELECT':k==='message'?'TEXTAREA':'INPUT')]));
  const errors=Object.fromEntries(Object.keys(data).map(k=>[k+'-error',element(k+'-error','P')]));
  const status=element('form-status','DIV'),button=element('send-contact','BUTTON'),newButton=element('new-contact','BUTTON');
  newButton.hidden=true;
  newButton.addEventListener=(name,handler)=>{assert.equal(name,'click');newHandler=handler;};
  const form={action:'https://test.invalid/api/contact.php',elements:fields,attributes:new Map(),valid:true,
    ...(messages===undefined?{}:{dataset:{messages:typeof messages==='string'?messages:JSON.stringify(messages)}}),
    addEventListener(name,handler){assert.equal(name,'submit');submitHandler=handler;},
    querySelectorAll(selector){if(selector==='input, select, textarea')return Object.values(fields);if(selector==='.field-error')return Object.values(errors);if(selector==='[aria-invalid]')return Object.values(fields).filter(f=>f.attributes.has('aria-invalid'));throw Error(selector);},
    reportValidity(){return this.valid;},setAttribute(k,v){this.attributes.set(k,v);},removeAttribute(k){this.attributes.delete(k);},
    reset(){for(const key of Object.keys(data))data[key]='';}
  };
  const context=vm.createContext({document:{querySelector:s=>({'#contact-form':form,'#form-status':status,'#send-contact':button,'#new-contact':newButton})[s],getElementById:id=>errors[id]||null},
    crypto:{randomUUID:()=>`8cd580a4-e7e0-4adc-989b-${String(++uuid).padStart(12,'0')}`},
    FormData:class {constructor(){this.entries=Object.entries(data).filter(([key])=>!fields[key].disabled);}[Symbol.iterator](){return this.entries[Symbol.iterator]();}},
    AbortController,JSON,Object,Set,CustomEvent:class {constructor(type,options={}){this.type=type;this.detail=options.detail??null;}},window:{dispatchEvent(event){events.push(event.type);eventRecords.push(event);}},
    setTimeout(callback){const id=timers.size+1;timers.set(id,callback);return id;},clearTimeout(id){timers.delete(id);},
    fetch:async(url,options)=>{calls.push({url,body:JSON.parse(options.body),options});return transport(url,options);}
  });
  vm.runInContext(source,context);
  return {data,calls,events,eventRecords,fields,errors,status,button,newButton,form,timers,get focus(){return focus;},send:()=>submitHandler({preventDefault(){}}),startNew:()=>newHandler(),expire:()=>[...timers.values()].forEach(callback=>callback())};
}

test('Double clic : une requête, puis nouvelle demande uniquement après action explicite',async()=>{
  let complete;
  const f=fixture(()=>new Promise(resolve=>{complete=resolve;}));
  const pending=f.send();await f.send();
  assert.equal(f.calls.length,1);assert.equal(f.button.disabled,true);assert.equal(f.form.attributes.get('aria-busy'),'true');
  assert.equal(f.fields.message.readOnly,true);assert.equal(f.fields.besoin.disabled,true);
  complete(success());await pending;
  assert.equal(f.status.className,'status-success');assert.equal(f.focus,'form-status');assert.equal(f.newButton.hidden,false);
  assert.equal(f.button.disabled,true);assert.equal(f.fields.message.readOnly,true);assert.equal(f.form.attributes.has('aria-busy'),false);
  assert.deepEqual(f.data,initial);assert.equal(f.events.length,1);
  f.data.message='Une autre demande saisie par un script.';await f.send();assert.equal(f.calls.length,1);
  f.startNew();assert.equal(f.focus,'nom');assert.equal(f.fields.message.readOnly,false);assert.equal(f.fields.besoin.disabled,false);assert.equal(f.newButton.hidden,true);
  Object.assign(f.data,initial);const next=f.send();complete(success());await next;
  assert.equal(f.calls.length,2);assert.notEqual(f.calls[0].body.requestId,f.calls[1].body.requestId);assert.equal(f.events.length,2);
});

test('Erreur réseau : saisie conservée et réessai strictement identique, même si les valeurs DOM changent',async()=>{
  let first=true;
  const f=fixture(async()=>{if(first){first=false;throw Error('Network failed');}return success();});
  await f.send();const original=f.calls[0].body;
  assert.deepEqual(f.data,initial);assert.equal(f.fields.nom.readOnly,true);assert.equal(f.fields.besoin.disabled,true);
  assert.equal(f.button.textContent,'Réessayer la même demande');assert.equal(f.newButton.hidden,true);assert.equal(f.status.className,'status-error');
  f.startNew();assert.equal(f.fields.nom.readOnly,true);
  f.data.message='Modification extérieure au formulaire verrouillé.';await f.send();
  assert.deepEqual(f.calls[1].body,original);assert.equal(f.events.length,1);
});

test('Délai expiré et réponse illisible restent incertains sans nouvelle identité',async()=>{
  for(const kind of ['timeout','invalid-json','invalid-success']){
    const f=fixture(async(_url,options)=>{
      if(kind==='timeout')return new Promise((_resolve,reject)=>options.signal.addEventListener('abort',()=>reject(Error('Timeout'))));
      if(kind==='invalid-json')return {ok:true,status:200,json:async()=>{throw Error('Not JSON');}};
      return answer(200,{ok:true,message:'Succès sans preuve de référence'});
    });
    const pending=f.send();if(kind==='timeout')f.expire();await pending;
    assert.equal(f.status.className,'status-error',kind);assert.equal(f.fields.message.readOnly,true,kind);assert.equal(f.newButton.hidden,true,kind);assert.equal(f.events.length,0,kind);assert.deepEqual(f.data,initial);
  }
});

test('Référence incertaine : le réessai ne peut pas déverrouiller la tentative avant une confirmation',async()=>{
  let count=0;
  const f=fixture(async()=>{count++;if(count===1)return answer(503,{ok:false,message:'Le résultat de cet envoi doit être vérifié.',reference:'JLM-20261205-ABCDEF012345'});return count===2?unavailable():success();});
  await f.send();assert.match(f.status.textContent,/Communiquez cette référence à JLM : JLM-/);
  await f.send();assert.equal(f.fields.nom.readOnly,true);assert.equal(f.newButton.hidden,true);
  await f.send();assert.equal(f.status.className,'status-success');assert.deepEqual(f.calls.map(c=>c.body.requestId),[f.calls[0].body.requestId,f.calls[0].body.requestId,f.calls[0].body.requestId]);
});

test('Refus initial 503 : pas de faux succès, saisie modifiable et conservée',async()=>{
  const f=fixture();await f.send();
  assert.equal(f.status.className,'status-error');assert.equal(f.events.length,0);assert.equal(f.fields.nom.readOnly,false);assert.equal(f.fields.besoin.disabled,false);assert.equal(f.button.disabled,false);assert.equal(f.newButton.hidden,true);assert.deepEqual(f.data,initial);
});

test('Erreur de validation : annonce, description du champ et correction avec nouvelle identité',async()=>{
  let count=0;
  const f=fixture(async()=>++count===1?answer(422,{ok:false,message:'Merci de vérifier les champs.',errors:{telephone:'Saisissez un numéro valide.'}}):success());
  await f.send();assert.equal(f.errors['telephone-error'].textContent,'Saisissez un numéro valide.');assert.equal(f.fields.telephone.attributes.get('aria-invalid'),'true');assert.equal(f.focus,'form-status');assert.equal(f.fields.telephone.readOnly,false);
  f.data.telephone='03 83 25 72 00';await f.send();assert.notEqual(f.calls[0].body.requestId,f.calls[1].body.requestId);assert.equal(f.fields.telephone.attributes.has('aria-invalid'),false);
});

test('Moyen de contact absent : erreur liée au champ, aucun appel serveur',async()=>{
  const f=fixture();f.data.email='';await f.send();
  assert.equal(f.calls.length,0);assert.equal(f.focus,'email');assert.equal(f.fields.email.attributes.get('aria-invalid'),'true');assert.match(f.errors['email-error'].textContent,/email ou votre numéro/);
});


test('Textes CMS : substitution et réessai identique ; un seul événement sans données après confirmation',async()=>{
  let complete;
  const messages={sending:'Transmission en cours…',retry:'Reprendre cet envoi',submitLabel:'Transmettre mon projet',newLabel:'Écrire un autre projet',
    retrying:'Vérification du même envoi…',uncertain:'Le résultat reste à vérifier.',retained:'Réessayez sans modifier votre demande ou appelez {telephone}.',
    phoneDisplay:'01 02 03 04 05',sent:'Votre projet a été transmis à JLM.',reference:'Votre référence de suivi : {reference}.',
    successNext:'Pour continuer, choisissez « {newLabel} ».',newRequest:'Le formulaire est prêt pour votre prochain projet.'};
  const f=fixture(()=>new Promise(resolve=>{complete=resolve;}),messages);
  const first=f.send();
  assert.equal(f.button.textContent,messages.sending);assert.equal(f.status.textContent,messages.sending);
  assert.deepEqual(f.events,[]);
  complete(answer(200,{ok:true,message:'Votre demande a été transmise au service d’envoi.'}));await first;
  assert.equal(f.status.className,'status-error');assert.equal(f.button.textContent,messages.retry);
  assert.equal(f.status.textContent,'Le résultat reste à vérifier. Réessayez sans modifier votre demande ou appelez 01 02 03 04 05.');
  assert.deepEqual(f.events,[]);
  const payload=f.calls[0].body;
  f.data.message='Une modification extérieure ne doit pas changer la tentative.';
  const retry=f.send();await f.send();
  assert.equal(f.status.textContent,messages.retrying);assert.deepEqual(f.calls[1].body,payload);assert.equal(f.calls.length,2);
  assert.deepEqual(f.events,[]);
  complete(success());await retry;await f.send();
  assert.equal(f.status.className,'status-success');
  assert.equal(f.status.textContent,'Votre projet a été transmis à JLM. Votre référence de suivi : JLM-20261205-ABCDEF012345. Pour continuer, choisissez « Écrire un autre projet ».');
  assert.equal(f.newButton.textContent,messages.newLabel);
  assert.deepEqual(f.events,['jlm:quote-sent']);
  assert.equal(f.eventRecords[0].detail,null);
  const eventJSON=JSON.stringify(f.eventRecords);
  for(const privateValue of [initial.nom,initial.email,initial.commune,initial.message,payload.requestId,'JLM-20261205-ABCDEF012345'])assert.equal(eventJSON.includes(privateValue),false);
  f.startNew();assert.equal(f.status.textContent,messages.newRequest);assert.equal(f.button.textContent,messages.submitLabel);
  assert.equal(f.fields.message.readOnly,false);assert.equal(f.events.length,1);
});

test('Validation serveur connue : les textes CMS gardent les bornes, le champ en erreur et les refus',async()=>{
  let count=0;
  const f=fixture(async()=>++count===1?answer(422,{ok:false,message:'Merci de vérifier les champs du formulaire.',errors:{telephone:'Saisissez un numéro de téléphone valide.',message:'Saisissez entre 20 et 5000 caractères.'}}):answer(503,{ok:false,message:'Le formulaire est temporairement indisponible. Merci de réessayer plus tard ou de nous appeler.'}),
    {validation:'Corrigez les informations signalées.',telephone:'Vérifiez votre numéro de téléphone.',length:'Ce texte doit compter de {min} à {max} caractères.',unavailable:'Appelez-nous au {telephone} pour votre demande.',phoneDisplay:'01 02 03 04 05'});
  await f.send();
  assert.equal(f.status.textContent,'Corrigez les informations signalées.');
  assert.equal(f.errors['telephone-error'].textContent,'Vérifiez votre numéro de téléphone.');
  assert.equal(f.errors['message-error'].textContent,'Ce texte doit compter de 20 à 5000 caractères.');
  assert.equal(f.fields.telephone.attributes.get('aria-invalid'),'true');assert.equal(f.fields.message.attributes.get('aria-invalid'),'true');
  assert.equal(f.fields.message.readOnly,false);assert.equal(f.events.length,0);
  f.data.telephone='03 83 25 72 00';await f.send();
  assert.equal(f.status.textContent,'Appelez-nous au 01 02 03 04 05 pour votre demande.');
  assert.notEqual(f.calls[0].body.requestId,f.calls[1].body.requestId);assert.equal(f.status.className,'status-error');assert.equal(f.events.length,0);
});

test('Référence incertaine personnalisée : référence conservée et aucun événement de succès',async()=>{
  const f=fixture(async()=>answer(503,{ok:false,message:'Le résultat de cet envoi doit être vérifié. Contactez-nous avec cette référence.',reference:'JLM-20261205-ABCDEF012345'}),
    {checkResult:'Vérifions la réception ensemble.',retained:'Votre demande est conservée. Appelez le {telephone}.',communicateReference:'Votre interlocuteur aura besoin de {reference}.',phoneDisplay:'01 02 03 04 05'});
  await f.send();
  assert.equal(f.status.textContent,'Vérifions la réception ensemble. Votre demande est conservée. Appelez le 01 02 03 04 05. Votre interlocuteur aura besoin de JLM-20261205-ABCDEF012345.');
  assert.equal(f.fields.message.readOnly,true);assert.equal(f.newButton.hidden,true);assert.equal(f.events.length,0);
});

test('Une configuration de texte invalide conserve les textes de secours et la référence de confirmation',async()=>{
  for(const messages of ['{broken',[],{sending:42,reference:'Confirmation sans référence',successNext:'Autre demande sans repère',phoneDisplay:null}]){
    const f=fixture(async()=>success(),messages);
    await f.send();
    assert.equal(f.status.textContent,'Votre demande a été transmise au service d’envoi. Référence : JLM-20261205-ABCDEF012345. Pour écrire un autre message, choisissez « Faire une nouvelle demande ».');
    assert.deepEqual(f.events,['jlm:quote-sent']);
  }
});

test('Les messages personnalisés ne peuvent pas convertir une réponse incohérente en confirmation',async()=>{
  const responses=[answer(503,{ok:true,message:'Votre demande a été transmise au service d’envoi.',reference:'JLM-20261205-ABCDEF012345'}),answer(200,{ok:false,message:'Merci de vérifier les champs du formulaire.'}),answer(200,{ok:true,message:'Votre demande a été transmise au service d’envoi.',reference:''})];
  for(const response of responses){
    const f=fixture(async()=>response,{sent:'Votre demande est confirmée.'});await f.send();
    assert.equal(f.status.className,'status-error');assert.equal(f.fields.message.readOnly,true);assert.equal(f.events.length,0);
  }
});
