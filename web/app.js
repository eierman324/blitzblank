const $ = (id) => document.getElementById(id);

function el(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

async function api(path, method = 'GET') {
  const res = await fetch(path, {
    method,
    headers: method === 'GET' ? {} : { 'content-type': 'application/json' },
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || String(res.status)), { code: data.error, status: res.status });
  return data;
}

/* ---------- Toiletten ---------- */

async function loadToilets() {
  const list = $('toilets');
  try {
    const { toilets } = await api('/api/toilets');
    list.replaceChildren(...toilets.map((t) => {
      const li = document.createElement('li');
      const left = document.createElement('div');
      left.append(el('div', t.name));
      if (t.open_reports > 0) left.append(el('div', `${t.open_reports} offene Meldung(en)`, 'meta'));
      const open = t.status === 'open';
      li.append(left, el('span', open ? 'geöffnet' : 'geschlossen', `badge ${open ? 'open' : 'closed'}`));
      return li;
    }));
  } catch {
    list.replaceChildren(el('li', 'Konnte die Toiletten nicht laden.'));
  }
}

/* ---------- Anmeldung ---------- */

const ERRORS = {
  no_pending: 'Die Anmeldung ist abgelaufen. Bitte neu starten.',
  phone_in_use: 'Diese Handynummer gehört schon zu einem anderen Konto.',
  nc_revoke_failed: 'Der Zugriff konnte nicht automatisch zurückgegeben werden. Bitte entferne „Blitzblank“ in der Nextcloud unter Einstellungen → Sicherheit.',
  bad_origin: 'Ungültige Anfrage. Bitte Seite neu laden.',
};
const errorText = (e) => ERRORS[e.code] || 'Etwas ist schiefgelaufen. Bitte nochmal versuchen.';

let pollTimer = null;
const stopPolling = () => { clearInterval(pollTimer); pollTimer = null; };

function showError(e) {
  stopPolling();
  $('login-error').textContent = errorText(e);
  $('login-error').hidden = false;
}

function showStep(step, data = {}) {
  $('step-whatsapp').hidden = step !== 'whatsapp';
  $('step-nextcloud').hidden = step !== 'nextcloud';
  if (step === 'whatsapp') {
    $('wa-code').textContent = data.code || '';
    if (data.whatsapp_url) $('wa-link').href = data.whatsapp_url;
    stopPolling();
    pollTimer = setInterval(async () => {
      try {
        const s = await api('/api/auth/status');
        if (s.step !== 'whatsapp') { stopPolling(); s.step === 'done' ? loggedIn() : showStep(s.step); }
      } catch (e) { showError(e); }
    }, 3000);
  }
}

async function openLogin() {
  $('login').hidden = false;
  $('login-error').hidden = true;
  $('nc-waiting').hidden = true;
  $('nc-start').disabled = false;
  try {
    const data = await api('/api/auth/start', 'POST');
    showStep(data.step, data);
  } catch (e) { showError(e); }
}

async function startNextcloud() {
  $('login-error').hidden = true;
  // Fenster sofort im Klick oeffnen, sonst blockiert der Browser das Popup
  const win = window.open('about:blank', '_blank');
  try {
    const { login_url } = await api('/api/auth/nextcloud', 'POST');
    if (win) win.location.href = login_url; else window.location.href = login_url;
    $('nc-start').disabled = true;
    $('nc-waiting').hidden = false;
    stopPolling();
    pollTimer = setInterval(async () => {
      try {
        const r = await api('/api/auth/nextcloud/poll', 'POST');
        if (r.step === 'done') { stopPolling(); loggedIn(); }
      } catch (e) { $('nc-start').disabled = false; $('nc-waiting').hidden = true; showError(e); }
    }, 3000);
  } catch (e) {
    if (win) win.close();
    showError(e);
  }
}

function loggedIn() {
  $('login').hidden = true;
  refreshAccount();
}

async function refreshAccount() {
  try {
    await api('/api/me');
    $('login-open').hidden = true;
    $('account-info').hidden = false;
  } catch {
    $('login-open').hidden = false;
    $('account-info').hidden = true;
  }
}

$('login-open').addEventListener('click', openLogin);
$('nc-start').addEventListener('click', startNextcloud);
$('login-cancel').addEventListener('click', () => { stopPolling(); $('login').hidden = true; });
$('logout').addEventListener('click', async () => { await api('/api/auth/logout', 'POST').catch(() => {}); refreshAccount(); });

refreshAccount();
loadToilets();
setInterval(loadToilets, 30000);
