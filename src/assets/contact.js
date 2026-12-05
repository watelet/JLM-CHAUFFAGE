const form = document.querySelector('#contact-form');
const status = document.querySelector('#form-status');
const submit = document.querySelector('#send-contact');
const newContact = document.querySelector('#new-contact');
const fields = [...form.querySelectorAll('input, select, textarea')];
let requestId = crypto.randomUUID();
let previousPayload = null;
let attempt = null;
let phase = 'editing';
let sending = false;
let reference = '';

function show(message, success = false) {
  status.textContent = message;
  status.className = success ? 'status-success' : 'status-error';
  status.focus();
}

function updateControls() {
  const locked = sending || phase !== 'editing';
  for (const field of fields) {
    if (field.tagName === 'SELECT') field.disabled = locked;
    else field.readOnly = locked;
  }
  submit.disabled = sending || phase === 'sent';
  submit.textContent = sending ? 'Envoi en cours…' : phase === 'uncertain' ? 'Réessayer la même demande' : 'Envoyer ma demande';
  newContact.hidden = phase !== 'sent';
  newContact.disabled = sending;
  if (sending) form.setAttribute('aria-busy', 'true');
  else form.removeAttribute('aria-busy');
}

function uncertain(message) {
  phase = 'uncertain';
  show(`${message} Votre demande est conservée sans modification. Vous pouvez réessayer la même demande ou appeler le 03 83 25 72 00.${reference ? ` Communiquez cette référence à JLM : ${reference}.` : ''}`);
}

function clearErrors() {
  form.querySelectorAll('.field-error').forEach(el => { el.textContent = ''; });
  form.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid'));
}

newContact.addEventListener('click', () => {
  if (sending || phase !== 'sent') return;
  form.reset();
  clearErrors();
  requestId = crypto.randomUUID();
  previousPayload = null;
  attempt = null;
  reference = '';
  phase = 'editing';
  updateControls();
  status.textContent = 'Vous pouvez saisir une nouvelle demande.';
  status.className = '';
  form.elements.nom.focus();
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (sending || phase === 'sent') return;
  clearErrors();
  if (phase === 'editing') {
    const values = Object.fromEntries(new FormData(form));
    if (!values.email.trim() && !values.telephone.trim()) {
      const message = 'Indiquez votre adresse email ou votre numéro de téléphone pour que nous puissions vous répondre.';
      document.getElementById('email-error').textContent = message;
      form.elements.email.setAttribute('aria-invalid', 'true');
      show(message);
      form.elements.email.focus();
      return;
    }
    if (!form.reportValidity()) return;
    const payload = JSON.stringify(values);
    if (previousPayload !== null && previousPayload !== payload) requestId = crypto.randomUUID();
    previousPayload = payload;
    attempt = { ...values, requestId };
  }
  sending = true;
  updateControls();
  status.textContent = phase === 'uncertain' ? 'Nouvelle tentative avec la même demande…' : 'Envoi en cours…';
  status.className = '';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25000);
  try {
    const response = await fetch(form.action, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(attempt), signal: controller.signal, credentials: 'same-origin'
    });
    const result = await response.json();
    if (!result || typeof result.ok !== 'boolean' || typeof result.message !== 'string'
      || result.ok !== response.ok || (result.ok && (typeof result.reference !== 'string' || !result.reference))
      || (!result.ok && ![400, 403, 405, 409, 413, 415, 422, 429, 503].includes(response.status))) {
      throw new Error('Unconfirmed response');
    }
    if (typeof result.reference === 'string' && result.reference) reference = result.reference;
    if (!result.ok) {
      if (phase === 'uncertain' || reference) {
        uncertain(result.message);
        return;
      }
      for (const [field, message] of Object.entries(result.errors || {})) {
        const error = document.getElementById(field + '-error');
        if (error) {
          error.textContent = message;
          form.elements[field]?.setAttribute('aria-invalid', 'true');
        }
      }
      show(result.message || 'La demande n’a pas pu être envoyée. Appelez-nous au 03 83 25 72 00.');
      return;
    }
    phase = 'sent';
    show(`${result.message} Référence : ${reference}. Pour écrire un autre message, choisissez « Faire une nouvelle demande ».`, true);
    window.dispatchEvent(new CustomEvent('demande_devis_envoyee'));
  } catch {
    uncertain('L’envoi n’a pas pu être confirmé.');
  } finally {
    clearTimeout(timeout);
    sending = false;
    updateControls();
  }
});
