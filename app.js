let me = null, authMode = 'login', adminTab = 'users';
const $ = (id) => document.getElementById(id);

async function api(url, method = 'GET', body) {
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}
function el(tag, props = {}, ...kids) { const e = document.createElement(tag); Object.assign(e, props); kids.forEach(k => e.append(k)); return e; }

function show(name) {
  document.querySelectorAll('.view').forEach(v => v.classList.add('hidden'));
  $('view-' + name).classList.remove('hidden');
  window.scrollTo(0, 0);
}

function renderNav() {
  const nav = $('nav'); nav.replaceChildren();
  if (!me) {
    nav.append(el('button', { className: 'ghost', textContent: 'Log in', onclick: () => openAuth('login') }),
               el('button', { textContent: 'Sign up', onclick: () => openAuth('signup') }));
  } else {
    nav.append(el('button', { className: 'ghost', textContent: 'Dashboard', onclick: showDash }));
    if (me.role === 'admin') nav.append(el('button', { className: 'ghost', textContent: 'Admin', onclick: showAdmin }));
    nav.append(el('button', { textContent: 'Log out', onclick: logout }));
  }
}

// ----- auth -----
function openAuth(mode) {
  authMode = mode;
  $('tab-login').classList.toggle('on', mode === 'login');
  $('tab-signup').classList.toggle('on', mode === 'signup');
  $('a-name').style.display = mode === 'signup' ? '' : 'none';
  $('a-name').required = mode === 'signup';
  $('auth-btn').textContent = mode === 'login' ? 'Log in' : 'Create account';
  $('auth-msg').textContent = '';
  show('auth');
}
$('tab-login').onclick = () => openAuth('login');
$('tab-signup').onclick = () => openAuth('signup');

$('auth-form').onsubmit = async (e) => {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(e.target));
  $('auth-msg').textContent = '';
  try {
    me = await api(authMode === 'login' ? '/api/login' : '/api/signup', 'POST', f);
    e.target.reset(); renderNav(); showDash();
  } catch (err) { $('auth-msg').textContent = err.message; }
};

async function logout() { await api('/api/logout', 'POST'); me = null; renderNav(); show('home'); }

function showDash() {
  $('dash-title').textContent = 'Hello, ' + me.name;
  $('dash-sub').textContent = me.email + ' · ' + me.role;
  show('dash');
}

// ----- contact form -----
$('contact').onsubmit = async (e) => {
  e.preventDefault();
  const m = $('contact-msg');
  try {
    await api('/api/contact', 'POST', Object.fromEntries(new FormData(e.target)));
    m.className = 'msg ok'; m.textContent = 'Thanks! We will reply soon.'; e.target.reset();
  } catch (err) { m.className = 'msg'; m.textContent = err.message; }
};

// ----- admin panel -----
$('at-users').onclick = () => { adminTab = 'users'; showAdmin(); };
$('at-msgs').onclick = () => { adminTab = 'msgs'; showAdmin(); };

async function showAdmin() {
  show('admin');
  $('at-users').classList.toggle('on', adminTab === 'users');
  $('at-msgs').classList.toggle('on', adminTab === 'msgs');
  const msg = $('admin-msg'), body = $('admin-body'); msg.textContent = '';
  const run = async (fn) => { try { await fn(); showAdmin(); } catch (err) { msg.textContent = err.message; } };
  try {
    if (adminTab === 'users') {
      const users = await api('/api/admin/users');
      const tb = el('tbody');
      users.forEach(u => {
        const act = el('td');
        if (u.id === me.id) act.append('(you)');
        else {
          act.append(
            el('button', { className: 'ghost', textContent: u.role === 'admin' ? 'Make user' : 'Make admin',
              onclick: () => run(() => api('/api/admin/users/' + u.id, 'PATCH', { role: u.role === 'admin' ? 'user' : 'admin' })) }), ' ',
            el('button', { className: 'danger', textContent: 'Delete',
              onclick: (ev) => { if (ev.target.dataset.sure) run(() => api('/api/admin/users/' + u.id, 'DELETE')); else { ev.target.dataset.sure = 1; ev.target.textContent = 'Click again'; } } }));
        }
        tb.append(el('tr', {}, el('td', { textContent: u.name }), el('td', { textContent: u.email }),
          el('td', {}, el('span', { className: 'badge', textContent: u.role })),
          el('td', { textContent: new Date(u.createdAt).toLocaleDateString() }), act));
      });
      body.replaceChildren(el('table', {}, el('thead', {}, el('tr', {}, ...['Name', 'Email', 'Role', 'Joined', ''].map(h => el('th', { textContent: h })))), tb));
    } else {
      const msgs = await api('/api/admin/messages');
      if (!msgs.length) return body.replaceChildren(el('p', { className: 'muted', textContent: 'No messages yet.' }));
      const tb = el('tbody');
      msgs.forEach(m => tb.append(el('tr', {}, el('td', { textContent: m.name }), el('td', { textContent: m.email }),
        el('td', { textContent: m.message }), el('td', { textContent: new Date(m.createdAt).toLocaleString() }),
        el('td', {}, el('button', { className: 'danger', textContent: 'Delete', onclick: () => run(() => api('/api/admin/messages/' + m.id, 'DELETE')) })))));
      body.replaceChildren(el('table', {}, el('thead', {}, el('tr', {}, ...['Name', 'Email', 'Message', 'Date', ''].map(h => el('th', { textContent: h })))), tb));
    }
  } catch (err) { msg.textContent = err.message; }
}

// ----- start -----
document.querySelectorAll('[data-view]').forEach(a => a.onclick = (e) => { e.preventDefault(); show(a.dataset.view); });
$('yr').textContent = new Date().getFullYear();
(async () => { try { me = await api('/api/me'); } catch { me = null; } renderNav(); })();
