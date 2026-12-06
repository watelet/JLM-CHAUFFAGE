const form = document.querySelector('#contact-form');
const status = document.querySelector('#form-status');
const submit = document.querySelector('#send-contact');
const newContact = document.querySelector('#new-contact');
const fields = [...form.querySelectorAll('input, select, textarea')];

// The same public text model drives the rendered form and its interactive states.
// A missing/invalid model falls back to the existing interface, without changing
// the server's status, request identity or confirmation requirements.
const defaultMessages = {
  sending: 'Envoi en cours…',
  retry: 'Réessayer la même demande',
  submitLabel: 'Envoyer ma demande',
  newLabel: 'Faire une nouvelle demande',
  phoneDisplay: '03 83 25 72 00',
  newRequest: 'Vous pouvez saisir une nouvelle demande.',
  replyRequired: 'Indiquez votre adresse email ou votre numéro de téléphone pour que nous puissions vous répondre.',
  retrying: 'Nouvelle tentative avec la même demande…',
  unavailable: 'La demande n’a pas pu être envoyée. Appelez-nous au {telephone}.',
  uncertain: 'L’envoi n’a pas pu être confirmé.',
  retained: 'Votre demande est conservée sans modification. Vous pouvez réessayer la même demande ou appeler le {telephone}.',
  communicateReference: 'Communiquez cette référence à JLM : {reference}.',
  reference: 'Référence : {reference}.',
  successNext: 'Pour écrire un autre message, choisissez « {newLabel} ».',
  sent: 'Votre demande a été transmise au service d’envoi.',
  validation: 'Merci de vérifier les champs du formulaire.',
  invalidText: 'Ce champ doit contenir du texte valide.',
  invalidCharacters: 'Ce champ contient des caractères non autorisés.',
  length: 'Saisissez entre {min} et {max} caractères.',
  email: 'Saisissez une adresse e-mail valide.',
  telephone: 'Saisissez un numéro de téléphone valide.',
  replyRequiredServer: 'Indiquez un e-mail ou un téléphone pour recevoir une réponse.',
  need: 'Choisissez le type de besoin.',
  invalidReference: 'La référence de la demande est invalide. Rechargez la page.',
  invalidRequest: 'La demande n’a pas pu être validée.',
  processing: 'Une demande est en cours de traitement. Réessayez avec la même référence.',
  referenceConflict: 'Cette référence correspond à une autre demande. Créez une nouvelle référence.',
  checkResult: 'Le résultat de cet envoi doit être vérifié. Contactez-nous avec cette référence.',
  rateLimited: 'Trop de demandes rapprochées. Merci de patienter avant de réessayer.'
};
const configuredMessages = Object.create(null);
try {
  const parsed = JSON.parse(form.dataset?.messages || '{}');
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    for (const [key, fallback] of Object.entries(defaultMessages)) {
      const value = parsed[key];
      const requiredTokens = fallback.match(/\{[a-zA-Z]+\}/g) || [];
      if (typeof value === 'string' && value.trim() && requiredTokens.every(token => value.includes(token))) {
        configuredMessages[key] = value;
      }
    }
  }
} catch { /* Older pages and invalid configuration retain the working defaults. */ }

function message(key, variables = {}) {
  const template = configuredMessages[key] || defaultMessages[key];
  const replacements = {
    telephone: configuredMessages.phoneDisplay || defaultMessages.phoneDisplay,
    newLabel: configuredMessages.newLabel || defaultMessages.newLabel,
    ...variables
  };
  return template.replace(/\{(telephone|reference|newLabel|min|max)\}/g,
    (token, name) => replacements[name] === undefined ? token : String(replacements[name]));
}

const serverMessageKeys = new Map(
  ['sent', 'validation', 'invalidText', 'invalidCharacters', 'email', 'telephone',
    'replyRequiredServer', 'need', 'invalidReference', 'invalidRequest', 'processing',
    'referenceConflict', 'checkResult', 'rateLimited'].map(key => [defaultMessages[key], key])
);
serverMessageKeys.set('Le formulaire est temporairement indisponible. Merci de réessayer plus tard ou de nous appeler.', 'unavailable');
for (const technical of ['Seules les demandes POST sont acceptées.', 'La demande est trop volumineuse.',
  'Le format JSON est requis.', 'Cette origine n’est pas autorisée.',
  'La demande JSON est invalide.', 'La demande JSON doit être un objet.']) {
  serverMessageKeys.set(technical, 'invalidRequest');
}
function serverMessage(value) {
  const key = serverMessageKeys.get(value);
  if (key && configuredMessages[key]) return message(key);
  const length = typeof value === 'string' && value.match(/^Saisissez entre ([0-9]+) et ([0-9]+) caractères\.$/);
  if (length && configuredMessages.length) return message('length', {min:length[1], max:length[2]});
  // Preserve unknown server explanations, and legacy behavior without CMS copy.
  return value;
}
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
  submit.textContent = sending ? message('sending') : phase === 'uncertain' ? message('retry') : message('submitLabel');
  newContact.textContent = message('newLabel');
  newContact.hidden = phase !== 'sent';
  newContact.disabled = sending;
  if (sending) form.setAttribute('aria-busy', 'true');
  else form.removeAttribute('aria-busy');
}

function uncertain(reason) {
  phase = 'uncertain';
  show([reason, message('retained'), reference ? message('communicateReference', {reference}) : ''].filter(Boolean).join(' '));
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
  status.textContent = message('newRequest');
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
      const explanation = message('replyRequired');
      document.getElementById('email-error').textContent = explanation;
      form.elements.email.setAttribute('aria-invalid', 'true');
      show(explanation);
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
  status.textContent = phase === 'uncertain' ? message('retrying') : message('sending');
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
        uncertain(serverMessage(result.message));
        return;
      }
      for (const [field, message] of Object.entries(result.errors || {})) {
        const error = document.getElementById(field + '-error');
        if (error) {
          error.textContent = serverMessage(message);
          form.elements[field]?.setAttribute('aria-invalid', 'true');
        }
      }
      show(serverMessage(result.message) || message('unavailable'));
      return;
    }
    phase = 'sent';
    show([serverMessage(result.message), message('reference', {reference}), message('successNext')].join(' '), true);
    // Aggregate conversion only: never attach contact fields or the request reference.
    window.dispatchEvent(new CustomEvent('jlm:quote-sent'));
  } catch {
    uncertain(message('uncertain'));
  } finally {
    clearTimeout(timeout);
    sending = false;
    updateControls();
  }
});
