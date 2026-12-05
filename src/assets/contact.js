const form = document.querySelector('#contact-form');
const status = document.querySelector('#form-status');
const submit = document.querySelector('#send-contact');
let requestId = crypto.randomUUID();
let sending = false;
let previousPayload = null;
const trackedRequests = new Set();
function show(message, success=false) {
  status.textContent = message;
  status.className = success ? 'status-success' : 'status-error';
  status.focus();
}
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (sending) return;
  form.querySelectorAll('.field-error').forEach(el => {el.textContent='';});
  form.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid'));
  const values = Object.fromEntries(new FormData(form));
  if (!values.email.trim() && !values.telephone.trim()) {
    show('Indiquez votre adresse email ou votre numéro de téléphone pour que nous puissions vous répondre.');
    form.elements.email.setAttribute('aria-invalid','true');
    form.elements.email.focus();
    return;
  }
  if (!form.reportValidity()) return;
  const payload = JSON.stringify(values);
  if (previousPayload !== null && previousPayload !== payload) requestId = crypto.randomUUID();
  previousPayload = payload;
  const fields = [...form.querySelectorAll('input, select, textarea')];
  fields.forEach(field => { field.disabled = true; });
  sending=true; submit.disabled=true; form.setAttribute('aria-busy','true');
  status.textContent='Envoi en cours…';status.className='';
  const controller = new AbortController();
  const timeout=setTimeout(()=>controller.abort(),25000);
  try {
    const response=await fetch(form.action,{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({...values,requestId}),signal:controller.signal,credentials:'same-origin'});
    const result=await response.json();
    if (!response.ok || result.ok !== true) {
      for (const [field,message] of Object.entries(result.errors||{})) {
        const error=document.getElementById(field+'-error');
        if(error) {error.textContent=message;form.elements[field]?.setAttribute('aria-invalid','true');}
      }
      show((result.message||'La demande n’a pas pu être envoyée. Appelez-nous au 03 83 25 72 00.')+(result.reference?' Référence : '+result.reference+'.':''));
      return;
    }
    show(result.message+(result.reference?' Référence : '+result.reference+'.':''),true);
    if (!trackedRequests.has(requestId)) {
      trackedRequests.add(requestId);
      window.dispatchEvent(new CustomEvent('demande_devis_envoyee'));
    }
  } catch {
    show('L’envoi n’a pas pu être confirmé. Vos informations sont conservées sur cette page. Réessayez ou appelez le 03 83 25 72 00.');
  } finally {clearTimeout(timeout);sending=false;submit.disabled=false;fields.forEach(field => { field.disabled = false; });form.removeAttribute('aria-busy');}
});
