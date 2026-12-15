(()=>{
'use strict';
const byId=id=>document.getElementById(id);
const qAll=s=>[...document.querySelectorAll(s)];
const names={cond:'Gaz à condensation',gas:'Chaudière gaz de 1995',oil:'Chaudière fioul ancienne',electric:'Radiateurs électriques',propane:'Chaudière propane',logs:'Bois bûche',pellets:'Granulés de bois',hybrid:'PAC hybride gaz',pump:'Pompe à chaleur'};
const fmt=n=>Math.round(n).toLocaleString('fr-FR');
const modeName={cost:'€',life:'kg'};
let houseType='house',active='cost',showAll=false,latest=null;
const heating=byId('chauffage');
for(const [id,title] of Object.entries(names))heating.add(new Option(title,id));
const original=module_logement.sample;
let advanced=null;
const different=(a,b)=>Object.keys(b).some(k=>a[k]!==b[k]);
const shortName={cond:'le gaz à condensation',gas:'la chaudière gaz de 1995',oil:'la chaudière fioul ancienne',electric:'les radiateurs électriques',propane:'la chaudière propane',logs:'les bûches',pellets:'les granulés de bois',hybrid:'la PAC hybride gaz',pump:'la pompe à chaleur'};
const indicator=(n)=>fmt(n)+' '+modeName[active];
function formProfile(){
 const postal=byId('postal').value.trim(),year=Number(byId('year').value),area=Number(byId('area').value.trim().replace(',','.'));
 const department=postal.startsWith('20')?byId('corse').value:'';
 byId('corselabel').hidden=!postal.startsWith('20');
 if(!/^\d{5}$/.test(postal))throw new Error('Indiquez les 5 chiffres du code postal.');
 if(!module_logement.validArea(area)||!/^\d{1,4}([.,]\d{1,2})?$/.test(byId('area').value.trim()))throw new Error('Indiquez une surface chauffée de 1 à 1 000 m².');
 if(!module_logement.validYear(year)||!/^\d{4}$/.test(byId('year').value))throw new Error('Indiquez l’année de construction sur 4 chiffres, jusqu’à '+module_logement.currentYear()+'.');
 const saved=advanced?.profile||original;
 return {...saved,type:houseType,postal,year,area,department,...(saved.postal===postal?{}:{altitude:'',dju:''})};
}
function refresh(){
 const base=heating.value;
 qAll('[data-type]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.type===houseType)));
 qAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===active)));
 document.querySelector('.compare').classList.toggle('carbon',active==='life');
 let profile,estimate,rows;
 try{
  profile=formProfile();
  estimate=module_logement.estimate(profile);
  if(advanced&&!different(profile,advanced.profile))estimate.heat=advanced.params.heat;
  rows=module_model.simulate({...advanced?.params||module_model.defaults,heat:estimate.heat},base,advanced?.tariffs).rows;
 }catch(e){
  latest=null;
  byId('error').hidden=false;byId('error').textContent=e.message;
  byId('activeCompare').hidden=true;byId('unavailable').hidden=false;
  byId('reset').hidden=false;byId('perimetre').textContent='Estimation du chauffage seul.';
  return;
 }
 latest={profile,baseId:base};
 byId('error').hidden=true;byId('activeCompare').hidden=false;byId('unavailable').hidden=true;
 const custom=advanced&&different(advanced.tariffs,module_model.tariffDefaults);
 const initial=!different(profile,original)&&!custom&&(!advanced||!different(advanced.params,module_model.defaults));
 byId('reset').hidden=initial&&base==='cond';
 byId('example').textContent=initial?'Exemple à Nancy':'Estimation · '+profile.postal;
 byId('scenario').textContent=(houseType==='house'?'Maison':'Appartement')+' de '+profile.area.toLocaleString('fr-FR')+' m² · '+profile.year;
 const keys=[...new Set([base,'hybrid','pump','cond','electric'])].slice(0,3);
 const selected=showAll?[rows[0],...rows.slice(1).sort((a,b)=>b[active]-a[active])]:keys.map(k=>rows.find(r=>r.id===k));
 const max=Math.max(.000001,...selected.map(r=>r[active]));
 const best=selected.reduce((a,b)=>a[active]<b[active]?a:b);
 const rendered=selected.map((r,i)=>{
  const row=document.createElement('div');row.className='row'+(r.id===best.id&&i?' best':'');
  row.innerHTML='<span>'+names[r.id]+'</span><span class="track" aria-hidden="true"><span class="fill" style="--w:'+100*r[active]/max+'%"></span></span><b class="num">'+indicator(r[active])+'</b>';
  return row;
 });
 byId('bars').replaceChildren(...rendered);
 const diff=rows[0][active]-best[active], insight=byId('insight');
 insight.classList.toggle('neutral',diff<.5);
 const unit=active==='cost'?'€':'kg de CO₂e';
 const ib=diff<.5?'Votre système est déjà parmi les moins '+(active==='cost'?'coûteux':'émetteurs')+' de cette sélection.':
   '<b>Environ '+fmt(diff)+' '+unit+' de moins par an</b> avec '+shortName[best.id]+' plutôt qu’avec '+shortName[base]+'.';
 insight.innerHTML='<svg><use href="#'+(active==='cost'?'euro':'leaf')+'"/></svg><span>'+ib+'</span>';
 byId('all').textContent=showAll?'Revenir aux 3 systèmes':'Afficher les 9 systèmes';
 byId('all').setAttribute('aria-expanded',String(showAll));
 byId('perimetre').textContent=(active==='cost'?'Énergie TTC, hors abonnement, pose et entretien · '+(custom?'Tarifs personnalisés.':'Tarifs indicatifs, selon les sources.'):'Émissions en kg CO₂e sur le cycle de vie de l’énergie, hors équipements.')+' Chauffage seul : '+fmt(estimate.heat)+' kWh de chaleur/an.';
}
byId('home').addEventListener('input',refresh);
byId('home').addEventListener('submit',e=>{e.preventDefault();refresh();if(latest)document.querySelector('.compare').scrollIntoView()});
qAll('[data-type]').forEach(b=>b.onclick=()=>{houseType=b.dataset.type;refresh()});
qAll('[data-mode]').forEach(b=>b.onclick=()=>{active=b.dataset.mode;refresh()});
byId('reset').onclick=()=>{frame?.remove();frame=null;advanced=null;byId('home').reset();heating.value='cond';houseType='house';active='cost';showAll=false;refresh()};
byId('all').onclick=()=>{showAll=!showAll;refresh()};
const modal=byId('bilan');
let frame,pending;
function openFull(mode){
 if(!latest){byId('error').scrollIntoView({block:'center'});return}
 pending={jlm:'estimation',...latest,mode,onlyBase:!!advanced&&!different(latest.profile,advanced.profile)};
 if(!frame){
  frame=document.createElement('iframe');
  frame.title='Simulateur complet · JLM Chauffage';
  frame.name='jlmAccueil';
  frame.src=byId('framewrap').dataset.src||'/assets/simulateur/bilan.html';
  byId('framewrap').replaceChildren(frame);
 }else if(frame.contentWindow?.jlmRead)frame.contentWindow.postMessage(pending,location.origin);
 modal.showModal();
}
window.addEventListener('message',e=>{
 if(e.origin!==location.origin||!frame||e.source!==frame.contentWindow)return;
 if(e.data?.jlm==='ready')frame.contentWindow.postMessage(pending,location.origin);
 if(e.data?.jlm==='close')modal.close();
});
modal.addEventListener('close',()=>{
 if(!frame?.contentWindow?.jlmRead)return;
 advanced=frame.contentWindow.jlmRead();
 const h=advanced.profile;
 houseType=h.type;
 for(const field of ['year','area','postal'])byId(field).value=String(h[field]).replace('.',',');
 byId('corse').value=h.department;
 heating.value=advanced.baseId||heating.value;
 refresh();
});
qAll('[data-open]').forEach(b=>b.addEventListener('click',()=>openFull(b.dataset.open)));
byId('back').onclick=()=>modal.close();
refresh();
})();
