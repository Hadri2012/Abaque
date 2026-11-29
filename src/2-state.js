
// ============================================================
// État, capacités, abonnements
// ============================================================
const S = {
  db: null, user: null, assets: null, dl: null, tts: null,
  uid: null, isOwner: false, canEdit: false, meName: '',
  profiles: {}, roles: {}, schools: {}, classes: {}, manuals: {}, exercises: {}, resources: {}, tasks: {}, msgs: {}, work: {}, codesecret: {}, claims: {}, shared: {},
  priv: { notes: {}, agenda: {}, memory: {}, prefs: {} },
  loaded: new Set(), view: 'accueil', mode: null, draft: {}, sub: {}, dbFail: false,
  reader: null, chapCache: {}
};
const NEED = ['profiles', 'roles', 'schools', 'classes', 'manuals'];
const me = () => S.profiles[S.uid] || null;
const myWork = () => S.work[S.uid] || {};
const nameOf = uid => { const p = S.profiles[uid]; return p ? ((p.first || '') + ' ' + (p.last || '')).trim() || 'Sans nom' : 'Compte supprimé'; };
const initials = uid => { const p = S.profiles[uid] || {}; return ((p.first || '?')[0] + ((p.last || '')[0] || '')).toUpperCase(); };
const avatar = uid => `<span class="av" style="background:${esc((S.profiles[uid] || {}).color || colorFor(uid))}">${esc(initials(uid))}</span>`;
const curSchool = () => { const p = me(); return (p && p.curSchool && S.schools[p.curSchool]) ? p.curSchool : (Object.keys(S.schools)[0] || null); };

function baseRole(uid = S.uid) {
  if (uid === S.uid && S.isOwner) return 'admin';
  const r = S.roles[uid]; if (r && r.role) return r.role;
  const p = S.profiles[uid]; if (!p) return null;
  const sch = S.schools[p.curSchool];
  if (sch && sch.access === 'validation' && !(r && r.approved)) return 'attente';
  return 'eleve';
}
function modes() { const r = baseRole(); return r === 'admin' ? ['admin', 'prof', 'eleve'] : r === 'prof' ? ['prof', 'eleve'] : r === 'attente' ? [] : ['eleve']; }
function mode() { const m = modes(); if (!m.length) return null; if (!S.mode || !m.includes(S.mode)) S.mode = m[0]; return S.mode; }
const isStaff = () => ['prof', 'admin'].includes(mode());

// classes visibles selon le rôle
function myClasses() {
  const p = me(); if (!p) return [];
  const m = mode(), sch = curSchool();
  return Object.entries(S.classes).filter(([id, c]) => {
    if (m === 'admin') return !sch || c.schoolId === sch;
    if (m === 'prof') return c.teacherUid === S.uid || (c.coTeachers || []).includes(S.uid);
    return (p.classIds || []).includes(id);
  }).map(([id, c]) => ({ id, ...c })).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
}
const membersOf = cid => Object.keys(S.profiles).filter(u => (S.profiles[u].classIds || []).includes(cid)).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
const studentClassIds = uid => (S.profiles[uid] || {}).classIds || [];

// ---------- Écritures (une à la fois par document) ----------
const wq = {};
function W(path, data, op = 'set') {
  const run = async () => {
    try {
      const r = S.db.doc(path);
      if (op === 'set') await r.set(data); else if (op === 'update') await r.update(data); else await r.delete();
      return true;
    } catch (e) { console.warn(path, e); toast(errMsg(e), 'err'); return false; }
  };
  wq[path] = (wq[path] || Promise.resolve()).then(run, run);
  return wq[path];
}
// fusion : update si le document existe, sinon set
async function upsert(path, patch, exists) {
  if (exists === undefined) { try { exists = (await S.db.doc(path).get()).exists; } catch { exists = false; } }
  return W(path, patch, exists ? 'update' : 'set');
}
const privPath = k => 'data/users/' + S.uid + '/' + k;

// ---------- Rendu ----------
let rq = 0, pendingRender = false;
function render() {
  if (rq) return; rq = requestAnimationFrame(() => { rq = 0; doRender(); });
}
function busyEditing() {
  const a = document.activeElement;
  return a && a.closest && a.closest('#main') && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !a.dataset.live;
}
document.addEventListener('focusout', () => { if (pendingRender) setTimeout(() => { if (!busyEditing()) { pendingRender = false; render(); } }, 120); });

function sub(key, ref, after) {
  if (S.sub[key]) return;
  const t = setTimeout(() => { if (!S.loaded.has(key)) { S.loaded.add(key); S.slow = true; render(); } }, 10000);
  S.sub[key] = ref.onSnapshot(snap => {
    clearTimeout(t);
    if (snap.docs) { const o = {}; snap.docs.forEach(d => { o[d.id] = d.data(); }); S[key] = o; }
    else S[key] = snap.exists ? snap.data() : {};
    if (!snap.metadata || !snap.metadata.fromCache) S.loaded.add(key);
    after && after();
    render();
  }, e => { clearTimeout(t); console.warn(key, e); S.loaded.add(key); render(); });
}
function subPriv(k) {
  if (S.sub['priv-' + k] || !S.uid) return;
  S.sub['priv-' + k] = S.db.doc(privPath(k)).onSnapshot(s => { S.priv[k] = s.exists ? s.data() : {}; (S.privEx || (S.privEx = {}))[k] = s.exists; render(); }, () => {});
}

async function boot() {
  S.dbFail = false;
  try { localStorage.removeItem('abaque-deconnecte'); } catch { } // ancien verrou de déconnexion (pouvait bloquer la connexion)
  try {
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
    S.db = db; S.user = user;
    if (!db || !user) { S.dbFail = !db ? 'db' : 'user'; return doRender(); }
    S.uid = await user.id();
    S.isOwner = (await user.isOwner()) ?? false;
    S.canEdit = (await user.canEdit()) ?? false;
    try { const mm = await user.me(); S.meName = (mm && mm.name) || ''; } catch { }
    if (!S.uid) { S.dbFail = 'id'; return doRender(); }
    ['profiles', 'roles', 'schools', 'classes', 'manuals', 'exercises', 'resources', 'tasks', 'msgs', 'work', 'shared'].forEach(k => sub(k, db.collection(k === 'shared' ? 'ann' : k)));
    ['notes', 'agenda', 'memory', 'prefs'].forEach(subPriv);
    claude.use('assets').then(a => { S.assets = a; render(); });
    claude.use('downloads').then(d => { S.dl = d; });
    claude.use('tts').then(t => { S.tts = t; });
  } catch (e) { console.warn(e); S.dbFail = 'err:' + ((e && (e.message || e.code)) || e); doRender(); }
}
function subCodes() { if (isStaff()) { sub('codesecret', S.db.collection('codesecret')); sub('claims', S.db.collection('claims')); } }

// ---------- Modale ----------
function modal(title, body, opts = {}) {
  closeModal();
  const ov = document.createElement('div'); ov.className = 'ov'; ov.id = 'ov';
  ov.innerHTML = `<div class="modal ${opts.wide ? 'w' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="row" style="margin-bottom:10px"><h2 style="margin:0">${esc(title)}</h2><div class="sp"></div><button class="btn s" data-close aria-label="Fermer">Fermer</button></div><div class="mb">${body}</div></div>`;
  ov.addEventListener('click', e => { if (e.target === ov || e.target.closest('[data-close]')) closeModal(); });
  document.body.appendChild(ov);
  const f = ov.querySelector('input,select,textarea'); f && f.focus();
  opts.mount && opts.mount(ov.querySelector('.mb'));
  typeset(ov);
  return ov.querySelector('.mb');
}
function closeModal() { const o = $('#ov'); o && o.remove(); }
document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeModal(); closeImm(); } });
function ask(title, text, okLabel = 'Confirmer', danger = false) {
  return new Promise(res => {
    const b = modal(title, `<p>${esc(text)}</p><div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn" data-no>Annuler</button><button class="btn ${danger ? 'r' : 'p'}" data-yes>${esc(okLabel)}</button></div>`);
    b.querySelector('[data-no]').onclick = () => { closeModal(); res(false); };
    b.querySelector('[data-yes]').onclick = () => { closeModal(); res(true); };
  });
}
async function copyText(t) { try { await navigator.clipboard.writeText(t); toast('Copié dans le presse-papiers'); } catch { modal('Copier', `<p class="sm mut">La copie automatique est bloquée ici. Sélectionnez le texte :</p><textarea readonly>${esc(t)}</textarea>`); } }
async function download(filename, data) {
  if (!S.dl) { toast("Le téléchargement n'est pas disponible dans cette vue.", 'err'); return; }
  try { await S.dl.save({ filename, data }); } catch (e) { if (e && e.code !== 'declined') toast('Téléchargement impossible : ' + (e.message || e.code), 'err'); }
}
const csvCell = v => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const toCSV = rows => '﻿' + rows.map(r => r.map(csvCell).join(';')).join('\r\n');
function parseCSV(text) {
  const rows = []; let row = [], cell = '', q = false; const t = String(text).replace(/^﻿/, '');
  const sep = (t.split('\n')[0].match(/;/g) || []).length >= (t.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true; else if (c === sep) { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}
