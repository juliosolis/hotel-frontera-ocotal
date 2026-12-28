const form = document.querySelector('#formulario-contacto');
const notice = document.querySelector('#mensaje');
const status = notice.querySelector('[role=status]');
const button = form.querySelector('[type=submit]');
let widget;

function notify(message, type) {
  notice.classList.add('alert-' + type);
  notice.hidden = false;
  status.textContent = message;
  status.focus({ preventScroll: true });
  notice.scrollIntoView({ block: 'center' });
}

function clearNotice() {
  notice.hidden = true;
  notice.classList.remove('alert-success', 'alert-danger');
  status.textContent = '';
  button.textContent = 'Enviar mensaje';
}

notice.querySelector('button').addEventListener('click', () => {
  clearNotice();
  button.focus();
});

form.addEventListener('input', (event) => {
  if (!notice.hidden && event.target.closest('.contact-field')) clearNotice();
});

async function startVerification() {
  const response = await fetch(form.action);
  if (!response.ok) throw new Error();
  const { siteKey, canSend } = await response.json();
  if (!canSend || !siteKey) throw new Error();

  const script = document.createElement('script');
  script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  await new Promise((resolve, reject) => {
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });
  widget = turnstile.render('#verificacion-contacto', { sitekey: siteKey, action: 'contacto', size: 'flexible' });
  button.disabled = false;
}

startVerification().catch(() => {
  document.querySelector('#contacto-alternativo').hidden = false;
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (button.disabled) return;
  clearNotice();
  if (widget === undefined || !turnstile.getResponse(widget)) {
    notify('Complete la verificación para enviar su mensaje.', 'danger');
    return;
  }

  const body = new FormData(form);
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  button.textContent = 'Enviando…';
  try {
    const response = await fetch(form.action, { method: form.method, body });
    const result = await response.json();
    if (!response.ok || !result.success) {
      notify(result.msg || 'No fue posible enviar su mensaje.', 'danger');
      return;
    }
    form.reset();
    button.textContent = 'Enviado';
    notify(result.msg, 'success');
  } catch {
    notify('No fue posible enviar su mensaje. Intente de nuevo.', 'danger');
  } finally {
    button.removeAttribute('aria-busy');
    button.disabled = false;
    if (!notice.classList.contains('alert-success')) button.textContent = 'Enviar mensaje';
    turnstile.reset(widget);
  }
});
