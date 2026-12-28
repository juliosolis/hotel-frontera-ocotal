const form = document.querySelector('#formulario-contacto');
const status = document.querySelector('#mensaje');
const button = form.querySelector('[type=submit]');
let widget;

function notify(message, type) {
  status.className = 'alert alert-' + type;
  status.textContent = message;
  if (type === 'danger') status.focus();
}

async function startVerification() {
  const response = await fetch(form.action);
  if (!response.ok) throw new Error();
  const { siteKey, canSend } = await response.json();
  if (!canSend) return;
  if (!siteKey) throw new Error();

  const script = document.createElement('script');
  script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  await new Promise((resolve, reject) => {
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });
  widget = turnstile.render('#verificacion-contacto', { sitekey: siteKey, action: 'contacto' });
  status.textContent = '';
  form.hidden = false;
}

startVerification().catch(() => {
  notify('El formulario no está disponible. Puede llamar al hotel o escribirle por correo.', 'danger');
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (widget === undefined || !turnstile.getResponse(widget)) {
    notify('Complete la verificación para enviar su mensaje.', 'danger');
    return;
  }

  const body = new FormData(form);
  button.disabled = true;
  button.value = 'Enviando…';
  try {
    const response = await fetch(form.action, { method: form.method, body });
    const result = await response.json();
    if (!response.ok || !result.success) {
      notify(result.msg || 'No fue posible enviar su mensaje.', 'danger');
      return;
    }
    form.reset();
    notify(result.msg, 'success');
  } catch {
    notify('No fue posible enviar su mensaje. Intente de nuevo.', 'danger');
  } finally {
    turnstile.reset(widget);
    button.disabled = false;
    button.value = 'Enviar';
  }
});
