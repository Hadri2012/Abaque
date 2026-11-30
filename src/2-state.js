// ============================================================
// État, capacités, abonnements
// Chaque rôle ne s'abonne qu'aux documents que les règles de sécurité lui permettent de lire :
// les collections complètes ne sont plus chargées par tout le monde.
// ============================================================
const S = {
  db: null, user: null, assets: null, dl: null, tts: null,
  uid: null, isOwner: false, canEdit: true, meName: '', role: 'eleve',
  profiles: {}, roles: {}, schools: {}, classes: {}, manuals: {}, exercises: {}, resources: {}, tasks: {}, msgs: {}, work: {}, codesecret: {}, claims: {}, shared: {},
  licdocs: {}, lic: {}, answers: {}, ans: {}, staff: {},
  parts: {}, priv: { notes: {}, agenda: {}, memory: {}, prefs: {} },
  loaded: new Set(), view: 'accueil', mode: null, draft: {}, sub: {}, dbFail: false,
  reader: null, chapCache: {}, grantsDone: {}
};
const NEED = ['profiles', 'roles', 'schools', 'classes', 'manuals'];
const me = () => S.profiles[S.uid] || null;
const myWork = () => S.work[S.uid] || {};
const nameOf = uid => { const p = S.profiles[uid]; if (!p) { const ln = ((me() || {}).linkedNames || {})[uid]; return ln || 'Compte supprimé'; } return ((p.first || '') + ' ' + (p.last || '')).trim() || 'Sans nom'; };
const initials = uid => { const p = S.profiles[uid] || {}; return ((p.first || '?')[0] + ((p.last || '')[0] || '')).toUpperCase(); };
const avatar = uid => `<span class="av" style="background:${esc((S.profiles[uid] || {}).color || colorFor(uid))}">${esc(initials(uid))}</span>`;
const curSchool = () => { const p = me(); return (p && p.curSchool && S.schools[p.curSchool]) ? p.curSchool : (Object.keys(S.schools)[0] || null); };

function baseRole(uid = S.uid) {
  const r = S.roles[uid]; if (r && r.role) return r.role;
  const p = S.profiles[uid]; if (!p) return null;
  const sch = S.schools[p.curSchool];
  if (sch && sch.access === 'validation' && !(r && r.approved)) return 'attente';
  // parent : choisi à l'inscription, mêmes droits qu'un élève (espace élève)
  if (p.requestedRole === 'parent') return 'parent';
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
const membersOf = cid => Object.keys(S.profiles).filter(u => u !== S.uid && !(S.profiles[u] || {})._card && (S.profiles[u].classIds || []).includes(cid)).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
const studentClassIds = uid => (S.profiles[uid] || {}).classIds || [];
const teachersOfClass = cid => { const c = S.classes[cid] || {}; return [...new Set([c.teacherUid, ...(c.coTeachers || [])].filter(Boolean))]; };
const unionTeachers = by => [...new Set(Object.values(by || {}).flat().filter(Boolean))];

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
  // un dossier de travail porte la liste des professeurs de l'élève (lecture par les règles)
  if (!exists && path.startsWith('work/')) { const u = path.slice(5); patch = { teacherUids: (S.profiles[u] || {}).teacherUids || [], ...patch }; }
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

// ---------- Abonnements par morceaux ----------
// Une collection de S (ex. S.tasks) est la réunion de plusieurs requêtes autorisées (une par classe…).
function setPart(coll, part, obj) { (S.parts[coll] || (S.parts[coll] = {}))[part] = obj; recompute(coll); }
function dropPart(coll, part) { if (S.parts[coll]) { delete S.parts[coll][part]; recompute(coll); } }
function recompute(coll) {
  const o = {}; Object.values(S.parts[coll] || {}).forEach(p => Object.assign(o, p));
  if (coll === 'profiles') { // fiches publiques des enseignants d'abord, profils complets ensuite
    const cards = {}; Object.entries(S.staff).forEach(([u, c]) => { cards[u] = { ...c, _card: true, classIds: [] }; });
    S.profiles = { ...cards, ...o }; return;
  }
  if (coll === 'roles') { const r = {}; Object.entries(S.staff).forEach(([u, c]) => { if (c.role) r[u] = { role: c.role, approved: true }; }); S.roles = { ...r, ...o }; return; }
  S[coll] = o;
  if (coll === 'staff') { recompute('profiles'); recompute('roles'); }
  if (coll === 'licdocs') { const l = {}; Object.values(o).forEach(x => { (l[x.uid] || (l[x.uid] = {}))[x.manualId + '__' + x.type] = x; }); S.lic = l; }
  if (coll === 'answers' || coll === 'exbase') mergeAns();
}
// les énoncés (exercises) et les réponses (answers) sont stockés à part, puis réunis ici
function mergeAns() {
  const base = S.exbase || {}, out = {};
  Object.entries(base).forEach(([id, e]) => { const a = S.answers[id]; out[id] = a ? { ...e, answer: e.type === 'carte' ? e.answer : a.answer, correct: a.correct, expl: a.expl, shared: a.shared || [] } : e; });
  S.exercises = out; S.ans = S.answers;
}
function subKey(key, ref, coll, part, kind, after) {
  if (S.sub[key]) return;
  const t = setTimeout(() => { if (!S.loaded.has(key)) { S.loaded.add(key); S.slow = true; render(); } }, 10000);
  const done = () => { clearTimeout(t); S.loaded.add(key); };
  S.sub[key] = { coll, part, un: ref.onSnapshot(snap => {
    if (kind === 'doc') setPart(coll, part, snap.exists ? { [snap.id]: snap.data() } : {});
    else { const o = {}; snap.docs.forEach(d => { o[d.id] = d.data(); }); setPart(coll, part, o); }
    if (!snap.metadata || !snap.metadata.fromCache) done();
    after && after();
    render();
  }, e => {
    // refus (ex. licence pas encore enregistrée côté serveur) : on relance plus tard, 3 fois au plus
    done(); console.warn(key, e); delete S.sub[key];
    const n = (S.retry || (S.retry = {}))[key] = (S.retry[key] || 0) + 1;
    if (n <= 3) setTimeout(syncSubs, 1500 * n);
    render();
  }) };
}
const subQ = (key, ref, coll, part, after) => subKey(key, ref, coll, part || key, 'q', after);
const subD = (key, ref, coll, part, after) => subKey(key, ref, coll, part || key, 'doc', after);
function unsub(key) { const s = S.sub[key]; if (!s) return; try { s.un(); } catch { } dropPart(s.coll, s.part); delete S.sub[key]; S.loaded.delete(key); }
function subPriv(k) {
  if (S.sub['priv-' + k] || !S.uid) return;
  S.sub['priv-' + k] = { un: S.db.doc(privPath(k)).onSnapshot(s => { S.priv[k] = s.exists ? s.data() : {}; (S.privEx || (S.privEx = {}))[k] = s.exists; render(); }, () => {}) };
}
const isLoaded = k => S.loaded.has(k);

// abonnements qui dépendent des classes, des licences et des manuels : recalculés à chaque changement
function syncSubs() {
  if (!S.db) return;
  const want = new Map(), add = (key, fn) => want.set(key, fn), db = S.db;
  const role = S.role, staff = role === 'prof' || role === 'admin', admin = role === 'admin';
  const p = (S.parts.profiles || {}).me && S.parts.profiles.me[S.uid] || {};
  const mine = p.classIds || [];
  const taught = Object.entries(S.classes).filter(([, c]) => c.teacherUid === S.uid || (c.coTeachers || []).includes(S.uid)).map(([id]) => id);
  // classes de l'élève : un document par classe
  mine.forEach(cid => add('cls:' + cid, () => subD('cls:' + cid, db.doc('classes/' + cid), 'classes', 'm:' + cid)));
  if (!admin) {
    [...new Set([...mine, ...taught])].forEach(cid => {
      add('tk:' + cid, () => subQ('tk:' + cid, db.collection('tasks').where('classId', '==', cid), 'tasks'));
      add('ms:' + cid, () => subQ('ms:' + cid, db.collection('msgs').where('classId', '==', cid), 'msgs'));
      add('an:' + cid, () => subQ('an:' + cid, db.collection('ann').where('classId', '==', cid), 'shared'));
    });
  }
  if (!staff) {
    mine.forEach(cid => {
      add('rs:' + cid, () => subQ('rs:' + cid, db.collection('resources').where('classIds', 'array-contains', cid), 'resources'));
      add('as:' + cid, () => subQ('as:' + cid, db.collection('answers').where('shared', 'array-contains', cid), 'answers'));
    });
    add('rpub', () => subQ('rpub', db.collection('resources').where('private', '==', false), 'resources'));
  }
  // manuels avec licence professeur : corrigés et réponses
  const licP = Object.keys(S.manuals).filter(mid => licOf(S.uid, mid, 'prof'));
  if (!admin) licP.forEach(mid => {
    add('al:' + mid, () => subQ('al:' + mid, db.collection('answers').where('manualId', '==', mid), 'answers'));
    if (!staff) add('rc:' + mid, () => subQ('rc:' + mid, db.collection('resources').where('cat', '==', 'corrige').where('manualId', '==', mid), 'resources'));
  });
  // professeur : réponses des manuels gratuits, des manuels de ses classes, et de ses propres exercices
  if (staff && !admin) {
    const mids = new Set(Object.keys(S.manuals).filter(mid => S.manuals[mid].free));
    taught.forEach(cid => ((S.classes[cid] || {}).manualIds || []).forEach(mid => { if (S.manuals[mid]) mids.add(mid); }));
    mids.forEach(mid => { if (licP.includes(mid)) return; add('al:' + mid, () => { ensureGrant(mid).then(() => subQ('al:' + mid, db.collection('answers').where('manualId', '==', mid), 'answers')); }); });
    add('aown', () => subQ('aown', db.collection('answers').where('owner', '==', S.uid), 'answers'));
  }
  // parent : profils des enfants liés, puis leur dossier de travail
  if (p.requestedRole === 'parent' || role === 'parent') {
    add('kids', () => subQ('kids', db.collection('profiles').where('parentUids', 'array-contains', S.uid), 'profiles', 'kids', syncSubs));
    Object.keys((S.parts.profiles || {}).kids || {}).forEach(u => add('kw:' + u, () => subD('kw:' + u, db.doc('work/' + u), 'work', 'k:' + u)));
  }
  for (const [k, fn] of want) if (!S.sub[k]) fn();
  for (const k of Object.keys(S.sub)) if (/^(cls|tk|ms|an|rs|as|al|rc|kw):/.test(k) && !want.has(k)) unsub(k);
}

// accès à un manuel par une classe : on déclare la classe (les règles la revérifient à chaque lecture)
async function ensureGrant(mid) {
  if (!mid || S.role === 'admin') return;
  const m = S.manuals[mid] || {};
  if (m.free || licOf(S.uid, mid, 'eleve') || licOf(S.uid, mid, 'prof')) return;
  const p = me() || {};
  const via = [...(p.classIds || []), ...Object.keys(S.classes).filter(c => S.classes[c].teacherUid === S.uid || (S.classes[c].coTeachers || []).includes(S.uid))]
    .find(c => ((S.classes[c] || {}).manualIds || []).includes(mid));
  if (!via || S.grantsDone[mid] === via) return;
  try { await S.db.doc('grants/' + S.uid + '_' + mid).set({ uid: S.uid, manualId: mid, via, at: now() }); S.grantsDone[mid] = via; } catch (e) { console.warn('grant', e); }
}

// ---------- Réponses des élèves : une tentative enregistrée ouvre la réponse ----------
// La tentative (attempts/) ne se modifie plus : la première réponse reste la référence.
async function revealAnswers(ids, givens = {}) {
  const need = [...new Set(ids)].filter(id => S.exbase[id] && S.exbase[id].type !== 'carte' && !S.answers[id]);
  if (!need.length) return;
  const got = {};
  await Promise.all(need.map(async id => {
    if (!isStaff()) { try { await S.db.doc('attempts/' + S.uid + '_' + id).set({ uid: S.uid, exId: id, a: String(givens[id] ?? ''), at: now() }); } catch { /* déjà tentée */ } }
    try { const s = await S.db.doc('answers/' + id).get(); if (s.exists) got[id] = s.data(); } catch { }
  }));
  setPart('answers', 'rev', { ...((S.parts.answers || {}).rev || {}), ...got });
}
// réponses déjà ouvertes (tentative faite, partage) : lecture seule, sans tentative
async function ensureAnswers(ids) {
  const need = [...new Set(ids)].filter(id => S.exbase[id] && S.exbase[id].type !== 'carte' && !S.answers[id]);
  if (!need.length) return false;
  const got = {};
  await Promise.all(need.map(async id => { try { const s = await S.db.doc('answers/' + id).get(); if (s.exists) got[id] = s.data(); } catch { } }));
  if (!Object.keys(got).length) return false;
  setPart('answers', 'rev', { ...((S.parts.answers || {}).rev || {}), ...got }); return true;
}
// enregistrement d'un exercice : l'énoncé d'un côté, la réponse de l'autre
async function saveExercise(id, data) {
  const { answer, correct, expl, shared, ...ex } = data;
  if (data.type === 'carte') ex.answer = answer || '';
  if (!(await W('exercises/' + id, ex))) return false;
  if (data.type === 'carte') return true;
  return W('answers/' + id, { manualId: data.manualId || null, chId: data.chId || null, answer: answer || '', correct: correct || 0, expl: expl || '', owner: data.owner || S.uid, shared: (S.answers[id] || {}).shared || [] });
}
async function deleteExercise(id) { if (S.exbase[id] && S.exbase[id].type !== 'carte') await W('answers/' + id, null, 'delete'); return W('exercises/' + id, null, 'delete'); }

// ---------- Démarrage ----------
async function boot() {
  S.dbFail = false;
  try {
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
    S.db = db; S.user = user;
    if (!db || !user) { S.dbFail = !db ? 'db' : 'user'; return doRender(); }
    S.uid = await user.id();
    try { const mm = await user.me(); S.meName = (mm && mm.name) || ''; } catch { }
    if (!S.uid) { S.dbFail = 'id'; return doRender(); }
    // rôle : roles/{uid} ; amorçage du premier administrateur par config/admins
    let rs = await db.doc('roles/' + S.uid).get();
    if (!rs.exists) {
      const ca = await db.doc('config/admins').get();
      const ids = ca.exists ? [].concat(ca.data().uids || []).map(x => String(x).trim()) : [];
      S.diag = { adminsReadable: ca.exists };
      if (ids.includes(S.uid)) { await db.doc('roles/' + S.uid).set({ role: 'admin', approved: true, by: S.uid, at: now() }); rs = await db.doc('roles/' + S.uid).get(); }
    }
    S.role = rs.exists ? rs.data().role || 'eleve' : 'eleve';
    S.isOwner = S.role === 'admin';
    const staff = S.role === 'prof' || S.role === 'admin', admin = S.role === 'admin';
    const after = () => syncSubs();
    // pour tout le monde
    subD('me', db.doc('profiles/' + S.uid), 'profiles', 'me', () => { S.loaded.add('profiles'); if (!staff) S.loaded.add('classes'); after(); });
    subD('role', db.doc('roles/' + S.uid), 'roles', 'me', () => { S.loaded.add('roles'); const r = (S.roles[S.uid] || {}).role || 'eleve'; if (r !== S.role) location.reload(); });
    subQ('schools', db.collection('schools'), 'schools', 'all', () => S.loaded.add('schools'));
    subQ('manuals', db.collection('manuals'), 'manuals', 'all', () => { S.loaded.add('manuals'); after(); });
    subQ('exercises', db.collection('exercises'), 'exbase', 'all');
    subQ('staff', db.collection('staff'), 'staff', 'all');
    subD('work', db.doc('work/' + S.uid), 'work', 'me');
    subQ('lic', admin ? db.collection('licenses') : db.collection('licenses').where('uid', '==', S.uid), 'licdocs', 'all', after);
    if (staff) {
      subQ('roles', db.collection('roles'), 'roles', 'all');
      subQ('resources', db.collection('resources'), 'resources', 'all');
    }
    if (admin) {
      subQ('profiles', db.collection('profiles'), 'profiles', 'all');
      subQ('classes', db.collection('classes'), 'classes', 'all', () => { S.loaded.add('classes'); after(); });
      subQ('works', db.collection('work'), 'work', 'all');
      subQ('tasks', db.collection('tasks'), 'tasks', 'all');
      subQ('msgs', db.collection('msgs'), 'msgs', 'all');
      subQ('ann', db.collection('ann'), 'shared', 'all');
      subQ('answers', db.collection('answers'), 'answers', 'all');
    } else if (staff) {
      let a = false, b = false; const ok = () => { if (a && b) S.loaded.add('classes'); after(); };
      subQ('ct', db.collection('classes').where('teacherUid', '==', S.uid), 'classes', 'ct', () => { a = true; ok(); });
      subQ('cc', db.collection('classes').where('coTeachers', 'array-contains', S.uid), 'classes', 'cc', () => { b = true; ok(); });
      subQ('stu', db.collection('profiles').where('teacherUids', 'array-contains', S.uid), 'profiles', 'stu');
      subQ('works', db.collection('work').where('teacherUids', 'array-contains', S.uid), 'work', 'stu');
    }
    ['notes', 'agenda', 'memory', 'prefs'].forEach(subPriv);
    claude.use('assets').then(a => { S.assets = a; render(); });
    claude.use('downloads').then(d => { S.dl = d; });
    claude.use('tts').then(t => { S.tts = t; });
  } catch (e) { console.warn(e); S.dbFail = 'err:' + ((e && (e.message || e.code)) || e); doRender(); }
}
// codes d'activation : administrateurs seulement
function subCodes() { if (S.role === 'admin' && mode() === 'admin') { subQ('codesecret', S.db.collection('codesecret'), 'codesecret', 'all'); subQ('claims', S.db.collection('claims'), 'claims', 'all'); } }
// fiche publique de l'enseignant (nom affiché aux élèves), tenue à jour
function syncStaffCard() {
  const p = me(); if (!p || !['prof', 'admin'].includes(S.role)) return;
  const c = S.staff[S.uid], want = { first: p.first || '', last: p.last || '', color: p.color || colorFor(S.uid), role: S.role };
  if (!c || c.first !== want.first || c.last !== want.last || c.color !== want.color || c.role !== want.role) { if (S._cardBusy) return; S._cardBusy = true; W('staff/' + S.uid, want).finally(() => { S._cardBusy = false; }); }
}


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
