// Tidewell CRM: a dependency-free Node server with in-memory data. Restarting it restores the demo data.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { schema, STAGES } = require('./schema');
const seed = require('./seed');

const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '127.0.0.1';
const PUBLIC = path.join(__dirname, '..', 'public');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

let db = seed();
const sessions = new Map();

class ApiError extends Error {
  constructor(status, message, fields) { super(message); this.status = status; this.fields = fields; }
}
const publicUser = ({ id, name, username, role }) => ({ id, name, username, role });
const today = () => new Date().toISOString().slice(0, 10);
const newId = (type) => `${type.slice(0, 3)}-${randomUUID().slice(0, 8)}`;

function view(type, r) {
  const out = { ...r };
  if (type === 'leads' || type === 'contacts') out.name = [r.firstName, r.lastName].filter(Boolean).join(' ');
  if (type === 'opportunities') out.probability = STAGES[r.stage];
  if (type === 'tasks') out.overdue = r.status !== 'Done' && Boolean(r.dueDate) && r.dueDate < today();
  for (const [key, f] of Object.entries(schema[type].fields)) {
    if (f.type !== 'lookup') continue;
    const hit = db[f.ref].find((x) => x.id === r[key]);
    out[key.replace(/Id$/, 'Name')] = hit ? hit.name || [hit.firstName, hit.lastName].filter(Boolean).join(' ') : '';
  }
  return out;
}

const validDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;

function validate(type, input, existing) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ApiError(400, 'Send a JSON object');
  const errors = {};
  const record = existing ? { ...existing } : {};
  for (const [key, f] of Object.entries(schema[type].fields)) {
    let v = key in input ? input[key] : record[key] ?? f.default ?? '';
    if (v === null) v = '';
    if (typeof v === 'string') v = v.trim();
    if (v === '') {
      if (f.required) errors[key] = `${f.label} is required`;
    } else if (f.type === 'number') {
      v = Number(v);
      if (!Number.isFinite(v)) errors[key] = `${f.label} must be a number`;
      else if (v < f.min) errors[key] = `${f.label} cannot be less than ${f.min}`;
    } else if (typeof v !== 'string') errors[key] = `${f.label} must be text`;
    else if (v.length > 120) errors[key] = `${f.label} must be 120 characters or fewer`;
    else if (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) errors[key] = 'Enter a valid email address';
    else if (f.type === 'tel' && !/^\+?[\d\s()-]{7,20}$/.test(v)) errors[key] = 'Enter a valid phone number';
    else if (f.type === 'date' && !validDate(v)) errors[key] = 'Enter a valid date';
    else if (f.type === 'select' && !f.options.includes(v)) errors[key] = `Choose a valid ${f.label.toLowerCase()}`;
    else if (f.type === 'lookup' && !db[f.ref].some((x) => x.id === v)) errors[key] = `Choose an existing ${f.label.toLowerCase()}`;
    record[key] = v;
  }
  if (type === 'opportunities') {
    if (record.stage === 'Closed Lost' && !record.lossReason) errors.lossReason = 'Loss reason is required when the stage is Closed Lost';
    if (record.stage !== 'Closed Lost') record.lossReason = '';
  }
  if (Object.keys(errors).length) throw new ApiError(422, 'Fix the highlighted fields', errors);
  if (type === 'leads' && record.email) {
    const twin = db.leads.find((l) => l.id !== record.id && l.email.toLowerCase() === record.email.toLowerCase());
    if (twin) throw new ApiError(409, 'A lead with this email already exists', { email: 'A lead with this email already exists' });
  }
  return record;
}

function query(type, params) {
  const s = schema[type];
  let rows = db[type].map((r) => view(type, r));
  const q = (params.get('q') || '').trim().toLowerCase();
  if (q) rows = rows.filter((r) => s.search.some((k) => String(r[k] ?? '').toLowerCase().includes(q)));
  const filter = params.get('filter');
  if (filter && s.filterBy) rows = rows.filter((r) => r[s.filterBy] === filter);
  for (const [k, f] of Object.entries(s.fields)) if (f.type === 'lookup' && params.get(k)) rows = rows.filter((r) => r[k] === params.get(k));
  const sort = params.get('sort');
  if (sort && s.columns.includes(sort)) {
    const key = sort.endsWith('Id') ? sort.replace(/Id$/, 'Name') : sort;
    const dir = params.get('dir') === 'desc' ? -1 : 1;
    rows.sort((a, b) => dir * (typeof a[key] === 'number' && typeof b[key] === 'number'
      ? a[key] - b[key] : String(a[key] ?? '').localeCompare(String(b[key] ?? ''))));
  }
  return rows;
}

const whole = (v, fallback, max) => { const n = Number(v); return Number.isInteger(n) && n > 0 ? Math.min(n, max) : fallback; };

function convertLead(id, input) {
  const lead = db.leads.find((l) => l.id === id);
  if (!lead) throw new ApiError(404, 'Lead not found');
  if (lead.status === 'Converted') throw new ApiError(409, 'This lead is already converted');
  if (lead.status !== 'Qualified') throw new ApiError(409, 'Only a Qualified lead can be converted');
  let account = db.accounts.find((a) => a.name.toLowerCase() === lead.company.toLowerCase());
  const isNew = !account;
  if (isNew) account = { id: newId('accounts'), ...validate('accounts', { name: lead.company, ownerId: lead.ownerId }) };
  let opportunity = null;
  if (input.opportunityName) {
    // Validated before anything is stored, so a bad value leaves the lead untouched.
    if (isNew) db.accounts.unshift(account);
    try {
      opportunity = { id: newId('opportunities'), ...validate('opportunities', {
        name: input.opportunityName, amount: input.amount, closeDate: input.closeDate, accountId: account.id, ownerId: lead.ownerId }) };
    } finally { if (isNew) db.accounts.shift(); }
  }
  const contact = { id: newId('contacts'), firstName: lead.firstName, lastName: lead.lastName, accountId: account.id, title: '', email: lead.email, phone: lead.phone };
  if (isNew) db.accounts.unshift(account);
  db.contacts.unshift(contact);
  if (opportunity) db.opportunities.unshift(opportunity);
  lead.status = 'Converted';
  return { accountId: account.id, contactId: contact.id, opportunityId: opportunity?.id ?? null };
}

function summary() {
  const sum = (rows) => rows.reduce((t, o) => t + (Number(o.amount) || 0), 0);
  const count = (rows, key) => rows.reduce((m, r) => ({ ...m, [r[key]]: (m[r[key]] || 0) + 1 }), {});
  const opps = db.opportunities;
  const open = opps.filter((o) => !o.stage.startsWith('Closed'));
  const won = opps.filter((o) => o.stage === 'Closed Won');
  const closed = opps.filter((o) => o.stage.startsWith('Closed'));
  return {
    openPipeline: sum(open), wonAmount: sum(won), winRate: closed.length ? Math.round((won.length / closed.length) * 100) : 0,
    openLeads: db.leads.filter((l) => !['Converted', 'Unqualified'].includes(l.status)).length,
    overdueTasks: db.tasks.filter((t) => view('tasks', t).overdue).length,
    byStage: Object.keys(STAGES).map((stage) => ({ stage, count: opps.filter((o) => o.stage === stage).length, amount: sum(opps.filter((o) => o.stage === stage)) })),
    leadsByStatus: count(db.leads, 'status'),
  };
}

function csv(type) {
  const s = schema[type];
  const cols = s.columns.map((c) => (c.endsWith('Id') ? c.replace(/Id$/, 'Name') : c));
  // A leading = + - @ would run as a formula in a spreadsheet, so it is prefixed with a quote.
  const cell = (v) => `"${String(v ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const head = s.columns.map((c) => s.fields[c]?.label || 'Name');
  return [head, ...query(type, new URLSearchParams()).map((r) => cols.map((c) => r[c]))].map((r) => r.map(cell).join(',')).join('\r\n');
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (c) => { raw += c; if (raw.length > 1e5) reject(new ApiError(413, 'Request is too large')); });
    req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch { reject(new ApiError(400, 'Body is not valid JSON')); } });
    req.on('error', reject);
  });
}

async function api(req, res, url) {
  const send = (status, body, headers = {}) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers });
    res.end(status === 204 ? undefined : JSON.stringify(body));
  };
  const [, , type, id, action] = url.pathname.split('/');
  const { method } = req;
  const token = /(?:^|; )tidewell=([^;]+)/.exec(req.headers.cookie || '')?.[1];

  if (type === 'health') return send(200, { ok: true });
  if (type === 'login' && method === 'POST') {
    const body = await readBody(req);
    const user = db.users.find((u) => u.username === body?.username && u.password === body?.password);
    if (!user) throw new ApiError(401, 'Wrong username or password');
    const session = randomUUID();
    sessions.set(session, user.id);
    return send(200, publicUser(user), { 'Set-Cookie': `tidewell=${session}; Path=/; HttpOnly; SameSite=Strict` });
  }
  const user = db.users.find((u) => u.id === sessions.get(token));
  if (!user) throw new ApiError(401, 'Sign in to continue');
  if (type === 'logout' && method === 'POST') {
    sessions.delete(token);
    return send(204, null, { 'Set-Cookie': 'tidewell=; Path=/; Max-Age=0' });
  }
  if (type === 'me') return send(200, publicUser(user));
  if (type === 'schema') return send(200, schema);
  if (type === 'summary') return send(200, summary());
  if (type === 'users' && method === 'GET') {
    const q = (url.searchParams.get('q') || '').toLowerCase();
    return send(200, { items: db.users.filter((u) => u.name.toLowerCase().includes(q)).map(publicUser) });
  }
  if (type === 'reset' && method === 'POST') {
    if (user.role !== 'admin') throw new ApiError(403, 'Only an admin can reset the data');
    db = seed();
    return send(200, { ok: true });
  }
  if (!Object.hasOwn(schema, type)) throw new ApiError(404, 'Not found');

  if (method !== 'GET' && user.role === 'viewer') throw new ApiError(403, 'Your role is read-only');
  if (method === 'DELETE' && user.role !== 'admin') throw new ApiError(403, 'Only an admin can delete records');

  if (id === 'export' && method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${type}.csv"` });
    return res.end(csv(type));
  }
  if (!id) {
    if (method === 'GET') {
      const rows = query(type, url.searchParams);
      const pageSize = whole(url.searchParams.get('pageSize'), 10, 200);
      const pages = Math.max(1, Math.ceil(rows.length / pageSize));
      const page = Math.min(whole(url.searchParams.get('page'), 1, 1e6), pages);
      return send(200, { items: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length, page, pages });
    }
    if (method === 'POST') {
      const body = await readBody(req);
      const record = { id: newId(type), ...validate(type, { ownerId: user.id, ...body }) };
      db[type].unshift(record);
      return send(201, view(type, record));
    }
    throw new ApiError(405, 'Method not allowed');
  }
  if (type === 'leads' && action === 'convert' && method === 'POST') return send(200, convertLead(id, await readBody(req)));

  const body = method === 'PATCH' ? await readBody(req) : null;
  const index = db[type].findIndex((r) => r.id === id);
  if (index < 0 || action) throw new ApiError(404, `${schema[type].label} not found`);
  const record = db[type][index];
  if (method === 'GET') return send(200, view(type, record));
  if (method === 'PATCH') {
    if (type === 'leads' && record.status === 'Converted') throw new ApiError(409, 'A converted lead cannot be edited');
    db[type][index] = validate(type, body, record);
    return send(200, view(type, db[type][index]));
  }
  if (method === 'DELETE') {
    if (type === 'accounts') {
      const n = db.contacts.filter((c) => c.accountId === id).length + db.opportunities.filter((o) => o.accountId === id).length;
      if (n) throw new ApiError(409, `This account has ${n} related record${n === 1 ? '' : 's'}. Delete those first.`);
    }
    if (type === 'contacts') db.tasks.forEach((t) => { if (t.contactId === id) t.contactId = ''; });
    db[type].splice(index, 1);
    return send(204);
  }
  throw new ApiError(405, 'Method not allowed');
}

function serveFile(res, pathname) {
  const file = path.join(PUBLIC, pathname === '/' ? 'index.html' : pathname);
  if (!file.startsWith(PUBLIC + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    return res.end('Not found');
  }
  res.writeHead(200, { 'Content-Type': `${TYPES[path.extname(file)] || 'application/octet-stream'}; charset=utf-8`, 'Cache-Control': 'no-store' });
  return res.end(fs.readFileSync(file));
}

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) await api(req, res, url);
    else serveFile(res, decodeURIComponent(url.pathname));
  } catch (e) {
    const status = e.status || 500;
    if (status === 500) console.error(e);
    if (!res.headersSent) res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: status === 500 ? 'Something went wrong' : e.message, fields: e.fields }));
  }
}).listen(PORT, HOST, () => console.log(`Tidewell CRM is running at http://localhost:${PORT}`));
