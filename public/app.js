const app = document.getElementById('app');
let me = null;
let schema = null;
let renderId = 0; // Ignores a slow response when the user has already moved on.

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const money = (v) => (v === '' || v == null ? '' : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v));
const date = (v) => (v ? new Date(`${v}T00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '');
const canEdit = () => me.role !== 'viewer';
const canDelete = () => me.role === 'admin';
const $ = (sel, root = document) => root.querySelector(sel);
const on = (sel, event, fn, root = document) => root.querySelectorAll(sel).forEach((el) => el.addEventListener(event, fn));

async function api(path, method = 'GET', body) {
  const res = await fetch(`/api/${path}`, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) });
  const data = res.status === 204 ? null : await res.json();
  if (res.ok) return data;
  if (res.status === 401 && me) { me = null; route(); }
  throw Object.assign(new Error(data.error), { status: res.status, fields: data.fields });
}

function toast(message, bad = false) {
  const el = document.createElement('div');
  el.className = `toast${bad ? ' bad' : ''}`;
  el.textContent = message;
  $('#toasts').append(el);
  setTimeout(() => el.remove(), 4000);
}
const attempt = (fn) => async (...args) => { try { await fn(...args); } catch (e) { toast(e.message, true); } };

function display(type, key, r) {
  const f = schema[type].fields[key];
  if (key === 'name' && type !== 'accounts' && !f) return esc(r.name);
  if (f.type === 'lookup') {
    const name = esc(r[key.replace(/Id$/, 'Name')]);
    return f.ref === 'users' || !r[key] ? name : `<a href="#/${f.ref}/${encodeURIComponent(r[key])}">${name}</a>`;
  }
  if (f.type === 'date') return esc(date(r[key])) + (key === 'dueDate' && r.overdue ? ' <span class="tag warn">Overdue</span>' : '');
  if (f.currency) return esc(money(r[key]));
  if (['status', 'stage', 'rating', 'priority'].includes(key) && r[key]) return `<span class="tag">${esc(r[key])}</span>`;
  return esc(r[key]);
}

/* ---------- Dialogs ---------- */
function openDialog(title, body, submitLabel, submit, danger = false) {
  const dlg = document.createElement('dialog');
  dlg.setAttribute('aria-labelledby', 'dialog-title');
  dlg.innerHTML = `<form novalidate><h2 id="dialog-title">${esc(title)}</h2>${body}
    <p class="error" role="alert" data-form-error hidden></p>
    <div class="actions"><button type="button" data-cancel>Cancel</button><button class="${danger ? 'danger' : 'primary'}">${esc(submitLabel)}</button></div></form>`;
  document.body.append(dlg);
  dlg.addEventListener('close', () => dlg.remove());
  $('[data-cancel]', dlg).onclick = () => dlg.close();
  $('form', dlg).onsubmit = async (e) => {
    e.preventDefault();
    const button = $('.actions button:last-child', dlg);
    button.disabled = true;
    dlg.querySelectorAll('[data-error]').forEach((el) => { el.textContent = ''; });
    dlg.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
    $('[data-form-error]', dlg).hidden = true;
    try { await submit(dlg); dlg.close(); } catch (err) {
      let first = null;
      for (const [key, message] of Object.entries(err.fields || {})) {
        const input = $(`[data-key="${key}"]`, dlg);
        if (!input) continue;
        input.setAttribute('aria-invalid', 'true');
        $(`[data-error="${key}"]`, dlg).textContent = message;
        first ??= input;
      }
      if (first) first.focus();
      else { const box = $('[data-form-error]', dlg); box.textContent = err.message; box.hidden = false; }
    } finally { button.disabled = false; }
  };
  dlg.showModal();
  return dlg;
}

function fieldHtml(key, f, value = '', text = '') {
  const id = `field-${key}`;
  const label = `<label for="${id}">${esc(f.label)}${f.required ? ' <span aria-hidden="true">*</span>' : ''}</label>`;
  const common = `id="${id}" data-key="${key}" aria-describedby="${id}-error"${f.required ? ' aria-required="true"' : ''}`;
  let control;
  if (f.type === 'select') {
    control = `<select ${common}>${f.required ? '' : '<option value="">None</option>'}${f.options.map((o) => `<option${o === value ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  } else if (f.type === 'lookup') {
    control = `<input ${common} role="combobox" aria-expanded="false" aria-autocomplete="list" aria-controls="${id}-list" autocomplete="off" placeholder="Type to search" data-ref="${f.ref}" data-id="${esc(value)}" value="${esc(text)}"><ul class="options" id="${id}-list" role="listbox" aria-label="${esc(f.label)} results" hidden></ul>`;
  } else {
    const type = f.type === 'number' || f.type === 'date' ? f.type : 'text';
    control = `<input ${common} type="${type}" value="${esc(value)}"${type === 'number' ? ' step="any"' : ''}>`;
  }
  return `<div class="field">${label}${control}<p class="error" id="${id}-error" data-error="${key}"></p></div>`;
}

function wireLookups(root) {
  root.querySelectorAll('[role=combobox]').forEach((input) => {
    const list = $(`#${input.getAttribute('aria-controls')}`, root);
    let timer; let active = -1; let request = 0;
    const close = () => { clearTimeout(timer); request++; list.hidden = true; active = -1; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
    const pick = (li) => { input.value = li.textContent; input.dataset.id = li.dataset.id; close(); };
    const search = () => {
      clearTimeout(timer);
      timer = setTimeout(attempt(async () => {
        const mine = ++request;
        const { items } = await api(`${input.dataset.ref}?pageSize=8&q=${encodeURIComponent(input.value.trim())}`);
        if (mine !== request) return;
        active = -1;
        list.innerHTML = items.map((x, i) => `<li role="option" id="${list.id}-${i}" aria-selected="false" data-id="${esc(x.id)}">${esc(x.name)}</li>`).join('') || '<li aria-disabled="true">No matches</li>';
        list.hidden = false;
        input.setAttribute('aria-expanded', 'true');
      }), 250);
    };
    input.addEventListener('input', () => { input.dataset.id = ''; search(); });
    input.addEventListener('click', search);
    input.addEventListener('blur', close);
    input.addEventListener('keydown', (e) => {
      const options = [...list.querySelectorAll('[role=option]')];
      if (list.hidden) return;
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      if (e.key === 'Enter' && active >= 0) { e.preventDefault(); pick(options[active]); }
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && options.length) {
        e.preventDefault();
        active = active < 0 ? (e.key === 'ArrowDown' ? 0 : options.length - 1) : (active + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
        options.forEach((o, i) => o.setAttribute('aria-selected', String(i === active)));
        input.setAttribute('aria-activedescendant', options[active].id);
        options[active].scrollIntoView({ block: 'nearest' });
      }
    });
    list.addEventListener('mousedown', (e) => { e.preventDefault(); const li = e.target.closest('[role=option]'); if (li) pick(li); });
  });
}

function readForm(dlg) {
  const out = {};
  dlg.querySelectorAll('[data-key]').forEach((el) => {
    if (el.dataset.ref) {
      if (el.value.trim() && !el.dataset.id) throw Object.assign(new Error('Choose from the list'), { fields: { [el.dataset.key]: 'Choose a value from the list' } });
      out[el.dataset.key] = el.value.trim() ? el.dataset.id : '';
    } else if (el.validity.badInput) throw Object.assign(new Error('Invalid value'), { fields: { [el.dataset.key]: 'Enter a valid value' } });
    else out[el.dataset.key] = el.value;
  });
  return out;
}

function recordForm(type, record, done, preset = {}) {
  const s = schema[type];
  const values = { ...record, ...preset };
  if (!record) { values.ownerId = me.id; values.ownerName = me.name; }
  const fields = Object.entries(s.fields).map(([k, f]) => fieldHtml(k, f, values[k] ?? f.default ?? '', values[k.replace(/Id$/, 'Name')])).join('');
  const dlg = openDialog(record ? `Edit ${s.label.toLowerCase()}` : `New ${s.label.toLowerCase()}`, `<div class="grid">${fields}</div>`, 'Save', async (d) => {
    const saved = await api(record ? `${type}/${record.id}` : type, record ? 'PATCH' : 'POST', readForm(d));
    toast(`${s.label} "${saved.name}" ${record ? 'updated' : 'created'}`);
    done(saved);
  });
  wireLookups(dlg);
  if (type === 'opportunities') {
    const sync = () => { $('[data-key=lossReason]', dlg).closest('.field').hidden = $('[data-key=stage]', dlg).value !== 'Closed Lost'; };
    $('[data-key=stage]', dlg).onchange = sync;
    sync();
  }
}

function confirmDelete(type, record) {
  openDialog(`Delete ${schema[type].label.toLowerCase()}?`, `<p>"${esc(record.name)}" will be removed. This cannot be undone.</p>`, 'Delete', async () => {
    await api(`${type}/${record.id}`, 'DELETE');
    toast(`${schema[type].label} "${record.name}" deleted`);
    location.hash = `#/${type}`;
  }, true);
}

function convertForm(lead) {
  const f = { ...schema.opportunities.fields };
  const dlg = openDialog('Convert lead', `<p>This creates an account and a contact from ${esc(lead.name)}.</p>
    <label><input type="checkbox" id="with-opp" checked style="width:auto"> Also create an opportunity</label>
    <div class="grid" id="opp-fields">${fieldHtml('name', f.name, `${lead.company} deal`)}${fieldHtml('amount', f.amount)}${fieldHtml('closeDate', f.closeDate)}</div>`, 'Convert', async (d) => {
    const withOpp = $('#with-opp', d).checked;
    const v = withOpp ? readForm(d) : {};
    if (withOpp && !v.name.trim()) throw Object.assign(new Error('Required'), { fields: { name: 'Opportunity name is required' } });
    const result = await api(`leads/${lead.id}/convert`, 'POST', withOpp ? { opportunityName: v.name, amount: v.amount, closeDate: v.closeDate } : {});
    toast(`Lead "${lead.name}" converted`);
    location.hash = `#/accounts/${result.accountId}`;
  });
  $('#with-opp', dlg).onchange = (e) => { $('#opp-fields', dlg).hidden = !e.target.checked; };
}

/* ---------- Pages ---------- */
function shell(active, content) {
  const link = (path, label) => `<a href="#/${path}"${active === path ? ' aria-current="page"' : ''}>${label}</a>`;
  app.innerHTML = `<header class="top"><a class="logo" href="#/home"><img src="/icon.svg" alt="">Tidewell</a>
    <nav aria-label="Main">${link('home', 'Home')}${Object.entries(schema).map(([k, s]) => link(k, s.plural)).join('')}${link('pipeline', 'Pipeline')}${link('reports', 'Reports')}</nav>
    <span class="who" data-testid="current-user">${esc(me.name)} (${esc(me.role)})</span><button id="logout">Log out</button></header><main>${content}</main>`;
  $('#logout').onclick = attempt(async () => { await api('logout', 'POST'); me = null; location.hash = '#/login'; route(); });
}

function loginPage() {
  document.title = 'Log in | Tidewell CRM';
  app.innerHTML = `<main class="login card"><h1>Tidewell CRM</h1><form novalidate><label>Username<input name="username" autocomplete="username"></label>
    <label>Password<input name="password" type="password" autocomplete="current-password"></label><p class="error" role="alert" hidden></p><button class="primary">Log in</button></form></main>`;
  $('form').onsubmit = async (e) => {
    e.preventDefault();
    const box = $('[role=alert]');
    const { username, password } = Object.fromEntries(new FormData(e.target));
    box.hidden = true;
    try {
      if (!username.trim() || !password) throw new Error('Enter your username and password');
      me = await api('login', 'POST', { username: username.trim(), password });
      schema = await api('schema');
      if (!location.hash || location.hash === '#/login') location.hash = '#/home'; else route();
    } catch (err) { box.textContent = err.message; box.hidden = false; }
  };
}

const stat = (label, value) => `<div class="card"><dt>${label}</dt><dd>${esc(value)}</dd></div>`;

async function homePage(id) {
  const [s, tasks] = await Promise.all([api('summary'), api(`tasks?pageSize=200&sort=dueDate&ownerId=${me.id}`)]);
  if (id !== renderId) return;
  const open = tasks.items.filter((t) => t.status !== 'Done');
  shell('home', `<div class="bar"><h1>Welcome, ${esc(me.name.split(' ')[0])}</h1></div>
    <dl class="stats">${stat('Open pipeline', money(s.openPipeline))}${stat('Won', money(s.wonAmount))}${stat('Open leads', s.openLeads)}${stat('Overdue tasks', s.overdueTasks)}</dl>
    <section class="card"><h2>My open tasks</h2>${open.length ? `<div class="scroll"><table><thead><tr><th>Subject</th><th>Due date</th><th>Priority</th></tr></thead><tbody>${open.map((t) => `<tr><td><a href="#/tasks/${t.id}">${esc(t.name)}</a></td><td>${display('tasks', 'dueDate', t)}</td><td>${display('tasks', 'priority', t)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">You have no open tasks.</p>'}</section>`);
}

function listPage(type) {
  const s = schema[type];
  const state = { q: '', filter: '', sort: '', dir: 'asc', page: 1 };
  const field = s.filterBy && s.fields[s.filterBy];
  const options = field ? [...field.options, ...(type === 'leads' ? ['Converted'] : [])] : [];
  shell(type, `<div class="bar"><h1>${s.plural}</h1><div class="actions"><a class="button" href="/api/${type}/export" download>Export CSV</a>${canEdit() ? `<button class="primary" id="new">New ${s.label.toLowerCase()}</button>` : ''}</div></div>
    <section class="card"><div class="filters"><label>Search ${s.plural.toLowerCase()}<input type="search" id="q"></label>
    ${field ? `<label>${field.label}<select id="filter"><option value="">All</option>${options.map((o) => `<option>${esc(o)}</option>`).join('')}</select></label>` : ''}</div><div id="results" aria-busy="true"><p class="empty">Loading…</p></div></section>`);
  const box = $('#results');
  let request = 0;
  const load = attempt(async () => {
    const mine = ++request;
    box.setAttribute('aria-busy', 'true');
    const data = await api(`${type}?${new URLSearchParams(state)}`);
    if (mine !== request || !box.isConnected) return;
    state.page = data.page;
    const num = (c) => (s.fields[c]?.type === 'number' ? ' class="num"' : '');
    const aria = (c) => (state.sort === c ? (state.dir === 'asc' ? 'ascending' : 'descending') : 'none');
    box.innerHTML = `${data.items.length ? `<div class="scroll"><table aria-label="${s.plural}"><thead><tr>${s.columns.map((c) => `<th${num(c)} aria-sort="${aria(c)}"><button data-sort="${c}">${esc(s.fields[c]?.label || 'Name')}${state.sort === c ? `<span aria-hidden="true"> ${state.dir === 'asc' ? '↑' : '↓'}</span>` : ''}</button></th>`).join('')}</tr></thead>
      <tbody>${data.items.map((r) => `<tr>${s.columns.map((c) => `<td${num(c)}>${c === 'name' ? `<a href="#/${type}/${encodeURIComponent(r.id)}">${esc(r.name)}</a>` : display(type, c, r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : `<p class="empty">No ${s.plural.toLowerCase()} match your search.</p>`}
      <div class="pager"><span data-testid="record-count">${data.total} ${data.total === 1 ? s.label.toLowerCase() : s.plural.toLowerCase()}</span><div class="actions"><button data-page="-1"${data.page <= 1 ? ' disabled' : ''}>Previous</button><span>Page ${data.page} of ${data.pages}</span><button data-page="1"${data.page >= data.pages ? ' disabled' : ''}>Next</button></div></div>`;
    box.setAttribute('aria-busy', 'false');
    on('[data-sort]', 'click', (e) => { const c = e.currentTarget.dataset.sort; state.dir = state.sort === c && state.dir === 'asc' ? 'desc' : 'asc'; state.sort = c; state.page = 1; load(); }, box);
    on('[data-page]', 'click', (e) => { state.page += Number(e.currentTarget.dataset.page); load(); }, box);
  });
  let timer;
  $('#q').oninput = (e) => { clearTimeout(timer); timer = setTimeout(() => { state.q = e.target.value; state.page = 1; load(); }, 300); };
  if (field) $('#filter').onchange = (e) => { state.filter = e.target.value; state.page = 1; load(); };
  if (canEdit()) $('#new').onclick = () => recordForm(type, null, (r) => { location.hash = `#/${type}/${r.id}`; });
  load();
}

async function detailPage(type, recordId, id) {
  const s = schema[type];
  const r = await api(`${type}/${encodeURIComponent(recordId)}`);
  const related = type === 'accounts' ? await Promise.all(['contacts', 'opportunities'].map((t) => api(`${t}?accountId=${r.id}&pageSize=200`).then((d) => [t, d.items]))) : [];
  if (id !== renderId) return;
  document.title = `${r.name} | Tidewell CRM`;
  const locked = type === 'leads' && r.status === 'Converted';
  shell(type, `<p><a href="#/${type}">Back to ${s.plural.toLowerCase()}</a></p><div class="bar"><h1>${esc(r.name)}</h1><div class="actions">
    ${type === 'leads' && canEdit() && !locked ? `<button id="convert"${r.status === 'Qualified' ? '' : ' disabled title="Only a Qualified lead can be converted"'}>Convert</button>` : ''}
    ${canEdit() && !locked ? '<button id="edit" class="primary">Edit</button>' : ''}${canDelete() ? '<button id="delete" class="danger">Delete</button>' : ''}</div></div>
    <section class="card" aria-label="Details"><dl class="details">${Object.entries(s.fields).filter(([k]) => k !== 'lossReason' || r.lossReason).map(([k, f]) => `<div><dt>${esc(f.label)}</dt><dd data-testid="value-${k}">${display(type, k, r) || 'Not set'}</dd></div>`).join('')}${type === 'opportunities' ? `<div><dt>Probability</dt><dd data-testid="value-probability">${r.probability}%</dd></div>` : ''}</dl></section>
    ${related.map(([t, rows]) => `<section class="card" aria-label="Related ${t}"><h2>${schema[t].plural} (${rows.length})</h2>${rows.map((x) => `<div><a href="#/${t}/${x.id}">${esc(x.name)}</a></div>`).join('') || `<p class="empty">No ${t} yet.</p>`}</section>`).join('')}`);
  if ($('#edit')) $('#edit').onclick = () => recordForm(type, r, route);
  if ($('#delete')) $('#delete').onclick = () => confirmDelete(type, r);
  if ($('#convert')) $('#convert').onclick = () => convertForm(r);
}

async function pipelinePage(id) {
  const { items } = await api('opportunities?pageSize=200');
  if (id !== renderId) return;
  const card = (o) => `<article class="deal" draggable="${canEdit()}" data-id="${esc(o.id)}" aria-label="${esc(o.name)}"><a href="#/opportunities/${o.id}" draggable="false">${esc(o.name)}</a><div>${esc(o.accountName)}</div><div>${esc(money(o.amount))}</div></article>`;
  shell('pipeline', `<div class="bar"><h1>Pipeline</h1>${canEdit() ? '<p style="margin:0">Drag a card to change its stage.</p>' : ''}</div><div class="board">${schema.opportunities.fields.stage.options.map((stage) => {
    const rows = items.filter((o) => o.stage === stage);
    return `<section class="column" data-stage="${stage}" aria-label="${stage}"><h2>${stage}</h2><p>${rows.length} · ${esc(money(rows.reduce((t, o) => t + (Number(o.amount) || 0), 0)))}</p>${rows.map(card).join('')}</section>`;
  }).join('')}</div>`);
  if (!canEdit()) return;
  on('.deal', 'dragstart', (e) => { e.dataTransfer.setData('text/plain', e.currentTarget.dataset.id); });
  on('.column', 'dragover', (e) => { e.preventDefault(); e.currentTarget.classList.add('over'); });
  on('.column', 'dragleave', (e) => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.classList.remove('over'); });
  on('.column', 'drop', attempt(async (e) => {
    e.preventDefault();
    e.currentTarget.classList.remove('over');
    const { stage } = e.currentTarget.dataset;
    const deal = items.find((o) => o.id === e.dataTransfer.getData('text/plain'));
    if (!deal || deal.stage === stage) return;
    if (stage === 'Closed Lost') { recordForm('opportunities', deal, route, { stage }); return; }
    await api(`opportunities/${deal.id}`, 'PATCH', { stage });
    toast(`"${deal.name}" moved to ${stage}`);
    route();
  }));
}

async function reportsPage(id) {
  const s = await api('summary');
  if (id !== renderId) return;
  const bars = (rows, label) => { const max = Math.max(1, ...rows.map((r) => r.value)); return rows.map((r) => `<div class="barrow"><span>${esc(r.name)}</span><i style="width:${(r.value / max) * 100}%"></i><span>${esc(label(r.value))}</span></div>`).join(''); };
  shell('reports', `<div class="bar"><h1>Reports</h1></div><dl class="stats">${stat('Open pipeline', money(s.openPipeline))}${stat('Won', money(s.wonAmount))}${stat('Win rate', `${s.winRate}%`)}</dl>
    <section class="card" aria-label="Pipeline by stage"><h2>Pipeline by stage</h2>${bars(s.byStage.map((x) => ({ name: x.stage, value: x.amount })), money)}</section>
    <section class="card" aria-label="Leads by status"><h2>Leads by status</h2>${bars(Object.entries(s.leadsByStatus).map(([name, value]) => ({ name, value })), String)}</section>`);
}

async function route() {
  const id = ++renderId;
  document.querySelectorAll('dialog').forEach((d) => d.close());
  if (!me) { loginPage(); return; }
  const [page = 'home', recordId] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  document.title = `${schema[page]?.plural || page[0]?.toUpperCase() + page.slice(1)} | Tidewell CRM`;
  try {
    if (page === 'home' || page === '' || page === 'login') await homePage(id);
    else if (page === 'pipeline') await pipelinePage(id);
    else if (page === 'reports') await reportsPage(id);
    else if (Object.hasOwn(schema, page)) { if (recordId) await detailPage(page, recordId, id); else listPage(page); } else throw new Error('Page not found');
  } catch (e) {
    if (!me || id !== renderId) return;
    document.title = 'Not found | Tidewell CRM';
    shell('', `<div class="card empty"><h1>${esc(e.message)}</h1><p><a href="#/home">Go to Home</a></p></div>`);
  }
}

window.addEventListener('hashchange', route);
try { me = await api('me'); schema = await api('schema'); } catch { me = null; }
route();
