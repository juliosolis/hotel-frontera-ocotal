const bookingPath = '/es/reservar';
const widgetScript = 'https://rel.nearbybooking.com/cdn/widget.js';

function bookingDialog(container) {
  const dialog = container?.querySelector('dialog#nby01_vt');
  if (dialog?.querySelector('#nby01_vt_mc') && dialog.querySelector('button#nby01_vt_ce')) {
    return dialog;
  }
  return null;
}

const observeWidget = new MutationObserver(() => {
  const container = document.getElementById('nby01');
  if (!container?.hasChildNodes()) return;

  // NearbyBooking also returns HTTP 200 for its legacy error page. Keep only
  // the initialized booking dialog and discard the error page's global styles.
  if (bookingDialog(container)) container.dataset.bookingReady = '';
  else container.replaceChildren();
  observeWidget.disconnect();
});
observeWidget.observe(document.body, { childList: true, subtree: true });

window.__nby_opciones = { cuenta: 74, idioma: 'es', canal: 1 };
const script = document.createElement('script');
script.src = widgetScript;
script.async = true;
script.addEventListener('error', () => observeWidget.disconnect(), { once: true });
document.head.append(script);

function openEmbeddedBooking() {
  const dialog = document.createElement('dialog');
  if (typeof dialog.showModal !== 'function') return false;

  dialog.className = 'booking-fallback';
  dialog.setAttribute('aria-labelledby', 'booking-fallback-title');
  dialog.innerHTML = [
    '<header>',
    '  <h1 id="booking-fallback-title">Reservas</h1>',
    '  <form method="dialog"><button class="btn btn-default" autofocus>Cerrar</button></form>',
    '</header>',
    '<iframe title="Reservas de Hotel Frontera"></iframe>',
    '<footer><a target="_blank" rel="noopener">Abrir reservas en otra pestaña</a></footer>',
  ].join('\n');
  dialog.querySelector('iframe').src = bookingPath;
  dialog.querySelector('a').href = bookingPath;
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
  return true;
}

document.addEventListener('click', (event) => {
  const link = event.target.closest?.('a[href="/es/reservar"]');
  if (!link || event.defaultPrevented || event.button !== 0 ||
      event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

  const dialog = bookingDialog(document.querySelector('#nby01[data-booking-ready]'));
  if (dialog) {
    try {
      window.nearby.rel.abrir(true);
    } catch {
      // Keep the same booking flow available if the plugin cannot open.
    }
  }
  if (dialog?.open || openEmbeddedBooking()) event.preventDefault();
});
