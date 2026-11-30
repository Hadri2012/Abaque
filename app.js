(() => {
'use strict';
// ============================================================
// Abaque — plateforme scolaire (élève, professeur, administrateur)
// ============================================================
const APP_URL = location.origin + location.pathname;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5);
const now = () => Date.now();
const DAY = 86400000;
const fmtD = t => t ? new Date(t).toLocaleDateString('fr-BE', { weekday: 'short', day: 'numeric', month: 'short' }) : '—';
const fmtDT = t => t ? new Date(t).toLocaleString('fr-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
const toLocalInput = t => { if (!t) return ''; const d = new Date(t); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const fromLocalInput = s => s ? new Date(s).getTime() : null;
const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
const COLORS = ['#1f5fbf', '#d7263d', '#17773f', '#8a3ffc', '#c2570c', '#0e7c86', '#b5179e', '#3d5a80'];
const colorFor = s => { let h = 0; for (const c of String(s || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0; return COLORS[h % COLORS.length]; };
const safeUrl = u => /^https:\/\//i.test(String(u || '').trim()) ? String(u).trim() : '';
const CAT = { prep: 'Fiche de préparation', corrige: 'Corrigé', synthese: 'Synthèse', methodo: 'Méthodologie', remediation: 'Fiche de remédiation', video: 'Vidéo', doc: 'Document', lien: 'Lien' };
const KIND = { standard: 'Série standard', adaptatif: 'Parcours adaptatif', complement: 'Exercices complémentaires', remediation: 'Remédiation', eval: 'Évaluation', libre: 'Entraînement' };
const LV = { 1: 'Niveau 1 · consolider', 2: 'Niveau 2 · standard', 3: 'Niveau 3 · approfondir' };

async function sha(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s).trim().toUpperCase().replace(/\s+/g, '')));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 40);
}
function mkCode(n = 8) {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = '';
  for (const x of crypto.getRandomValues(new Uint32Array(n))) s += a[x % a.length];
  return s;
}
window.addEventListener('error', e => { try { toast('Erreur : ' + (e.message || 'inconnue'), 'err'); } catch { } });
window.addEventListener('unhandledrejection', e => { const r = e.reason || {}; if (r.code === 'declined') return; try { toast('Erreur : ' + (r.message || r.code || r), 'err'); } catch { } });
function toast(msg, kind = '') {
  const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), kind === 'err' ? 6000 : 3000);
}
function errMsg(e) {
  const c = e && e.code;
  if (c === 'invalid_argument') return "Action refusée : votre rôle ne permet pas cette action (ou donnée invalide).";
  if (c === 'quota_exceeded') return "La base de données est pleine : " + (e.message || '') ;
  if (c === 'resource_exhausted') return "Trop de requêtes en même temps. Réessayez dans un instant.";
  if (c === 'revoked') return "Votre accès a été retiré.";
  return "Erreur : " + ((e && (e.message || e.code)) || 'inconnue');
}
const scripts = {};
function loadScript(src) {
  if (!scripts[src]) scripts[src] = new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Chargement impossible : ' + src)); document.head.appendChild(s); });
  return scripts[src];
}
// ---------- MathJax (formules) ----------
let mjReady = null;
function mathjax() {
  if (!mjReady) {
    window.MathJax = { tex: { inlineMath: [['$', '$'], ['\\(', '\\)']], displayMath: [['$$', '$$']] }, svg: { fontCache: 'global' }, startup: { typeset: false } };
    mjReady = loadScript('https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-svg.js').then(() => window.MathJax.startup.promise).then(() => true).catch(() => null);
  }
  return mjReady;
}
// MathJax 3 demande des mises en forme l'une après l'autre : on les met en file d'attente
let mjQueue = Promise.resolve();
function typeset(el) {
  if (!el || !/\$|\\\(/.test(el.textContent)) return Promise.resolve();
  mjQueue = mjQueue.then(async () => {
    const ok = await mathjax(); if (!ok || !window.MathJax.typesetPromise || !el.isConnected) return;
    try { window.MathJax.typesetClear && window.MathJax.typesetClear([el]); await window.MathJax.typesetPromise([el]); } catch (e) { console.warn(e); }
  });
  return mjQueue;
}
const stripMath = s => String(s || '').replace(/\$\$?([^$]*)\$\$?/g, (m, x) => x.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '$1/$2').replace(/\\frac(\d)(\d)/g, '$1/$2').replace(/\\times/g, '×').replace(/\\div/g, '÷').replace(/\\cdot/g, '·').replace(/\\le/g, '≤').replace(/\\ge/g, '≥').replace(/\\sqrt\{([^}]*)\}/g, '√($1)').replace(/[{}\\]/g, ''));

// ---------- Markdown léger ----------
function md(src) {
  const lines = String(src || '').split('\n'); let out = '', list = null;
  const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1<i>$2</i>').replace(/__(.+?)__/g, '<u>$1</u>');
  const flush = () => { if (list) { out += '</' + list + '>'; list = null; } };
  for (const raw of lines) {
    const l = raw.trimEnd();
    if (!l.trim()) { flush(); continue; }
    let m;
    if ((m = l.match(/^####\s+(.*)/))) { flush(); out += '<h3>' + inline(m[1]) + '</h3>'; }
    else if ((m = l.match(/^\s*[-•]\s+(.*)/))) { if (list !== 'ul') { flush(); out += '<ul>'; list = 'ul'; } out += '<li>' + inline(m[1]) + '</li>'; }
    else if ((m = l.match(/^\s*\d+[.)]\s+(.*)/))) { if (list !== 'ol') { flush(); out += '<ol>'; list = 'ol'; } out += '<li>' + inline(m[1]) + '</li>'; }
    else if ((m = l.match(/^!\s*(.*)/))) { flush(); out += '<div class="note i">' + inline(m[1]) + '</div>'; }
    else { flush(); out += '<p>' + inline(l) + '</p>'; }
  }
  flush(); return out;
}

// ---------- Correction des réponses ----------
function normAns(s) {
  return String(s ?? '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\$/g, '').replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '$1/$2').replace(/\\frac(\d)(\d)/g, '$1/$2').replace(/\s+/g, '').replace(/,/g, '.').replace(/[×x]/g, '*').replace(/[−–]/g, '-').replace(/°|degres?$/g, '').replace(/\.$/, '');
}
function numVal(s) {
  const t = normAns(s); let m;
  if ((m = t.match(/^(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)$/))) { const d = +m[2]; return d ? +m[1] / d : NaN; }
  if ((m = t.match(/^(-?\d+(?:\.\d+)?)%$/))) return +m[1] / 100;
  if (/^-?\d+(?:\.\d+)?$/.test(t)) return +t;
  return NaN;
}
function checkAnswer(ex, given) {
  if (!ex) return false;
  if (ex.type === 'qcm') return given !== undefined && given !== null && given !== '' && +given === +ex.correct;
  const g = normAns(given); if (!g) return false;
  const accepted = String(ex.answer || '').split(/[;|]/).map(x => x.trim()).filter(Boolean);
  for (const a of accepted) {
    if (normAns(a) === g) return true;
    // une fraction donnée doit correspondre exactement quand le corrigé attend une fraction (« simplifie » : 6/8 ≠ 3/4)
    if (g.includes('/') && accepted.some(x => normAns(x).includes('/'))) continue;
    const av = numVal(a), gv = numVal(given);
    if (!isNaN(av) && !isNaN(gv) && Math.abs(av - gv) < 1e-9) return true;
  }
  return false;
}

// ---------- Format d'import des manuels ----------
const SAMPLE = `# Mathématiques 1re secondaire
niveau: 1re secondaire
couleur: #1f5fbf
gratuit: non

## Les fractions
### Découvrir les fractions
Une fraction $\\frac{a}{b}$ représente $a$ parts d'un tout partagé en $b$ parts égales.
- $a$ est le **numérateur**
- $b$ est le **dénominateur** (jamais égal à 0)
! Deux fractions sont égales si on multiplie (ou divise) le numérateur et le dénominateur par le même nombre.
? [1] Écris la fraction qui représente 3 parts sur 4. = 3/4
> On prend 3 parts d'un tout partagé en 4.
? [2] Simplifie $\\frac{6}{8}$. = 3/4 ; 0,75
?qcm [2] Quelle fraction est égale à $\\frac12$ ? | 2/3 | *4/8 | 3/5
> On multiplie 1 et 2 par 4.
? [3] Simplifie au maximum $\\frac{84}{126}$. = 2/3
### Additionner des fractions
Pour additionner deux fractions, on les met d'abord au **même dénominateur**.
$$\\frac{1}{2}+\\frac{1}{4}=\\frac{2}{4}+\\frac{1}{4}=\\frac{3}{4}$$
? [1] Calcule $\\frac{1}{5}+\\frac{2}{5}$. = 3/5
? [2] Calcule $\\frac{1}{2}+\\frac{1}{4}$. = 3/4 ; 0,75
? [3] Calcule $\\frac{2}{3}+\\frac{3}{4}$. = 17/12
carte: Que doit-on faire avant d'additionner deux fractions ? :: Les mettre au même dénominateur.
carte: Que vaut le dénominateur d'une fraction ? :: Le nombre de parts égales du tout (jamais 0).
synthese: Fractions — l'essentiel :: Une fraction a/b : a parts sur b. Pour additionner : même dénominateur, puis on additionne les numérateurs.
methode: Simplifier une fraction :: Chercher le plus grand diviseur commun du numérateur et du dénominateur, puis diviser les deux par ce nombre.

## Les angles
### Mesurer un angle
On mesure un angle avec un **rapporteur**. Place le centre du rapporteur sur le sommet de l'angle et le zéro sur un des côtés.
- angle aigu : moins de 90°
- angle droit : 90°
- angle obtus : entre 90° et 180°
?qcm [1] Un angle de 120° est… | aigu | droit | *obtus
? [2] Combien mesure un angle plat (en degrés) ? = 180
? [3] Deux angles complémentaires : l'un mesure 35°. Combien mesure l'autre ? = 55
carte: Angle droit :: 90°
`;

function parseManual(text) {
  const M = { title: 'Manuel sans titre', level: '', color: '#1f5fbf', free: false, chapters: [] };
  let ch = null, pg = null, lastEx = null;
  const errs = [];
  const newCh = t => { ch = { title: t, pdf: null, pages: [], ex: [], cards: [], res: [] }; M.chapters.push(ch); pg = null; };
  const ensurePg = () => { if (!ch) newCh('Chapitre 1'); if (!pg) { pg = { title: ch.title, blocks: [] }; ch.pages.push(pg); } };
  String(text || '').replace(/\r/g, '').split('\n').forEach((raw, i) => {
    const l = raw.trim(); let m;
    if (!ch && (m = l.match(/^#\s+(.+)/))) { M.title = m[1].trim(); return; }
    if (!ch && (m = l.match(/^niveau\s*:\s*(.*)/i))) { M.level = m[1].trim(); return; }
    if (!ch && (m = l.match(/^couleur\s*:\s*(#[0-9a-f]{3,8})/i))) { M.color = m[1]; return; }
    if (!ch && (m = l.match(/^gratuit\s*:\s*(.*)/i))) { M.free = /^(oui|yes|1|vrai)/i.test(m[1]); return; }
    if ((m = l.match(/^##\s+(?:chapitre\s*\d*\s*[:\-–]\s*)?(.+)/i)) && !l.startsWith('###')) { newCh(m[1].trim()); lastEx = null; return; }
    if (ch && (m = l.match(/^pages?\s*:\s*(\d+)\s*[-–à]\s*(\d+)/i))) { ch.pdf = [+m[1], +m[2]]; return; }
    if ((m = l.match(/^###\s+(?:page\s*[:\-–]\s*)?(.+)/i))) { if (!ch) newCh('Chapitre 1'); pg = { title: m[1].trim(), blocks: [] }; ch.pages.push(pg); lastEx = null; return; }
    if ((m = l.match(/^\?qcm\s*(?:\[(\d)\])?\s*(.+)/i))) {
      ensurePg(); const parts = m[2].split('|').map(s => s.trim());
      const q = parts.shift(); let correct = -1;
      const choices = parts.filter(Boolean).map((c, k) => { if (c.startsWith('*')) { correct = k; return c.slice(1).trim(); } return c; });
      if (correct < 0) errs.push('Ligne ' + (i + 1) + ' : QCM sans bonne réponse (mettez * devant).');
      lastEx = { type: 'qcm', level: +(m[1] || 2), q, choices, correct: Math.max(0, correct), expl: '' };
      ch.ex.push(lastEx); pg.blocks.push({ t: 'ex', n: ch.ex.length - 1 }); return;
    }
    if ((m = l.match(/^\?\s*(?:\[(\d)\])?\s*(.+)/))) {
      ensurePg(); const k = m[2].lastIndexOf(' = ');
      if (k < 0) { errs.push('Ligne ' + (i + 1) + ' : exercice sans réponse (« = réponse »).'); return; }
      lastEx = { type: 'court', level: +(m[1] || 2), q: m[2].slice(0, k).trim(), answer: m[2].slice(k + 3).trim(), expl: '' };
      ch.ex.push(lastEx); pg.blocks.push({ t: 'ex', n: ch.ex.length - 1 }); return;
    }
    if ((m = l.match(/^>\s*(.*)/)) && lastEx) { lastEx.expl = (lastEx.expl ? lastEx.expl + ' ' : '') + m[1]; return; }
    if ((m = l.match(/^carte\s*:\s*(.+?)\s*::\s*(.+)/i))) { if (!ch) newCh('Chapitre 1'); ch.cards.push({ front: m[1], back: m[2] }); return; }
    if ((m = l.match(/^(synthese|synthèse|methode|méthode|methodologie|méthodologie|remediation|remédiation|preparation|préparation|corrige|corrigé)\s*:\s*(.+?)\s*::\s*(.+)/i))) {
      if (!ch) newCh('Chapitre 1');
      const k = m[1].toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
      const cat = k.startsWith('synth') ? 'synthese' : k.startsWith('meth') ? 'methodo' : k.startsWith('rem') ? 'remediation' : k.startsWith('prep') ? 'prep' : 'corrige';
      ch.res.push({ cat, title: m[2], text: m[3] }); return;
    }
    if ((m = l.match(/^video\s*:\s*(.+?)\s*\|\s*(https:\/\/\S+)/i))) { if (!ch) newCh('Chapitre 1'); ch.res.push({ cat: 'video', title: m[1], url: m[2] }); return; }
    if (!ch && !l) return;
    if (!ch && l) { newCh('Introduction'); }
    lastEx = null;
    if (!l && !pg) return;
    ensurePg(); const last = pg.blocks[pg.blocks.length - 1];
    if (last && last.t === 'p') last.s += '\n' + raw; else pg.blocks.push({ t: 'p', s: raw });
  });
  M.chapters.forEach(c => { c.pages = c.pages.filter(p => p.blocks.some(b => b.t === 'ex' || (b.s || '').trim())); });
  return { M, errs };
}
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

// ============================================================
// Coquille : navigation, routage, création de compte, profil
// ============================================================
const IC = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  book: 'M4 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zM20 4h-6a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h7z',
  task: 'M9 11l3 3 8-8M20 12v7a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h11',
  pen: 'M4 20l4-1 11-11-3-3L5 16zM14 6l3 3',
  brain: 'M12 4a4 4 0 0 0-4 4 4 4 0 0 0-3 6 4 4 0 0 0 7 4 4 4 0 0 0 7-4 4 4 0 0 0-3-6 4 4 0 0 0-4-4zM12 4v16',
  aid: 'M12 21s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 11c0 5.5-7 10-7 10z',
  play: 'M5 4l14 8-14 8z',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  mail: 'M3 6h18v12H3zM3 6l9 7 9-7',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M17 11a3 3 0 1 0 0-6M22 21a6 6 0 0 0-5-6',
  prep: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7',
  test: 'M9 3h6v3H9zM6 5h12v16H6zM9 12l2 2 4-4',
  cal: 'M4 6h16v15H4zM4 10h16M9 3v5M15 3v5',
  school: 'M3 10l9-6 9 6-9 6zM6 12v5c3 2 9 2 12 0v-5',
  key: 'M14 10a4 4 0 1 1-1.2-2.8L21 15v3h-3v-2h-2v-2h-2',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  upload: 'M12 16V4M6 10l6-6 6 6M4 20h16',
  link: 'M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1'
};
const ico = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${IC[n]}"/></svg>`;
const NAV = {
  eleve: [['Mon espace'], ['accueil', 'Accueil', 'home'], ['biblio', 'Bibliothèque', 'book'], ['devoirs', 'Devoirs', 'task'], ['entrainement', "S'entraîner", 'pen'], ['memorylab', 'MemoryLab', 'brain'], ['remediation', 'Remédiation', 'aid'], ['videos', 'Vidéos', 'play'], ['resultats', 'Mes résultats', 'chart'], ['messages', 'Messages', 'mail'], ['profil', 'Profil', 'user']],
  prof: [['Mes classes'], ['accueil', 'Accueil', 'home'], ['classes', 'Classes', 'users'], ['biblio', 'Bibliothèque', 'book'], ['preparation', 'Préparation', 'prep'], ['Activités'], ['taches', 'Devoirs et tâches', 'task'], ['evaluations', 'Évaluations', 'test'], ['suivi', 'Résultats', 'chart'], ['messages', 'Communication', 'mail'], ['Organisation'], ['agenda', 'Agenda et horaire', 'cal'], ['profil', 'Profil', 'user']],
  admin: [['Établissement'], ['accueil', 'Tableau de bord', 'home'], ['ecoles', 'Écoles', 'school'], ['utilisateurs', 'Utilisateurs', 'users'], ['roles', 'Rôles et demandes', 'shield'], ['aclasses', 'Classes', 'users'], ['Contenus'], ['manuels', 'Manuels (import)', 'upload'], ['codes', "Codes d'activation", 'key'], ['acces', 'Accès et Smartschool', 'link'], ['profil', 'Profil', 'user']]
};
const VIEWS = {};
const view = (name, fn) => { VIEWS[name] = fn; };

function setView(v) { if (location.hash !== '#' + v) location.hash = v; else { S.view = v; render(); } }
function readHash() { S.view = (location.hash || '').replace(/^#/, '') || 'accueil'; }
window.addEventListener('hashchange', () => { readHash(); if (S.view !== 'lecture') S.reader = null; window.scrollTo(0, 0); render(); });
readHash();

let lastSig = '';
function doRender() {
  const main = $('#main'), nav = $('#nav'), top = $('#topctl');
  if (busyEditing()) { pendingRender = true; return; }
  if (S.dbFail) {
    nav.innerHTML = ''; top.innerHTML = ''; top.dataset.sig = '';
    const why = { db: "la base de données d'Abaque n'est pas disponible", user: "votre identité n'a pas pu être lue", id: "vous n'êtes pas connecté" }[S.dbFail] || ('erreur : ' + String(S.dbFail).replace(/^err:/, ''));
    main.innerHTML = `<div class="sheet margin" style="max-width:640px"><h1>Connexion impossible</h1><p>Abaque n'a pas pu vous reconnaître : <b>${esc(why)}</b>.</p>
      <ul><li>Vérifiez votre connexion à Internet.</li><li>Rechargez la page, ou déconnectez-vous puis reconnectez-vous.</li></ul>
      <div class="row"><button class="btn p" id="retry">Réessayer</button><button class="btn" id="retry-out">Se déconnecter</button></div></div>`;
    $('#retry-out').onclick = () => window.abaqueAuth && window.abaqueAuth.signOut();
    $('#retry').onclick = () => { main.innerHTML = '<div class="load"><div class="hand">Nouvelle tentative…</div></div>'; boot(); };
    return;
  }
  if (!NEED.every(k => S.loaded.has(k))) return;
  const p = me();
  if (!p) { nav.innerHTML = ''; top.innerHTML = ''; top.dataset.sig = ''; return renderSignup(main); }
  syncStaffCard();
  const m = mode();
  // barre du haut
  const schoolIds = (p.schoolIds || []).filter(id => S.schools[id]);
  const ms = modes();
  const topSig = JSON.stringify([m, ms, schoolIds, curSchool(), p.first, p.last, p.color]);
  if (top.dataset.sig !== topSig) {
    top.dataset.sig = topSig;
    top.innerHTML = `${schoolIds.length > 1 ? `<select id="schsw" aria-label="Changer d'école" style="width:auto;min-height:38px;padding:4px 10px">${schoolIds.map(id => `<option value="${esc(id)}" ${id === curSchool() ? 'selected' : ''}>${esc(S.schools[id].name)}</option>`).join('')}</select>` : schoolIds.length ? `<span class="pill n">${esc(S.schools[schoolIds[0]].name)}</span>` : ''}
      ${ms.length > 1 ? `<select id="modesw" aria-label="Changer d'espace" style="width:auto;min-height:38px;padding:4px 10px">${ms.map(x => `<option value="${x}" ${x === m ? 'selected' : ''}>${{ eleve: 'Espace élève', prof: 'Espace professeur', admin: 'Espace administrateur' }[x]}</option>`).join('')}</select>` : ''}
      <a class="who" href="#profil">${avatar(S.uid)}<span class="nm">${esc(nameOf(S.uid))}</span></a><button class="btn s" id="logout">Se déconnecter</button>`;
    $('#logout').onclick = logout;
    const sw = $('#schsw'); sw && (sw.onchange = () => W('profiles/' + S.uid, { curSchool: sw.value }, 'update'));
    const mw = $('#modesw'); mw && (mw.onchange = () => { S.mode = mw.value; S.view = 'accueil'; location.hash = 'accueil'; render(); });
  }
  if (!m) { nav.innerHTML = ''; return renderPending(main); }
  subCodes();
  if (isStaff()) gradePending();
  const items = m === 'eleve' && baseRole() === 'parent' ? [...NAV.eleve, ['Famille'], ['enfants', 'Mes enfants', 'users']] : NAV[m];
  if (S.view !== 'lecture' && !VIEWS[m + ':' + S.view] && !VIEWS[S.view]) S.view = 'accueil';
  nav.innerHTML = items.map(it => it.length === 1 ? `<div class="grp">${esc(it[0])}</div>` : `<a href="#${it[0]}" class="${S.view === it[0] ? 'on' : ''}" ${S.view === it[0] ? 'aria-current="page"' : ''}>${ico(it[2])}<span>${esc(it[1])}</span></a>`).join('');
  const fn = VIEWS[m + ':' + S.view] || VIEWS[S.view];
  // la lecture du manuel ne se redessine pas à chaque changement de données
  if (S.view === 'lecture') {
    const sig = 'lecture:' + JSON.stringify(S.reader && [S.reader.mid, S.reader.ci, S.reader.pi, S.reader.mid2, S.reader.ci2, S.reader.pi2, S.reader.zoom, S.reader.paper, S.reader.fs, S.reader.side, S.reader.answers, !!S.manuals[S.reader && S.reader.mid]]);
    if (sig === lastSig && $('#reader')) { refreshReaderLayers(); return; }
    lastSig = sig;
  } else lastSig = '';
  try { fn(main); } catch (e) { console.error(e); main.innerHTML = `<div class="note r">Erreur d'affichage : ${esc(e.message)}</div>`; }
  if (S.slow) { S.slow = false; toast("Les données mettent du temps à arriver ; l'affichage peut être incomplet."); }
  typeset(main);
}

// ---------- Déconnexion ----------
// « Se déconnecter » ferme vraiment la session Firebase et efface les données gardées sur l'appareil.
async function logout() {
  if (!(await ask('Se déconnecter', "Vous allez être déconnecté d'Abaque sur cet appareil. Les données gardées sur l'appareil pour aller plus vite sont effacées.", 'Se déconnecter'))) return;
  try { S.tts && S.tts.stop(); } catch { }
  closeModal(); closeImm();
  window.abaqueAuth && window.abaqueAuth.signOut();
}
function renderSignup(main) {
  const schools = Object.entries(S.schools);
  const noSchool = !schools.length, adm = S.role === 'admin';
  main.innerHTML = `<div class="sheet margin" style="max-width:720px">
    <h1>Créer mon profil</h1>
    <p class="mut">Connecté avec <b>${esc((window.abaqueAuth && window.abaqueAuth.email()) || '')}</b>. Abaque ne demande que votre prénom et votre nom.</p>
    ${noSchool && !adm ? `<div class="note">Aucune école n'est encore configurée. L'administrateur doit d'abord créer l'établissement.</div>` : ''}
    <form id="su" class="stack">
      <div class="g2"><div><label for="su-f">Prénom</label><input id="su-f" required maxlength="80" autocomplete="given-name" value="${esc((S.meName || '').split(' ')[0])}"></div>
      <div><label for="su-l">Nom</label><input id="su-l" required maxlength="80" autocomplete="family-name" value="${esc((S.meName || '').split(' ').slice(1).join(' '))}"></div></div>
      ${adm ? `<div class="note i">Vous êtes inscrit comme <b>administrateur</b> de l'établissement.</div>` : `<div><label>Je suis</label><div class="row"><label class="choice" style="margin:0"><input type="radio" name="su-r" value="eleve" checked> Élève</label><label class="choice" style="margin:0"><input type="radio" name="su-r" value="parent"> Parent</label><label class="choice" style="margin:0"><input type="radio" name="su-r" value="prof"> Professeur <span class="mut sm">(validé par l'administrateur)</span></label></div></div>`}
      ${noSchool ? (adm ? `<div><label for="su-sn">Nom de votre établissement</label><input id="su-sn" required placeholder="Ex. Athénée royal de …"></div>` : '') :
      `<div><label for="su-s">École</label><select id="su-s">${schools.map(([id, s]) => `<option value="${esc(id)}">${esc(s.name)}</option>`).join('')}</select></div>`}
      ${adm ? '' : `<div><label for="su-c">Code de classe (facultatif)</label><input id="su-c" placeholder="Donné par votre professeur" autocomplete="off" style="text-transform:uppercase"></div>`}
      <label class="choice"><input type="checkbox" id="su-ok" required> <span>J'ai lu la <a href="confidentialite.html" target="_blank" rel="noopener">politique de confidentialité</a> et j'accepte qu'Abaque enregistre mon prénom, mon nom, mon adresse e-mail et mon travail scolaire. <span class="mut sm">(Si tu es mineur, parles-en avec tes parents.)</span></span></label>
      ${!adm ? `<details class="sm"><summary>Vous êtes l'administrateur de l'école ?</summary><p class="mut">Votre identifiant (UID) : <code style="user-select:all">${esc(S.uid)}</code><br>Document <code>config/admins</code> : ${S.diag && S.diag.adminsReadable ? 'lu, mais cet UID n\'y figure pas' : 'introuvable ou illisible (règles non publiées, document absent, ou UID absent de la liste)'}.<br>Dans la console Firebase, Firestore → <code>config/admins</code>, le champ <code>uids</code> doit contenir exactement cet UID. Rechargez ensuite la page.</p></details>` : ''}
      <div class="row"><button class="btn p" ${noSchool && !adm ? 'disabled' : ''}>Créer mon profil</button><button type="button" class="btn" id="su-ss">Se connecter via Smartschool</button><button type="button" class="btn" id="su-out">Se déconnecter</button></div>
    </form></div>`;
  $('#su-ss').onclick = smartschoolInfo;
  $('#su-out').onclick = () => window.abaqueAuth && window.abaqueAuth.signOut();
  $('#su').onsubmit = async e => {
    e.preventDefault();
    const first = $('#su-f').value.trim(), last = $('#su-l').value.trim(); if (!first || !last) return;
    if (!$('#su-ok').checked) return toast('Cochez la case de consentement.', 'err');
    let sid = $('#su-s') ? $('#su-s').value : null;
    if (!sid && $('#su-sn')) { sid = nid(); if (!await W('schools/' + sid, { name: $('#su-sn').value.trim() || 'Mon école', access: 'ouvert', createdAt: now() })) return; }
    const r = (document.querySelector('[name=su-r]:checked') || {}).value;
    const prof = { first, last, color: colorFor(S.uid), schoolIds: sid ? [sid] : [], curSchool: sid, classIds: [], teacherUids: [], teachersBy: {}, linked: [], linkedNames: {}, requestedRole: r === 'prof' || r === 'parent' ? r : null, consentAt: now(), createdAt: now() };
    const code = $('#su-c') && $('#su-c').value.trim().toUpperCase();
    if (code) {
      const cc = await S.db.doc('classcodes/' + code).get();
      if (cc.exists) { const c = cc.data(); prof.classIds = [c.classId]; prof.joinCode = code; prof.teachersBy = { [c.classId]: c.teachers || [] }; prof.teacherUids = [...(c.teachers || [])]; if (c.schoolId && !prof.schoolIds.includes(c.schoolId)) prof.schoolIds.push(c.schoolId); }
      else toast('Code de classe inconnu : vous pourrez le saisir plus tard.', 'err');
    }
    try { await S.db.doc('profiles/' + S.uid).set(prof); if (prof.classIds.length) await upsert('work/' + S.uid, { teacherUids: prof.teacherUids }, false); toast('Profil créé. Bienvenue !'); }
    catch (er) { toast(errMsg(er), 'err'); }
  };
}
function smartschoolInfo() {
  modal('Smartschool', `<p>La connexion via Smartschool demande un serveur enregistré auprès de Smartschool, qui échange une clé secrète avec eux. Cette plateforme est une page sans serveur : elle ne peut pas faire cet échange de façon sûre, donc la connexion Smartschool n'est pas active ici.</p>
  <p>Ce qui fonctionne à la place :</p><ul><li>votre compte Abaque (adresse e-mail ou Google) sert d'identifiant ;</li><li>les professeurs peuvent importer leurs classes depuis un fichier CSV (exporté de Smartschool ou d'un tableur) ;</li><li>les résultats s'exportent en CSV pour être encodés dans Skore.</li></ul>`);
}
function renderPending(main) {
  main.innerHTML = `<div class="sheet margin" style="max-width:640px"><h1>Compte en attente</h1><p>Votre établissement valide les nouveaux comptes. Un administrateur doit accepter votre inscription avant que vous puissiez accéder à votre espace.</p><p class="mut sm">Cette page se mettra à jour toute seule dès que ce sera fait.</p></div>`;
}

// ---------- Actions communes ----------
async function joinClass(code) {
  code = String(code || '').trim().toUpperCase(); if (!code) return;
  const cc = await S.db.doc('classcodes/' + code).get();
  if (!cc.exists) return toast('Aucune classe ne correspond à ce code.', 'err');
  const c = cc.data(), p = me(); if ((p.classIds || []).includes(c.classId)) return toast('Vous êtes déjà dans cette classe.');
  const teachersBy = { ...(p.teachersBy || {}), [c.classId]: c.teachers || [] };
  const patch = { classIds: [...(p.classIds || []), c.classId], joinCode: code, teachersBy, teacherUids: unionTeachers(teachersBy) };
  if (c.schoolId && !(p.schoolIds || []).includes(c.schoolId)) patch.schoolIds = [...(p.schoolIds || []), c.schoolId];
  if (await W('profiles/' + S.uid, patch, 'update')) { await upsert('work/' + S.uid, { teacherUids: patch.teacherUids }, !!S.work[S.uid]); toast('Vous avez rejoint la classe ' + (c.name || '')); }
}
// retirer un élève d'une classe / le déplacer (professeur ou administrateur)
async function setStudentClasses(u, classIds) {
  const p = S.profiles[u] || {}, by = { ...(p.teachersBy || {}) };
  Object.keys(by).forEach(c => { if (!classIds.includes(c)) by[c] = []; });
  classIds.forEach(c => { if (S.classes[c]) by[c] = teachersOfClass(c); });
  const teacherUids = unionTeachers(by);
  if (!(await W('profiles/' + u, { classIds, teachersBy: by, teacherUids }, 'update'))) return false;
  await W('work/' + u, { teacherUids }, 'update');
  return true;
}
// après un changement de titulaire ou de co-titulaires : les élèves de la classe sont mis à jour
async function syncClassTeachers(cid) {
  const c = S.classes[cid]; if (!c) return;
  await W('classcodes/' + c.code, { classId: cid, name: c.name, schoolId: c.schoolId || null, teachers: teachersOfClass(cid) });
  for (const u of membersOf(cid)) await setStudentClasses(u, studentClassIds(u));
}
// création d'une classe : la classe, puis ses manuels un par un (contrôlés par les règles), puis son code
async function createClass(data) {
  const id = nid(), code = mkCode(6), mids = data.manualIds || [];
  if (!(await W('classes/' + id, { coTeachers: [], free: true, createdAt: now(), ...data, manualIds: mids.slice(0, 1), code }))) return null;
  for (let i = 1; i < mids.length; i++) await W('classes/' + id, { manualIds: mids.slice(0, i + 1), lastManual: mids[i] }, 'update');
  await W('classcodes/' + code, { classId: id, name: data.name, schoolId: data.schoolId || null, teachers: [data.teacherUid, ...(data.coTeachers || [])] });
  return id;
}
async function newClassCode(cid) {
  const c = S.classes[cid], code = mkCode(6);
  if (!(await W('classes/' + cid, { code }, 'update'))) return;
  if (c.code) await W('classcodes/' + c.code, null, 'delete');
  await W('classcodes/' + code, { classId: cid, name: c.name, schoolId: c.schoolId || null, teachers: teachersOfClass(cid) });
}
// ---------- Licences (codes à usage unique, élève ou professeur, durée définie) ----------
const DUR_U = { j: 'jour(s)', s: 'semaine(s)', m: 'mois', a: 'an(s)' };
function addDur(t, d) {
  const x = new Date(t), n = +d.n || 0;
  if (d.u === 'j') x.setDate(x.getDate() + n); else if (d.u === 's') x.setDate(x.getDate() + 7 * n); else if (d.u === 'm') x.setMonth(x.getMonth() + n); else x.setFullYear(x.getFullYear() + n);
  return x.getTime();
}
const durLabel = d => d && d.until ? "jusqu'au " + new Date(d.until).toLocaleDateString('fr-BE') : d && d.dur ? d.dur.n + ' ' + DUR_U[d.dur.u] + " après l'activation" : 'illimitée';
// licences : documents licenses/{uid}_{manuel}_{type} (la date de fin est aussi vérifiée par les règles)
function licOf(uid, mid, type) {
  const l = (S.lic[uid] || {})[mid + '__' + type];
  if (l && (!l.until || l.until > now())) return l;
  return null;
}
const licAny = (uid, mid, type) => licOf(uid, mid, type);
// accès aux corrigés : administrateur, professeur qui a le manuel, élève qui a une licence professeur
function ansAccess(mid) {
  if (mode() === 'admin' || (mode() === 'prof' && baseRole() === 'admin')) return true;
  if (mode() === 'prof') return accessibleManuals().has(mid);
  return licAny(S.uid, mid, 'prof');
}
// retire une licence d'un compte (clé « manuel__type »)
async function revokeLicense(uid, k) {
  const [mid, type] = k.split('__');
  return W('licenses/' + uid + '_' + mid + '_' + type, null, 'delete');
}
// supprime un code ; s'il a été utilisé, retire aussi la licence qu'il a donnée
async function deleteCode(h) {
  const c = (S.claims || {})[h];
  if (c && c.uid) { const k = c.manualId + '__' + (c.type || 'eleve'), l = (S.lic[c.uid] || {})[k]; if (l && (!l.h || l.h === h)) await revokeLicense(c.uid, k); await W('claims/' + h, null, 'delete'); }
  await W('codes/' + h, null, 'delete'); return W('codesecret/' + h, null, 'delete');
}
async function activateCode(code) {
  code = String(code || '').trim().toUpperCase(); if (!code) return;
  const h = await sha(code);
  let snap; try { snap = await S.db.doc('codes/' + h).get(); } catch (e) { return toast(errMsg(e), 'err'); }
  if (!snap.exists) return toast("Ce code d'activation n'est pas valable.", 'err');
  const d = snap.data(), type = d.type || 'eleve', m = S.manuals[d.manualId];
  if (!m) return toast("Le manuel de ce code n'existe plus.", 'err');
  if (d.expires && d.expires < now()) return toast('Ce code a expiré.', 'err');
  const role = mode(); // l'espace actif compte : un administrateur en « Espace élève » est traité comme un élève
  if (type === 'eleve' && role !== 'eleve') return toast("C'est une licence élève : elle s'utilise avec un compte élève.", 'err');
  if (type === 'eleve' && S.role === 'prof') return toast("C'est une licence élève : elle s'utilise avec un compte élève.", 'err');
  // usage unique : la « claim » ne peut être créée qu'une fois (règles), dans le même lot que la licence
  const until = d.until || (d.dur ? addDur(now(), d.dur) : null);
  const k = d.manualId + '__' + type, old = (S.lic[S.uid] || {})[k];
  const keep = old && (!old.until || old.until > now()) && (!old.until || (until && old.until > until));
  const lic = { uid: S.uid, manualId: d.manualId, type, until: keep ? old.until : until, h, at: now() };
  try {
    await S.db.batch().set('claims/' + h, { uid: S.uid, at: now(), manualId: d.manualId, type, until })
      .set('licenses/' + S.uid + '_' + d.manualId + '_' + type, lic).commit();
  } catch (e) {
    const c = await S.db.doc('claims/' + h).get();
    return toast(c.exists ? 'Vous avez déjà utilisé ce code.' : "Ce code a déjà été utilisé : chaque code ne vaut qu'une fois.", 'err');
  }
  const fin = lic.until ? " jusqu'au " + new Date(lic.until).toLocaleDateString('fr-BE') : '';
  toast(type === 'prof' && role === 'eleve' ? `Licence professeur activée sur un compte élève : accès aux corrigés de « ${m.title} »${fin}.` : `Licence ${type === 'prof' ? 'professeur' : 'élève'} activée : « ${m.title} »${fin}.`);
}
function promptBox(title, label, onOk, ph = '') {
  const b = modal(title, `<form><label for="pb">${esc(label)}</label><input id="pb" autocomplete="off" placeholder="${esc(ph)}" style="text-transform:uppercase"><div class="row" style="margin-top:14px"><button class="btn p">Valider</button></div></form>`);
  b.querySelector('form').onsubmit = async e => { e.preventDefault(); const v = b.querySelector('#pb').value; closeModal(); await onOk(v); };
}

// manuels accessibles à l'utilisateur courant
function accessibleManuals(uid = S.uid) {
  const out = new Set(), self = uid === S.uid;
  if (self && baseRole() === 'admin' && mode() !== 'eleve') { Object.keys(S.manuals).forEach(id => out.add(id)); return out; }
  Object.entries(S.manuals).forEach(([id, m]) => { if (m.free) out.add(id); });
  const p = S.profiles[uid] || {}, users = [uid];
  if (self && mode() === 'prof') { Object.keys(S.manuals).forEach(id => { if (users.some(u => licOf(u, id, 'prof'))) out.add(id); }); return out; }
  users.forEach(u => {
    const q = S.profiles[u] || {};
    Object.keys(S.manuals).forEach(id => { if (licOf(u, id, 'eleve') || licOf(u, id, 'prof')) out.add(id); });
    (q.classIds || []).forEach(cid => ((S.classes[cid] || {}).manualIds || []).forEach(id => out.add(id)));
  });
  return out;
}
const staffManuals = () => { const acc = accessibleManuals(); return Object.entries(S.manuals).filter(([id]) => acc.has(id)); };
function licList(uid = S.uid) {
  return Object.entries(S.lic[uid] || {}).map(([k, l]) => ({ k, mid: l.manualId, ...l, ok: !l.until || l.until > now() })).filter(l => S.manuals[l.mid]);
}

view('profil', main => {
  const p = me(), r = baseRole();
  const links = p.linked || [];
  const schools = Object.entries(S.schools);
  main.innerHTML = `<div class="hd"><h1>Mon profil</h1></div>
  <div class="g2">
   <div class="sheet stack"><h2>Informations personnelles</h2>
    <form id="pf"><div class="g2"><div><label for="pf-f">Prénom</label><input id="pf-f" value="${esc(p.first)}" required></div><div><label for="pf-l">Nom</label><input id="pf-l" value="${esc(p.last)}" required></div></div>
    <label for="pf-c">Couleur de l'avatar</label><input type="color" id="pf-c" value="${esc(p.color || colorFor(S.uid))}">
    <div class="row" style="margin-top:14px"><button class="btn p">Enregistrer</button></div></form>
    <p class="sm mut">Rôle : <b>${esc({ admin: 'Administrateur', prof: 'Professeur', eleve: 'Élève', parent: 'Parent', attente: 'En attente' }[r] || r)}</b>${p.requestedRole === 'prof' && r === 'eleve' ? ' · demande de rôle professeur envoyée' : ''}</p>
    ${(r === 'eleve' || r === 'parent') && p.requestedRole !== 'prof' ? `<button class="btn" id="pf-rq">Demander le rôle professeur</button>` : ''}
   </div>
   <div class="sheet stack"><h2>Écoles</h2>
    <p class="sm mut">Associez plusieurs établissements, puis basculez de l'un à l'autre dans la barre du haut.</p>
    ${schools.map(([id, s]) => `<label class="choice"><input type="checkbox" data-sch="${esc(id)}" ${(p.schoolIds || []).includes(id) ? 'checked' : ''}> ${esc(s.name)} ${id === curSchool() ? '<span class="pill">active</span>' : ''}</label>`).join('') || '<p class="mut">Aucune école.</p>'}
   </div>
   <div class="sheet stack"><h2>Comptes liés</h2>
    <p class="sm mut">Notez ici vos autres comptes Abaque (par exemple celui d'une autre école) pour les retrouver. Les licences restent propres à chaque compte.</p>
    ${links.length ? links.map(u => `<div class="row"><b>${esc((p.linkedNames || {})[u] || 'Compte lié')}</b><div class="sp"></div><button class="btn s r" data-unlink="${esc(u)}">Retirer</button></div>`).join('') : '<p class="mut">Aucun compte lié.</p>'}
    <div class="row"><button class="btn" id="lk-gen">Générer un code de liaison</button><button class="btn" id="lk-use">Saisir un code de liaison</button></div>
   </div>
   ${baseRole() === 'parent' ? `<div class="sheet stack"><h2>Mes enfants</h2>
    <p class="sm mut">Générez un code et donnez-le à votre enfant : il le saisit dans son profil (rubrique « Mes parents »). Vous verrez ensuite ses résultats dans « Mes enfants ».</p>
    <div class="row"><button class="btn p" id="pf-kid">Générer un code pour mon enfant</button><a class="btn" href="#enfants">Voir mes enfants</a></div></div>` : ''}
   ${baseRole() === 'eleve' ? `<div class="sheet stack"><h2>Mes parents</h2>
    <p class="sm mut">Un parent peut suivre tes résultats, ta progression, tes récompenses et les messages personnels de tes professeurs. Il te donne un code à saisir ici. Tu peux retirer ce lien quand tu veux.</p>
    ${(p.parentUids || []).map(u => `<div class="row"><b class="sp">${esc((p.parentNames || {})[u] || 'Parent')}</b><button class="btn s r" data-unpar="${esc(u)}">Retirer</button></div>`).join('') || '<p class="mut">Aucun parent lié.</p>'}
    <div class="row"><button class="btn" id="par-use">Saisir un code parent</button></div></div>` : ''}
   <div class="sheet stack"><h2>Mes licences</h2>
    ${licList().map(l => `<div class="row"><b class="sp">${esc(S.manuals[l.mid].title)}</b><span class="pill ${l.type === 'prof' ? 'r' : ''}">${l.type === 'prof' ? (mode() === 'eleve' ? 'Professeur · corrigés seulement' : 'Professeur') : 'Élève'}</span><span class="pill ${l.ok ? 'g' : 'n'}">${l.ok ? (l.until ? "jusqu'au " + esc(new Date(l.until).toLocaleDateString('fr-BE')) : 'sans limite') : 'expirée'}</span></div>`).join('') || '<p class="mut">Aucune licence activée.</p>'}
    <button class="btn" id="pf-act2">Activer une licence</button></div>
   <div class="sheet stack"><h2>Classes et manuels</h2>
    <p>${(p.classIds || []).map(c => S.classes[c] ? `<span class="pill">${esc(S.classes[c].name)}</span> ` : '').join('') || '<span class="mut">Aucune classe.</span>'}</p>
    <div class="row"><button class="btn" id="pf-join">Rejoindre une classe</button><button class="btn" id="pf-act">Code d'activation</button><button class="btn" id="pf-ss">Smartschool</button></div>
   </div>
   <div class="sheet stack"><h2>Mon compte</h2>
    <p class="sm">Adresse e-mail : <b>${esc((window.abaqueAuth && window.abaqueAuth.email()) || '')}</b></p>
    <p class="sm mut">La suppression efface votre profil, votre travail, vos notes, vos annotations et vos licences, puis votre compte de connexion. Elle est définitive.</p>
    <div class="row"><a class="btn" href="confidentialite.html" target="_blank" rel="noopener">Confidentialité</a><button class="btn r" id="pf-del">Supprimer mon compte</button></div>
   </div>
  </div>`;
  $('#pf-del').onclick = deleteMyAccount;
  $('#pf').onsubmit = e => { e.preventDefault(); W('profiles/' + S.uid, { first: $('#pf-f').value.trim(), last: $('#pf-l').value.trim(), color: $('#pf-c').value }, 'update').then(ok => ok && toast('Profil enregistré')); };
  const rq = $('#pf-rq'); rq && (rq.onclick = () => W('profiles/' + S.uid, { requestedRole: 'prof', requestedAt: now() }, 'update').then(ok => ok && toast("Demande envoyée à l'administrateur")));
  $$('[data-sch]').forEach(c => c.onchange = () => {
    let ids = new Set(p.schoolIds || []); c.checked ? ids.add(c.dataset.sch) : ids.delete(c.dataset.sch);
    ids = [...ids]; W('profiles/' + S.uid, { schoolIds: ids, curSchool: ids.includes(p.curSchool) ? p.curSchool : (ids[0] || null) }, 'update');
  });
  $$('[data-unlink]').forEach(b => b.onclick = () => W('profiles/' + S.uid, { linked: (p.linked || []).filter(x => x !== b.dataset.unlink) }, 'update'));
  $('#lk-gen').onclick = async () => {
    const code = mkCode(10);
    if (await W('linkcodes/' + await sha(code), { uid: S.uid, name: nameOf(S.uid), expires: now() + DAY })) modal('Code de liaison', `<p>Saisissez ce code dans l'autre compte (valable 24 heures) :</p><p class="code">${esc(code)}</p>`);
  };
  $('#lk-use').onclick = () => promptBox('Lier un compte', 'Code de liaison', async v => {
    const d = await S.db.doc('linkcodes/' + await sha(v)).get();
    if (!d.exists || d.data().expires < now()) return toast('Code inconnu ou expiré.', 'err');
    const x = d.data(); if (x.uid === S.uid) return toast("C'est le code de ce compte-ci.", 'err');
    if (await W('profiles/' + S.uid, { linked: [...new Set([...(p.linked || []), x.uid])], linkedNames: { [x.uid]: String(x.name || '').slice(0, 160) } }, 'update')) toast('Comptes liés');
  });
  $$('[data-unpar]').forEach(b => b.onclick = async () => { if (!(await ask('Retirer ce parent', 'Ce parent ne pourra plus voir tes résultats.', 'Retirer', true))) return; const u = b.dataset.unpar, names = { ...(p.parentNames || {}) }; delete names[u]; W('profiles/' + S.uid, { parentUids: (p.parentUids || []).filter(x => x !== u), parentNames: names }, 'update'); });
  const pk = $('#pf-kid'); pk && (pk.onclick = parentCode);
  const pu = $('#par-use'); pu && (pu.onclick = () => promptBox('Lier un parent', 'Code donné par ton parent', async v => {
    const d = await S.db.doc('parentcodes/' + await sha(v)).get();
    if (!d.exists || d.data().expires < now()) return toast('Code inconnu ou expiré.', 'err');
    const x = d.data(); if (x.uid === S.uid) return toast("C'est ton propre code.", 'err');
    if (!(await ask('Lier ce parent', `${x.name || 'Ce parent'} pourra voir tes résultats, ta progression, tes récompenses et les messages personnels de tes professeurs. Continuer ?`, 'Lier'))) return;
    if (await W('profiles/' + S.uid, { parentUids: [...new Set([...(p.parentUids || []), x.uid])], parentNames: { [x.uid]: String(x.name || '').slice(0, 160) } }, 'update')) toast('Parent lié');
  }));
  $('#pf-join').onclick = () => promptBox('Rejoindre une classe', 'Code de classe', joinClass);
  $('#pf-act').onclick = $('#pf-act2').onclick = () => promptBox("Activer une licence", "Code d'activation", activateCode);
  $('#pf-ss').onclick = smartschoolInfo;
});

// ---------- Suppression complète du compte par l'utilisateur ----------
async function deleteMyAccount() {
  if (!(await ask('Supprimer mon compte', "Votre profil, votre travail, vos résultats, vos notes, vos annotations et vos licences seront effacés, puis votre compte de connexion. C'est définitif.", 'Supprimer définitivement', true))) return;
  const uid = S.uid, del = async ref => { try { await ref.delete(); } catch (e) { console.warn(e); } };
  toast('Suppression en cours…');
  try {
    for (const d of (await S.db.collection('data/users/' + uid).get()).docs) await del(S.db.doc('data/users/' + uid + '/' + d.id));
    for (const c of ['attempts', 'grants', 'licenses']) for (const d of (await S.db.collection(c).where('uid', '==', uid).get()).docs) await del(S.db.doc(c + '/' + d.id));
    await del(S.db.doc('work/' + uid));
    if (S.staff[uid]) await del(S.db.doc('staff/' + uid));
    await del(S.db.doc('profiles/' + uid));
    await window.abaqueAuth.deleteAccount();
  } catch (e) {
    if (e && e.code === 'reauth') { await ask('Reconnexion nécessaire', e.message + ' Vos données Abaque sont déjà effacées ; il reste à supprimer le compte de connexion.', 'Se déconnecter'); return window.abaqueAuth.signOut(); }
    toast('Suppression incomplète : ' + (e.message || e.code), 'err');
  }
}

// ============================================================
// Exercices (affichage, passage, correction)
// ============================================================
const chapKey = (mid, cid) => mid + '|' + cid;
const exOf = (mid, cid, lv) => Object.entries(S.exercises).filter(([, e]) => e.manualId === mid && e.chId === cid && e.type !== 'carte' && (!lv || e.level === lv)).sort((a, b) => (a[1].order || 0) - (b[1].order || 0)).map(([id]) => id);
const chTitle = (mid, cid) => { const m = S.manuals[mid]; const c = m && (m.chapters || []).find(x => x.id === cid); return c ? c.title : 'Chapitre'; };

function exHTML(id, key, o = {}) {
  const e = S.exercises[id]; if (!e) return `<div class="ex"><span class="mut">Exercice supprimé.</span></div>`;
  const val = S.draft[key];
  const res = o.result; const cls = res === true ? 'ok' : res === false ? 'ko' : '';
  let inp;
  if (e.type === 'qcm') inp = (e.choices || []).map((c, k) => `<label class="choice"><input type="radio" name="${esc(key)}" value="${k}" data-ans="${esc(key)}" ${String(val) === String(k) ? 'checked' : ''} ${o.disabled ? 'disabled' : ''}> <span>${esc(c)}</span></label>`).join('');
  else inp = `<input data-ans="${esc(key)}" value="${esc(val ?? '')}" placeholder="Ta réponse" autocomplete="off" ${o.disabled ? 'disabled' : ''} aria-label="Réponse">`;
  const correct = e.type === 'qcm' ? (e.choices || [])[e.correct] : String(e.answer || '').split(/[;|]/)[0];
  return `<div class="ex ${cls}" data-ex="${esc(id)}">${o.num ? `<span class="mut sm">Question ${o.num}</span> ` : ''}<span class="pill n lv">${esc(LV[e.level] || '')}</span>
    <div class="q">${esc(e.q)}</div>${inp}
    ${o.check ? `<div class="row" style="margin-top:8px"><button class="btn s" data-check="${esc(id)}" data-key="${esc(key)}">Vérifier</button></div>` : ''}
    ${res === true ? `<div class="fb ans">Juste !</div>` : res === false ? `<div class="fb" style="color:var(--red)">Pas tout à fait.${o.showAnswer !== false ? ` Réponse attendue : <b>${esc(correct)}</b>` : ''}</div>` : ''}
    ${o.showAnswer && res === undefined ? `<div class="fb ans">Réponse : ${esc(correct)}</div>` : ''}
    ${(res !== undefined || o.showAnswer) && e.expl && o.showAnswer !== false ? `<div class="fb mut">${esc(e.expl)}</div>` : ''}
  </div>`;
}
// liaison des réponses → S.draft (gardé entre les rendus)
document.addEventListener('input', e => { const k = e.target.dataset && e.target.dataset.ans; if (k) S.draft[k] = e.target.value; });
document.addEventListener('change', e => { const k = e.target.dataset && e.target.dataset.ans; if (k) S.draft[k] = e.target.value; });

async function savePractice(items) {
  // items: [{id, ok}]
  const w = myWork(), pr = {};
  for (const it of items) {
    const e = S.exercises[it.id]; if (!e) continue;
    const k = chapKey(e.manualId, e.chId), cur = pr[k] || { ...((w.practice || {})[k] || { ok: 0, n: 0 }) };
    cur.n++; if (it.ok) cur.ok++; cur.at = now(); pr[k] = cur;
  }
  if (Object.keys(pr).length) await upsert('work/' + S.uid, { practice: pr }, !!S.work[S.uid]);
}

// ---------- Passage d'une série / d'un devoir ----------
function startRun(r) {
  S.run = { answers: {}, results: {}, done: false, ...r };
  Object.keys(S.draft).filter(k => k.startsWith('run:')).forEach(k => delete S.draft[k]);
  if (r.adaptive) S.run.ad = { level: 2, seen: [], hist: [], cur: null, n: r.n || 8 };
  setView('faire');
}
function taskExercises(t, uid = S.uid) {
  if (t.kind === 'adaptatif') return [];
  let ids = (t.exIds && t.exIds.length) ? t.exIds : exOf(t.manualId, t.chId);
  if (t.diff) { const lv = (t.levelOf || {})[uid] || ((S.classes[t.classId] || {}).levelOf || {})[uid] || 2; const f = ids.filter(id => (S.exercises[id] || {}).level === lv); if (f.length) ids = f; }
  return ids.filter(id => S.exercises[id]);
}
function nextAdaptive() {
  const ad = S.run.ad, pool = exOf(S.run.manualId, S.run.chId).filter(id => !ad.seen.includes(id));
  if (!pool.length || ad.hist.length >= ad.n) return null;
  for (const d of [0, -1, 1, -2, 2]) { const lv = ad.level + d; const c = pool.filter(id => S.exercises[id].level === lv); if (c.length) return c[Math.floor(Math.random() * c.length)]; }
  return pool[0];
}
view('faire', main => {
  const R = S.run; if (!R) { setView('accueil'); return; }
  const t = R.taskId ? S.tasks[R.taskId] : null;
  const title = t ? t.title : (R.title || 'Entraînement');
  const prev = t && myWork().results && myWork().results[R.taskId];
  if (R.adaptive) {
    const ad = R.ad;
    if (!ad.cur && !R.done) { ad.cur = nextAdaptive(); if (!ad.cur) R.done = true; }
    const okN = ad.hist.filter(h => h.ok).length;
    main.innerHTML = `<div class="hd"><div><p class="mut sm">${esc(KIND.adaptatif)} · ${esc(chTitle(R.manualId, R.chId))}</p><h1>${esc(title)}</h1></div><div class="sp"></div><button class="btn" id="rq">Quitter</button></div>
    <div class="sheet margin stack" style="max-width:820px">
      <div class="row"><span class="pill">Question ${Math.min(ad.hist.length + 1, ad.n)} / ${ad.n}</span><span class="pill n">${esc(LV[ad.level] || '')}</span><div class="sp"></div><span class="mut sm">${okN} juste(s)</span></div>
      <div class="bar"><i style="width:${pct(ad.hist.length, ad.n)}%"></i></div>
      ${R.done ? `<h2>Parcours terminé : ${okN} / ${ad.hist.length}</h2><p class="mut">Le niveau s'est adapté à tes réponses : il monte quand tu réussis, il descend quand tu te trompes.</p>
        ${ad.hist.map((h, i) => exHTML(h.id, 'run:' + h.id, { num: i + 1, result: h.ok, disabled: true, showAnswer: true })).join('')}
        <button class="btn p" id="rend">Retour</button>`
      : exHTML(ad.cur, 'run:' + ad.cur, { result: R.results[ad.cur], disabled: R.results[ad.cur] !== undefined }) +
        `<div class="row">${R.results[ad.cur] === undefined ? `<button class="btn p" id="rok">Valider</button>` : `<button class="btn p" id="rnext">Question suivante</button>`}</div>`}
    </div>`;
    $('#rq').onclick = () => { S.run = null; history.back(); };
    const ok = $('#rok'); ok && (ok.onclick = async () => {
      const g = S.draft['run:' + ad.cur]; if (g === undefined || g === '') return toast('Réponds avant de valider.');
      ok.disabled = true; await revealAnswers([ad.cur], { [ad.cur]: g });
      const res = checkAnswer(S.exercises[ad.cur], g); R.results[ad.cur] = res; R.answers[ad.cur] = g;
      ad.hist.push({ id: ad.cur, ok: res, lv: ad.level }); ad.seen.push(ad.cur);
      ad.level = Math.max(1, Math.min(3, ad.level + (res ? 1 : -1)));
      render();
      if (ad.hist.length >= ad.n || !nextAdaptive()) await finishRun();
    });
    const nx = $('#rnext'); nx && (nx.onclick = () => { ad.cur = nextAdaptive(); if (!ad.cur) R.done = true; render(); });
    const en = $('#rend'); en && (en.onclick = () => { S.run = null; setView(t ? 'devoirs' : 'entrainement'); });
    return;
  }
  const ids = R.ids;
  const locked = R.done || (t && t.kind === 'eval' && prev);
  const showAns = R.done && (!t || t.kind !== 'eval' || t.showCorrection);
  const score = ids.filter(id => R.results[id]).length;
  main.innerHTML = `<div class="hd"><div><p class="mut sm">${esc(t ? KIND[t.kind] || '' : 'Entraînement libre')}${R.chId ? ' · ' + esc(chTitle(R.manualId, R.chId)) : ''}</p><h1>${esc(title)}</h1></div><div class="sp"></div><button class="btn" id="rq">Quitter</button></div>
  <div class="sheet margin" style="max-width:820px">
    ${t && t.due ? `<p class="sm mut">À rendre pour le ${esc(fmtDT(t.due))}</p>` : ''}
    ${t && t.kind === 'eval' && !R.done ? `<div class="note">Évaluation : une seule tentative. Vérifie tes réponses avant d'envoyer.</div>` : ''}
    ${R.done ? (t && t.kind === 'eval' && !t.showCorrection ? '<h2>Réponses envoyées</h2><p class="mut">Ton professeur partagera la correction plus tard.</p>' : `<h2>Score : ${score} / ${ids.length} (${pct(score, ids.length)} %)</h2>`) : ''}
    ${ids.map((id, i) => exHTML(id, 'run:' + id, { num: i + 1, result: R.done && (t?.kind !== 'eval' || t.showCorrection) ? R.results[id] : undefined, disabled: locked, showAnswer: showAns, check: R.instant && !R.done })).join('') || '<div class="empty">Aucun exercice dans cette série.</div>'}
    <div class="row" style="margin-top:16px">${!R.done && ids.length ? `<button class="btn p" id="rsend">${t ? 'Envoyer mes réponses' : 'Corriger'}</button>` : `<button class="btn p" id="rend">Terminer</button>`}</div>
  </div>`;
  $('#rq').onclick = () => { S.run = null; history.back(); };
  $$('[data-check]').forEach(b => b.onclick = async () => {
    const id = b.dataset.check; if (S.draft[b.dataset.key] === undefined || S.draft[b.dataset.key] === '') return toast('Réponds avant de vérifier.');
    await revealAnswers([id], { [id]: S.draft[b.dataset.key] });
    const ok = checkAnswer(S.exercises[id], S.draft[b.dataset.key]);
    const box = b.closest('.ex'); box.classList.toggle('ok', ok); box.classList.toggle('ko', !ok);
    let fb = box.querySelector('.fb.live'); if (!fb) { fb = document.createElement('div'); fb.className = 'fb live'; box.appendChild(fb); }
    fb.textContent = ok ? 'Juste !' : 'Pas encore : réessaie.';
  });
  const sd = $('#rsend'); sd && (sd.onclick = async () => {
    const empty = ids.filter(id => S.draft['run:' + id] === undefined || S.draft['run:' + id] === '').length;
    if (empty && !(await ask('Réponses manquantes', `${empty} question(s) sans réponse. Envoyer quand même ?`, 'Envoyer'))) return;
    sd.disabled = true;
    ids.forEach(id => { R.answers[id] = S.draft['run:' + id] ?? ''; });
    // évaluation sans correction visible : les réponses restent fermées, le professeur corrige
    R.pending = !!(t && t.kind === 'eval' && !t.showCorrection);
    if (!R.pending) { await revealAnswers(ids, R.answers); ids.forEach(id => { R.results[id] = checkAnswer(S.exercises[id], R.answers[id]); }); }
    await finishRun(); render();
  });
  const en = $('#rend'); en && (en.onclick = () => { S.run = null; setView(t ? 'devoirs' : 'entrainement'); });
});
async function finishRun() {
  const R = S.run; R.done = true;
  const ids = R.adaptive ? R.ad.hist.map(h => h.id) : R.ids;
  const items = ids.map(id => ({ id, ok: !!R.results[id] }));
  if (!R.pending) await savePractice(items);
  if (R.taskId) {
    const t = S.tasks[R.taskId] || {};
    const res = R.pending
      ? { score: null, max: items.length, at: now(), kind: t.kind || '', title: t.title || '', pending: true, items: Object.fromEntries(ids.map(id => [id, { a: String(R.answers[id] ?? '') }])) }
      : { score: items.filter(x => x.ok).length, max: items.length, at: now(), kind: t.kind || '', title: t.title || '', items: Object.fromEntries(ids.map(id => [id, { a: String(R.answers[id] ?? ''), ok: !!R.results[id] }])) };
    if (R.adaptive) res.levels = R.ad.hist.map(h => h.lv);
    const ok = await upsert('work/' + S.uid, { results: { [R.taskId]: res } }, !!S.work[S.uid]);
    if (ok) toast('Réponses envoyées à ton professeur');
  }
}

// ---------- Visibilité ----------
function visibleTasks() {
  const cids = new Set(me().classIds || []);
  return Object.entries(S.tasks).filter(([, t]) => cids.has(t.classId) && (!t.start || t.start <= now()) && !(t.only && t.only.length && !t.only.includes(S.uid))).map(([id, t]) => ({ id, ...t })).sort((a, b) => (a.due || 9e15) - (b.due || 9e15));
}
function hiddenForMe(r, rid) { return (me().classIds || []).some(c => ((S.classes[c] || {}).hiddenRes || []).includes(rid)); }
function visibleResources(cat) {
  const cids = new Set(me().classIds || []), acc = accessibleManuals();
  return Object.entries(S.resources).filter(([id, r]) => {
    if (r.hidden || hiddenForMe(r, id)) return false;
    if (cat && r.cat !== cat) return false;
    if ((r.classIds || []).some(c => cids.has(c))) return true;
    if (r.cat === 'corrige' && r.manualId && licAny(S.uid, r.manualId, 'prof')) return true;
    return !r.private && r.manualId && acc.has(r.manualId) && ['synthese', 'methodo', 'video', 'remediation'].includes(r.cat);
  }).map(([id, r]) => ({ id, ...r }));
}
function openResource(id) {
  const r = S.resources[id]; if (!r) return;
  const u = safeUrl(r.url), blob = r.assetId ? 'about:blank' : '';
  const ct = r.contentType || '';
  // les fichiers sont lus depuis la base (morceaux), puis affichés
  if (r.assetId && S.assets) setTimeout(async () => {
    try {
      const url = await S.assets.url(r.assetId), box = $('#ov .mb'); if (!box) return;
      box.querySelectorAll('[data-blob]').forEach(el => { if (el.tagName === 'A') el.href = url; else el.src = url; el.hidden = false; });
      const w = box.querySelector('.blob-wait'); if (w) w.hidden = true;
    } catch (e) { const w = $('#ov .blob-wait'); if (w) w.textContent = 'Fichier inaccessible : ' + (e.message || e.code); }
  }, 0);
  modal(r.title || CAT[r.cat], `<p class="row"><span class="pill">${esc(CAT[r.cat] || r.cat)}</span>${r.manualId ? `<span class="pill n">${esc((S.manuals[r.manualId] || {}).title || '')} · ${esc(chTitle(r.manualId, r.chId))}</span>` : ''}</p>
    ${r.text ? `<div class="sheet margin" style="box-shadow:none">${md(r.text)}</div>` : ''}
    ${blob ? `<p class="mut sm blob-wait">Chargement du fichier…</p>` + (ct.startsWith('image/') ? `<img data-blob hidden alt="${esc(r.title)}" style="max-width:100%;border-radius:10px">` : ct.startsWith('video/') ? `<video data-blob hidden controls style="width:100%;border-radius:10px"></video>` : `<p><a class="btn" data-blob hidden target="_blank" rel="noopener">Ouvrir le fichier</a></p>`) : ''}
    ${u ? `<p><a class="btn p" href="${esc(u)}" target="_blank" rel="noopener">Ouvrir ${r.cat === 'video' ? 'la vidéo' : 'le lien'}</a></p><p class="sm mut" style="overflow-wrap:anywhere">${esc(u)}</p>` : ''}`, { wide: true });
}
const resList = list => list.length ? `<div class="grid">${list.map(r => `<div class="card click" data-res="${esc(r.id)}"><span class="pill ${r.cat === 'video' ? 'r' : ''}">${esc(CAT[r.cat] || r.cat)}</span><h3 style="margin-top:8px">${esc(r.title)}</h3><p class="sm mut" style="margin:0">${r.manualId ? esc(chTitle(r.manualId, r.chId)) : ''}</p></div>`).join('')}</div>` : '<div class="empty">Rien pour le moment.</div>';
const bindRes = root => $$('[data-res]', root).forEach(c => c.onclick = () => openResource(c.dataset.res));

function coverHTML(id, m, locked) {
  return `<div class="cover" style="background-color:${esc(/^#[0-9a-f]{3,8}$/i.test(m.color || '') ? m.color : '#1f5fbf')}">${locked ? '<span class="lock">Verrouillé</span>' : ''}<span class="sm" style="opacity:.85">${esc(m.level || 'Mathématiques')}</span><b>${esc(m.title)}</b></div>`;
}
function openReader(mid, ci = 0, pi = 0) {
  const pr = S.priv.prefs || {};
  S.reader = { mid, ci, pi, zoom: pr.zoom || 1, paper: pr.paper || 'blanc', fs: pr.fs || 1, tool: 'none', color: '#d7263d', side: 'toc', answers: false };
  W(privPath('prefs'), { ...pr, last: { mid, ci, pi, at: now() } });
  setView('lecture');
}

// ============================================================
// Espace élève
// ============================================================
view('eleve:accueil', main => {
  const p = me(), w = myWork(), tasks = visibleTasks();
  const todo = tasks.filter(t => !(w.results || {})[t.id]);
  const late = todo.filter(t => t.due && t.due < now());
  const rewards = Object.values(w.rewards || {}).sort((a, b) => b.at - a.at);
  const msgs = studentMessages().slice(0, 4);
  const last = (S.priv.prefs || {}).last;
  main.innerHTML = `<div class="hd"><div><p class="hand" style="margin:0">Bonjour ${esc(p.first)} !</p><h1>Ton cahier du jour</h1></div></div>
  <div class="g2">
    <div class="sheet margin stack"><div class="row"><h2 style="margin:0">Devoirs à faire</h2><div class="sp"></div>${late.length ? `<span class="pill r">${late.length} en retard</span>` : ''}</div>
      ${todo.slice(0, 5).map(t => `<div class="row"><div class="sp"><b>${esc(t.title)}</b><div class="sm mut">${esc(KIND[t.kind] || '')} · ${t.due ? 'pour le ' + esc(fmtDT(t.due)) : 'sans échéance'}</div></div><button class="btn s p" data-go="${esc(t.id)}">Commencer</button></div>`).join('') || '<p class="mut">Rien à faire pour l\'instant.</p>'}
      <a href="#devoirs" class="btn s">Tous les devoirs</a></div>
    <div class="sheet stack"><h2>Reprendre la lecture</h2>
      ${last && S.manuals[last.mid] && accessibleManuals().has(last.mid) ? `<div class="card click" data-open="${esc(last.mid)}">${coverHTML(last.mid, S.manuals[last.mid])}<p class="sm mut" style="margin:8px 0 0">${esc(chTitle(last.mid, (S.manuals[last.mid].chapters[last.ci] || {}).id))}</p></div>` : '<p class="mut">Ouvre un manuel depuis ta bibliothèque.</p>'}
    </div>
    <div class="sheet stack"><h2>Mes classes</h2>
      <p>${(p.classIds || []).map(c => S.classes[c] ? `<span class="pill">${esc(S.classes[c].name)}</span> ` : '').join('') || '<span class="mut">Tu n\'as pas encore rejoint de classe.</span>'}</p>
      <div class="row"><button class="btn" id="h-join">Rejoindre une classe</button><button class="btn" id="h-act">Débloquer un manuel</button></div></div>
    <div class="sheet stack"><h2>Récompenses</h2>
      ${rewards.length ? `<p style="font-size:26px;margin:0" aria-label="${rewards.length} récompenses">${rewards.slice(0, 12).map(() => '<span class="star">★</span>').join('')}</p>${rewards.slice(0, 3).map(r => `<p class="sm" style="margin:0"><b>${esc(r.label)}</b> <span class="mut">· ${esc(nameOf(r.from))}, ${esc(fmtD(r.at))}</span></p>`).join('')}` : '<p class="mut">Tes professeurs peuvent t\'envoyer des étoiles pour t\'encourager.</p>'}</div>
    <div class="sheet stack"><h2>Derniers messages</h2>${msgs.map(m => `<div><b class="sm">${esc(nameOf(m.from))}</b> <span class="sm mut">${esc(fmtD(m.at))}</span><p style="margin:2px 0">${esc(m.text)}</p></div>`).join('') || '<p class="mut">Aucun message.</p>'}<a href="#messages" class="btn s">Tous les messages</a></div>
  </div>`;
  $$('[data-go]').forEach(b => b.onclick = () => launchTask(b.dataset.go));
  $$('[data-open]').forEach(b => b.onclick = () => openReader(last.mid, last.ci || 0, last.pi || 0));
  $('#h-join').onclick = () => promptBox('Rejoindre une classe', 'Code de classe', joinClass);
  $('#h-act').onclick = () => promptBox('Débloquer un manuel', "Code d'activation", activateCode);
});
async function launchTask(tid) {
  const t = S.tasks[tid]; if (!t) return;
  const prev = (myWork().results || {})[tid];
  if (prev && (t.kind !== 'eval' || t.showCorrection)) await ensureAnswers(Object.keys(prev.items || {}));
  if (t.kind === 'adaptatif' && prev) return modal(t.title, `<h2>Score : ${esc(prev.adjusted ?? prev.score ?? '…')} / ${esc(prev.max)}</h2><p class="mut">Parcours adaptatif terminé le ${esc(fmtDT(prev.at))}.</p>${Object.entries(prev.items || {}).map(([id, it], i) => (S.draft['rv:' + id] = it.a, exHTML)(id, 'rv:' + id, { num: i + 1, result: it.ok, disabled: true, showAnswer: true })).join('')}`, { wide: true });
  if (t.kind === 'adaptatif') return startRun({ taskId: tid, adaptive: true, manualId: t.manualId, chId: t.chId, n: t.n || 8, done: !!prev });
  const ids = taskExercises(t);
  startRun({ taskId: tid, ids, manualId: t.manualId, chId: t.chId, instant: t.kind !== 'eval' && t.instant });
  if (prev) { ids.forEach(id => { const it = (prev.items || {})[id]; if (it) { S.draft['run:' + id] = it.a; S.run.answers[id] = it.a; S.run.results[id] = it.ok !== undefined ? it.ok : (S.answers[id] ? checkAnswer(S.exercises[id], it.a) : undefined); } }); S.run.done = true; }
}
view('eleve:biblio', main => {
  const acc = accessibleManuals(), sch = curSchool();
  const all = Object.entries(S.manuals).filter(([id, m]) => acc.has(id) || !m.schoolId || m.schoolId === sch);
  const res = visibleResources().filter(r => r.cat !== 'video');
  main.innerHTML = `<div class="hd"><h1>Bibliothèque</h1><div class="sp"></div><button class="btn" id="b-act">Code d'activation</button></div>
  <h2>Mes manuels</h2>
  ${all.length ? `<div class="grid">${all.map(([id, m]) => `<div class="card ${acc.has(id) ? 'click' : ''}" data-m="${esc(id)}" data-ok="${acc.has(id) ? 1 : 0}">${coverHTML(id, m, !acc.has(id))}<p class="sm mut" style="margin:8px 0 0">${(m.chapters || []).length} chapitre(s)${acc.has(id) ? '' : ' · code d\'activation nécessaire'}${licAny(S.uid, id, 'prof') ? ' · <b>corrigés</b>' : ''}${(l => l && l.until ? " · licence jusqu'au " + esc(new Date(l.until).toLocaleDateString('fr-BE')) : '')(licOf(S.uid, id, 'eleve') || licOf(S.uid, id, 'prof'))}</p></div>`).join('')}</div>` : '<div class="empty">Aucun manuel. Ton professeur ou un code d\'activation t\'en donnera l\'accès.</div>'}
  <h2 style="margin-top:28px">Ressources de mes classes</h2>${resList(res)}`;
  $$('[data-m]').forEach(c => c.onclick = () => c.dataset.ok === '1' ? openReader(c.dataset.m) : promptBox('Débloquer « ' + S.manuals[c.dataset.m].title + ' »', "Code d'activation", activateCode));
  $('#b-act').onclick = () => promptBox('Débloquer un manuel', "Code d'activation", activateCode);
  bindRes(main);
});
view('eleve:devoirs', main => {
  const w = myWork(), tasks = visibleTasks();
  const row = t => { const r = (w.results || {})[t.id]; const late = !r && t.due && t.due < now();
    return `<tr><td><b>${esc(t.title)}</b><div class="sm mut">${esc((S.classes[t.classId] || {}).name || '')}</div></td><td>${esc(KIND[t.kind] || '')}</td><td>${esc(t.due ? fmtDT(t.due) : '—')}</td>
    <td>${r ? ((t.kind === 'eval' && !t.showCorrection) || (r.adjusted ?? r.score) === null ? '<span class="pill g">Envoyé</span>' : `<span class="pill g">${pct(r.adjusted ?? r.score, r.max)} %</span>`) : late ? '<span class="pill r">En retard</span>' : '<span class="pill w">À faire</span>'}</td>
    <td><button class="btn s ${r ? '' : 'p'}" data-go="${esc(t.id)}">${r ? 'Revoir' : 'Commencer'}</button></td></tr>`; };
  main.innerHTML = `<div class="hd"><h1>Devoirs</h1></div>
  ${tasks.length ? `<div class="sheet"><table class="stack"><thead><tr><th>Tâche</th><th>Type</th><th>Échéance</th><th>Statut</th><th></th></tr></thead><tbody>${tasks.map(row).join('')}</tbody></table></div>` : '<div class="empty">Aucun devoir pour le moment.</div>'}`;
  $$('[data-go]').forEach(b => b.onclick = () => launchTask(b.dataset.go));
});
function freeAllowed() { const c = me().classIds || []; return !c.length || c.some(id => (S.classes[id] || {}).free !== false); }
function chapterPicker(prefix, opts = {}) {
  const acc = accessibleManuals();
  const ms = Object.entries(S.manuals).filter(([id]) => acc.has(id));
  const sel = S.draft[prefix + 'm'] && acc.has(S.draft[prefix + 'm']) ? S.draft[prefix + 'm'] : (ms[0] || [])[0];
  const chs = sel ? (S.manuals[sel].chapters || []) : [];
  return { html: `<div class="g2"><div><label for="${prefix}m">Manuel</label><select id="${prefix}m" data-live="1">${ms.map(([id, m]) => `<option value="${esc(id)}" ${id === sel ? 'selected' : ''}>${esc(m.title)}</option>`).join('')}</select></div>
    <div><label for="${prefix}c">Chapitre</label><select id="${prefix}c" data-live="1">${chs.map(c => `<option value="${esc(c.id)}" ${c.id === S.draft[prefix + 'c'] ? 'selected' : ''}>${esc(c.title)}</option>`).join('')}</select></div></div>`,
    bind: () => { const m = $('#' + prefix + 'm'); m && (m.onchange = () => { S.draft[prefix + 'm'] = m.value; S.draft[prefix + 'c'] = ''; render(); }); const c = $('#' + prefix + 'c'); c && (c.onchange = () => { S.draft[prefix + 'c'] = c.value; opts.onChange && opts.onChange(); }); },
    get: () => ({ mid: ($('#' + prefix + 'm') || {}).value, cid: ($('#' + prefix + 'c') || {}).value }) };
}
view('eleve:entrainement', main => {
  if (!freeAllowed()) { main.innerHTML = `<div class="hd"><h1>S'entraîner</h1></div><div class="empty">Ton professeur a désactivé l'entraînement libre pour ta classe. Tu peux toujours faire tes devoirs et utiliser MemoryLab.</div>`; return; }
  const pk = chapterPicker('tr-'), w = myWork();
  const stats = Object.entries(w.practice || {}).map(([k, v]) => { const [mid, cid] = k.split('|'); return { mid, cid, ...v }; }).filter(s => S.manuals[s.mid]).sort((a, b) => b.at - a.at);
  main.innerHTML = `<div class="hd"><h1>S'entraîner</h1></div>
  <div class="g2"><div class="sheet margin stack"><h2>Nouvelle série</h2>${pk.html}
    <label for="tr-l">Niveau</label><select id="tr-l" data-live="1"><option value="0">Tous les niveaux</option>${[1, 2, 3].map(l => `<option value="${l}">${esc(LV[l])}</option>`).join('')}</select>
    <label for="tr-n">Nombre de questions</label><select id="tr-n" data-live="1">${[5, 10, 15].map(n => `<option>${n}</option>`).join('')}</select>
    <div class="row" style="margin-top:12px"><button class="btn p" id="tr-go">Lancer la série</button><button class="btn" id="tr-ad">Parcours adaptatif</button></div></div>
   <div class="sheet stack"><h2>Ma progression</h2>${stats.map(s => `<div><div class="row sm"><span>${esc(chTitle(s.mid, s.cid))}</span><div class="sp"></div><span class="mut">${s.ok}/${s.n}</span></div><div class="bar"><i style="width:${pct(s.ok, s.n)}%;background:${pct(s.ok, s.n) < 60 ? 'var(--red)' : 'var(--ok)'}"></i></div></div>`).join('') || '<p class="mut">Pas encore d\'exercices faits.</p>'}</div></div>`;
  pk.bind();
  $('#tr-go').onclick = () => {
    const { mid, cid } = pk.get(); if (!mid || !cid) return toast('Choisis un manuel et un chapitre.');
    const lv = +$('#tr-l').value, n = +$('#tr-n').value;
    const ids = exOf(mid, cid, lv || 0).sort(() => Math.random() - .5).slice(0, n);
    if (!ids.length) return toast("Pas d'exercice pour ce choix.", 'err');
    startRun({ ids, manualId: mid, chId: cid, instant: true, title: 'Entraînement libre' });
  };
  $('#tr-ad').onclick = () => { const { mid, cid } = pk.get(); if (!mid || !cid) return; if (!exOf(mid, cid).length) return toast("Pas d'exercice dans ce chapitre.", 'err'); startRun({ adaptive: true, manualId: mid, chId: cid, n: 8, title: 'Parcours adaptatif' }); };
});
// ---------- MemoryLab (répétition espacée, boîtes de Leitner) ----------
const BOX = [0, 1, 2, 4, 8, 16, 32];
function memCards() {
  const acc = accessibleManuals(), withQ = (S.priv.prefs || {}).memQ;
  return Object.entries(S.exercises).filter(([, e]) => acc.has(e.manualId) && (e.type === 'carte' || (withQ && e.type === 'court'))).map(([id, e]) => ({ id, front: e.type === 'carte' ? e.q : e.q, back: e.type === 'carte' ? e.answer : String(e.answer || '').split(/[;|]/)[0], mid: e.manualId, cid: e.chId }));
}
view('eleve:memorylab', main => {
  const cards = memCards(), mem = S.priv.memory || {};
  const filt = S.draft.memM || '';
  const pool = cards.filter(c => !filt || c.mid === filt);
  const due = pool.filter(c => !mem[c.id] || (mem[c.id].next || 0) <= now());
  const M = S.mem && S.mem.list ? S.mem : (S.mem = { list: [], i: 0, flip: false });
  const cur = M.list[M.i] && cards.find(c => c.id === M.list[M.i]);
  const boxes = [1, 2, 3, 4, 5, 6].map(b => pool.filter(c => (mem[c.id] || {}).b === b).length);
  main.innerHTML = `<div class="hd"><div><h1>MemoryLab</h1><p class="mut" style="margin:0">Des cartes à réviser au bon moment : une carte bien connue revient de plus en plus tard.</p></div></div>
  <div class="g2"><div class="sheet stack">
   ${cur ? `<div class="row"><span class="pill">Carte ${M.i + 1} / ${M.list.length}</span><span class="pill n">${esc(chTitle(cur.mid, cur.cid))}</span></div>
     <div class="flash" id="fl" tabindex="0" role="button" aria-label="Retourner la carte"><div>${M.flip ? `<div class="mut sm">Réponse</div><div>${esc(cur.back)}</div>` : `<div>${esc(cur.front)}</div><div class="mut sm" style="margin-top:12px">Touche pour voir la réponse</div>`}</div></div>
     ${M.flip ? `<div class="row"><button class="btn r" id="m-no">À revoir</button><div class="sp"></div><button class="btn p" id="m-ok">Je savais</button></div>` : ''}`
   : `<h2>${due.length} carte(s) à réviser aujourd'hui</h2>
     <label for="mm">Manuel</label><select id="mm" data-live="1"><option value="">Tous mes manuels</option>${[...accessibleManuals()].filter(id => S.manuals[id]).map(id => `<option value="${esc(id)}" ${id === filt ? 'selected' : ''}>${esc(S.manuals[id].title)}</option>`).join('')}</select>
     <label class="choice"><input type="checkbox" id="mq" ${(S.priv.prefs || {}).memQ ? 'checked' : ''}> Ajouter les questions courtes des exercices</label>
     <button class="btn p" id="m-go" ${due.length ? '' : 'disabled'}>Commencer la révision</button>
     ${!pool.length ? '<p class="mut sm">Aucune carte dans tes manuels pour l\'instant.</p>' : ''}`}
  </div>
  <div class="sheet stack"><h2>Mes boîtes</h2><p class="sm mut">Boîte 1 : chaque jour · boîte 6 : tous les mois.</p>
   ${boxes.map((n, i) => `<div><div class="row sm"><span>Boîte ${i + 1}</span><div class="sp"></div><span class="mut">${n}</span></div><div class="bar"><i style="width:${pct(n, pool.length || 1)}%"></i></div></div>`).join('')}
   <p class="sm mut">${pool.length - boxes.reduce((a, b) => a + b, 0)} carte(s) jamais révisée(s).</p></div></div>`;
  const fl = $('#fl'); fl && (fl.onclick = fl.onkeydown = async e => { if (e.type === 'keydown' && !['Enter', ' '].includes(e.key)) return; if (!M.flip && cur && !cur.back) await revealAnswers([cur.id]); M.flip = !M.flip; render(); });
  const go = $('#m-go'); go && (go.onclick = () => { S.mem = { list: due.sort(() => Math.random() - .5).slice(0, 20).map(c => c.id), i: 0, flip: false }; render(); });
  const mm = $('#mm'); mm && (mm.onchange = () => { S.draft.memM = mm.value; render(); });
  const mq = $('#mq'); mq && (mq.onchange = () => W(privPath('prefs'), { ...(S.priv.prefs || {}), memQ: mq.checked }));
  const grade = async ok => {
    const id = M.list[M.i], st = mem[id] || { b: 0 };
    const b = ok ? Math.min(6, (st.b || 0) + 1) : 1;
    const patch = { [id]: { b, next: now() + BOX[b] * DAY - 3600000, at: now() } };
    M.i++; M.flip = false; if (M.i >= M.list.length) { S.mem = null; toast('Révision terminée !'); }
    render(); await upsert(privPath('memory'), patch, S.privEx && S.privEx.memory);
  };
  const ok = $('#m-ok'); ok && (ok.onclick = () => grade(true));
  const no = $('#m-no'); no && (no.onclick = () => grade(false));
});
view('eleve:remediation', main => {
  const w = myWork(), weak = new Map();
  Object.entries(w.practice || {}).forEach(([k, v]) => { if (v.n >= 3 && v.ok / v.n < .6) weak.set(k, { why: `Entraînement : ${v.ok}/${v.n}` }); });
  Object.entries(w.results || {}).forEach(([tid, r]) => { const t = S.tasks[tid]; if (t && t.manualId && t.chId && r.max && (r.adjusted ?? r.score) !== null && (r.adjusted ?? r.score) / r.max < .6) weak.set(chapKey(t.manualId, t.chId), { why: `${t.title} : ${pct(r.adjusted ?? r.score, r.max)} %` }); });
  const rtasks = visibleTasks().filter(t => t.kind === 'remediation');
  const rres = visibleResources('remediation');
  main.innerHTML = `<div class="hd"><div><h1>Remédiation</h1><p class="mut" style="margin:0">Les notions à retravailler, d'après tes exercices et tes devoirs.</p></div></div>
  <div class="stack">${[...weak.entries()].filter(([k]) => S.manuals[k.split('|')[0]]).map(([k, v]) => { const [mid, cid] = k.split('|'); return `<div class="sheet margin row"><div class="sp"><h3 style="margin:0">${esc(chTitle(mid, cid))}</h3><p class="sm mut" style="margin:0">${esc(S.manuals[mid].title)} · ${esc(v.why)}</p></div>
    <button class="btn" data-l1="${esc(k)}">Exercices niveau 1</button><button class="btn p" data-ad="${esc(k)}">Parcours adaptatif</button></div>`; }).join('') || '<div class="empty">Rien à retravailler pour l\'instant. Continue comme ça !</div>'}
  ${rtasks.length ? `<h2>Remédiations données par tes professeurs</h2>${rtasks.map(t => `<div class="card row"><b class="sp">${esc(t.title)}</b><button class="btn s p" data-go="${esc(t.id)}">Ouvrir</button></div>`).join('')}` : ''}
  <h2>Fiches de remédiation</h2>${resList(rres)}</div>`;
  $$('[data-l1]').forEach(b => b.onclick = () => { const [mid, cid] = b.dataset.l1.split('|'); let ids = exOf(mid, cid, 1); if (!ids.length) ids = exOf(mid, cid); startRun({ ids, manualId: mid, chId: cid, instant: true, title: 'Remédiation' }); });
  $$('[data-ad]').forEach(b => b.onclick = () => { const [mid, cid] = b.dataset.ad.split('|'); startRun({ adaptive: true, manualId: mid, chId: cid, n: 8, title: 'Remédiation adaptative' }); });
  $$('[data-go]').forEach(b => b.onclick = () => launchTask(b.dataset.go));
  bindRes(main);
});
view('eleve:videos', main => { main.innerHTML = `<div class="hd"><h1>Vidéos pédagogiques</h1></div>${resList(visibleResources('video'))}`; bindRes(main); });
view('eleve:resultats', main => {
  const w = myWork(), rows = Object.entries(w.results || {}).filter(([tid]) => S.tasks[tid]).sort((a, b) => b[1].at - a[1].at);
  main.innerHTML = `<div class="hd"><h1>Mes résultats</h1></div>
  ${rows.length ? `<div class="sheet"><table class="stack"><thead><tr><th>Tâche</th><th>Type</th><th>Date</th><th class="n">Score</th><th></th></tr></thead><tbody>${rows.map(([tid, r]) => { const t = S.tasks[tid]; const hide = (t.kind === 'eval' && !t.showCorrection) || (r.adjusted ?? r.score) === null;
    return `<tr><td><b>${esc(t.title)}</b></td><td>${esc(KIND[t.kind] || '')}</td><td>${esc(fmtD(r.at))}</td><td class="n">${hide ? '<span class="mut">en attente</span>' : `${esc(r.adjusted ?? r.score)} / ${esc(r.max)}${r.adjusted !== undefined ? ' <span class="pill n">corrigé</span>' : ''}`}</td><td><button class="btn s" data-go="${esc(tid)}">Détail</button></td></tr>`; }).join('')}</tbody></table></div>` : '<div class="empty">Aucun résultat pour le moment.</div>'}`;
  $$('[data-go]').forEach(b => b.onclick = () => launchTask(b.dataset.go));
});
function studentMessages() {
  const cids = new Set(me().classIds || []), w = myWork();
  const cls = Object.entries(S.msgs).filter(([, m]) => cids.has(m.classId) && (!m.to || m.to === S.uid)).map(([id, m]) => ({ id, ...m }));
  const dm = Object.entries(w.dm || {}).map(([id, m]) => ({ id, ...m, direct: true }));
  return [...cls, ...dm].sort((a, b) => b.at - a.at);
}
function msgHTML(m) {
  return `<div class="card"><div class="row">${avatar(m.from)}<div class="sp"><b>${esc(nameOf(m.from))}</b> <span class="sm mut">${esc(fmtDT(m.at))} · ${m.direct ? 'message personnel' : esc((S.classes[m.classId] || {}).name || '')}</span></div>${m.kind && m.kind !== 'msg' ? `<span class="pill">${esc({ doc: 'Document', corrige: 'Corrigé', annot: 'Annotations', reward: 'Récompense' }[m.kind] || '')}</span>` : ''}</div>
    <p style="margin:8px 0 0;white-space:pre-wrap">${esc(m.text)}</p>${m.resId && S.resources[m.resId] ? `<button class="btn s" data-res="${esc(m.resId)}" style="margin-top:8px">Ouvrir « ${esc(S.resources[m.resId].title)} »</button>` : ''}${m.mid && S.manuals[m.mid] ? `<button class="btn s" data-openm="${esc(m.mid)}" style="margin-top:8px">Ouvrir le manuel</button>` : ''}</div>`;
}
view('eleve:messages', main => {
  const list = studentMessages();
  main.innerHTML = `<div class="hd"><h1>Messages</h1></div><div class="stack" style="max-width:820px">${list.map(msgHTML).join('') || '<div class="empty">Aucun message.</div>'}</div>`;
  bindRes(main); $$('[data-openm]').forEach(b => b.onclick = () => openReader(b.dataset.openm));
});

// ============================================================
// Espace parent : suivi des enfants liés
// ============================================================
view('eleve:enfants', main => {
  const kids = Object.keys((S.parts.profiles || {}).kids || {}).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  main.innerHTML = `<div class="hd"><div><h1>Mes enfants</h1><p class="mut" style="margin:0">Résultats, progression, récompenses et messages personnels des professeurs.</p></div><div class="sp"></div><button class="btn p" id="kid-code">Générer un code pour mon enfant</button></div>
  ${kids.length ? kids.map(u => { const w = S.work[u] || {};
    const res = Object.entries(w.results || {}).sort((a, b) => (b[1].at || 0) - (a[1].at || 0));
    const pr = Object.entries(w.practice || {}).filter(([k]) => S.manuals[k.split('|')[0]]);
    const dm = Object.values(w.dm || {}).sort((a, b) => b.at - a.at);
    return `<div class="sheet margin stack" style="margin-bottom:16px"><div class="row">${avatar(u)}<h2 class="sp" style="margin:0">${esc(nameOf(u))}</h2></div>
    <div class="g2"><div><h3>Devoirs et évaluations</h3>${res.map(([tid, r]) => { const t = S.tasks[tid] || {}, sc = r.adjusted ?? r.score, ev = (r.kind || t.kind) === 'eval';
      return `<div class="row sm"><span class="sp">${esc(t.title || r.title || 'Devoir')} <span class="mut">· ${esc(fmtD(r.at))}</span></span><b>${ev ? '<span class="pill n">évaluation rendue</span>' : sc === null || sc === undefined ? '<span class="pill n">en correction</span>' : esc(sc) + ' / ' + esc(r.max)}</b></div>`; }).join('') || '<p class="mut sm">Aucun devoir rendu.</p>'}
      <h3>Récompenses</h3><p>${Object.values(w.rewards || {}).map(r => `<span class="pill w">${esc(r.label)}</span> `).join('') || '<span class="mut sm">Aucune.</span>'}</p></div>
     <div><h3>Entraînement</h3>${pr.map(([k, v]) => { const [m, c] = k.split('|'); return `<div class="sm"><div class="row"><span class="sp">${esc(chTitle(m, c))}</span><span>${v.ok}/${v.n}</span></div><div class="bar"><i style="width:${pct(v.ok, v.n)}%"></i></div></div>`; }).join('') || '<p class="mut sm">Pas encore d\'entraînement.</p>'}
      <h3>Messages personnels des professeurs</h3>${dm.slice(0, 10).map(m => `<div class="sm"><b>${esc(nameOf(m.from))}</b> <span class="mut">${esc(fmtD(m.at))}</span><p style="margin:2px 0;white-space:pre-wrap">${esc(m.text)}</p></div>`).join('') || '<p class="mut sm">Aucun.</p>'}</div></div></div>`; }).join('')
  : `<div class="empty">Aucun enfant lié. Cliquez sur « Générer un code pour mon enfant », puis votre enfant le saisit dans son profil (rubrique « Mes parents »).</div>`}
  <p class="sm mut">Les notes des évaluations ne s'affichent pas ici : votre enfant les voit dans « Mes résultats » quand son professeur publie la correction.</p>`;
  $('#kid-code').onclick = parentCode;
});
// le parent génère un code ; l'enfant le saisit dans son profil
async function parentCode() {
  const code = mkCode(8);
  if (await W('parentcodes/' + await sha(code), { uid: S.uid, name: nameOf(S.uid), expires: now() + DAY })) modal('Code pour votre enfant', `<p>Votre enfant saisit ce code dans Abaque : <b>Profil</b> → <b>Mes parents</b> → <b>Saisir un code parent</b>. Il est valable 24 heures.</p><p class="code">${esc(code)}</p><button class="btn" id="pc-copy">Copier le code</button>`, { mount: b => { $('#pc-copy', b).onclick = () => copyText(code); } });
}

// ============================================================
// Manuel numérique interactif
// ============================================================
async function getChap(mid, cid) {
  const m = S.manuals[mid] || {}, k = mid + '.' + cid, v = m.updatedAt || 0;
  const c = S.chapCache[k]; if (c && c.v === v) return c.d;
  await ensureGrant(mid);
  try { const s = await S.db.doc('chap/' + k).get(); const d = s.exists ? s.data() : { pages: [] }; S.chapCache[k] = { v, d }; return d; }
  catch (e) { toast(errMsg(e), 'err'); return { pages: [] }; }
}
const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
const pdfDocs = {};
async function pdfLib() { await loadScript(PDFJS + 'pdf.min.js'); await loadScript(PDFJS + 'pdf.worker.min.js'); window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js'; return window.pdfjsLib; }
async function pdfPageCount(file) { const lib = await pdfLib(); const d = await lib.getDocument({ data: await file.arrayBuffer(), disableWorker: true, isEvalSupported: false }).promise; return d.numPages; }
async function loadPdf(assetId) {
  if (!pdfDocs[assetId]) pdfDocs[assetId] = (async () => {
    await loadScript(PDFJS + 'pdf.min.js');
    await loadScript(PDFJS + 'pdf.worker.min.js'); // exécution sans worker séparé (bac à sable)
    const lib = window.pdfjsLib; lib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js';
    if (!S.assets) throw new Error('Fichiers indisponibles');
    const data = await (await S.assets.blob(assetId)).arrayBuffer();
    return lib.getDocument({ data, disableWorker: true, isEvalSupported: false }).promise;
  })().catch(e => { delete pdfDocs[assetId]; throw e; });
  return pdfDocs[assetId];
}
function chapPages(mid, ci, chap) {
  const m = S.manuals[mid], ch = (m.chapters || [])[ci];
  if (!ch) return { n: 0, pdf: false };
  if (m.assetId && ch.pdf) return { n: ch.pdf[1] - ch.pdf[0] + 1, pdf: true, from: ch.pdf[0] };
  return { n: (chap && chap.pages || []).length || ch.nPages || 0, pdf: false };
}
// ordre et masquage des chapitres par classe (élève : classe qui utilise le manuel)
function chapterOrder(mid) {
  const m = S.manuals[mid]; let list = (m.chapters || []).map((c, i) => ({ ...c, i }));
  const cls = mode() === 'eleve' ? (me().classIds || []).map(id => S.classes[id]).find(c => c && (c.manualIds || []).includes(mid)) : null;
  if (cls) {
    const ord = (cls.chapterOrder || {})[mid]; const hid = cls.hiddenCh || [];
    if (ord) list.sort((a, b) => { const x = ord.indexOf(a.id), y = ord.indexOf(b.id); return (x < 0 ? 999 : x) - (y < 0 ? 999 : y); });
    list = list.filter(c => !hid.includes(mid + '|' + c.id));
  }
  return list;
}
// partage des réponses d'un chapitre avec une classe : réponses des exercices + PDF corrigé
async function shareChapterAnswers(cid, mid, chId, on) {
  const ids = Object.entries(S.exbase).filter(([, e]) => e.manualId === mid && e.chId === chId && e.type !== 'carte').map(([id]) => id);
  for (const id of ids) await W('answers/' + id, { shared: on ? S.db.arrayUnion(cid) : S.db.arrayRemove(cid) }, 'update');
  const m = S.manuals[mid] || {};
  if (m.answerAssetId && S.assets) {
    const c = S.classes[cid] || {}, sa = { ...(c.showAnswers || {}), [chapKey(mid, chId)]: on };
    const any = Object.entries(sa).some(([k, v]) => v && k.startsWith(mid + '|'));
    await S.assets.setShared(m.answerAssetId, cid, any);
  }
}
function answersShared(mid, cid) { return (me().classIds || []).some(c => ((S.classes[c] || {}).showAnswers || {})[chapKey(mid, cid)]); }
const annKey = mid => 'ann.' + mid;
function myAnn(mid) { return (S.priv[annKey(mid)] || {}).pages || {}; }
function sharedAnn(mid) {
  if (mode() !== 'eleve') return [];
  return (me().classIds || []).map(c => S.shared[mid + '.' + c]).filter(Boolean).map(a => a.pages || {});
}

view('lecture', main => {
  const R = S.reader;
  if (!R || !S.manuals[R.mid]) { main.innerHTML = '<div class="empty">Manuel introuvable. <a href="#biblio">Retour à la bibliothèque</a></div>'; return; }
  if (!accessibleManuals().has(R.mid)) { main.innerHTML = '<div class="empty">Ce manuel est verrouillé. Utilise un code d\'activation.</div>'; return; }
  subPriv(annKey(R.mid));
  const m = S.manuals[R.mid], staff = isStaff(), ttsOk = !!S.tts, canAns = ansAccess(R.mid);
  main.innerHTML = `<div id="reader" class="stack">
   <div class="tb" role="toolbar" aria-label="Outils du manuel">
     <a class="btn" href="#biblio" title="Retour">← Bibliothèque</a>
     <button class="btn ${R.side === 'toc' ? 'on' : ''}" data-side="toc">Sommaire</button>
     <span class="sep"></span>
     <button class="btn" data-nav="-1" aria-label="Page précédente">◀</button><span class="sm" id="pgnum" style="min-width:86px;text-align:center"></span><button class="btn" data-nav="1" aria-label="Page suivante">▶</button>
     <span class="sep"></span>
     <button class="btn" data-z="-1" aria-label="Réduire">−</button><button class="btn" data-z="1" aria-label="Agrandir">+</button>
     <button class="btn" data-fs="-1" aria-label="Texte plus petit">A−</button><button class="btn" data-fs="1" aria-label="Texte plus grand">A+</button>
     <select id="paper" aria-label="Fond de page" style="width:auto;min-height:38px;padding:2px 8px;font-size:14px">${['blanc', 'sepia', 'nuit'].map(p => `<option value="${p}" ${R.paper === p ? 'selected' : ''}>${{ blanc: 'Papier blanc', sepia: 'Papier crème', nuit: 'Mode nuit' }[p]}</option>`).join('')}</select>
     <span class="sep"></span>
     ${[['pen', 'Stylo'], ['hl', 'Surligneur'], ['erase', 'Gomme'], ['note', 'Note'], ...(canAns ? [['frame', 'Cadre réponse']] : [])].map(([t, l]) => `<button class="btn ${R.tool === t ? 'on' : ''}" data-tool="${t}">${l}</button>`).join('')}
     <input type="color" id="inkc" value="${esc(R.color)}" aria-label="Couleur" style="min-height:38px;width:44px">
     <button class="btn ${R.proto ? 'on' : ''}" id="t-proto">Rapporteur</button>
     <button class="btn" id="t-imm">Lecteur immersif</button>
     <span class="sep"></span>
     <button class="btn ${R.side === 'notes' ? 'on' : ''}" data-side="notes">Mes notes</button>
     <button class="btn ${R.side === 'pj' ? 'on' : ''}" data-side="pj">Pièces jointes</button>
     <button class="btn ${R.mid2 ? 'on' : ''}" id="t-two">Double affichage</button>
     ${canAns ? `<span class="sep"></span><button class="btn ${R.answers ? 'on' : ''}" id="t-ans">Réponses</button>` : ''}${staff ? `<button class="btn" id="t-shans">Partager les réponses</button><button class="btn" id="t-shann">Partager mes annotations</button>` : ''}
     <button class="btn" id="t-exp">Exporter les annotations</button><button class="btn" id="t-imp">Importer</button>
   </div>
   <div class="rd ${R.mid2 ? 'two' : ''}">
     <div class="pane ${R.side && !R.mid2 ? 'side' : ''}"><div id="pane1"></div>${R.side && !R.mid2 ? '<aside class="side-panel" id="sp"></aside>' : ''}</div>
     ${R.mid2 ? '<div class="pane"><div id="pane2"></div></div>' : ''}
   </div>
   ${R.side && R.mid2 ? '<aside class="side-panel" id="sp" style="position:static"></aside>' : ''}
  </div>`;
  drawPane($('#pane1'), R.mid, R.ci, R.pi, true);
  if (R.mid2 && S.manuals[R.mid2]) drawPane($('#pane2'), R.mid2, R.ci2 || 0, R.pi2 || 0, false);
  sidePanel();
  // barre d'outils
  $$('[data-side]').forEach(b => b.onclick = () => { R.side = R.side === b.dataset.side ? null : b.dataset.side; render(); });
  $$('[data-nav]').forEach(b => b.onclick = () => turn(+b.dataset.nav));
  $$('[data-z]').forEach(b => b.onclick = () => { R.zoom = Math.max(.6, Math.min(2.4, +(R.zoom + .2 * b.dataset.z).toFixed(1))); savePrefs(); render(); });
  $$('[data-fs]').forEach(b => b.onclick = () => { R.fs = Math.max(.8, Math.min(2, +(R.fs + .1 * b.dataset.fs).toFixed(1))); savePrefs(); render(); });
  $('#paper').onchange = e => { R.paper = e.target.value; savePrefs(); render(); };
  $$('[data-tool]').forEach(b => b.onclick = () => { R.tool = R.tool === b.dataset.tool ? 'none' : b.dataset.tool; $$('[data-tool]').forEach(x => x.classList.toggle('on', x.dataset.tool === R.tool)); $$('#pane1 .pg').forEach(p => { p.classList.toggle('tool-none', R.tool === 'none'); }); });
  $('#inkc').oninput = e => { R.color = e.target.value; };
  $('#t-proto').onclick = () => { R.proto = !R.proto; $('#t-proto').classList.toggle('on', R.proto); protractor(); };
  $('#t-imm').onclick = () => immersive();
  $('#t-two').onclick = () => {
    if (R.mid2) { R.mid2 = null; return render(); }
    const acc = accessibleManuals();
    const b = modal('Double affichage', `<p class="sm mut">Ouvrez un deuxième livre à côté (par exemple le référentiel à côté du cahier d'exercices).</p><div class="grid">${[...acc].filter(id => S.manuals[id]).map(id => `<div class="card click" data-m2="${esc(id)}">${coverHTML(id, S.manuals[id])}</div>`).join('')}</div>`, { wide: true });
    $$('[data-m2]', b).forEach(c => c.onclick = () => { R.mid2 = c.dataset.m2; R.ci2 = 0; R.pi2 = 0; closeModal(); render(); });
  };
  const ta = $('#t-ans'); ta && (ta.onclick = () => { R.answers = !R.answers; render(); });
  const sa = $('#t-shans'); sa && (sa.onclick = () => pickClass('Partager les réponses du chapitre', async cid => {
    const ch = (m.chapters || [])[R.ci]; const k = chapKey(R.mid, ch.id);
    const cur = (S.classes[cid].showAnswers || {})[k];
    if (await W('classes/' + cid, { showAnswers: { [k]: !cur } }, 'update')) {
      await shareChapterAnswers(cid, R.mid, ch.id, !cur);
      toast(cur ? 'Réponses masquées pour la classe' : 'Réponses visibles pour la classe');
      if (!cur) W('msgs/' + nid(), { classId: cid, from: S.uid, at: now(), kind: 'corrige', text: `Les réponses du chapitre « ${ch.title} » (${m.title}) sont maintenant visibles dans le manuel.`, mid: R.mid });
    }
  }, cid => ((S.classes[cid].showAnswers || {})[chapKey(R.mid, ((m.chapters || [])[R.ci] || {}).id)] ? ' (déjà partagées : cliquer pour masquer)' : '')));
  const sn = $('#t-shann'); sn && (sn.onclick = () => pickClass('Partager mes annotations', async cid => {
    if (await W('ann/' + R.mid + '.' + cid, { pages: myAnn(R.mid), by: S.uid, at: now(), mid: R.mid, classId: cid })) {
      W('msgs/' + nid(), { classId: cid, from: S.uid, at: now(), kind: 'annot', text: `J'ai partagé mes annotations dans « ${m.title} ». Elles apparaissent en bleu dans le manuel.`, mid: R.mid });
      toast('Annotations partagées avec la classe');
    }
  }));
  $('#t-exp').onclick = () => download(`annotations-${(m.title || 'manuel').replace(/[^\w-]+/g, '_')}.json`, JSON.stringify({ format: 'abaque-annotations', version: 1, manual: m.title, manualId: R.mid, exportedAt: new Date().toISOString(), pages: myAnn(R.mid), notes: Object.fromEntries(Object.entries(S.priv.notes || {}).filter(([k]) => k.startsWith(R.mid + ':'))) }, null, 1));
  $('#t-imp').onclick = () => {
    const b = modal('Importer des annotations', `<p class="sm mut">Choisissez un fichier exporté depuis Abaque (format compatible, version 1). Les annotations seront ajoutées à celles de ce manuel.</p><input type="file" id="impf" accept=".json,application/json">`);
    $('#impf', b).onchange = async e => {
      try {
        const j = JSON.parse(await e.target.files[0].text());
        if (j.format !== 'abaque-annotations' || !j.pages) throw new Error('format');
        const cur = myAnn(R.mid), pages = { ...cur };
        for (const [pk, v] of Object.entries(j.pages)) pages[pk] = { s: [...((cur[pk] || {}).s || []), ...(v.s || [])], n: [...((cur[pk] || {}).n || []), ...(v.n || [])] };
        await W(privPath(annKey(R.mid)), { pages }); closeModal(); toast('Annotations importées'); lastSig = ''; render();
      } catch { toast("Ce fichier n'est pas un export d'annotations Abaque.", 'err'); }
    };
  };
  if (R.proto) protractor();
});
function savePrefs() { const R = S.reader; W(privPath('prefs'), { ...(S.priv.prefs || {}), zoom: R.zoom, paper: R.paper, fs: R.fs, last: { mid: R.mid, ci: R.ci, pi: R.pi, at: now() } }); }
function pickClass(title, fn, extra = () => '') {
  const cl = myClasses(); if (!cl.length) return toast("Vous n'avez pas encore de classe.", 'err');
  const b = modal(title, `<div class="stack">${cl.map(c => `<button class="btn" style="justify-content:flex-start;width:100%" data-pc="${esc(c.id)}">${esc(c.name)}<span class="mut sm">${esc(extra(c.id))}</span></button>`).join('')}</div>`);
  $$('[data-pc]', b).forEach(x => x.onclick = () => { closeModal(); fn(x.dataset.pc); });
}
async function turn(d, second) {
  const R = S.reader, mid = second ? R.mid2 : R.mid; const ck = second ? 'ci2' : 'ci', pk = second ? 'pi2' : 'pi';
  const order = chapterOrder(mid); let oi = order.findIndex(c => c.i === (R[ck] || 0)); if (oi < 0) oi = 0;
  const chap = await getChap(mid, (order[oi] || {}).id);
  const n = chapPages(mid, order[oi] ? order[oi].i : 0, chap).n;
  let p = (R[pk] || 0) + d;
  if (p < 0) { if (oi > 0) { const prev = order[oi - 1]; const pc = await getChap(mid, prev.id); R[ck] = prev.i; R[pk] = Math.max(0, chapPages(mid, prev.i, pc).n - 1); } }
  else if (p >= n) { if (oi < order.length - 1) { R[ck] = order[oi + 1].i; R[pk] = 0; } }
  else R[pk] = p;
  if (!second) savePrefs();
  window.scrollTo({ top: 0 }); render();
}
async function drawPane(el, mid, ci, pi, primary) {
  const R = S.reader, m = S.manuals[mid], order = chapterOrder(mid);
  if (!order.length) { el.innerHTML = '<div class="empty">Ce manuel ne contient aucun chapitre visible.</div>'; return; }
  if (!order.some(c => c.i === ci)) { ci = order[0].i; if (primary) R.ci = ci; else R.ci2 = ci; pi = 0; }
  const ch = m.chapters[ci], chap = await getChap(mid, ch.id), info = chapPages(mid, ci, chap);
  if (pi >= info.n) pi = Math.max(0, info.n - 1);
  const pk = ch.id + ':' + pi;
  el.innerHTML = `${!primary ? `<div class="row" style="margin-bottom:8px"><b class="sp">${esc(m.title)}</b><select id="c2" style="width:auto;min-height:38px">${order.map(c => `<option value="${c.i}" ${c.i === ci ? 'selected' : ''}>${esc(c.title)}</option>`).join('')}</select><button class="btn s" data-n2="-1">◀</button><span class="sm">${pi + 1}/${info.n || 1}</span><button class="btn s" data-n2="1">▶</button></div>` : `<p class="sm mut" style="margin:0 0 6px">${esc(m.title)} · ${esc(ch.title)}</p>`}
    <div class="pgwrap"><div class="pg ${info.pdf ? '' : 'txt ' + (R.paper === 'blanc' ? '' : R.paper)} ${primary && R.tool !== 'none' ? '' : 'tool-none'}" data-pk="${esc(pk)}" data-mid="${esc(mid)}" style="${info.pdf ? '' : `font-size:${16 * R.fs * Math.max(1, R.zoom)}px;${R.zoom > 1 ? `min-width:${Math.round(820 * R.zoom)}px` : ''}`}"></div></div>`;
  if (primary) { const pn = $('#pgnum'); pn && (pn.textContent = `p. ${info.pdf ? info.from + pi : pi + 1} · ${pi + 1}/${info.n || 1}`); }
  else { $('#c2', el).onchange = e => { R.ci2 = +e.target.value; R.pi2 = 0; render(); }; $$('[data-n2]', el).forEach(b => b.onclick = () => turn(+b.dataset.n2, true)); }
  const pg = $('.pg', el);
  panX($('.pgwrap', el));
  if (!info.n) { pg.innerHTML = '<p style="padding:30px">Page vide.</p>'; return; }
  if (info.pdf) {
    pg.innerHTML = '<p style="padding:30px" class="mut">Chargement de la page…</p>';
    try {
      // corrigé : mêmes pages, tirées du PDF corrigé (prof : bouton Réponses ; élève : réponses partagées avec sa classe)
      const wantAns = !!m.answerAssetId && ((primary && R.answers) || (mode() === 'eleve' && answersShared(mid, ch.id)));
      let doc = await loadPdf(m.assetId), pno = info.from + pi, isAns = false;
      if (wantAns) { try { const d2 = await loadPdf(m.answerAssetId); if (pno <= d2.numPages) { doc = d2; isAns = true; } } catch (er) { console.warn(er); } }
      const page = await doc.getPage(pno);
      const base = page.getViewport({ scale: 1 }); const avail = Math.min(el.clientWidth || 800, 1100);
      const scale = avail / base.width * (R.zoom || 1), vp = page.getViewport({ scale }), dpr = window.devicePixelRatio || 1;
      const cv = document.createElement('canvas'); cv.className = 'pdf'; cv.width = vp.width * dpr; cv.height = vp.height * dpr; cv.style.width = vp.width + 'px'; cv.style.height = vp.height + 'px';
      pg.innerHTML = ''; pg.style.width = vp.width + 'px'; pg.appendChild(cv); pg._pdf = { mid, pno, scale, isAns };
      await page.render({ canvasContext: cv.getContext('2d'), viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null }).promise;
      if (isAns) { const tag = document.createElement('span'); tag.className = 'pill r'; tag.textContent = 'Corrigé'; tag.style.cssText = 'position:absolute;top:10px;right:10px;z-index:4'; pg.appendChild(tag); }
      R['txt:' + pk] = (await page.getTextContent()).items.map(i => i.str + (i.hasEOL ? '\n' : ' ')).join('');
    } catch (e) { console.warn(e); pg.innerHTML = `<p style="padding:30px">Impossible d'afficher le PDF : ${esc(e.message || e)}</p>`; return; }
  } else {
    const P = chap.pages[pi]; const showA = (primary && R.answers) || (mode() === 'eleve' && answersShared(mid, ch.id));
    pg.innerHTML = `<h2 class="pt">${esc(P.title)}</h2>` + (P.blocks || []).map(b => b.t === 'p' ? md(b.s) : exHTML(mid + '-' + ch.id + '-' + b.n, 'rd:' + mid + '-' + ch.id + '-' + b.n, { check: true, showAnswer: showA })).join('');
    R['txt:' + pk] = [P.title, ...(P.blocks || []).map(b => b.t === 'p' ? b.s.replace(/[*#!_]/g, '') : ((S.exercises[mid + '-' + ch.id + '-' + b.n] || {}).q || ''))].join('\n');
    $$('[data-check]', pg).forEach(b => b.onclick = async () => {
      const id = b.dataset.check; if (S.draft[b.dataset.key] === undefined || S.draft[b.dataset.key] === '') return toast('Réponds avant de vérifier.');
      await revealAnswers([id], { [id]: S.draft[b.dataset.key] });
      const ok = checkAnswer(S.exercises[id], S.draft[b.dataset.key]);
      const box = b.closest('.ex'); box.classList.toggle('ok', ok); box.classList.toggle('ko', !ok);
      let fb = box.querySelector('.fb.live'); if (!fb) { fb = document.createElement('div'); fb.className = 'fb live'; box.appendChild(fb); }
      fb.textContent = ok ? 'Juste !' : 'Pas encore : réessaie.';
      if (mode() === 'eleve') savePractice([{ id, ok }]);
    });
    await typeset(pg);
  }
  // calque d'annotations
  const ink = document.createElement('canvas'); ink.className = 'ink'; pg.appendChild(ink);
  if (primary) bindInk(pg, ink, mid, pk);
  drawInk(pg);
}
// déplacement horizontal : glisser la page (souris), barre de défilement, molette avec Maj, flèches ← → avec Maj
function panX(wrap) {
  if (!wrap) return; let d = null;
  wrap.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch' || e.button !== 0 || S.reader.tool !== 'none' && wrap.closest('#pane1')) return;
    if (e.target.closest('input,button,select,textarea,label,a,.choice,.sticky,.proto')) return;
    if (wrap.scrollWidth <= wrap.clientWidth) return;
    d = { x: e.clientX, l: wrap.scrollLeft, moved: false }; wrap.setPointerCapture(e.pointerId);
  });
  wrap.addEventListener('pointermove', e => { if (!d) return; const dx = e.clientX - d.x; if (Math.abs(dx) > 3) { d.moved = true; wrap.classList.add('drag'); } wrap.scrollLeft = d.l - dx; });
  const end = () => { d = null; wrap.classList.remove('drag'); };
  wrap.addEventListener('pointerup', end); wrap.addEventListener('pointercancel', end);
}
document.addEventListener('keydown', e => {
  if (S.view !== 'lecture' || !e.shiftKey || !['ArrowLeft', 'ArrowRight'].includes(e.key) || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName)) return;
  const w = $('#pane1 .pgwrap'); if (w) { e.preventDefault(); w.scrollBy({ left: e.key === 'ArrowLeft' ? -120 : 120, behavior: 'smooth' }); }
});
function drawInk(pg) {
  const ink = $('canvas.ink', pg); if (!ink) return;
  const mid = pg.dataset.mid, pk = pg.dataset.pk, dpr = window.devicePixelRatio || 1;
  const W2 = pg.clientWidth, H2 = pg.clientHeight; ink.width = W2 * dpr; ink.height = H2 * dpr;
  const g = ink.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W2, H2); g.lineCap = g.lineJoin = 'round';
  const layer = (d, forced) => (((d || {}).s) || []).forEach(s => {
    g.globalAlpha = s.t === 'hl' ? .32 : 1; g.strokeStyle = forced || s.c; g.lineWidth = (s.t === 'hl' ? 16 : 2.6) * (W2 / 800);
    g.beginPath(); (s.p || []).forEach(([x, y], i) => i ? g.lineTo(x * W2, y * H2) : g.moveTo(x * W2, y * H2)); g.stroke();
  });
  sharedAnn(mid).forEach(p => layer(p[pk], '#1f5fbf'));
  layer(myAnn(mid)[pk]); g.globalAlpha = 1;
  $$('.sticky', pg).forEach(x => x.remove());
  const stick = (n, i, t) => { const d = document.createElement('div'); d.className = 'sticky' + (t ? ' t' : ''); d.style.left = (n.x * 100) + '%'; d.style.top = (n.y * 100) + '%'; d.textContent = n.text; if (!t) d.dataset.ni = i; pg.appendChild(d); };
  sharedAnn(mid).forEach(p => (((p[pk] || {}).n) || []).forEach(n => stick(n, 0, true)));
  ((myAnn(mid)[pk] || {}).n || []).forEach((n, i) => stick(n, i));
  $$('.sticky[data-ni]', pg).forEach(d => d.onclick = () => editSticky(mid, pk, +d.dataset.ni));
}
function refreshReaderLayers() { $$('#reader .pg').forEach(drawInk); }
let inkSave = 0;
function saveAnn(mid, pk, data) {
  const all = { ...myAnn(mid), [pk]: data };
  S.priv[annKey(mid)] = { pages: all };
  clearTimeout(inkSave);
  inkSave = setTimeout(() => {
    const size = JSON.stringify(all).length; if (size > 230000) toast('Beaucoup d\'annotations sur ce manuel : effacez-en quelques-unes pour pouvoir continuer à enregistrer.', 'err');
    W(privPath(annKey(mid)), { pages: all });
  }, 700);
}
function bindInk(pg, ink, mid, pk) {
  let cur = null;
  const pos = e => { const r = pg.getBoundingClientRect(); return [+((e.clientX - r.left) / r.width).toFixed(4), +((e.clientY - r.top) / r.height).toFixed(4)]; };
  ink.addEventListener('pointerdown', e => {
    const R = S.reader, t = R.tool; if (t === 'none') return;
    e.preventDefault(); const p = pos(e), d = { s: [...((myAnn(mid)[pk] || {}).s || [])], n: [...((myAnn(mid)[pk] || {}).n || [])] };
    if (t === 'frame') { startFrame(e, pg, ink); return; }
    if (t === 'note') { const text = ''; d.n.push({ x: p[0], y: p[1], text }); saveAnn(mid, pk, d); drawInk(pg); editSticky(mid, pk, d.n.length - 1, true); return; }
    if (t === 'erase') {
      const W2 = pg.clientWidth, H2 = pg.clientHeight;
      const k = d.s.findIndex(s => (s.p || []).some(([x, y]) => Math.hypot((x - p[0]) * W2, (y - p[1]) * H2) < 14));
      if (k >= 0) { d.s.splice(k, 1); saveAnn(mid, pk, d); drawInk(pg); } return;
    }
    ink.setPointerCapture(e.pointerId);
    cur = { t, c: R.color, p: [p] };
  });
  ink.addEventListener('pointermove', e => {
    if (!cur) return; const p = pos(e), l = cur.p[cur.p.length - 1];
    if (Math.hypot(p[0] - l[0], p[1] - l[1]) < .003) return; cur.p.push(p);
    const g = ink.getContext('2d'), W2 = pg.clientWidth, H2 = pg.clientHeight;
    g.globalAlpha = cur.t === 'hl' ? .32 : 1; g.strokeStyle = cur.c; g.lineWidth = (cur.t === 'hl' ? 16 : 2.6) * (W2 / 800); g.lineCap = 'round';
    g.beginPath(); g.moveTo(l[0] * W2, l[1] * H2); g.lineTo(p[0] * W2, p[1] * H2); g.stroke(); g.globalAlpha = 1;
  });
  const end = () => { if (!cur) return; const old = myAnn(mid)[pk] || {}; if (cur.p.length > 1) saveAnn(mid, pk, { s: [...(old.s || []), cur], n: old.n || [] }); cur = null; drawInk(pg); };
  ink.addEventListener('pointerup', end); ink.addEventListener('pointercancel', end);
}
// ---------- Cadre réponse : on trace un cadre, on lâche, le corrigé apparaît dans la zone ----------
function startFrame(e, pg, ink) {
  const r0 = pg.getBoundingClientRect(), x0 = e.clientX - r0.left, y0 = e.clientY - r0.top;
  const box = document.createElement('div'); box.style.cssText = `position:absolute;left:${x0}px;top:${y0}px;width:0;height:0;border:2px dashed #d7263d;background:#d7263d14;z-index:6;pointer-events:none`;
  pg.appendChild(box); ink.setPointerCapture(e.pointerId);
  const move = ev => { const x = ev.clientX - r0.left, y = ev.clientY - r0.top; box.style.left = Math.min(x, x0) + 'px'; box.style.top = Math.min(y, y0) + 'px'; box.style.width = Math.abs(x - x0) + 'px'; box.style.height = Math.abs(y - y0) + 'px'; };
  const up = ev => {
    ink.removeEventListener('pointermove', move); ink.removeEventListener('pointerup', up); ink.removeEventListener('pointercancel', up);
    const rect = { x: box.offsetLeft, y: box.offsetTop, w: box.offsetWidth, h: box.offsetHeight }; box.remove();
    if (ev.type === 'pointercancel' || rect.w < 8 || rect.h < 8) return;
    revealAnswer(pg, rect);
  };
  ink.addEventListener('pointermove', move); ink.addEventListener('pointerup', up); ink.addEventListener('pointercancel', up);
}
async function revealAnswer(pg, rect) {
  const mid = pg.dataset.mid, m = S.manuals[mid];
  if (pg._pdf) {
    if (!m.answerAssetId) return toast("Ce manuel n'a pas de PDF corrigé.", 'err');
    try {
      const { pno, scale } = pg._pdf, d2 = await loadPdf(m.answerAssetId);
      if (pno > d2.numPages) return toast("Le corrigé n'a pas cette page.", 'err');
      if (!pg._ans || pg._ans.pno !== pno || pg._ans.scale !== scale) {
        const page = await d2.getPage(pno), vp = page.getViewport({ scale }), dpr = window.devicePixelRatio || 1, cv = document.createElement('canvas');
        cv.width = vp.width * dpr; cv.height = vp.height * dpr;
        await page.render({ canvasContext: cv.getContext('2d'), viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null }).promise;
        pg._ans = { pno, scale, cv, dpr };
      }
      const { cv, dpr } = pg._ans, out = document.createElement('canvas');
      out.width = rect.w * dpr; out.height = rect.h * dpr; out.style.cssText = 'width:100%;height:100%;display:block';
      out.getContext('2d').drawImage(cv, rect.x * dpr, rect.y * dpr, rect.w * dpr, rect.h * dpr, 0, 0, rect.w * dpr, rect.h * dpr);
      const zone = document.createElement('div'); zone.className = 'reveal'; zone.title = 'Cliquer pour masquer';
      zone.style.cssText = `position:absolute;left:${rect.x}px;top:${rect.y}px;width:${rect.w}px;height:${rect.h}px;z-index:4;cursor:pointer;box-shadow:0 0 0 1px #d7263d55`;
      zone.appendChild(out); zone.onclick = () => zone.remove(); pg.appendChild(zone);
    } catch (er) { toast('Corrigé illisible : ' + (er.message || er), 'err'); }
    return;
  }
  // page en texte : réponses des exercices qui touchent le cadre
  const pr = pg.getBoundingClientRect(); let n = 0;
  $$('.ex', pg).forEach(ex => {
    const r = ex.getBoundingClientRect(), x = r.left - pr.left, y = r.top - pr.top;
    if (x > rect.x + rect.w || x + r.width < rect.x || y > rect.y + rect.h || y + r.height < rect.y) return;
    const e = S.exercises[ex.dataset.ex]; if (!e) return; n++;
    let fb = ex.querySelector('.fb.rev'); if (fb) return;
    fb = document.createElement('div'); fb.className = 'fb rev'; fb.style.cssText = 'color:#d7263d;font-weight:500;cursor:pointer'; fb.title = 'Cliquer pour masquer';
    fb.textContent = 'Réponse : ' + (e.type === 'qcm' ? (e.choices || [])[e.correct] : String(e.answer || '').split(/[;|]/).map(a => a.trim()).filter(Boolean).slice(0, 5).join('  ou  ')) + (e.expl ? ' — ' + e.expl : '');
    fb.onclick = () => fb.remove(); ex.appendChild(fb); typeset(fb);
  });
  if (!n) toast('Aucun exercice dans ce cadre.');
}
function editSticky(mid, pk, i, fresh) {
  const d = myAnn(mid)[pk] || { s: [], n: [] }, n = (d.n || [])[i]; if (!n) return;
  const b = modal('Note', `<textarea id="stx" placeholder="Votre note">${esc(n.text)}</textarea><div class="row" style="margin-top:12px"><button class="btn p" id="sok">Enregistrer</button><button class="btn r" id="sdel">Supprimer la note</button></div>`);
  $('#sok', b).onclick = () => { const nn = [...d.n]; nn[i] = { ...n, text: $('#stx', b).value.trim() }; if (!nn[i].text) nn.splice(i, 1); saveAnn(mid, pk, { ...d, n: nn }); closeModal(); refreshReaderLayers(); };
  $('#sdel', b).onclick = () => { const nn = [...d.n]; nn.splice(i, 1); saveAnn(mid, pk, { ...d, n: nn }); closeModal(); refreshReaderLayers(); };
  if (fresh) b.closest('.ov').addEventListener('click', e => { if (e.target.closest('[data-close]') || e.target.classList.contains('ov')) { const dd = myAnn(mid)[pk]; if (dd && dd.n[i] && !dd.n[i].text) { const nn = [...dd.n]; nn.splice(i, 1); saveAnn(mid, pk, { ...dd, n: nn }); refreshReaderLayers(); } } });
}
async function sidePanel() {
  const sp = $('#sp'); if (!sp) return; const R = S.reader, m = S.manuals[R.mid], ch = (m.chapters || [])[R.ci] || {};
  if (R.side === 'toc') {
    const order = chapterOrder(R.mid);
    sp.innerHTML = `<h3>Sommaire</h3><div class="toc">${order.map(c => `<a href="#lecture" data-ci="${c.i}" class="${c.i === R.ci ? 'on' : ''}">${esc(c.title)}</a>`).join('')}</div>`;
    $$('[data-ci]', sp).forEach(a => a.onclick = e => { e.preventDefault(); R.ci = +a.dataset.ci; R.pi = 0; savePrefs(); render(); });
    if (ch.id) { const chap = await getChap(R.mid, ch.id); if (!chap.pages || !chap.pages.length) return;
      const box = document.createElement('div'); box.innerHTML = `<h3 style="margin-top:14px">Pages du chapitre</h3><div class="toc">${chap.pages.map((p, i) => `<a href="#lecture" data-pi="${i}" class="${i === R.pi ? 'on' : ''}">${esc(p.title)}</a>`).join('')}</div>`;
      sp.appendChild(box); $$('[data-pi]', box).forEach(a => a.onclick = e => { e.preventDefault(); R.pi = +a.dataset.pi; savePrefs(); render(); }); }
  } else if (R.side === 'notes') {
    const key = R.mid + ':' + ch.id + ':' + R.pi;
    sp.innerHTML = `<h3>Mes notes · cette page</h3><textarea id="nt" style="min-height:220px" placeholder="Écris ici tes notes, elles sont enregistrées automatiquement.">${esc((S.priv.notes || {})[key] || '')}</textarea><p class="sm mut" id="nts">Visible par toi seul.</p>
      <h3>Toutes mes notes de ce manuel</h3>${Object.entries(S.priv.notes || {}).filter(([k, v]) => k.startsWith(R.mid + ':') && v).map(([k, v]) => { const [, cid, pi] = k.split(':'); return `<p class="sm"><a href="#lecture" data-goto="${esc(cid)}|${esc(pi)}">${esc(chTitle(R.mid, cid))}, page ${+pi + 1}</a><br><span class="mut">${esc(v.slice(0, 90))}</span></p>`; }).join('') || '<p class="sm mut">Aucune.</p>'}`;
    let tm = 0; $('#nt', sp).oninput = e => { clearTimeout(tm); $('#nts').textContent = 'Enregistrement…'; tm = setTimeout(async () => { await upsert(privPath('notes'), { [key]: e.target.value }, S.privEx && S.privEx.notes); S.privEx.notes = true; $('#nts') && ($('#nts').textContent = 'Enregistré.'); }, 900); };
    $$('[data-goto]', sp).forEach(a => a.onclick = e => { e.preventDefault(); const [cid, pi] = a.dataset.goto.split('|'); R.ci = (m.chapters || []).findIndex(c => c.id === cid); R.pi = +pi; render(); });
  } else if (R.side === 'pj') {
    const list = (isStaff() ? Object.entries(S.resources).map(([id, r]) => ({ id, ...r })) : visibleResources()).filter(r => r.manualId === R.mid && r.chId === ch.id);
    sp.innerHTML = `<h3>Pièces jointes · ${esc(ch.title)}</h3>${list.map(r => `<div class="card click" data-res="${esc(r.id)}" style="padding:10px;margin-bottom:8px"><span class="pill">${esc(CAT[r.cat] || '')}</span>${r.hidden ? ' <span class="pill n">masqué</span>' : ''}<div><b class="sm">${esc(r.title)}</b></div></div>`).join('') || '<p class="sm mut">Aucun document joint à ce chapitre.</p>'}
     ${isStaff() ? '<button class="btn" id="addpj">Joindre un document</button>' : ''}`;
    bindRes(sp); const ap = $('#addpj', sp); ap && (ap.onclick = () => resourceForm(null, { manualId: R.mid, chId: ch.id }));
  }
}
// ---------- Rapporteur numérique ----------
function protractor() {
  const R = S.reader; const pg = $('#pane1 .pg'); $$('.proto').forEach(x => x.remove());
  if (!R.proto || !pg) return;
  const st = R.protoSt || (R.protoSt = { x: 60, y: 140, rot: 0, arm: 40 });
  const el = document.createElement('div'); el.className = 'proto'; el.setAttribute('aria-label', 'Rapporteur : glisser pour déplacer');
  const r = 140, cx = 150, cy = 150;
  let ticks = '';
  for (let a = 0; a <= 180; a++) { const len = a % 10 === 0 ? 14 : a % 5 === 0 ? 9 : 5; const t = Math.PI - a * Math.PI / 180; const x1 = cx + r * Math.cos(t), y1 = cy - r * Math.sin(t), x2 = cx + (r - len) * Math.cos(t), y2 = cy - (r - len) * Math.sin(t); ticks += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`; if (a % 10 === 0) { const xl = cx + (r - 26) * Math.cos(t), yl = cy - (r - 26) * Math.sin(t); ticks += `<text x="${xl.toFixed(1)}" y="${(yl + 4).toFixed(1)}">${a}</text>`; } }
  el.innerHTML = `<svg viewBox="0 -10 300 170"><path d="M${cx - r} ${cy} A${r} ${r} 0 0 1 ${cx + r} ${cy} Z" fill="#9cc3ff55" stroke="#1f5fbf" stroke-width="1.5"/><g stroke="#1f5fbf" stroke-width="1">${ticks}</g><g font-size="9" fill="#14213d" text-anchor="middle" font-family="Lexend" style="stroke:none">${''}</g>
    <line id="arm" x1="${cx}" y1="${cy}" x2="${cx + r}" y2="${cy}" stroke="#d7263d" stroke-width="2"/><circle id="armh" r="9" fill="#d7263d" style="cursor:grab"/><circle cx="${cx}" cy="${cy}" r="3" fill="#d7263d"/>
    <circle id="roth" cx="${cx + r + 4}" cy="${cy + 8}" r="8" fill="#1f5fbf" style="cursor:alias"/><text id="deg" x="${cx}" y="${cy - 40}" text-anchor="middle" font-size="18" font-weight="600" fill="#d7263d" font-family="Lexend"></text></svg>`;
  $$('text', el).forEach(t => { if (t.id !== 'deg') { t.setAttribute('font-size', '9'); t.setAttribute('text-anchor', 'middle'); t.setAttribute('fill', '#14213d'); t.setAttribute('stroke', 'none'); } });
  pg.appendChild(el);
  const upd = () => {
    el.style.left = st.x + 'px'; el.style.top = st.y + 'px'; el.style.transform = `rotate(${st.rot}deg)`; el.style.transformOrigin = '150px 160px';
    const t = Math.PI - st.arm * Math.PI / 180, x = cx + r * Math.cos(t), y = cy - r * Math.sin(t);
    const arm = $('#arm', el); arm.setAttribute('x2', x); arm.setAttribute('y2', y); const h = $('#armh', el); h.setAttribute('cx', x); h.setAttribute('cy', y);
    $('#deg', el).textContent = Math.round(st.arm) + '°';
  };
  upd();
  let drag = null;
  el.addEventListener('pointerdown', e => {
    e.stopPropagation(); e.preventDefault(); el.setPointerCapture(e.pointerId);
    const kind = e.target.id === 'armh' ? 'arm' : e.target.id === 'roth' ? 'rot' : 'move';
    drag = { kind, sx: e.clientX, sy: e.clientY, ox: st.x, oy: st.y };
  });
  el.addEventListener('pointermove', e => {
    if (!drag) return;
    if (drag.kind === 'move') { st.x = drag.ox + e.clientX - drag.sx; st.y = drag.oy + e.clientY - drag.sy; }
    else {
      // pivot = centre du rapporteur (origine de la rotation CSS)
      const pr = pg.getBoundingClientRect(), ccx = pr.left + st.x + 150, ccy = pr.top + st.y + 160;
      const ang = Math.atan2(ccy - e.clientY, e.clientX - ccx) * 180 / Math.PI; // angle mathématique à l'écran
      if (drag.kind === 'arm') {
        let t = ((ang + st.rot) % 360 + 360) % 360; // angle dans le repère du rapporteur
        if (t > 180) t = t > 270 ? 0 : 180;
        st.arm = 180 - t;
      } else st.rot = Math.round(-ang);
    }
    upd();
  });
  el.addEventListener('pointerup', () => { drag = null; });
}
// ---------- Lecteur immersif ----------
function closeImm() { const x = $('#imm'); if (x) { x.remove(); S.tts && S.tts.stop && S.tts.stop(); } }
function immersive() {
  const R = S.reader, m = S.manuals[R.mid], ch = m.chapters[R.ci], pk = ch.id + ':' + R.pi;
  const raw = R['txt:' + pk] || '';
  const paras = stripMath(raw).split(/\n+/).map(s => s.trim()).filter(Boolean);
  const st = S.imm || (S.imm = { fs: 24, lh: 1.9, ls: 0.04, night: false, focus: false, cur: 0, voice: 'buttery', rate: 0.9 });
  const ov = document.createElement('div'); ov.id = 'imm'; ov.className = 'imm' + (st.night ? ' nuit' : '') + (st.focus ? ' focus' : '');
  ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Lecteur immersif');
  ov.innerHTML = `<div class="row" style="max-width:760px;margin:0 auto 24px">
    <b class="sp">Lecteur immersif</b>
    <button class="btn s" data-i="fs-">A−</button><button class="btn s" data-i="fs+">A+</button>
    <button class="btn s" data-i="lh">Interligne</button><button class="btn s" data-i="ls">Espacement des lettres</button>
    <button class="btn s ${st.focus ? 'on' : ''}" data-i="focus">Focus ligne</button><button class="btn s" data-i="night">${st.night ? 'Fond clair' : 'Fond sombre'}</button>
    ${S.tts ? `<button class="btn s p" data-i="read">Lire à voix haute</button><button class="btn s" data-i="stop">Stop</button><select id="irate" style="width:auto;min-height:36px;font-size:14px" aria-label="Vitesse">${[[.7, 'Lent'], [.9, 'Normal'], [1.2, 'Rapide']].map(([v, l]) => `<option value="${v}" ${st.rate === v ? 'selected' : ''}>${l}</option>`).join('')}</select>` : ''}
    <button class="btn s" data-i="close">Fermer</button></div>
    <div class="txt" style="font-size:${st.fs}px;line-height:${st.lh};letter-spacing:${st.ls}em">${paras.map((p, i) => `<p data-p="${i}" class="${i === st.cur ? 'cur' : ''}">${esc(p)}</p>`).join('') || '<p>Cette page ne contient pas de texte lisible.</p>'}</div>
    ${!S.tts ? '<p class="sm" style="max-width:760px;margin:20px auto;opacity:.7">La lecture à voix haute n\'est pas disponible dans ce navigateur ou cette application.</p>' : ''}`;
  document.body.appendChild(ov);
  const setCur = i => { st.cur = Math.max(0, Math.min(paras.length - 1, i)); $$('[data-p]', ov).forEach(p => p.classList.toggle('cur', +p.dataset.p === st.cur)); const c = $(`[data-p="${st.cur}"]`, ov); c && c.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
  $$('[data-p]', ov).forEach(p => p.onclick = () => setCur(+p.dataset.p));
  ov.addEventListener('keydown', e => { if (e.key === 'ArrowDown') setCur(st.cur + 1); if (e.key === 'ArrowUp') setCur(st.cur - 1); });
  ov.tabIndex = -1; ov.focus();
  $$('[data-i]', ov).forEach(b => b.onclick = async () => {
    const a = b.dataset.i;
    if (a === 'close') return closeImm();
    if (a === 'fs-') st.fs = Math.max(16, st.fs - 2); if (a === 'fs+') st.fs = Math.min(44, st.fs + 2);
    if (a === 'lh') st.lh = st.lh >= 2.4 ? 1.5 : +(st.lh + .3).toFixed(1); if (a === 'ls') st.ls = st.ls >= .12 ? 0 : +(st.ls + .04).toFixed(2);
    if (a === 'focus') st.focus = !st.focus; if (a === 'night') st.night = !st.night;
    if (a === 'stop') { try { S.tts.stop(); } catch { } return; }
    if (a === 'read') {
      try {
        const offs = st.cur; if (typeof S._unl === 'function') S._unl();
        S._unl = S.tts.onLine ? S.tts.onLine(({ line }) => setCur(offs + line)) : null;
        await S.tts.speak(paras.slice(st.cur).map(t => ({ text: t.slice(0, 1900) })), { rate: st.rate, language: 'fr' });
      } catch (e) { if (e && e.code && !['viewer_stopped', 'interrupted', 'stopped'].includes(e.code)) toast('Lecture impossible : ' + (e.message || e.code), 'err'); }
      return;
    }
    closeImm(); immersive();
  });
  const ir = $('#irate', ov); ir && (ir.onchange = () => { st.rate = +ir.value; try { S.tts.setRate && S.tts.setRate(st.rate); } catch { } });
}

// ============================================================
// Espace professeur
// ============================================================
const editNote = () => S.canEdit ? '' : `<div class="note" style="margin-bottom:14px">Votre niveau de partage sur cette page est en lecture : vous pouvez tout consulter, mais pas enregistrer de classes, de devoirs ou de ressources. Demandez au propriétaire de vous partager Abaque avec le niveau <b>Éditeur</b>.</div>`;
const classOpts = (sel, all) => (all ? '<option value="">Toutes les classes</option>' : '') + myClasses().map(c => `<option value="${esc(c.id)}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
function resultOf(uid, tid) { return ((S.work[uid] || {}).results || {})[tid]; }
const scoreOf = r => r ? (r.adjusted ?? r.score) : null;
function taskStats(t, tid) {
  const mem = membersOf(t.classId).filter(u => !(t.only && t.only.length) || t.only.includes(u));
  const done = mem.filter(u => resultOf(u, tid));
  const avg = done.length ? Math.round(done.reduce((a, u) => { const r = resultOf(u, tid); return a + pct(scoreOf(r), r.max); }, 0) / done.length) : null;
  return { mem, done, avg };
}
// évaluations envoyées sans correction visible : le professeur (qui a les réponses) calcule le score
const graded = new Set();
function gradePending() {
  Object.entries(S.work).forEach(([u, w]) => Object.entries(w.results || {}).forEach(([tid, r]) => {
    if (!r || r.score !== null || graded.has(u + tid)) return;
    const t = S.tasks[tid]; if (!t || !myClasses().some(c => c.id === t.classId)) return;
    const ids = Object.keys(r.items || {}); if (!ids.every(id => S.answers[id])) return;
    graded.add(u + tid);
    const items = Object.fromEntries(ids.map(id => [id, { a: r.items[id].a, ok: checkAnswer(S.exercises[id], r.items[id].a) }]));
    W('work/' + u, { results: { [tid]: { score: Object.values(items).filter(x => x.ok).length, items, pending: false } } }, 'update');
  }));
}
function cellColor(p) { return p === null ? 'var(--paper2)' : p >= 80 ? 'var(--ok2)' : p >= 60 ? 'var(--blue2)' : p >= 40 ? 'var(--warn2)' : 'var(--red2)'; }

view('prof:accueil', main => {
  const cl = myClasses(), tt = (S.priv.agenda || {}).tt || {}, d = new Date().getDay();
  const mine = Object.entries(S.tasks).filter(([, t]) => cl.some(c => c.id === t.classId)).map(([id, t]) => ({ id, ...t }));
  const open = mine.filter(t => !t.due || t.due > now() - 7 * DAY).sort((a, b) => (a.due || 9e15) - (b.due || 9e15)).slice(0, 6);
  const plans = Object.entries((S.priv.agenda || {}).plans || {}).map(([id, p]) => ({ id, ...p })).filter(p => !p.done && p.date >= now() - DAY).sort((a, b) => a.date - b.date).slice(0, 4);
  const reqs = Object.keys(S.profiles).filter(u => cl.some(c => (S.profiles[u].classIds || []).includes(c.id))).length;
  main.innerHTML = `${editNote()}<div class="hd"><div><p class="hand" style="margin:0">Bonjour ${esc(me().first)} !</p><h1>Tableau de bord</h1></div><div class="sp"></div><a class="btn p" href="#taches">Nouveau devoir</a></div>
  <div class="g2">
   <div class="sheet margin stack"><h2>Aujourd'hui</h2>${d >= 1 && d <= 5 ? (Array.from({ length: 9 }, (_, p) => tt[d + '-' + p] ? `<div class="row"><span class="pill n">${p + 1}e heure</span><b>${esc((S.classes[tt[d + '-' + p].classId] || {}).name || tt[d + '-' + p].label || '')}</b><span class="mut sm">${esc(tt[d + '-' + p].room || '')}</span></div>` : '').join('') || '<p class="mut">Aucun cours encodé dans votre horaire aujourd\'hui.</p>') : '<p class="mut">Pas de cours le week-end.</p>'}
    ${plans.length ? `<h3>Leçons planifiées</h3>${plans.map(p => `<p class="sm" style="margin:0"><b>${esc(fmtD(p.date))}</b> · ${esc((S.classes[p.classId] || {}).name || '')} · ${esc(chTitle(p.mid, p.cid))}</p>`).join('')}` : ''}<a href="#agenda" class="btn s">Agenda et horaire</a></div>
   <div class="sheet stack"><h2>Mes classes</h2>${cl.map(c => `<div class="row"><b class="sp">${esc(c.name)}</b><span class="mut sm">${membersOf(c.id).length} élève(s)</span><span class="code" style="font-size:14px;padding:4px 8px">${esc(c.code)}</span></div>`).join('') || '<p class="mut">Aucune classe. Créez-en une pour obtenir un code à donner aux élèves.</p>'}<a href="#classes" class="btn s">Gérer les classes</a><p class="sm mut" style="margin:0">${reqs} élève(s) au total.</p></div>
   <div class="sheet stack" style="grid-column:1/-1"><h2>Devoirs en cours</h2>${open.length ? `<table class="stack"><thead><tr><th>Tâche</th><th>Classe</th><th>Échéance</th><th class="n">Rendus</th><th class="n">Moyenne</th></tr></thead><tbody>${open.map(t => { const s = taskStats(t, t.id); return `<tr><td><a href="#taches" data-tk="${esc(t.id)}">${esc(t.title)}</a></td><td>${esc((S.classes[t.classId] || {}).name || '')}</td><td>${esc(fmtDT(t.due))}</td><td class="n">${s.done.length}/${s.mem.length}</td><td class="n">${s.avg === null ? '—' : s.avg + ' %'}</td></tr>`; }).join('')}</tbody></table>` : '<p class="mut">Aucun devoir en cours.</p>'}</div>
  </div>`;
  $$('[data-tk]').forEach(a => a.onclick = e => { e.preventDefault(); taskDetail(a.dataset.tk); });
});

// ---------- Classes ----------
view('prof:classes', main => classesView(main, false));
view('admin:aclasses', main => classesView(main, true));
function classesView(main, admin) {
  const cl = myClasses(); const sel = S.draft.cls && S.classes[S.draft.cls] ? S.draft.cls : (cl[0] || {}).id;
  const tab = S.draft.clsTab || 'eleves';
  const c = sel ? { id: sel, ...S.classes[sel] } : null;
  main.innerHTML = `${editNote()}<div class="hd"><h1>${admin ? 'Classes de l\'établissement' : 'Mes classes'}</h1><div class="sp"></div><button class="btn" id="c-csv">Importer (CSV / Smartschool)</button><button class="btn p" id="c-new">Créer une classe</button></div>
  ${cl.length ? `<div class="tabs">${cl.map(x => `<button class="btn ${x.id === sel ? 'on' : ''}" data-cs="${esc(x.id)}">${esc(x.name)} <span class="mut sm">${membersOf(x.id).length}</span></button>`).join('')}</div>` : '<div class="empty">Aucune classe pour le moment.</div>'}
  ${c ? `<div class="sheet margin stack">
    <div class="row"><div class="sp"><h2 style="margin:0">${esc(c.name)}</h2><p class="sm mut" style="margin:0">${esc((S.schools[c.schoolId] || {}).name || '')} · professeur : ${esc(nameOf(c.teacherUid))}</p></div>
      <div><div class="sm mut">Code de classe</div><span class="code">${esc(c.code)}</span></div><button class="btn s" id="c-regen">Nouveau code</button><button class="btn s" id="c-share">Partager le code</button></div>
    <div class="tabs">${[['eleves', 'Élèves'], ['manuels', 'Manuels et chapitres'], ['param', 'Paramètres']].map(([k, l]) => `<button class="btn ${tab === k ? 'on' : ''}" data-ct="${k}">${l}</button>`).join('')}</div>
    <div id="ctab"></div></div>` : ''}`;
  $$('[data-cs]').forEach(b => b.onclick = () => { S.draft.cls = b.dataset.cs; render(); });
  $$('[data-ct]').forEach(b => b.onclick = () => { S.draft.clsTab = b.dataset.ct; render(); });
  $('#c-new').onclick = () => classForm();
  $('#c-csv').onclick = csvClassImport;
  if (!c) return;
  $('#c-regen').onclick = async () => { if (await ask('Nouveau code', "L'ancien code ne fonctionnera plus. Les élèves déjà inscrits restent dans la classe.", 'Changer le code')) newClassCode(c.id); };
  $('#c-share').onclick = () => shareBox(`Rejoins la classe « ${c.name} » sur Abaque avec le code ${c.code}`);
  const box = $('#ctab');
  if (tab === 'eleves') {
    const mem = membersOf(c.id), lv = c.levelOf || {};
    box.innerHTML = mem.length ? `<div class="scroll"><table class="stack"><thead><tr><th>Élève</th><th>Niveau (différenciation)</th><th class="n">Devoirs rendus</th><th></th></tr></thead><tbody>${mem.map(u => {
      const tasks = Object.entries(S.tasks).filter(([, t]) => t.classId === c.id); const done = tasks.filter(([tid]) => resultOf(u, tid)).length;
      return `<tr><td><div class="row">${avatar(u)}<b>${esc(nameOf(u))}</b></div></td><td><select data-lv="${esc(u)}" style="max-width:240px">${[1, 2, 3].map(l => `<option value="${l}" ${(lv[u] || 2) === l ? 'selected' : ''}>${esc(LV[l])}</option>`).join('')}</select></td><td class="n">${done}/${tasks.length}</td>
      <td><div class="row"><button class="btn s" data-st="${esc(u)}">Suivi</button><button class="btn s" data-rw="${esc(u)}">★ Récompenser</button><button class="btn s" data-mv="${esc(u)}">Déplacer</button><button class="btn s r" data-rm="${esc(u)}">Retirer</button></div></td></tr>`; }).join('')}</tbody></table></div>`
      : `<div class="empty">Aucun élève. Donnez-leur le code <b>${esc(c.code)}</b> : ils le saisissent à la création de leur compte ou dans leur profil.</div>`;
    $$('[data-lv]', box).forEach(s => s.onchange = () => W('classes/' + c.id, { levelOf: { [s.dataset.lv]: +s.value } }, 'update'));
    $$('[data-rm]', box).forEach(b => b.onclick = async () => { const u = b.dataset.rm; if (await ask('Retirer de la classe', nameOf(u) + ' ne verra plus les devoirs de cette classe.', 'Retirer', true)) setStudentClasses(u, studentClassIds(u).filter(x => x !== c.id)); });
    $$('[data-mv]', box).forEach(b => b.onclick = () => { const u = b.dataset.mv; pickClass('Déplacer ' + nameOf(u) + ' vers…', to => setStudentClasses(u, [...new Set([...studentClassIds(u).filter(x => x !== c.id), to])]).then(ok => ok && toast('Élève déplacé'))); });
    $$('[data-rw]', box).forEach(b => b.onclick = () => rewardForm(b.dataset.rw));
    $$('[data-st]', box).forEach(b => b.onclick = () => studentDetail(b.dataset.st));
  } else if (tab === 'manuels') {
    const ids = c.manualIds || [];
    box.innerHTML = `<p class="sm mut">Les élèves de la classe ont accès aux manuels cochés, sans code d'activation. Réorganisez et masquez les chapitres pour cette classe.</p>
     ${staffManuals().map(([mid, m]) => `<label class="choice"><input type="checkbox" data-mm="${esc(mid)}" ${ids.includes(mid) ? 'checked' : ''}> <b>${esc(m.title)}</b> <span class="mut sm">${esc(m.level || '')}</span></label>`).join('') || '<p class="mut">Aucun manuel importé. L\'administrateur les ajoute dans « Manuels (import) ».</p>'}
     ${ids.filter(mid => S.manuals[mid]).map(mid => { const m = S.manuals[mid]; const ord = (c.chapterOrder || {})[mid] || m.chapters.map(x => x.id); const chs = [...m.chapters].sort((a, b) => { const x = ord.indexOf(a.id), y = ord.indexOf(b.id); return (x < 0 ? 999 : x) - (y < 0 ? 999 : y); });
       return `<h3 style="margin-top:18px">${esc(m.title)}</h3><table><tbody>${chs.map((ch, i) => { const k = chapKey(mid, ch.id), hid = (c.hiddenCh || []).includes(k);
         return `<tr><td style="width:40px" class="mut">${i + 1}</td><td><b style="${hid ? 'opacity:.5;text-decoration:line-through' : ''}">${esc(ch.title)}</b></td><td><div class="row"><button class="btn s" data-up="${esc(mid)}|${esc(ch.id)}" ${i ? '' : 'disabled'} aria-label="Monter">↑</button><button class="btn s" data-dn="${esc(mid)}|${esc(ch.id)}" ${i < chs.length - 1 ? '' : 'disabled'} aria-label="Descendre">↓</button><button class="btn s" data-hc="${esc(k)}">${hid ? 'Afficher' : 'Masquer'}</button><button class="btn s ${(c.showAnswers || {})[k] ? 'on' : ''}" data-sa="${esc(k)}">${(c.showAnswers || {})[k] ? 'Réponses visibles' : 'Montrer les réponses'}</button></div></td></tr>`; }).join('')}</tbody></table>`; }).join('')}`;
    $$('[data-mm]', box).forEach(x => x.onchange = () => { const s = new Set(c.manualIds || []); x.checked ? s.add(x.dataset.mm) : s.delete(x.dataset.mm); W('classes/' + c.id, { manualIds: [...s], lastManual: x.dataset.mm }, 'update'); });
    const move = (mid, cid, d) => { const m = S.manuals[mid]; let ord = [...((c.chapterOrder || {})[mid] || [])]; m.chapters.forEach(x => { if (!ord.includes(x.id)) ord.push(x.id); }); ord = ord.filter(id => m.chapters.some(x => x.id === id)); const i = ord.indexOf(cid), j = i + d; if (j < 0 || j >= ord.length) return; [ord[i], ord[j]] = [ord[j], ord[i]]; W('classes/' + c.id, { chapterOrder: { [mid]: ord } }, 'update'); };
    $$('[data-up]', box).forEach(b => b.onclick = () => { const [mid, cid] = b.dataset.up.split('|'); move(mid, cid, -1); });
    $$('[data-dn]', box).forEach(b => b.onclick = () => { const [mid, cid] = b.dataset.dn.split('|'); move(mid, cid, 1); });
    $$('[data-hc]', box).forEach(b => b.onclick = () => { const s = new Set(c.hiddenCh || []); s.has(b.dataset.hc) ? s.delete(b.dataset.hc) : s.add(b.dataset.hc); W('classes/' + c.id, { hiddenCh: [...s] }, 'update'); });
    $$('[data-sa]', box).forEach(b => b.onclick = async () => { const k = b.dataset.sa, on = !(c.showAnswers || {})[k], [mid, chId] = k.split('|'); if (await W('classes/' + c.id, { showAnswers: { [k]: on } }, 'update')) await shareChapterAnswers(c.id, mid, chId, on); });
  } else {
    box.innerHTML = `<form id="cp" class="stack" style="max-width:520px"><div><label for="cp-n">Nom de la classe</label><input id="cp-n" value="${esc(c.name)}"></div>
      <label class="choice"><input type="checkbox" id="cp-f" ${c.free !== false ? 'checked' : ''}> Autoriser l'entraînement libre (les élèves s'exercent en autonomie)</label>
      ${admin ? `<div><label for="cp-t">Professeur titulaire</label><select id="cp-t">${Object.keys(S.profiles).filter(u => ['prof', 'admin'].includes(baseRole(u))).map(u => `<option value="${esc(u)}" ${u === c.teacherUid ? 'selected' : ''}>${esc(nameOf(u))}</option>`).join('')}</select></div>` : ''}
      <div><label>Co-titulaires</label>${Object.keys(S.profiles).filter(u => u !== c.teacherUid && ['prof', 'admin'].includes(baseRole(u))).map(u => `<label class="choice"><input type="checkbox" data-co="${esc(u)}" ${(c.coTeachers || []).includes(u) ? 'checked' : ''}> ${esc(nameOf(u))}</label>`).join('') || '<p class="sm mut">Aucun autre professeur.</p>'}</div>
      <div class="row"><button class="btn p">Enregistrer</button><button type="button" class="btn r" id="cp-del">Supprimer la classe</button></div></form>`;
    $('#cp').onsubmit = e => { e.preventDefault(); const patch = { name: $('#cp-n').value.trim() || c.name, free: $('#cp-f').checked, coTeachers: $$('[data-co]:checked').map(x => x.dataset.co) }; if ($('#cp-t')) patch.teacherUid = $('#cp-t').value; W('classes/' + c.id, patch, 'update').then(async ok => { if (!ok) return; S.classes[c.id] = { ...S.classes[c.id], ...patch }; await syncClassTeachers(c.id); toast('Classe enregistrée'); }); };
    $('#cp-del').onclick = async () => { if (!await ask('Supprimer la classe', `La classe « ${c.name} » sera supprimée. Les comptes des élèves restent, mais ils ne seront plus liés à cette classe.`, 'Supprimer', true)) return; for (const u of membersOf(c.id)) await setStudentClasses(u, studentClassIds(u).filter(x => x !== c.id)); if (c.code) await W('classcodes/' + c.code, null, 'delete'); await W('classes/' + c.id, null, 'delete'); S.draft.cls = null; };
  }
}
function classForm() {
  const sch = Object.entries(S.schools);
  const b = modal('Créer une classe', `<form class="stack"><div><label for="cf-n">Nom</label><input id="cf-n" required placeholder="Ex. 1re A — mathématiques"></div>
    <div><label for="cf-s">École</label><select id="cf-s">${sch.map(([id, s]) => `<option value="${esc(id)}" ${id === curSchool() ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>
    <div><label>Manuels de la classe</label>${staffManuals().map(([id, m]) => `<label class="choice"><input type="checkbox" data-cm="${esc(id)}"> ${esc(m.title)}</label>`).join('') || '<p class="sm mut">Aucun manuel pour l\'instant.</p>'}</div>
    <button class="btn p">Créer</button></form>`);
  b.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const id = await createClass({ name: $('#cf-n', b).value.trim(), schoolId: $('#cf-s', b).value, teacherUid: S.uid, coTeachers: [], manualIds: $$('[data-cm]:checked', b).map(x => x.dataset.cm), free: true, createdAt: now() });
    if (id) { closeModal(); S.draft.cls = id; toast('Classe créée'); }
  };
}
function csvClassImport() {
  const b = modal('Importer des classes', `<p>Importez un fichier CSV avec une colonne <b>classe</b> (par exemple l'export d'une liste de classes depuis Smartschool ou un tableur). Chaque nom de classe différent crée une classe dont vous êtes le titulaire. Les élèves la rejoignent ensuite avec son code.</p>
   <p class="sm mut">La synchronisation directe avec Smartschool demande un serveur et un accord avec Smartschool : elle n'est pas possible depuis cette page.</p>
   <input type="file" id="csvf" accept=".csv,text/csv"><div id="csvp" style="margin-top:12px"></div>`);
  $('#csvf', b).onchange = async e => {
    const rows = parseCSV(await e.target.files[0].text()); if (!rows.length) return;
    const head = rows[0].map(h => h.trim().toLowerCase()); let ci = head.findIndex(h => /classe|class|groupe/.test(h)); const start = ci >= 0 ? 1 : 0; if (ci < 0) ci = 0;
    const exist = new Set(myClasses().map(c => c.name.toLowerCase()));
    const names = [...new Set(rows.slice(start).map(r => (r[ci] || '').trim()).filter(Boolean))].filter(n => !exist.has(n.toLowerCase()));
    $('#csvp', b).innerHTML = names.length ? `<p>${names.length} classe(s) à créer : ${names.map(n => `<span class="pill">${esc(n)}</span>`).join(' ')}</p><button class="btn p" id="csvgo">Créer ces classes</button>` : '<p class="mut">Aucune nouvelle classe trouvée dans ce fichier.</p>';
    const go = $('#csvgo', b); go && (go.onclick = async () => { for (const n of names) await createClass({ name: n, schoolId: curSchool(), teacherUid: S.uid, coTeachers: [], manualIds: [], free: true, createdAt: now(), source: 'csv' }); closeModal(); toast(names.length + ' classe(s) créée(s)'); });
  };
}
function shareBox(text) {
  const u = APP_URL;
  modal('Partager', `<textarea readonly id="shx">${esc(text + (u ? '\n' + u : ''))}</textarea>
   <div class="row" style="margin-top:12px"><button class="btn p" id="shc">Copier</button>
   ${u ? `<a class="btn" target="_blank" rel="noopener" href="https://teams.microsoft.com/share?href=${encodeURIComponent(u)}&msgText=${encodeURIComponent(text)}">Partager dans Microsoft Teams</a>
   <a class="btn" target="_blank" rel="noopener" href="https://classroom.google.com/share?url=${encodeURIComponent(u)}&title=${encodeURIComponent(text)}">Partager dans Google Classroom</a>` : ''}</div>
   <p class="sm mut">Teams et Classroom s'ouvrent dans un nouvel onglet avec un lien vers Abaque ; vos élèves s'y connectent avec leur propre compte.</p>`);
  $('#shc').onclick = () => copyText($('#shx').value);
}
function rewardForm(uid) {
  const b = modal('Récompenser ' + nameOf(uid), `<form class="stack"><div><label for="rw-l">Récompense</label><select id="rw-l">${['★ Bravo !', '★ Beau progrès', '★ Travail soigné', '★ Persévérance', '★ Super entraide'].map(x => `<option>${x}</option>`).join('')}</select></div><div><label for="rw-t">Mot personnel (facultatif)</label><input id="rw-t"></div><button class="btn p">Envoyer l'étoile</button></form>`);
  b.querySelector('form').onsubmit = async e => {
    e.preventDefault(); const id = nid(), label = ($('#rw-t', b).value.trim() ? $('#rw-l', b).value + ' — ' + $('#rw-t', b).value.trim() : $('#rw-l', b).value);
    if (await upsert('work/' + uid, { rewards: { [id]: { label, from: S.uid, at: now() } } }, !!S.work[uid])) { closeModal(); toast('Récompense envoyée'); }
  };
}
function studentDetail(uid) {
  const w = S.work[uid] || {}, rs = Object.entries(w.results || {}).filter(([t]) => S.tasks[t]).sort((a, b) => b[1].at - a[1].at);
  modal(nameOf(uid), `<div class="g2"><div><h3>Devoirs et évaluations</h3>${rs.map(([tid, r]) => `<div class="row sm"><span class="sp">${esc(S.tasks[tid].title)}</span><b>${esc(scoreOf(r))}/${esc(r.max)}</b></div>`).join('') || '<p class="mut sm">Aucun résultat.</p>'}</div>
   <div><h3>Entraînement</h3>${Object.entries(w.practice || {}).filter(([k]) => S.manuals[k.split('|')[0]]).map(([k, v]) => { const [m, c] = k.split('|'); return `<div class="sm"><div class="row"><span class="sp">${esc(chTitle(m, c))}</span><span>${v.ok}/${v.n}</span></div><div class="bar"><i style="width:${pct(v.ok, v.n)}%"></i></div></div>`; }).join('') || '<p class="mut sm">Pas d\'entraînement.</p>'}
   <h3>Récompenses</h3><p>${Object.values(w.rewards || {}).map(r => `<span class="pill w">${esc(r.label)}</span> `).join('') || '<span class="mut sm">Aucune.</span>'}</p></div></div>
   <div class="row" style="margin-top:14px"><button class="btn" id="sd-rw">★ Récompenser</button><button class="btn" id="sd-msg">Message personnel</button></div>`, { wide: true });
  $('#sd-rw').onclick = () => rewardForm(uid); $('#sd-msg').onclick = () => messageForm({ to: uid });
}

// ---------- Bibliothèque et ressources ----------
view('prof:biblio', main => {
  const f = S.draft.rf || (S.draft.rf = { m: '', cat: '', mine: false, q: '' });
  const list = Object.entries(S.resources).map(([id, r]) => ({ id, ...r })).filter(r => (!f.m || r.manualId === f.m) && (!f.cat || r.cat === f.cat) && (!f.mine || r.owner === S.uid) && (!f.q || (r.title || '').toLowerCase().includes(f.q.toLowerCase()))).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  main.innerHTML = `${editNote()}<div class="hd"><h1>Bibliothèque pédagogique</h1><div class="sp"></div><button class="btn" id="r-act">Activer une licence</button><button class="btn p" id="r-new">Ajouter une ressource</button></div>
  <h2>Manuels</h2><div class="grid">${staffManuals().map(([id, m]) => `<div class="card click" data-m="${esc(id)}">${coverHTML(id, m)}<p class="sm mut" style="margin:8px 0 0">${(m.chapters || []).length} chapitre(s) · ${Object.values(S.exercises).filter(e => e.manualId === id).length} exercice(s)</p></div>`).join('') || '<div class="empty">Aucun manuel disponible. Activez une licence professeur avec un code.</div>'}</div>
  <h2 style="margin-top:28px">Ressources</h2>
  <div class="row" style="margin-bottom:12px"><input id="rf-q" placeholder="Rechercher" value="${esc(f.q)}" style="max-width:240px" data-live="1">
   <select id="rf-m" style="max-width:240px" data-live="1"><option value="">Tous les manuels</option>${staffManuals().map(([id, m]) => `<option value="${esc(id)}" ${f.m === id ? 'selected' : ''}>${esc(m.title)}</option>`).join('')}</select>
   <select id="rf-c" style="max-width:220px" data-live="1"><option value="">Toutes les catégories</option>${Object.entries(CAT).map(([k, l]) => `<option value="${k}" ${f.cat === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
   <label class="choice" style="margin:0"><input type="checkbox" id="rf-mine" ${f.mine ? 'checked' : ''}> Les miennes</label></div>
  ${list.length ? `<div class="sheet"><table class="stack"><thead><tr><th>Ressource</th><th>Catégorie</th><th>Chapitre</th><th>Partage</th><th></th></tr></thead><tbody>${list.map(r => `<tr style="${r.hidden ? 'opacity:.55' : ''}"><td><a href="#biblio" data-res="${esc(r.id)}">${esc(r.title)}</a>${r.hidden ? ' <span class="pill n">masquée</span>' : ''}<div class="sm mut">${esc(nameOf(r.owner))}</div></td><td>${esc(CAT[r.cat] || r.cat)}</td><td class="sm">${r.manualId ? esc(chTitle(r.manualId, r.chId)) : '—'}</td><td class="sm">${(r.classIds || []).map(c => S.classes[c] ? `<span class="pill">${esc(S.classes[c].name)}</span> ` : '').join('') || '<span class="mut">—</span>'}</td>
    <td><div class="row"><button class="btn s" data-sh="${esc(r.id)}">Partager</button><button class="btn s" data-ed="${esc(r.id)}">Modifier</button><button class="btn s" data-hd="${esc(r.id)}">${r.hidden ? 'Afficher' : 'Masquer'}</button></div></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Aucune ressource ne correspond.</div>'}`;
  $$('[data-m]').forEach(c => c.onclick = () => openReader(c.dataset.m));
  $('#r-new').onclick = () => resourceForm(null, {});
  $('#r-act').onclick = () => promptBox('Activer une licence', "Code d'activation", activateCode);
  $('#rf-q').oninput = e => { f.q = e.target.value; clearTimeout(S._rq); S._rq = setTimeout(() => { e.target.blur(); render(); setTimeout(() => { const x = $('#rf-q'); x && (x.focus(), x.setSelectionRange(x.value.length, x.value.length)); }, 50); }, 500); };
  $('#rf-m').onchange = e => { f.m = e.target.value; render(); };
  $('#rf-c').onchange = e => { f.cat = e.target.value; render(); };
  $('#rf-mine').onchange = e => { f.mine = e.target.checked; render(); };
  $$('[data-res]').forEach(a => a.onclick = e => { e.preventDefault(); openResource(a.dataset.res); });
  $$('[data-ed]').forEach(b => b.onclick = () => resourceForm(b.dataset.ed));
  $$('[data-hd]').forEach(b => b.onclick = () => W('resources/' + b.dataset.hd, { hidden: !S.resources[b.dataset.hd].hidden }, 'update'));
  $$('[data-sh]').forEach(b => b.onclick = () => shareResource(b.dataset.sh));
});
function resourceForm(id, preset = {}) {
  const r = id ? S.resources[id] : { cat: 'doc', ...preset };
  const b = modal(id ? 'Modifier la ressource' : 'Nouvelle ressource', `<form class="stack">
    <div class="g2"><div><label for="rs-t">Titre</label><input id="rs-t" required value="${esc(r.title)}"></div>
    <div><label for="rs-c">Catégorie</label><select id="rs-c">${Object.entries(CAT).map(([k, l]) => `<option value="${k}" ${r.cat === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
    <div class="g2"><div><label for="rs-m">Manuel</label><select id="rs-m"><option value="">Aucun</option>${staffManuals().map(([mid, m]) => `<option value="${esc(mid)}" ${r.manualId === mid ? 'selected' : ''}>${esc(m.title)}</option>`).join('')}</select></div>
    <div><label for="rs-ch">Chapitre</label><select id="rs-ch"></select></div></div>
    <div><label for="rs-x">Contenu (texte, formules entre $…$)</label><textarea id="rs-x">${esc(r.text)}</textarea></div>
    <div><label for="rs-u">Lien (https://…, par exemple une vidéo)</label><input id="rs-u" value="${esc(r.url)}" placeholder="https://"></div>
    ${S.assets ? `<div><label for="rs-f">Fichier (image, vidéo, PDF)</label><input type="file" id="rs-f" accept="image/*,video/*,application/pdf">${r.assetId ? '<p class="sm mut">Un fichier est déjà joint ; en choisir un autre le remplace.</p>' : ''}</div>` : '<p class="sm mut">L\'envoi de fichiers n\'est pas disponible.</p>'}
    <div><label>Partager avec les classes</label>${myClasses().map(c => `<label class="choice"><input type="checkbox" data-rc="${esc(c.id)}" ${(r.classIds || []).includes(c.id) ? 'checked' : ''}> ${esc(c.name)}</label>`).join('') || '<p class="sm mut">Aucune classe.</p>'}</div>
    <label class="choice"><input type="checkbox" id="rs-p" ${r.private ? 'checked' : ''}> Réservée aux professeurs (les élèves ne la voient que si elle est partagée avec leur classe)</label>
    <div class="row"><button class="btn p" id="rs-ok">Enregistrer</button>${id ? '<button type="button" class="btn r" id="rs-del">Supprimer</button>' : ''}<span class="sm mut" id="rs-st"></span></div></form>`, { wide: true });
  const fillCh = () => { const m = S.manuals[$('#rs-m', b).value]; $('#rs-ch', b).innerHTML = '<option value="">—</option>' + (m ? m.chapters.map(c => `<option value="${esc(c.id)}" ${c.id === r.chId ? 'selected' : ''}>${esc(c.title)}</option>`).join('') : ''); };
  fillCh(); $('#rs-m', b).onchange = fillCh;
  b.querySelector('form').onsubmit = async e => {
    e.preventDefault(); const btn = $('#rs-ok', b); btn.disabled = true;
    const data = { title: $('#rs-t', b).value.trim(), cat: $('#rs-c', b).value, manualId: $('#rs-m', b).value || null, chId: $('#rs-ch', b).value || null, text: $('#rs-x', b).value, url: safeUrl($('#rs-u', b).value) || '', classIds: $$('[data-rc]:checked', b).map(x => x.dataset.rc), private: $('#rs-p', b).checked, owner: r.owner || S.uid, schoolId: r.schoolId || curSchool(), hidden: !!r.hidden, updatedAt: now(), assetId: r.assetId || null, contentType: r.contentType || '' };
    if ($('#rs-u', b).value.trim() && !data.url) { btn.disabled = false; return toast('Le lien doit commencer par https://', 'err'); }
    const f = $('#rs-f', b) && $('#rs-f', b).files[0], rid = id || nid(), oldAsset = r.assetId;
    if (f) { $('#rs-st', b).textContent = 'Envoi du fichier…'; try { const a = await S.assets.upload(f, { kind: 'res', resId: rid, onProgress: x => { $('#rs-st', b).textContent = 'Envoi du fichier… ' + Math.round(100 * x) + ' %'; } }); data.assetId = a.id; data.contentType = a.contentType || f.type; } catch (er) { btn.disabled = false; $('#rs-st', b).textContent = ''; return toast('Envoi impossible : ' + (er.message || er.code), 'err'); } }
    if (await W('resources/' + rid, data)) { if (f && oldAsset) S.assets.delete(oldAsset).catch(() => {}); closeModal(); toast('Ressource enregistrée'); } else btn.disabled = false;
  };
  const del = $('#rs-del', b); del && (del.onclick = async () => { if (await ask('Supprimer', `Supprimer « ${r.title} » ?`, 'Supprimer', true)) { if (await W('resources/' + id, null, 'delete') && r.assetId) S.assets.delete(r.assetId).catch(() => {}); closeModal(); } });
}
function shareResource(id) {
  const r = S.resources[id];
  const b = modal('Partager « ' + r.title + ' »', `<p class="sm mut">Cochez les classes qui reçoivent la ressource. « Masquer pour la classe » la cache aux élèves de cette classe sans la supprimer.</p>
   <table><tbody>${myClasses().map(c => `<tr><td><label class="choice" style="margin:0"><input type="checkbox" data-rc="${esc(c.id)}" ${(r.classIds || []).includes(c.id) ? 'checked' : ''}> ${esc(c.name)}</label></td><td><label class="choice" style="margin:0"><input type="checkbox" data-hr="${esc(c.id)}" ${(c.hiddenRes || []).includes(id) ? 'checked' : ''}> Masquer pour la classe</label></td></tr>`).join('')}</tbody></table>
   <label class="choice"><input type="checkbox" id="sh-msg" checked> Prévenir les élèves par message</label>
   <div class="row" style="margin-top:12px"><button class="btn p" id="sh-ok">Enregistrer le partage</button><button class="btn" id="sh-ext">Teams / Classroom</button></div>`);
  $('#sh-ok', b).onclick = async () => {
    const cids = $$('[data-rc]:checked', b).map(x => x.dataset.rc), added = cids.filter(c => !(r.classIds || []).includes(c));
    await W('resources/' + id, { classIds: cids }, 'update');
    for (const x of $$('[data-hr]', b)) { const c = S.classes[x.dataset.hr], s = new Set(c.hiddenRes || []); const had = s.has(id); if (x.checked !== had) { x.checked ? s.add(id) : s.delete(id); await W('classes/' + x.dataset.hr, { hiddenRes: [...s] }, 'update'); } }
    if ($('#sh-msg', b).checked) for (const c of added) await W('msgs/' + nid(), { classId: c, from: S.uid, at: now(), kind: r.cat === 'corrige' ? 'corrige' : 'doc', text: `Nouvelle ressource : ${r.title}`, resId: id });
    closeModal(); toast('Partage enregistré');
  };
  $('#sh-ext', b).onclick = () => shareBox(`${CAT[r.cat]} : ${r.title}`);
}

// ---------- Préparation des cours ----------
view('prof:preparation', main => {
  const pk = chapterPicker('pp-', { all: true });
  const mid = S.draft['pp-m'] && accessibleManuals().has(S.draft['pp-m']) ? S.draft['pp-m'] : (staffManuals()[0] || [])[0];
  const m = S.manuals[mid]; const cid = S.draft['pp-c'] && m && m.chapters.some(c => c.id === S.draft['pp-c']) ? S.draft['pp-c'] : m && (m.chapters[0] || {}).id;
  const res = Object.entries(S.resources).map(([id, r]) => ({ id, ...r })).filter(r => r.manualId === mid && r.chId === cid);
  const exs = Object.entries(S.exercises).filter(([, e]) => e.manualId === mid && e.chId === cid).sort((a, b) => (a[1].order || 0) - (b[1].order || 0));
  main.innerHTML = `${editNote()}<div class="hd"><h1>Préparation des cours</h1></div>
  ${m ? `<div class="sheet" style="margin-bottom:16px">${pk.html}</div>
  <div class="g2">
   <div class="sheet margin stack"><div class="row"><h2 style="margin:0" class="sp">${esc(chTitle(mid, cid))}</h2><button class="btn s" id="pp-open">Ouvrir dans le manuel</button><button class="btn s" id="pp-plan">Planifier</button></div>
     ${['prep', 'corrige', 'synthese', 'methodo', 'remediation', 'video'].map(cat => { const l = res.filter(r => r.cat === cat); return `<div><div class="row"><h3 class="sp" style="margin:6px 0">${esc(CAT[cat])}s</h3><button class="btn s" data-add="${cat}">+ Ajouter</button></div>${l.map(r => `<div class="row sm" style="${r.hidden ? 'opacity:.55' : ''}"><a href="#preparation" data-res="${esc(r.id)}" class="sp">${esc(r.title)}</a><button class="btn s" data-ed="${esc(r.id)}">Modifier</button><button class="btn s" data-sh="${esc(r.id)}">Partager</button></div>`).join('') || '<p class="sm mut" style="margin:0">Aucune.</p>'}</div>`; }).join('')}
   </div>
   <div class="sheet stack"><div class="row"><h2 class="sp" style="margin:0">Exercices et corrigés</h2><button class="btn s p" id="pp-ex">+ Exercice</button></div>
     <p class="sm mut">${exs.length} exercice(s) · cartes MemoryLab comprises. Les réponses ne sont visibles des élèves qu'après correction ou partage.</p>
     ${exs.map(([id, e]) => `<div class="ex"><span class="pill n lv">${e.type === 'carte' ? 'Carte MemoryLab' : esc(LV[e.level] || '')}</span><div class="q">${esc(e.q)}</div><div class="ans sm">${esc(e.type === 'qcm' ? (e.choices || [])[e.correct] : e.answer)}</div>${e.expl ? `<div class="sm mut">${esc(e.expl)}</div>` : ''}<div class="row" style="margin-top:6px"><button class="btn s" data-ee="${esc(id)}">Modifier</button></div></div>`).join('') || '<div class="empty">Aucun exercice.</div>'}
   </div>
  </div>` : '<div class="empty">Aucun manuel disponible : activez une licence professeur dans la Bibliothèque.</div>'}`;
  if (!m) return;
  pk.bind();
  $('#pp-open').onclick = () => openReader(mid, m.chapters.findIndex(c => c.id === cid), 0);
  $('#pp-plan').onclick = () => planForm({ mid, cid });
  $$('[data-add]').forEach(b => b.onclick = () => resourceForm(null, { cat: b.dataset.add, manualId: mid, chId: cid, private: ['prep', 'corrige'].includes(b.dataset.add) }));
  $$('[data-res]').forEach(a => a.onclick = e => { e.preventDefault(); openResource(a.dataset.res); });
  $$('[data-ed]').forEach(b => b.onclick = () => resourceForm(b.dataset.ed));
  $$('[data-sh]').forEach(b => b.onclick = () => shareResource(b.dataset.sh));
  $('#pp-ex').onclick = () => exerciseForm(null, { manualId: mid, chId: cid });
  $$('[data-ee]').forEach(b => b.onclick = () => exerciseForm(b.dataset.ee));
});
function exerciseForm(id, preset = {}) {
  const e = id ? S.exercises[id] : { type: 'court', level: 2, choices: ['', '', ''], correct: 0, ...preset };
  const b = modal(id ? "Modifier l'exercice" : 'Nouvel exercice', `<form class="stack">
    <div class="g2"><div><label for="ef-t">Type</label><select id="ef-t">${[['court', 'Réponse courte'], ['qcm', 'Choix multiple'], ['carte', 'Carte MemoryLab']].map(([k, l]) => `<option value="${k}" ${e.type === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div><label for="ef-l">Niveau</label><select id="ef-l">${[1, 2, 3].map(l => `<option value="${l}" ${e.level === l ? 'selected' : ''}>${esc(LV[l])}</option>`).join('')}</select></div></div>
    <div><label for="ef-q">Question (ou recto de la carte)</label><textarea id="ef-q" style="min-height:70px" required>${esc(e.q)}</textarea></div>
    <div id="ef-a"><label for="ef-ans">Réponse(s) acceptée(s), séparées par ;</label><input id="ef-ans" value="${esc(e.answer)}" placeholder="3/4 ; 0,75"></div>
    <div id="ef-c"><label>Propositions (cochez la bonne)</label>${[0, 1, 2, 3].map(k => `<div class="row" style="margin-bottom:6px"><input type="radio" name="ef-ok" value="${k}" ${+e.correct === k ? 'checked' : ''} aria-label="Bonne réponse"><input data-ch="${k}" value="${esc((e.choices || [])[k] || '')}" placeholder="Proposition ${k + 1}" style="flex:1"></div>`).join('')}</div>
    <div><label for="ef-x">Explication (montrée après la correction)</label><input id="ef-x" value="${esc(e.expl)}"></div>
    <div class="row"><button class="btn p">Enregistrer</button>${id ? '<button type="button" class="btn r" id="ef-del">Supprimer</button>' : ''}</div></form>`);
  const sync = () => { const t = $('#ef-t', b).value; $('#ef-a', b).style.display = t === 'qcm' ? 'none' : ''; $('#ef-c', b).style.display = t === 'qcm' ? '' : 'none'; };
  sync(); $('#ef-t', b).onchange = sync;
  b.querySelector('form').onsubmit = async ev => {
    ev.preventDefault(); const t = $('#ef-t', b).value;
    const choices = $$('[data-ch]', b).map(x => x.value.trim()); const okk = +((b.querySelector('[name=ef-ok]:checked') || {}).value || 0);
    const kept = choices.map((c, k) => ({ c, k })).filter(x => x.c);
    const data = { ...e, type: t, level: +$('#ef-l', b).value, q: $('#ef-q', b).value.trim(), answer: $('#ef-ans', b).value.trim(), choices: kept.map(x => x.c), correct: Math.max(0, kept.findIndex(x => x.k === okk)), expl: $('#ef-x', b).value.trim(), owner: e.owner || S.uid, order: e.order || now() };
    if (t === 'qcm' && kept.length < 2) return toast('Il faut au moins deux propositions.', 'err');
    if (t !== 'qcm' && !data.answer) return toast('Indiquez la réponse.', 'err');
    if (await saveExercise(id || nid(), data)) { closeModal(); toast('Exercice enregistré'); }
  };
  const del = $('#ef-del', b); del && (del.onclick = async () => { if (await ask('Supprimer', 'Supprimer cet exercice ?', 'Supprimer', true)) { await deleteExercise(id); closeModal(); } });
}

// ---------- Devoirs, tâches, évaluations ----------
view('prof:taches', main => tasksView(main, false));
view('prof:evaluations', main => tasksView(main, true));
function tasksView(main, evals) {
  const fc = S.draft.tc || '', cl = myClasses();
  const list = Object.entries(S.tasks).map(([id, t]) => ({ id, ...t })).filter(t => cl.some(c => c.id === t.classId) && (!fc || t.classId === fc) && (evals ? t.kind === 'eval' : t.kind !== 'eval')).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  main.innerHTML = `${editNote()}<div class="hd"><div><h1>${evals ? 'Évaluations' : 'Devoirs et tâches'}</h1><p class="mut" style="margin:0">${evals ? 'Tests en ligne, collectifs ou individuels, avec résultats, PDF imprimable et export pour Skore.' : 'Gestionnaire des tâches attribuées à vos classes.'}</p></div><div class="sp"></div>
   <select id="tc" style="width:auto" data-live="1">${classOpts(fc, true)}</select><button class="btn p" id="t-new">${evals ? 'Nouvelle évaluation' : 'Nouveau devoir'}</button></div>
  ${list.length ? `<div class="sheet"><table class="stack"><thead><tr><th>Titre</th><th>Classe</th><th>Type</th><th>Période</th><th class="n">Rendus</th><th class="n">Moyenne</th><th></th></tr></thead><tbody>${list.map(t => { const s = taskStats(t, t.id); const st = t.start && t.start > now() ? '<span class="pill w">programmé</span>' : t.due && t.due < now() ? '<span class="pill n">clôturé</span>' : '<span class="pill g">en cours</span>';
    return `<tr><td><b>${esc(t.title)}</b> ${st}</td><td>${esc((S.classes[t.classId] || {}).name || '')}</td><td class="sm">${esc(KIND[t.kind] || '')}${t.diff ? ' · différencié' : ''}</td><td class="sm">${t.start ? esc(fmtDT(t.start)) + ' → ' : ''}${esc(fmtDT(t.due))}</td><td class="n">${s.done.length}/${s.mem.length}</td><td class="n">${s.avg === null ? '—' : s.avg + ' %'}</td>
    <td><div class="row"><button class="btn s p" data-tk="${esc(t.id)}">Suivi</button><button class="btn s" data-te="${esc(t.id)}">Modifier</button></div></td></tr>`; }).join('')}</tbody></table></div>` : `<div class="empty">${evals ? 'Aucune évaluation.' : 'Aucun devoir.'}</div>`}`;
  $('#tc').onchange = e => { S.draft.tc = e.target.value; render(); };
  $('#t-new').onclick = () => taskForm(null, { kind: evals ? 'eval' : 'standard', classId: fc });
  $$('[data-tk]').forEach(b => b.onclick = () => taskDetail(b.dataset.tk));
  $$('[data-te]').forEach(b => b.onclick = () => taskForm(b.dataset.te));
}
function taskForm(id, preset = {}) {
  const t = id ? S.tasks[id] : { kind: 'standard', levels: [1, 2, 3], instant: false, n: 8, ...preset };
  if (!myClasses().length) return toast("Créez d'abord une classe.", 'err');
  const kinds = t.kind === 'eval' ? ['eval'] : ['standard', 'adaptatif', 'complement', 'remediation'];
  const b = modal(id ? 'Modifier' : (t.kind === 'eval' ? 'Nouvelle évaluation' : 'Nouveau devoir'), `<form class="stack">
    <div class="g2"><div><label for="tf-ti">Titre</label><input id="tf-ti" required value="${esc(t.title)}"></div><div><label for="tf-c">Classe</label><select id="tf-c">${classOpts(t.classId)}</select></div></div>
    <div class="g2"><div><label for="tf-k">Type</label><select id="tf-k">${kinds.map(k => `<option value="${k}" ${t.kind === k ? 'selected' : ''}>${esc(KIND[k])}</option>`).join('')}</select></div>
     <div><label for="tf-m">Manuel</label><select id="tf-m">${staffManuals().map(([mid, m]) => `<option value="${esc(mid)}" ${t.manualId === mid ? 'selected' : ''}>${esc(m.title)}</option>`).join('')}</select></div></div>
    <div><label for="tf-ch">Chapitre</label><select id="tf-ch"></select></div>
    <div id="tf-exw"><label>Exercices</label><div class="row sm" style="margin-bottom:6px"><button type="button" class="btn s" data-sel="all">Tout</button>${[1, 2, 3].map(l => `<button type="button" class="btn s" data-sel="${l}">Niveau ${l}</button>`).join('')}<button type="button" class="btn s" data-sel="none">Aucun</button></div><div id="tf-ex" style="max-height:260px;overflow:auto"></div></div>
    <div id="tf-nw"><label for="tf-n">Nombre de questions du parcours adaptatif</label><input type="number" id="tf-n" min="3" max="30" value="${esc(t.n || 8)}"></div>
    <label class="choice"><input type="checkbox" id="tf-d" ${t.diff ? 'checked' : ''}> Différenciation : chaque élève reçoit les exercices de son niveau (réglé dans la classe)</label>
    <label class="choice" id="tf-iw"><input type="checkbox" id="tf-i" ${t.instant ? 'checked' : ''}> Correction immédiate question par question</label>
    ${t.kind === 'eval' ? `<label class="choice"><input type="checkbox" id="tf-col" ${t.collective !== false ? 'checked' : ''}> Évaluation collective (toute la classe)</label><label class="choice"><input type="checkbox" id="tf-sc" ${t.showCorrection ? 'checked' : ''}> Montrer la correction aux élèves</label>` : ''}
    <div id="tf-ow"><label>Élèves concernés (vide = toute la classe)</label><div id="tf-only" style="max-height:180px;overflow:auto"></div></div>
    <div class="g2"><div><label for="tf-s">Début (programmer)</label><input type="datetime-local" id="tf-s" value="${esc(toLocalInput(t.start))}"></div><div><label for="tf-e">Échéance</label><input type="datetime-local" id="tf-e" value="${esc(toLocalInput(t.due))}"></div></div>
    <label class="choice"><input type="checkbox" id="tf-msg" ${id ? '' : 'checked'}> Prévenir la classe par message</label>
    <div class="row"><button class="btn p">Enregistrer</button>${id ? '<button type="button" class="btn r" id="tf-del">Supprimer</button>' : ''}</div></form>`, { wide: true });
  const fillCh = () => { const m = S.manuals[$('#tf-m', b).value]; $('#tf-ch', b).innerHTML = m ? m.chapters.map(c => `<option value="${esc(c.id)}" ${c.id === t.chId ? 'selected' : ''}>${esc(c.title)}</option>`).join('') : ''; fillEx(); };
  const fillEx = () => {
    const mid = $('#tf-m', b).value, cid = $('#tf-ch', b).value, ids = exOf(mid, cid);
    $('#tf-ex', b).innerHTML = ids.map(x => { const e = S.exercises[x]; return `<label class="choice"><input type="checkbox" data-x="${esc(x)}" data-l="${e.level}" ${!t.exIds || !t.exIds.length || t.exIds.includes(x) ? 'checked' : ''}> <span class="pill n">N${e.level}</span> <span class="sm">${esc(e.q)}</span></label>`; }).join('') || '<p class="sm mut">Aucun exercice dans ce chapitre. Ajoutez-en dans « Préparation ».</p>';
  };
  const fillOnly = () => { const cid = $('#tf-c', b).value; $('#tf-only', b).innerHTML = membersOf(cid).map(u => `<label class="choice"><input type="checkbox" data-o="${esc(u)}" ${(t.only || []).includes(u) ? 'checked' : ''}> ${esc(nameOf(u))}</label>`).join('') || '<p class="sm mut">Aucun élève dans cette classe.</p>'; };
  const sync = () => { const k = $('#tf-k', b).value; $('#tf-exw', b).style.display = k === 'adaptatif' ? 'none' : ''; $('#tf-nw', b).style.display = k === 'adaptatif' ? '' : 'none'; $('#tf-iw', b).style.display = k === 'eval' || k === 'adaptatif' ? 'none' : ''; const col = $('#tf-col', b); $('#tf-ow', b).style.display = col && col.checked ? 'none' : ''; };
  fillCh(); fillOnly(); sync();
  $('#tf-m', b).onchange = fillCh; $('#tf-ch', b).onchange = () => { t.exIds = null; fillEx(); }; $('#tf-c', b).onchange = fillOnly; $('#tf-k', b).onchange = sync; const col = $('#tf-col', b); col && (col.onchange = sync);
  $$('[data-sel]', b).forEach(x => x.onclick = () => $$('[data-x]', b).forEach(c => { c.checked = x.dataset.sel === 'all' || (x.dataset.sel !== 'none' && c.dataset.l === x.dataset.sel); }));
  b.querySelector('form').onsubmit = async e => {
    e.preventDefault(); const kind = $('#tf-k', b).value;
    const data = { ...t, title: $('#tf-ti', b).value.trim(), classId: $('#tf-c', b).value, kind, manualId: $('#tf-m', b).value, chId: $('#tf-ch', b).value, exIds: kind === 'adaptatif' ? [] : $$('[data-x]:checked', b).map(x => x.dataset.x), n: +$('#tf-n', b).value || 8, diff: $('#tf-d', b).checked, instant: $('#tf-i', b).checked, start: fromLocalInput($('#tf-s', b).value), due: fromLocalInput($('#tf-e', b).value), only: ($('#tf-col', b) && $('#tf-col', b).checked) ? [] : $$('[data-o]:checked', b).map(x => x.dataset.o), owner: t.owner || S.uid, createdAt: t.createdAt || now() };
    if ($('#tf-col', b)) data.collective = $('#tf-col', b).checked; if ($('#tf-sc', b)) data.showCorrection = $('#tf-sc', b).checked;
    if (!data.manualId || !data.chId) return toast('Choisissez un manuel et un chapitre.', 'err');
    if (kind !== 'adaptatif' && !data.exIds.length) return toast('Choisissez au moins un exercice.', 'err');
    if (data.start && data.due && data.due < data.start) return toast("L'échéance est avant le début.", 'err');
    const tid = id || nid();
    if (await W('tasks/' + tid, data)) {
      if ($('#tf-msg', b).checked) W('msgs/' + nid(), { classId: data.classId, from: S.uid, at: now(), kind: 'msg', text: `${KIND[kind]} : « ${data.title} »${data.due ? ' — pour le ' + fmtDT(data.due) : ''}${data.start && data.start > now() ? ' (disponible le ' + fmtDT(data.start) + ')' : ''}` });
      closeModal(); toast('Enregistré');
    }
  };
  const del = $('#tf-del', b); del && (del.onclick = async () => { if (await ask('Supprimer', `Supprimer « ${t.title} » ? Les résultats déjà rendus restent dans les dossiers des élèves mais ne seront plus affichés.`, 'Supprimer', true)) W('tasks/' + id, null, 'delete'); });
}
function taskDetail(tid) {
  const t = S.tasks[tid]; if (!t) return; const s = taskStats(t, tid);
  const ids = t.kind === 'adaptatif' ? [] : (t.exIds || []);
  const b = modal(t.title, `<p class="row"><span class="pill">${esc(KIND[t.kind])}</span><span class="pill n">${esc((S.classes[t.classId] || {}).name || '')}</span><span class="pill n">${s.done.length}/${s.mem.length} rendus</span>${s.avg !== null ? `<span class="pill g">moyenne ${s.avg} %</span>` : ''}</p>
   <div class="row" style="margin-bottom:12px">${t.kind === 'eval' ? `<button class="btn ${t.showCorrection ? 'on' : ''}" id="td-sc">${t.showCorrection ? 'Correction visible' : 'Montrer la correction'}</button><button class="btn" id="td-pdf">Télécharger le PDF imprimable</button><button class="btn" id="td-sk">Export Skore</button>` : ''}<button class="btn" id="td-csv">Exporter les résultats (CSV)</button></div>
   <div class="scroll"><table class="stack"><thead><tr><th>Élève</th><th>Statut</th><th class="n">Score</th><th>Modifier le résultat</th><th></th></tr></thead><tbody>${s.mem.map(u => { const r = resultOf(u, tid);
     return `<tr><td>${esc(nameOf(u))}</td><td>${r ? `<span class="pill g">rendu ${esc(fmtD(r.at))}</span>` : t.due && t.due < now() ? '<span class="pill r">non rendu</span>' : '<span class="pill w">à faire</span>'}</td><td class="n">${r ? `${esc(scoreOf(r))}/${esc(r.max)}${r.adjusted !== undefined ? ' <span class="pill n">ajusté</span>' : ''}` : '—'}</td>
     <td>${r ? `<div class="row"><input type="number" step="0.5" min="0" max="${esc(r.max)}" value="${esc(scoreOf(r))}" data-adj="${esc(u)}" style="width:90px" aria-label="Score"><button class="btn s" data-adjok="${esc(u)}">OK</button></div>` : ''}</td>
     <td><div class="row">${r ? `<button class="btn s" data-see="${esc(u)}">Réponses</button>` : ''}<button class="btn s" data-rw="${esc(u)}">★</button></div></td></tr>`; }).join('')}</tbody></table></div>
   ${ids.length ? `<h3 style="margin-top:16px">Réussite par question</h3>${ids.map((x, i) => { const e = S.exercises[x]; if (!e) return ''; const n = s.done.filter(u => ((resultOf(u, tid).items || {})[x] || {}).ok).length; return `<div class="sm"><div class="row"><span class="sp">${i + 1}. ${esc(e.q)}</span><span>${n}/${s.done.length}</span></div><div class="bar"><i style="width:${pct(n, s.done.length)}%"></i></div></div>`; }).join('')}` : ''}`, { wide: true });
  $$('[data-adjok]', b).forEach(x => x.onclick = async () => { const u = x.dataset.adjok, v = +$(`[data-adj="${u}"]`, b).value; if (isNaN(v)) return; if (await W('work/' + u, { results: { [tid]: { adjusted: v, adjustedBy: S.uid } } }, 'update')) toast('Résultat modifié'); });
  $$('[data-see]', b).forEach(x => x.onclick = () => { const r = resultOf(x.dataset.see, tid); Object.entries(r.items || {}).forEach(([id, it]) => { S.draft['sv:' + id] = it.a; }); modal(nameOf(x.dataset.see) + ' — ' + t.title, Object.entries(r.items || {}).map(([id, it], i) => exHTML(id, 'sv:' + id, { num: i + 1, result: it.ok, disabled: true, showAnswer: true })).join(''), { wide: true }); });
  $$('[data-rw]', b).forEach(x => x.onclick = () => rewardForm(x.dataset.rw));
  const sc = $('#td-sc', b); sc && (sc.onclick = async () => { const on = !t.showCorrection; await W('tasks/' + tid, { showCorrection: on }, 'update');
    // la correction rendue visible ouvre les réponses de ces exercices à la classe
    for (const x of (t.exIds || [])) if (S.exbase[x] && S.exbase[x].type !== 'carte') await W('answers/' + x, { shared: on ? S.db.arrayUnion(t.classId) : S.db.arrayRemove(t.classId) }, 'update');
    closeModal(); if (!t.showCorrection) W('msgs/' + nid(), { classId: t.classId, from: S.uid, at: now(), kind: 'corrige', text: `La correction de « ${t.title} » est disponible dans tes résultats.` }); });
  const pdf = $('#td-pdf', b); pdf && (pdf.onclick = () => evalPdf(tid));
  const sk = $('#td-sk', b); sk && (sk.onclick = () => skoreExport(tid));
  $('#td-csv', b).onclick = () => download(`resultats-${t.title.replace(/[^\w-]+/g, '_')}.csv`, toCSV([['Nom', 'Prénom', 'Classe', 'Score', 'Maximum', 'Pourcentage', 'Rendu le'], ...s.mem.map(u => { const p = S.profiles[u], r = resultOf(u, tid); return [p.last, p.first, (S.classes[t.classId] || {}).name, r ? scoreOf(r) : '', r ? r.max : '', r ? pct(scoreOf(r), r.max) : '', r ? new Date(r.at).toLocaleString('fr-BE') : '']; })]));
}
function skoreExport(tid) {
  const t = S.tasks[tid], s = taskStats(t, tid);
  const b = modal('Export pour Skore', `<p class="sm mut">Convertit les résultats sur le total de votre carnet de notes, puis produit un CSV à encoder ou importer dans Skore (Smartschool). L'envoi direct vers Skore n'est pas possible depuis cette page : il demande une connexion officielle à Smartschool.</p>
   <div class="g2"><div><label for="sk-t">Noter sur</label><input type="number" id="sk-t" value="20" min="1"></div><div><label for="sk-r">Arrondi</label><select id="sk-r"><option value="0.5">au demi-point</option><option value="1">à l'unité</option><option value="0.1">au dixième</option></select></div></div>
   <label class="choice"><input type="checkbox" id="sk-abs" checked> Marquer « abs » les élèves qui n'ont rien rendu</label>
   <div id="sk-p" style="margin-top:12px"></div><button class="btn p" id="sk-go">Télécharger le CSV</button>`);
  const calc = () => { const tot = +$('#sk-t', b).value || 20, rd = +$('#sk-r', b).value; return s.mem.map(u => { const r = resultOf(u, tid), p = S.profiles[u]; const v = r && r.max ? Math.round(scoreOf(r) / r.max * tot / rd) * rd : null; return [p.last, p.first, v === null ? ($('#sk-abs', b).checked ? 'abs' : '') : String(+v.toFixed(2)).replace('.', ','), tot]; }); };
  const prev = () => { $('#sk-p', b).innerHTML = `<table><tbody>${calc().slice(0, 8).map(r => `<tr><td>${esc(r[0])} ${esc(r[1])}</td><td class="n">${esc(r[2])} / ${esc(r[3])}</td></tr>`).join('')}</tbody></table>`; };
  prev(); ['#sk-t', '#sk-r', '#sk-abs'].forEach(x => $(x, b).onchange = prev);
  $('#sk-go', b).onclick = () => download(`skore-${t.title.replace(/[^\w-]+/g, '_')}.csv`, toCSV([['Nom', 'Prénom', 'Résultat', 'Sur'], ...calc()]));
}
async function evalPdf(tid) {
  const t = S.tasks[tid];
  try { await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'); } catch { return toast("Le générateur de PDF n'a pas pu être chargé.", 'err'); }
  const { jsPDF } = window.jspdf; const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W2 = 210, M = 18; let y = 20;
  const txt = (s, size = 11, style = 'normal') => { doc.setFont('helvetica', style); doc.setFontSize(size); const lines = doc.splitTextToSize(stripMath(s), W2 - 2 * M); lines.forEach(l => { if (y > 280) { doc.addPage(); y = 20; } doc.text(l, M, y); y += size * .45; }); };
  txt(t.title, 16, 'bold'); y += 2;
  txt(`${(S.classes[t.classId] || {}).name || ''} · ${(S.manuals[t.manualId] || {}).title || ''} · ${chTitle(t.manualId, t.chId)}`, 10);
  y += 4; txt('Nom : ______________________   Prénom : ____________________   Date : ___________', 10); y += 6;
  const ids = t.exIds && t.exIds.length ? t.exIds : exOf(t.manualId, t.chId);
  ids.forEach((id, i) => {
    const e = S.exercises[id]; if (!e) return;
    if (y > 250) { doc.addPage(); y = 20; }
    txt(`${i + 1}. ${e.q}`, 11, 'bold'); y += 1;
    if (e.type === 'qcm') (e.choices || []).forEach(c => { if (y > 280) { doc.addPage(); y = 20; } doc.rect(M + 2, y - 3.5, 4, 4); doc.setFont('helvetica', 'normal'); doc.text(stripMath(c), M + 9, y); y += 7; });
    else { doc.setDrawColor(170); for (let k = 0; k < 2; k++) { y += 7; doc.line(M, y, W2 - M, y); } y += 3; }
    y += 4;
  });
  doc.setFontSize(8); doc.text('Abaque — ' + new Date().toLocaleDateString('fr-BE'), M, 290);
  await download(`evaluation-${t.title.replace(/[^\w-]+/g, '_')}.pdf`, doc.output('blob'));
}

// ---------- Résultats ----------
view('prof:suivi', main => {
  const cl = myClasses(), cid = S.draft.sc && S.classes[S.draft.sc] ? S.draft.sc : (cl[0] || {}).id;
  const tasks = Object.entries(S.tasks).filter(([, t]) => t.classId === cid).sort((a, b) => (a[1].createdAt || 0) - (b[1].createdAt || 0));
  const mem = cid ? membersOf(cid) : [];
  main.innerHTML = `<div class="hd"><div><h1>Résultats</h1><p class="mut" style="margin:0">Pourcentage par élève et par tâche. Cliquez sur un élève pour son suivi détaillé.</p></div><div class="sp"></div><select id="sc" style="width:auto" data-live="1">${classOpts(cid)}</select></div>
  ${!cid ? '<div class="empty">Aucune classe.</div>' : !tasks.length || !mem.length ? '<div class="empty">Pas encore de résultats pour cette classe.</div>' :
  `<div class="sheet scroll"><table><thead><tr><th>Élève</th>${tasks.map(([, t]) => `<th class="n" title="${esc(t.title)}">${esc(t.title.slice(0, 16))}</th>`).join('')}<th class="n">Moyenne</th></tr></thead><tbody>${mem.map(u => { const ps = tasks.map(([tid]) => { const r = resultOf(u, tid); return r && r.max ? pct(scoreOf(r), r.max) : null; }); const ok = ps.filter(p => p !== null);
    return `<tr><td><a href="#suivi" data-st="${esc(u)}">${esc(nameOf(u))}</a></td>${ps.map(p => `<td class="n" style="background:${cellColor(p)}">${p === null ? '—' : p + ' %'}</td>`).join('')}<td class="n"><b>${ok.length ? Math.round(ok.reduce((a, b) => a + b, 0) / ok.length) + ' %' : '—'}</b></td></tr>`; }).join('')}</tbody></table></div>`}`;
  const sc = $('#sc'); sc && (sc.onchange = e => { S.draft.sc = e.target.value; render(); });
  $$('[data-st]').forEach(a => a.onclick = e => { e.preventDefault(); studentDetail(a.dataset.st); });
});

// ---------- Communication ----------
function messageForm(pre = {}) {
  const cl = myClasses();
  const b = modal('Nouveau message', `<form class="stack">
    <div><label for="mf-c">Destinataire</label><select id="mf-c">${cl.map(c => `<optgroup label="${esc(c.name)}"><option value="c:${esc(c.id)}" ${pre.classId === c.id ? 'selected' : ''}>Toute la classe ${esc(c.name)}</option>${membersOf(c.id).map(u => `<option value="u:${esc(u)}" ${pre.to === u ? 'selected' : ''}>${esc(nameOf(u))}</option>`).join('')}</optgroup>`).join('')}</select></div>
    <div><label for="mf-t">Message</label><textarea id="mf-t" required></textarea></div>
    <div><label for="mf-r">Joindre une ressource (facultatif)</label><select id="mf-r"><option value="">Aucune</option>${Object.entries(S.resources).map(([id, r]) => `<option value="${esc(id)}">${esc(CAT[r.cat] || '')} · ${esc(r.title)}</option>`).join('')}</select></div>
    <p class="sm mut">Un message à toute la classe est visible par ses élèves. Un message personnel n'est visible que par l'élève et les professeurs.</p>
    <button class="btn p">Envoyer</button></form>`);
  b.querySelector('form').onsubmit = async e => {
    e.preventDefault(); const [k, v] = $('#mf-c', b).value.split(':'), text = $('#mf-t', b).value.trim(), resId = $('#mf-r', b).value || null; if (!text) return;
    let ok;
    if (k === 'c') { ok = await W('msgs/' + nid(), { classId: v, from: S.uid, at: now(), kind: resId ? 'doc' : 'msg', text, resId }); if (ok && resId) { const r = S.resources[resId]; if (!(r.classIds || []).includes(v)) await W('resources/' + resId, { classIds: [...(r.classIds || []), v] }, 'update'); } }
    else { ok = await upsert('work/' + v, { dm: { [nid()]: { from: S.uid, at: now(), text, resId, kind: resId ? 'doc' : 'msg' } } }, !!S.work[v]); if (ok && resId) { const r = S.resources[resId], sc = studentClassIds(v).find(c => myClasses().some(x => x.id === c)); if (sc && !(r.classIds || []).includes(sc)) await W('resources/' + resId, { classIds: [...(r.classIds || []), sc] }, 'update'); } }
    if (ok) { closeModal(); toast('Message envoyé'); }
  };
}
view('prof:messages', main => {
  const cl = myClasses(), ids = new Set(cl.map(c => c.id));
  const sent = Object.entries(S.msgs).filter(([, m]) => ids.has(m.classId)).map(([id, m]) => ({ id, ...m }));
  const dms = []; Object.entries(S.work).forEach(([u, w]) => Object.entries(w.dm || {}).forEach(([id, m]) => { if (m.from === S.uid) dms.push({ id, ...m, direct: true, toUid: u }); }));
  const all = [...sent, ...dms].sort((a, b) => b.at - a.at).slice(0, 80);
  main.innerHTML = `${editNote()}<div class="hd"><div><h1>Communication</h1><p class="mut" style="margin:0">Messages, documents, corrigés, annotations et récompenses.</p></div><div class="sp"></div><button class="btn p" id="ms-new">Nouveau message</button></div>
  <div class="stack" style="max-width:860px">${all.map(m => `<div class="card"><div class="row">${avatar(m.from)}<div class="sp"><b>${esc(nameOf(m.from))}</b> → <b>${m.direct ? esc(nameOf(m.toUid)) : esc((S.classes[m.classId] || {}).name || '')}</b> <span class="sm mut">${esc(fmtDT(m.at))}</span></div>${!m.direct ? `<button class="btn s r" data-del="${esc(m.id)}">Supprimer</button>` : ''}</div><p style="margin:8px 0 0;white-space:pre-wrap">${esc(m.text)}</p></div>`).join('') || '<div class="empty">Aucun message envoyé.</div>'}</div>`;
  $('#ms-new').onclick = () => messageForm({});
  $$('[data-del]').forEach(b => b.onclick = async () => { if (await ask('Supprimer le message', 'Le message disparaîtra pour les élèves.', 'Supprimer', true)) W('msgs/' + b.dataset.del, null, 'delete'); });
});

// ---------- Agenda, horaire, planification ----------
const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi'];
function agenda() { const a = S.priv.agenda || {}; return { tt: { ...(a.tt || {}) }, events: { ...(a.events || {}) }, plans: { ...(a.plans || {}) } }; }
const saveAgenda = a => W(privPath('agenda'), a);
function planForm(pre = {}) {
  const a = agenda(), p = pre.id ? a.plans[pre.id] : { date: now() + DAY, ...pre };
  const b = modal(pre.id ? 'Modifier la leçon' : 'Planifier une leçon', `<form class="stack">
   <div class="g2"><div><label for="pl-d">Date</label><input type="date" id="pl-d" required value="${esc(new Date(p.date || now()).toISOString().slice(0, 10))}"></div><div><label for="pl-c">Classe</label><select id="pl-c">${classOpts(p.classId)}</select></div></div>
   <div class="g2"><div><label for="pl-m">Manuel</label><select id="pl-m">${staffManuals().map(([id, m]) => `<option value="${esc(id)}" ${p.mid === id ? 'selected' : ''}>${esc(m.title)}</option>`).join('')}</select></div><div><label for="pl-ch">Chapitre</label><select id="pl-ch"></select></div></div>
   <div><label for="pl-n">Objectifs et déroulement</label><textarea id="pl-n">${esc(p.notes)}</textarea></div>
   <div class="row"><button class="btn p">Enregistrer</button>${pre.id ? '<button type="button" class="btn r" id="pl-del">Supprimer</button>' : ''}</div></form>`);
  const fill = () => { const m = S.manuals[$('#pl-m', b).value]; $('#pl-ch', b).innerHTML = m ? m.chapters.map(c => `<option value="${esc(c.id)}" ${c.id === p.cid ? 'selected' : ''}>${esc(c.title)}</option>`).join('') : ''; };
  fill(); $('#pl-m', b).onchange = fill;
  b.querySelector('form').onsubmit = e => { e.preventDefault(); const A = agenda(); A.plans[pre.id || nid()] = { date: new Date($('#pl-d', b).value + 'T08:00').getTime(), classId: $('#pl-c', b).value, mid: $('#pl-m', b).value, cid: $('#pl-ch', b).value, notes: $('#pl-n', b).value, done: !!p.done }; saveAgenda(A).then(ok => { if (ok) { closeModal(); toast('Leçon planifiée'); } }); };
  const d = $('#pl-del', b); d && (d.onclick = () => { const A = agenda(); delete A.plans[pre.id]; saveAgenda(A); closeModal(); });
}
view('prof:agenda', main => {
  const tab = S.draft.agTab || 'horaire', a = agenda();
  const wk = S.draft.wk || 0; const mon = new Date(); mon.setHours(0, 0, 0, 0); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7) + wk * 7);
  main.innerHTML = `<div class="hd"><h1>Agenda et horaire</h1></div><div class="tabs">${[['horaire', 'Horaire'], ['agenda', 'Agenda'], ['plan', 'Planification des leçons']].map(([k, l]) => `<button class="btn ${tab === k ? 'on' : ''}" data-ag="${k}">${l}</button>`).join('')}</div><div id="agb"></div>`;
  $$('[data-ag]').forEach(b => b.onclick = () => { S.draft.agTab = b.dataset.ag; render(); });
  const box = $('#agb');
  if (tab === 'horaire') {
    box.innerHTML = `<p class="sm mut">Cliquez sur une case pour y placer un cours. Votre horaire est privé.</p><div class="sheet scroll"><div class="tt"><div class="h"></div>${DAYS.map(d => `<div class="h">${d}</div>`).join('')}
      ${Array.from({ length: 9 }, (_, p) => `<div class="h">${p + 1}e h</div>${[1, 2, 3, 4, 5].map(d => { const c = a.tt[d + '-' + p]; return `<div class="c ${c ? 'f' : ''}" data-tt="${d}-${p}" role="button" tabindex="0">${c ? `<b>${esc((S.classes[c.classId] || {}).name || c.label || '')}</b><div>${esc(c.room || '')}</div>` : ''}</div>`; }).join('')}`).join('')}</div></div>`;
    $$('[data-tt]', box).forEach(cell => cell.onclick = cell.onkeydown = ev => {
      if (ev.type === 'keydown' && ev.key !== 'Enter') return;
      const k = cell.dataset.tt, c = a.tt[k] || {};
      const b = modal(`${DAYS[+k.split('-')[0] - 1]} · ${+k.split('-')[1] + 1}e heure`, `<form class="stack"><div><label for="tt-c">Classe</label><select id="tt-c"><option value="">Autre (texte libre)</option>${classOpts(c.classId)}</select></div><div><label for="tt-l">Libellé</label><input id="tt-l" value="${esc(c.label)}" placeholder="Ex. réunion, remédiation"></div><div><label for="tt-r">Local</label><input id="tt-r" value="${esc(c.room)}"></div><div class="row"><button class="btn p">Enregistrer</button><button type="button" class="btn r" id="tt-x">Vider la case</button></div></form>`);
      b.querySelector('form').onsubmit = e => { e.preventDefault(); const A = agenda(), v = { classId: $('#tt-c', b).value, label: $('#tt-l', b).value.trim(), room: $('#tt-r', b).value.trim() }; if (v.classId || v.label) A.tt[k] = v; else delete A.tt[k]; saveAgenda(A); closeModal(); };
      $('#tt-x', b).onclick = () => { const A = agenda(); delete A.tt[k]; saveAgenda(A); closeModal(); };
    });
  } else if (tab === 'agenda') {
    const days = Array.from({ length: 7 }, (_, i) => new Date(mon.getTime() + i * DAY));
    const cl = new Set(myClasses().map(c => c.id));
    box.innerHTML = `<div class="row" style="margin-bottom:12px"><button class="btn" data-w="-1">← Semaine précédente</button><b class="sp" style="text-align:center">Semaine du ${esc(mon.toLocaleDateString('fr-BE', { day: 'numeric', month: 'long' }))}</b><button class="btn" data-w="1">Semaine suivante →</button><button class="btn p" id="ev-new">Ajouter un événement</button></div>
     <div class="stack">${days.map(d => { const s = d.getTime(), e = s + DAY;
       const evs = Object.entries(a.events).filter(([, x]) => x.date >= s && x.date < e).map(([id, x]) => `<div class="row sm"><span class="pill">${esc(new Date(x.date).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' }))}</span><span class="sp">${esc(x.title)}${x.classId ? ' · ' + esc((S.classes[x.classId] || {}).name || '') : ''}</span><button class="btn s r" data-evx="${esc(id)}">×</button></div>`);
       const pls = Object.entries(a.plans).filter(([, x]) => x.date >= s && x.date < e).map(([id, x]) => `<div class="row sm"><span class="pill g">leçon</span><a href="#agenda" class="sp" data-pl="${esc(id)}">${esc((S.classes[x.classId] || {}).name || '')} · ${esc(chTitle(x.mid, x.cid))}</a></div>`);
       const tks = Object.values(S.tasks).filter(t => cl.has(t.classId) && t.due >= s && t.due < e).map(t => `<div class="row sm"><span class="pill w">échéance</span><span>${esc(t.title)} · ${esc((S.classes[t.classId] || {}).name || '')}</span></div>`);
       const items = [...evs, ...pls, ...tks];
       return `<div class="card"><b>${esc(d.toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'long' }))}</b>${items.join('') || '<p class="sm mut" style="margin:4px 0 0">—</p>'}</div>`; }).join('')}</div>`;
    $$('[data-w]', box).forEach(b => b.onclick = () => { S.draft.wk = wk + +b.dataset.w; render(); });
    $$('[data-evx]', box).forEach(b => b.onclick = () => { const A = agenda(); delete A.events[b.dataset.evx]; saveAgenda(A); });
    $$('[data-pl]', box).forEach(x => x.onclick = e => { e.preventDefault(); planForm({ id: x.dataset.pl }); });
    $('#ev-new', box).onclick = () => { const b = modal('Nouvel événement', `<form class="stack"><div><label for="ev-t">Titre</label><input id="ev-t" required></div><div class="g2"><div><label for="ev-d">Date et heure</label><input type="datetime-local" id="ev-d" required value="${esc(toLocalInput(mon.getTime() + 8 * 3600000))}"></div><div><label for="ev-c">Classe</label><select id="ev-c"><option value="">Aucune</option>${classOpts('')}</select></div></div><button class="btn p">Ajouter</button></form>`);
      b.querySelector('form').onsubmit = e => { e.preventDefault(); const A = agenda(); A.events[nid()] = { title: $('#ev-t', b).value.trim(), date: fromLocalInput($('#ev-d', b).value), classId: $('#ev-c', b).value }; saveAgenda(A); closeModal(); }; };
  } else {
    const pls = Object.entries(a.plans).map(([id, p]) => ({ id, ...p })).sort((x, y) => x.date - y.date);
    box.innerHTML = `<div class="row" style="margin-bottom:12px"><p class="sm mut sp" style="margin:0">Organisez vos apprentissages : une leçon = une classe, un chapitre, une date.</p><button class="btn p" id="pl-new">Planifier une leçon</button></div>
     ${pls.length ? `<div class="sheet"><table class="stack"><thead><tr><th>Date</th><th>Classe</th><th>Chapitre</th><th>Notes</th><th></th></tr></thead><tbody>${pls.map(p => `<tr style="${p.done ? 'opacity:.55' : ''}"><td>${esc(fmtD(p.date))}</td><td>${esc((S.classes[p.classId] || {}).name || '')}</td><td>${esc(chTitle(p.mid, p.cid))}</td><td class="sm">${esc((p.notes || '').slice(0, 80))}</td><td><div class="row"><label class="choice" style="margin:0"><input type="checkbox" data-done="${esc(p.id)}" ${p.done ? 'checked' : ''}> Faite</label><button class="btn s" data-pe="${esc(p.id)}">Modifier</button><button class="btn s" data-po="${esc(p.id)}">Manuel</button></div></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Aucune leçon planifiée.</div>'}`;
    $('#pl-new', box).onclick = () => planForm({});
    $$('[data-done]', box).forEach(x => x.onchange = () => { const A = agenda(); A.plans[x.dataset.done].done = x.checked; saveAgenda(A); });
    $$('[data-pe]', box).forEach(x => x.onclick = () => planForm({ id: x.dataset.pe }));
    $$('[data-po]', box).forEach(x => x.onclick = () => { const p = a.plans[x.dataset.po]; const m = S.manuals[p.mid]; if (m) openReader(p.mid, Math.max(0, m.chapters.findIndex(c => c.id === p.cid)), 0); });
  }
});

// ============================================================
// Espace administrateur
// ============================================================
const ROLE_L = { admin: 'Administrateur', prof: 'Professeur', eleve: 'Élève', parent: 'Parent', attente: 'En attente' };
// rôle : document roles/ (seul l'administrateur l'écrit) + fiche publique des enseignants
async function setRole(u, role) {
  if (!(await W('roles/' + u, { role, approved: true, by: S.uid, at: now() }))) return false;
  const p = S.profiles[u] || {};
  if (role === 'prof' || role === 'admin') await W('staff/' + u, { first: p.first || '', last: p.last || '', color: p.color || colorFor(u), role });
  else if (S.staff[u]) await W('staff/' + u, null, 'delete');
  return true;
}
function pendingList() {
  return Object.keys(S.profiles).filter(u => u !== S.uid).filter(u => { const r = baseRole(u), p = S.profiles[u]; return r === 'attente' || (p.requestedRole === 'prof' && r === 'eleve'); });
}
view('admin:accueil', main => {
  const us = Object.keys(S.profiles), by = r => us.filter(u => baseRole(u) === r).length, pend = pendingList();
  main.innerHTML = `<div class="hd"><div><p class="hand" style="margin:0">Bonjour ${esc(me().first)} !</p><h1>Administration</h1></div></div>
  ${pend.length ? `<div class="note" style="margin-bottom:16px">${pend.length} demande(s) à valider. <a href="#roles">Voir les demandes</a></div>` : ''}
  <div class="grid">${[['Écoles', Object.keys(S.schools).length, 'ecoles'], ['Élèves', by('eleve'), 'utilisateurs'], ['Parents', by('parent'), 'utilisateurs'], ['Professeurs', by('prof'), 'utilisateurs'], ['Administrateurs', by('admin') + (S.isOwner ? 0 : 0), 'utilisateurs'], ['Classes', Object.keys(S.classes).length, 'aclasses'], ['Manuels', Object.keys(S.manuals).length, 'manuels'], ['Exercices', Object.keys(S.exercises).length, 'manuels'], ["Codes d'activation", Object.keys(S.codesecret).length, 'codes']].map(([l, n, h]) => `<a class="card" href="#${h}" style="text-decoration:none;color:inherit"><div class="mut sm">${l}</div><div style="font-size:34px;font-weight:600;line-height:1.1">${n}</div></a>`).join('')}</div>
  <div class="sheet margin stack" style="margin-top:18px"><h2>Mise en route</h2><ol>
   <li>Importez vos manuels dans <a href="#manuels">Manuels (import)</a> (texte structuré et, si vous voulez, le PDF du livre).</li>
   <li>Donnez l'adresse du site aux élèves et aux professeurs : chacun crée son compte (adresse e-mail ou Google). Tout nouveau compte est <b>élève</b>.</li>
   <li>Validez les demandes de rôle professeur dans <a href="#roles">Rôles et demandes</a>.</li>
   <li>Les professeurs créent leurs classes et donnent le code aux élèves. Les manuels non gratuits se débloquent par la classe ou par un <a href="#codes">code d'activation</a>.</li></ol></div>`;
});
view('admin:ecoles', main => {
  main.innerHTML = `<div class="hd"><h1>Écoles</h1><div class="sp"></div><button class="btn p" id="e-new">Ajouter une école</button></div>
  <div class="stack">${Object.entries(S.schools).map(([id, s]) => `<div class="sheet margin row"><div class="sp"><h3 style="margin:0">${esc(s.name)}</h3><p class="sm mut" style="margin:0">${Object.values(S.classes).filter(c => c.schoolId === id).length} classe(s) · ${Object.values(S.profiles).filter(p => (p.schoolIds || []).includes(id)).length} membre(s)</p></div>
    <select data-acc="${esc(id)}" style="width:auto" aria-label="Inscription"><option value="ouvert" ${s.access !== 'validation' ? 'selected' : ''}>Inscription libre</option><option value="validation" ${s.access === 'validation' ? 'selected' : ''}>Inscription validée par un administrateur</option></select>
    <button class="btn s" data-ren="${esc(id)}">Renommer</button><button class="btn s r" data-del="${esc(id)}">Supprimer</button></div>`).join('') || '<div class="empty">Aucune école.</div>'}</div>`;
  $('#e-new').onclick = () => { const b = modal('Ajouter une école', `<form><label for="en">Nom</label><input id="en" required><div class="row" style="margin-top:12px"><button class="btn p">Ajouter</button></div></form>`); b.querySelector('form').onsubmit = async e => { e.preventDefault(); const id = nid(); if (await W('schools/' + id, { name: $('#en', b).value.trim(), access: 'ouvert', createdAt: now() })) { const p = me(); await W('profiles/' + S.uid, { schoolIds: [...new Set([...(p.schoolIds || []), id])] }, 'update'); closeModal(); } }; };
  $$('[data-acc]').forEach(s => s.onchange = () => W('schools/' + s.dataset.acc, { access: s.value }, 'update'));
  $$('[data-ren]').forEach(x => x.onclick = () => { const b = modal('Renommer', `<form><input id="rn" value="${esc(S.schools[x.dataset.ren].name)}"><div class="row" style="margin-top:12px"><button class="btn p">Enregistrer</button></div></form>`); b.querySelector('form').onsubmit = e => { e.preventDefault(); W('schools/' + x.dataset.ren, { name: $('#rn', b).value.trim() }, 'update'); closeModal(); }; });
  $$('[data-del]').forEach(x => x.onclick = async () => { const id = x.dataset.del; if (Object.values(S.classes).some(c => c.schoolId === id)) return toast("Supprimez d'abord les classes de cette école.", 'err'); if (await ask('Supprimer', `Supprimer « ${S.schools[id].name} » ?`, 'Supprimer', true)) W('schools/' + id, null, 'delete'); });
});
view('admin:utilisateurs', main => {
  const f = S.draft.uf || (S.draft.uf = { tab: 'tous', q: '' }), sch = curSchool();
  const list = Object.keys(S.profiles).filter(u => {
    const r = baseRole(u), p = S.profiles[u];
    if (f.tab === 'prof' && !['prof', 'admin'].includes(r)) return false; if (f.tab === 'eleve' && r !== 'eleve') return false; if (f.tab === 'parent' && r !== 'parent') return false;
    if (f.tab === 'ecole' && !(p.schoolIds || []).includes(sch)) return false;
    return !f.q || nameOf(u).toLowerCase().includes(f.q.toLowerCase());
  }).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  main.innerHTML = `<div class="hd"><h1>Utilisateurs</h1><div class="sp"></div><button class="btn" id="u-csv">Exporter la liste (CSV)</button></div>
  <div class="row" style="margin-bottom:12px"><div class="tabs" style="margin:0">${[['tous', 'Tous'], ['ecole', "De l'école active"], ['prof', 'Enseignants'], ['eleve', 'Élèves'], ['parent', 'Parents']].map(([k, l]) => `<button class="btn ${f.tab === k ? 'on' : ''}" data-ut="${k}">${l}</button>`).join('')}</div><input id="u-q" placeholder="Rechercher un nom" value="${esc(f.q)}" style="max-width:260px" data-live="1"></div>
  <div class="sheet"><table class="stack"><thead><tr><th>Nom</th><th>Rôle</th><th>Écoles</th><th>Classes</th><th>Inscrit le</th><th></th></tr></thead><tbody>${list.map(u => { const p = S.profiles[u], r = baseRole(u), own = u === S.uid && S.isOwner;
    return `<tr><td><div class="row">${avatar(u)}<b>${esc(nameOf(u))}</b>${u === S.uid ? ' <span class="pill n">vous</span>' : ''}</div></td>
    <td>${own ? '<span class="pill">Propriétaire · administrateur</span>' : `<select data-role="${esc(u)}" style="width:auto">${['eleve', 'parent', 'prof', 'admin'].map(x => `<option value="${x}" ${r === x ? 'selected' : ''}>${ROLE_L[x]}</option>`).join('')}${r === 'attente' ? '<option selected value="attente">En attente</option>' : ''}</select>`}</td>
    <td class="sm">${(p.schoolIds || []).map(s => S.schools[s] ? esc(S.schools[s].name) : '').filter(Boolean).join(', ') || '—'}</td>
    <td class="sm">${(p.classIds || []).map(c => S.classes[c] ? `<span class="pill">${esc(S.classes[c].name)}</span>` : '').join(' ') || '—'}</td>
    <td class="sm">${esc(fmtD(p.createdAt))}</td>
    <td>${own ? `<button class="btn s" data-lic="${esc(u)}">Licences (${licList(u).length})</button>` : `<div class="row"><button class="btn s" data-lic="${esc(u)}">Licences (${licList(u).length})</button><button class="btn s" data-rms="${esc(u)}">Retirer de l'école</button><button class="btn s r" data-del="${esc(u)}">Supprimer</button></div>`}</td></tr>`; }).join('')}</tbody></table></div>
  <p class="sm mut">Le rôle est vérifié par les règles de sécurité de la base : un élève ne peut pas se donner lui-même un autre rôle.</p>`;
  $$('[data-ut]').forEach(b => b.onclick = () => { f.tab = b.dataset.ut; render(); });
  $('#u-q').oninput = e => { f.q = e.target.value; clearTimeout(S._uq); S._uq = setTimeout(() => { render(); setTimeout(() => { const x = $('#u-q'); x && (x.focus(), x.setSelectionRange(x.value.length, x.value.length)); }, 30); }, 400); };
  $$('[data-role]').forEach(s => s.onchange = async () => { const u = s.dataset.role; if (s.value === 'attente') return; if (await setRole(u, s.value)) { if (S.profiles[u].requestedRole) W('profiles/' + u, { requestedRole: null }, 'update'); toast('Rôle modifié'); } });
  $$('[data-lic]').forEach(b => b.onclick = () => userLicenses(b.dataset.lic));
  $$('[data-rms]').forEach(b => b.onclick = async () => { const u = b.dataset.rms, p = S.profiles[u], sch2 = curSchool(); if (!(await ask("Retirer de l'école", `${nameOf(u)} n'aura plus accès à ${(S.schools[sch2] || {}).name || "l'école"} ni à ses classes.`, 'Retirer', true))) return; const ids = (p.schoolIds || []).filter(x => x !== sch2); W('profiles/' + u, { schoolIds: ids, curSchool: ids[0] || null, classIds: (p.classIds || []).filter(c => (S.classes[c] || {}).schoolId !== sch2) }, 'update'); });
  $$('[data-del]').forEach(b => b.onclick = async () => { const u = b.dataset.del; if (!(await ask('Supprimer le compte', `Le profil, le rôle et tous les résultats de ${nameOf(u)} seront supprimés définitivement. Ses notes et annotations privées restent dans son espace personnel (il peut les effacer en supprimant lui-même son compte).`, 'Supprimer définitivement', true))) return; await W('work/' + u, null, 'delete'); for (const k of Object.keys(S.lic[u] || {})) await revokeLicense(u, k); if (S.staff[u]) await W('staff/' + u, null, 'delete'); await W('roles/' + u, null, 'delete'); await W('profiles/' + u, null, 'delete'); toast("Compte supprimé. Le compte de connexion se supprime dans la console Firebase (Authentication)."); });
  $('#u-csv').onclick = () => download('utilisateurs.csv', toCSV([['Nom', 'Prénom', 'Rôle', 'Écoles', 'Classes'], ...list.map(u => { const p = S.profiles[u]; return [p.last, p.first, ROLE_L[baseRole(u)] || '', (p.schoolIds || []).map(s => (S.schools[s] || {}).name).filter(Boolean).join(', '), (p.classIds || []).map(c => (S.classes[c] || {}).name).filter(Boolean).join(', ')]; })]));
});
function userLicenses(uid) {
  const draw = () => { const l = licList(uid); const box = modal('Licences de ' + nameOf(uid), l.length ? `<table class="stack"><thead><tr><th>Manuel</th><th>Type</th><th>Validité</th><th></th></tr></thead><tbody>${l.map(x => `<tr><td>${esc(S.manuals[x.mid].title)}</td><td>${x.type === 'prof' ? 'Professeur' : 'Élève'}${x.legacy ? ' <span class="pill n">ancienne</span>' : ''}</td><td class="sm">${x.ok ? (x.until ? "jusqu'au " + esc(new Date(x.until).toLocaleDateString('fr-BE')) : 'sans limite') : 'expirée'}</td><td><button class="btn s r" data-rv="${esc(x.k)}">Retirer</button></td></tr>`).join('')}</tbody></table>` : '<p class="mut">Aucune licence.</p>');
    $$('[data-rv]', box).forEach(x => x.onclick = async () => { if (await revokeLicense(uid, x.dataset.rv)) { toast('Licence retirée'); setTimeout(draw, 300); } }); };
  draw();
}
view('admin:roles', main => {
  const pend = pendingList();
  const staff = Object.keys(S.profiles).filter(u => ['prof', 'admin'].includes(baseRole(u)));
  main.innerHTML = `<div class="hd"><h1>Rôles et demandes</h1></div>
  <div class="sheet margin stack"><h2>Demandes à valider</h2>${pend.map(u => { const p = S.profiles[u], r = baseRole(u); return `<div class="row">${avatar(u)}<div class="sp"><b>${esc(nameOf(u))}</b><div class="sm mut">${r === 'attente' ? 'Nouvelle inscription' : 'Demande le rôle professeur'} · ${esc(fmtD(p.requestedAt || p.createdAt))}</div></div>
    ${r === 'attente' ? (p.requestedRole === 'parent' ? `<button class="btn s p" data-ok="${esc(u)}" data-r="parent">Accepter comme parent</button>` : `<button class="btn s p" data-ok="${esc(u)}" data-r="eleve">Accepter comme élève</button>`) : ''}${p.requestedRole === 'prof' ? `<button class="btn s p" data-ok="${esc(u)}" data-r="prof">Accepter comme professeur</button>` : ''}<button class="btn s r" data-no="${esc(u)}">Refuser</button></div>`; }).join('') || '<p class="mut">Aucune demande en attente.</p>'}</div>
  <div class="sheet stack" style="margin-top:16px"><h2>Équipe pédagogique</h2><table class="stack"><thead><tr><th>Nom</th><th>Rôle</th><th>Classes</th><th></th></tr></thead><tbody>${staff.map(u => `<tr><td>${esc(nameOf(u))}</td><td>${esc(ROLE_L[baseRole(u)])}</td><td class="sm">${Object.values(S.classes).filter(c => c.teacherUid === u).map(c => esc(c.name)).join(', ') || '—'}</td><td>${u === S.uid && S.isOwner ? '' : `<select data-role="${esc(u)}" style="width:auto">${['eleve', 'parent', 'prof', 'admin'].map(x => `<option value="${x}" ${baseRole(u) === x ? 'selected' : ''}>${ROLE_L[x]}</option>`).join('')}</select>`}</td></tr>`).join('')}</tbody></table></div>`;
  $$('[data-ok]').forEach(b => b.onclick = async () => { const u = b.dataset.ok; if (await setRole(u, b.dataset.r)) { W('profiles/' + u, { requestedRole: null }, 'update'); toast(nameOf(u) + ' : ' + ROLE_L[b.dataset.r]); } });
  $$('[data-no]').forEach(b => b.onclick = async () => { const u = b.dataset.no, r = baseRole(u); if (r === 'attente') { if (await ask('Refuser', `Refuser l'inscription de ${nameOf(u)} ? Son profil sera supprimé.`, 'Refuser', true)) { await W('roles/' + u, null, 'delete'); W('profiles/' + u, null, 'delete'); } } else W('profiles/' + u, { requestedRole: null }, 'update'); });
  $$('[data-role]').forEach(s => s.onchange = () => setRole(s.dataset.role, s.value));
});

// ---------- Import des manuels ----------
view('admin:manuels', main => {
  const d = S.draft;
  main.innerHTML = `<div class="hd"><div><h1>Manuels</h1><p class="mut" style="margin:0">Importez le contenu de vos manuels : chapitres, pages, exercices, cartes MemoryLab, synthèses et vidéos.</p></div></div>
  <div class="sheet margin stack" style="margin-bottom:16px"><h2>Importer un PDF (fiche ou livre)</h2>
   ${S.assets ? `<p class="sm mut">Le PDF élève s'affiche dans le manuel avec annotations, notes et rapporteur. Le PDF corrigé (même mise en page) apparaît quand un professeur clique sur « Réponses », et pour les élèves quand il partage les réponses avec leur classe.</p>
   <div class="g2"><div><label for="pi-pdf">PDF élève (vierge)</label><input type="file" id="pi-pdf" accept="application/pdf"></div><div><label for="pi-ans">PDF corrigé (facultatif)</label><input type="file" id="pi-ans" accept="application/pdf"></div></div>
   <div class="g2"><div><label for="pi-t">Titre</label><input id="pi-t" placeholder="Repris du nom du fichier si vide"></div><div><label for="pi-l">Niveau</label><input id="pi-l" placeholder="Ex. 3e secondaire"></div></div>
   <div class="row"><div><label for="pi-c">Couleur</label><input type="color" id="pi-c" value="#1f5fbf"></div><label class="choice" style="margin-top:28px"><input type="checkbox" id="pi-f"> Gratuit (sans code)</label></div>
   <div><label for="pi-ch">Chapitres (facultatif, un par ligne : « Titre : 1-4 »)</label><textarea id="pi-ch" style="min-height:70px" placeholder="Laisser vide : tout le PDF forme un seul chapitre"></textarea></div>
   <div class="row"><button class="btn p" id="pi-go">Importer le PDF</button><span id="pi-st" class="sm mut"></span></div>` : '<p class="mut">Chargement…</p>'}
  </div>
  <div class="g2">
   <div class="sheet stack"><h2>${d.impId ? 'Remplacer le contenu de « ' + esc((S.manuals[d.impId] || {}).title) + ' »' : 'Importer un manuel'}</h2>
    <div class="row"><input type="file" id="im-f" accept=".txt,.md,text/plain,text/markdown" style="flex:1"><button class="btn" id="im-ex">Charger l'exemple</button><button class="btn" id="im-help">Format</button></div>
    <textarea id="im-t" style="min-height:320px;font-family:ui-monospace,Menlo,monospace;font-size:14px" placeholder="# Titre du manuel&#10;## Chapitre&#10;### Page&#10;Texte…&#10;? [1] Question = réponse">${esc(d.impText || '')}</textarea>
    ${S.assets ? `<div><label for="im-pdf">PDF du livre (facultatif, 20 Mo maximum)</label><input type="file" id="im-pdf" accept="application/pdf"><p class="sm mut" style="margin:4px 0 0">Avec un PDF, indiquez sous chaque chapitre la ligne « pages: 3-10 » : les pages du livre s'affichent alors dans le manuel, avec annotations et rapporteur.</p></div>` : ''}
    <div class="row"><button class="btn" id="im-prev">Prévisualiser</button><button class="btn p" id="im-go">Importer</button>${d.impId ? '<button class="btn" id="im-cancel">Annuler le remplacement</button>' : ''}</div>
    <div id="im-out"></div></div>
   <div class="sheet stack"><h2>Manuels importés</h2>${Object.entries(S.manuals).map(([id, m]) => `<div class="card"><div class="row"><div style="width:90px">${coverHTML(id, m)}</div><div class="sp"><b>${esc(m.title)}</b><div class="sm mut">${(m.chapters || []).length} chapitre(s) · ${Object.values(S.exercises).filter(e => e.manualId === id).length} exercice(s)${m.assetId ? ' · PDF' : ''}${m.answerAssetId ? ' + corrigé' : ''} · ${m.free ? 'gratuit' : 'sur code ou par la classe'}</div></div></div>
     <div class="row" style="margin-top:8px"><button class="btn s" data-op="${esc(id)}">Ouvrir</button><button class="btn s" data-me="${esc(id)}">Paramètres</button><button class="btn s" data-re="${esc(id)}">Remplacer le contenu</button><button class="btn s" data-ax="${esc(id)}">Ajouter des exercices</button><button class="btn s r" data-md="${esc(id)}">Supprimer</button></div></div>`).join('') || '<div class="empty">Aucun manuel.</div>'}</div>
  </div>`;
  const ta = $('#im-t');
  ta.oninput = () => { d.impText = ta.value; };
  $('#im-f').onchange = async e => { const f = e.target.files[0]; if (f) { ta.value = d.impText = await f.text(); preview(); } };
  $('#im-ex').onclick = () => { ta.value = d.impText = SAMPLE; preview(); };
  $('#im-help').onclick = formatHelp;
  $('#im-prev').onclick = preview;
  const cc = $('#im-cancel'); cc && (cc.onclick = () => { d.impId = null; render(); });
  $('#im-go').onclick = () => importManual(d.impId);
  const pig = $('#pi-go'); pig && (pig.onclick = importPdfManual);
  $$('[data-op]').forEach(b => b.onclick = () => openReader(b.dataset.op));
  $$('[data-me]').forEach(b => b.onclick = () => manualMeta(b.dataset.me));
  $$('[data-re]').forEach(b => b.onclick = () => { d.impId = b.dataset.re; d.impText = ''; render(); toast('Collez le nouveau contenu puis cliquez sur Importer.'); });
  $$('[data-ax]').forEach(b => b.onclick = () => addExercisesText(b.dataset.ax));
  $$('[data-md]').forEach(b => b.onclick = () => deleteManual(b.dataset.md));
  if (d.impText) preview();
  function preview() {
    const { M, errs } = parseManual(ta.value);
    $('#im-out').innerHTML = `${errs.length ? `<div class="note r">${errs.map(esc).join('<br>')}</div>` : ''}<p><b>${esc(M.title)}</b> · ${esc(M.level || 'niveau non précisé')} · ${M.free ? 'gratuit' : 'verrouillé'}</p>
     <table><thead><tr><th>Chapitre</th><th class="n">Pages</th><th class="n">Exercices</th><th class="n">Cartes</th><th class="n">Ressources</th></tr></thead><tbody>${M.chapters.map(c => `<tr><td>${esc(c.title)}${c.pdf ? ` <span class="pill n">PDF p. ${c.pdf[0]}–${c.pdf[1]}</span>` : ''}</td><td class="n">${c.pages.length}</td><td class="n">${c.ex.length}</td><td class="n">${c.cards.length}</td><td class="n">${c.res.length}</td></tr>`).join('')}</tbody></table>`;
  }
});
function formatHelp() {
  modal("Format d'import", `<p>Un fichier texte, ligne par ligne :</p><table><tbody>
   ${[['# Titre', 'Titre du manuel (première ligne)'], ['niveau: 1re secondaire', 'Niveau affiché sur la couverture'], ['couleur: #1f5fbf', 'Couleur de la couverture'], ['gratuit: oui', 'Accessible sans code (sinon : par la classe ou un code)'], ['## Les fractions', 'Nouveau chapitre'], ['pages: 3-10', 'Pages du PDF pour ce chapitre'], ['### Découvrir', 'Nouvelle page du chapitre'], ['Texte, - listes, **gras**, $\\frac12$', 'Contenu de la page (formules LaTeX entre $…$)'], ['! Important', 'Encadré'], ['? [2] Question = réponse ; autre', 'Exercice à réponse courte, niveau 1, 2 ou 3, plusieurs réponses acceptées'], ['?qcm [1] Question | a | *b | c', 'Choix multiple : * devant la bonne réponse'], ['> Explication', "Explication de l'exercice précédent"], ['carte: recto :: verso', 'Carte MemoryLab'], ['synthese: Titre :: texte', 'Synthèse (aussi : methode, remediation, preparation, corrige)'], ['video: Titre | https://…', 'Vidéo pédagogique (lien)']].map(([a, b]) => `<tr><td><code>${esc(a)}</code></td><td class="sm">${esc(b)}</td></tr>`).join('')}</tbody></table>`, { wide: true });
}
async function importManual(existing) {
  const ta = $('#im-t'), out = $('#im-out'), go = $('#im-go');
  const { M, errs } = parseManual(ta.value);
  if (!M.chapters.length) return toast('Aucun chapitre trouvé (lignes « ## »).', 'err');
  if (errs.length && !(await ask('Avertissements', errs.length + " ligne(s) n'ont pas pu être lues. Importer quand même ?", 'Importer'))) return;
  const pdfFile = $('#im-pdf') && $('#im-pdf').files[0];
  const old = existing ? S.manuals[existing] : null;
  if ((pdfFile || (old && old.assetId)) && !M.chapters.some(c => c.pdf)) toast('Un PDF est joint, mais aucun chapitre n\'a de ligne « pages: a-b » : le texte sera affiché à la place.', 'err');
  go.disabled = true; const st = t => { out.innerHTML = `<p class="hand">${esc(t)}</p>`; };
  try {
    let assetId = old ? old.assetId || null : null;
    const mid = existing || nid();
    if (pdfFile) { st('Envoi du PDF…'); const a = await S.assets.upload(pdfFile, { kind: 'manual', manualId: mid, onProgress: x => st('Envoi du PDF… ' + Math.round(100 * x) + ' %') }); if (old && old.assetId) S.assets.delete(old.assetId).catch(() => {}); assetId = a.id; }
    if (existing) { // on retire les exercices et ressources importés précédemment
      st('Nettoyage de l\'ancienne version…');
      for (const [id, e] of Object.entries(S.exbase)) if (e.manualId === mid && e.imported) await deleteExercise(id);
      for (const [id, r] of Object.entries(S.resources)) if (r.manualId === mid && r.imported) await W('resources/' + id, null, 'delete');
    }
    const oldCh = old ? old.chapters || [] : [];
    const chapters = M.chapters.map((c, i) => ({ id: (oldCh.find(o => o.title === c.title) || {}).id || ('c' + (i + 1) + '-' + nid().slice(0, 4)), title: c.title, pdf: c.pdf, nPages: c.pages.length }));
    let n = 0, total = M.chapters.reduce((a, c) => a + c.ex.length + c.cards.length + c.res.length + 1, 0);
    for (let i = 0; i < M.chapters.length; i++) {
      const c = M.chapters[i], cid = chapters[i].id;
      st(`Chapitre ${i + 1}/${M.chapters.length} : ${c.title} (${Math.round(100 * n / total)} %)`);
      const chap = { pages: c.pages.map(p => ({ title: p.title, blocks: p.blocks })) };
      if (JSON.stringify(chap).length > 240000) throw new Error(`Le chapitre « ${c.title} » est trop long : découpez-le en plusieurs chapitres.`);
      await W('chap/' + mid + '.' + cid, { ...chap, manualId: mid }); n++;
      for (let k = 0; k < c.ex.length; k++) { const e = c.ex[k]; await saveExercise(mid + '-' + cid + '-' + k, { manualId: mid, chId: cid, type: e.type, level: Math.max(1, Math.min(3, e.level || 2)), q: e.q, answer: e.answer || '', choices: e.choices || [], correct: e.correct || 0, expl: e.expl || '', order: k, imported: true }); n++; }
      for (let k = 0; k < c.cards.length; k++) { const e = c.cards[k]; await W('exercises/' + mid + '-' + cid + '-k' + k, { manualId: mid, chId: cid, type: 'carte', level: 1, q: e.front, answer: e.back, order: 1000 + k, imported: true }); n++; }
      for (let k = 0; k < c.res.length; k++) { const r = c.res[k]; await W('resources/' + mid + '-' + cid + '-r' + k, { title: r.title, cat: r.cat, manualId: mid, chId: cid, text: r.text || '', url: safeUrl(r.url) || '', classIds: [], private: ['prep', 'corrige'].includes(r.cat), owner: S.uid, schoolId: null, hidden: false, imported: true, updatedAt: now() }); n++; }
    }
    // pages des chapitres supprimés
    for (const o of oldCh) if (!chapters.some(c => c.id === o.id)) await W('chap/' + mid + '.' + o.id, null, 'delete');
    const ok = await W('manuals/' + mid, { title: M.title, level: M.level, color: M.color, free: M.free, assetId, kind: assetId ? 'pdf' : 'texte', chapters, createdAt: old ? old.createdAt || now() : now(), updatedAt: now(), by: S.uid });
    if (ok) { S.draft.impText = ''; S.draft.impId = null; toast('Manuel importé : ' + M.title); render(); }
  } catch (e) { console.warn(e); toast('Import interrompu : ' + (e.message || e.code), 'err'); out.innerHTML = ''; }
  go.disabled = false;
}
async function importPdfManual() {
  const f = $('#pi-pdf').files[0], fa = $('#pi-ans').files[0], st = t => { $('#pi-st').textContent = t; }, btn = $('#pi-go');
  if (!f) return toast('Choisissez le PDF élève.', 'err');
  btn.disabled = true;
  try {
    st('Lecture du PDF…'); const n = await pdfPageCount(f);
    if (fa) { const na = await pdfPageCount(fa); if (na !== n && !(await ask('Nombre de pages différent', `Le PDF élève a ${n} page(s) et le corrigé ${na}. Les pages sont associées par numéro. Continuer ?`, 'Continuer'))) { btn.disabled = false; st(''); return; } }
    const errs = [], chapters = [];
    $('#pi-ch').value.split('\n').map(l => l.trim()).filter(Boolean).forEach(l => {
      const m = l.match(/^(.+?)\s*:\s*(\d+)\s*(?:[-–à]\s*(\d+))?$/);
      if (!m) return errs.push(l);
      const a = +m[2], b = +(m[3] || m[2]);
      if (a < 1 || b > n || b < a) return errs.push(l + ` (pages 1 à ${n})`);
      chapters.push({ id: 'c' + (chapters.length + 1) + '-' + nid().slice(0, 4), title: m[1].trim(), pdf: [a, b], nPages: b - a + 1 });
    });
    if (errs.length) { btn.disabled = false; st(''); return toast('Lignes de chapitres illisibles : ' + errs.join(' ; '), 'err'); }
    const title = $('#pi-t').value.trim() || f.name.replace(/\.pdf$/i, '').replace(/[-_]+/g, ' ');
    if (!chapters.length) chapters.push({ id: 'c1-' + nid().slice(0, 4), title, pdf: [1, n], nPages: n });
    const mid = nid();
    st('Envoi du PDF élève…'); const a1 = await S.assets.upload(f, { kind: 'manual', manualId: mid, onProgress: x => st('Envoi du PDF élève… ' + Math.round(100 * x) + ' %') });
    let a2 = null; if (fa) { st('Envoi du corrigé…'); a2 = await S.assets.upload(fa, { kind: 'answers', manualId: mid, onProgress: x => st('Envoi du corrigé… ' + Math.round(100 * x) + ' %') }); }
    if (await W('manuals/' + mid, { title, level: $('#pi-l').value.trim(), color: $('#pi-c').value, free: $('#pi-f').checked, assetId: a1.id, answerAssetId: a2 ? a2.id : null, kind: 'pdf', chapters, createdAt: now(), updatedAt: now(), by: S.uid })) { toast('PDF importé : ' + title); render(); }
  } catch (e) { console.warn(e); toast('Import impossible : ' + (e.message || e.code || e), 'err'); }
  btn.disabled = false; st('');
}
function manualMeta(id) {
  const m = S.manuals[id];
  const b = modal('Paramètres du manuel', `<form class="stack"><div><label for="mm-t">Titre</label><input id="mm-t" value="${esc(m.title)}"></div><div class="g2"><div><label for="mm-l">Niveau</label><input id="mm-l" value="${esc(m.level)}"></div><div><label for="mm-c">Couleur</label><input type="color" id="mm-c" value="${esc(/^#[0-9a-f]{6}$/i.test(m.color || '') ? m.color : '#1f5fbf')}"></div></div>
   <label class="choice"><input type="checkbox" id="mm-f" ${m.free ? 'checked' : ''}> Gratuit : accessible à tous les élèves sans code</label>
   <div><label for="mm-s">École (vide = toutes)</label><select id="mm-s"><option value="">Toutes les écoles</option>${Object.entries(S.schools).map(([sid, s]) => `<option value="${esc(sid)}" ${m.schoolId === sid ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>
   ${m.assetId && S.assets ? `<div><label for="mm-a">PDF corrigé ${m.answerAssetId ? '(déjà joint : en choisir un autre le remplace)' : ''}</label><input type="file" id="mm-a" accept="application/pdf">${m.answerAssetId ? '<label class="choice"><input type="checkbox" id="mm-ax"> Retirer le corrigé</label>' : ''}</div>` : ''}
   <button class="btn p">Enregistrer</button></form>`);
  b.querySelector('form').onsubmit = async e => { e.preventDefault();
    const fa = $('#mm-a', b) && $('#mm-a', b).files[0], patch = {};
    if (fa) { try { toast('Envoi du corrigé…'); patch.answerAssetId = (await S.assets.upload(fa, { kind: 'answers', manualId: id })).id; if (m.answerAssetId) S.assets.delete(m.answerAssetId).catch(() => {}); } catch (er) { return toast('Envoi impossible : ' + (er.message || er.code), 'err'); } }
    else if ($('#mm-ax', b) && $('#mm-ax', b).checked) { patch.answerAssetId = null; S.assets.delete(m.answerAssetId).catch(() => {}); }
    W('manuals/' + id, { ...patch, title: $('#mm-t', b).value.trim(), level: $('#mm-l', b).value.trim(), color: $('#mm-c', b).value, free: $('#mm-f', b).checked, schoolId: $('#mm-s', b).value || null, updatedAt: now() }, 'update'); closeModal(); };
}
function addExercisesText(mid) {
  const m = S.manuals[mid];
  const b = modal('Ajouter des exercices', `<p class="sm mut">Même format que l'import (lignes « ? », « ?qcm », « carte: », « > »). Les exercices s'ajoutent au chapitre choisi, sans toucher au reste.</p>
   <label for="ax-c">Chapitre</label><select id="ax-c">${m.chapters.map(c => `<option value="${esc(c.id)}">${esc(c.title)}</option>`).join('')}</select>
   <label for="ax-t">Exercices</label><textarea id="ax-t" style="font-family:ui-monospace,monospace;font-size:14px;min-height:200px" placeholder="? [2] Calcule 3 × 4. = 12"></textarea><div class="row" style="margin-top:12px"><button class="btn p" id="ax-go">Ajouter</button></div>`);
  $('#ax-go', b).onclick = async () => {
    const { M, errs } = parseManual('## x\n' + $('#ax-t', b).value); const c = M.chapters[0]; const cid = $('#ax-c', b).value;
    if (errs.length) toast(errs[0], 'err'); if (!c || (!c.ex.length && !c.cards.length)) return toast('Aucun exercice reconnu.', 'err');
    let k = 0; const base = now();
    for (const e of c.ex) await saveExercise(nid(), { manualId: mid, chId: cid, type: e.type, level: e.level || 2, q: e.q, answer: e.answer || '', choices: e.choices || [], correct: e.correct || 0, expl: e.expl || '', order: base + k++, owner: S.uid });
    for (const e of c.cards) await W('exercises/' + nid(), { manualId: mid, chId: cid, type: 'carte', level: 1, q: e.front, answer: e.back, order: base + k++, owner: S.uid });
    closeModal(); toast(k + ' élément(s) ajouté(s)');
  };
}
async function deleteManual(id) {
  const m = S.manuals[id];
  if (!(await ask('Supprimer le manuel', `« ${m.title} », ses pages, ses exercices et ses ressources liées seront supprimés. Les résultats déjà enregistrés restent.`, 'Supprimer', true))) return;
  for (const c of m.chapters || []) await W('chap/' + id + '.' + c.id, null, 'delete');
  for (const [eid, e] of Object.entries(S.exbase)) if (e.manualId === id) await deleteExercise(eid);
  for (const a of [m.assetId, m.answerAssetId]) if (a && S.assets) await S.assets.delete(a).catch(() => {});
  for (const [rid, r] of Object.entries(S.resources)) if (r.manualId === id) await W('resources/' + rid, null, 'delete');
  for (const [h, c] of Object.entries(S.codesecret)) if (c.manualId === id) { await W('codes/' + h, null, 'delete'); await W('codesecret/' + h, null, 'delete'); }
  await W('manuals/' + id, null, 'delete'); toast('Manuel supprimé');
}

// ---------- Codes d'activation (licences) ----------
view('admin:codes', main => {
  const cl = S.claims || {}, groups = {};
  Object.entries(S.codesecret).forEach(([h, c]) => { (groups[c.manualId] = groups[c.manualId] || []).push({ h, ...c, claim: cl[h] }); });
  const g = S.draft.cg || (S.draft.cg = { type: 'eleve', mode: 'dur', n: 1, u: 'a' });
  const stat = c => c.claim ? `<span class="pill n">utilisé par ${esc(nameOf(c.claim.uid))} le ${esc(fmtD(c.claim.at))}</span>${c.claim.until ? ` <span class="pill ${c.claim.until > now() ? 'g' : 'n'}">licence ${c.claim.until > now() ? "jusqu'au" : 'expirée le'} ${esc(new Date(c.claim.until).toLocaleDateString('fr-BE'))}</span>` : ''}` : c.expires && c.expires < now() ? '<span class="pill n">code expiré</span>' : '<span class="pill g">libre</span>';
  main.innerHTML = `<div class="hd"><div><h1>Codes d'activation</h1><p class="mut" style="margin:0">Chaque code est une licence à usage unique : il ne fonctionne qu'une fois, pour un seul compte.</p></div></div>
  <div class="g2"><div class="sheet margin stack"><h2>Générer des licences</h2>
   <label for="cg-m">Manuel</label><select id="cg-m">${Object.entries(S.manuals).map(([id, m]) => `<option value="${esc(id)}">${esc(m.title)}</option>`).join('')}</select>
   <label>Type de licence</label><div class="row"><label class="choice" style="margin:0"><input type="radio" name="cg-t" value="eleve" ${g.type === 'eleve' ? 'checked' : ''}> Élève</label><label class="choice" style="margin:0"><input type="radio" name="cg-t" value="prof" ${g.type === 'prof' ? 'checked' : ''}> Professeur</label></div>
   <p class="sm mut" style="margin:0">Licence professeur : un professeur a accès au manuel et à ses corrigés. Activée par un élève, elle ne lui donne que les corrigés (et la lecture du manuel).</p>
   <label>Durée de la licence</label><div class="row"><label class="choice" style="margin:0"><input type="radio" name="cg-md" value="dur" ${g.mode === 'dur' ? 'checked' : ''}> Pendant</label><input type="number" id="cg-dn" min="1" value="${esc(g.n)}" style="width:90px"><select id="cg-du" style="width:auto">${Object.entries(DUR_U).map(([k, l]) => `<option value="${k}" ${g.u === k ? 'selected' : ''}>${l}</option>`).join('')}</select><span class="sm mut">après l'activation</span></div>
   <div class="row"><label class="choice" style="margin:0"><input type="radio" name="cg-md" value="until" ${g.mode === 'until' ? 'checked' : ''}> Jusqu'au</label><input type="date" id="cg-du2" style="width:auto"><label class="choice" style="margin:0"><input type="radio" name="cg-md" value="none" ${g.mode === 'none' ? 'checked' : ''}> Sans limite</label></div>
   <div class="g2"><div><label for="cg-n">Nombre de codes</label><input type="number" id="cg-n" value="30" min="1" max="200"></div><div><label for="cg-e">Code à utiliser avant le (facultatif)</label><input type="date" id="cg-e"></div></div>
   <button class="btn p" id="cg-go" ${Object.keys(S.manuals).length ? '' : 'disabled'}>Générer</button><div id="cg-out"></div></div>
  <div class="sheet stack"><h2>Licences existantes</h2>${Object.entries(groups).map(([mid, l]) => { const used = l.filter(c => c.claim).length; return `<div><div class="row"><b class="sp">${esc((S.manuals[mid] || {}).title || 'Manuel supprimé')}</b><span class="pill">${l.filter(c => (c.type || 'eleve') === 'eleve').length} élève</span><span class="pill r">${l.filter(c => c.type === 'prof').length} prof</span><span class="pill n">${used} utilisé(s)</span></div>
    <div class="row" style="margin-top:6px"><button class="btn s" data-cl="${esc(mid)}">Voir</button><button class="btn s" data-cx="${esc(mid)}">CSV</button><button class="btn s r" data-cdall="${esc(mid)}">Tout supprimer</button></div></div>`; }).join('') || '<p class="mut">Aucun code.</p>'}</div></div>`;
  const rd = () => { g.type = (document.querySelector('[name=cg-t]:checked') || {}).value || 'eleve'; g.mode = (document.querySelector('[name=cg-md]:checked') || {}).value || 'dur'; g.n = +$('#cg-dn').value || 1; g.u = $('#cg-du').value; };
  $('#cg-go').onclick = async () => {
    rd(); const mid = $('#cg-m').value, n = Math.max(1, Math.min(200, +$('#cg-n').value || 1)), ex = $('#cg-e').value ? new Date($('#cg-e').value + 'T23:59').getTime() : null;
    let dur = null, until = null;
    if (g.mode === 'dur') dur = { n: Math.max(1, g.n), u: g.u };
    else if (g.mode === 'until') { if (!$('#cg-du2').value) return toast('Choisissez la date de fin de la licence.', 'err'); until = new Date($('#cg-du2').value + 'T23:59').getTime(); if (until < now()) return toast('La date de fin est déjà passée.', 'err'); }
    const meta = { manualId: mid, type: g.type, dur, until, expires: ex, createdAt: now() };
    const btn = $('#cg-go'); btn.disabled = true; const made = [];
    for (let i = 0; i < n; i++) { const code = (g.type === 'prof' ? 'P' : 'E') + mkCode(3) + '-' + mkCode(4), h = await sha(code); if (await W('codes/' + h, meta)) { await W('codesecret/' + h, { ...meta, code }); made.push(code); } $('#cg-out').innerHTML = `<p class="hand">${made.length} / ${n}</p>`; }
    btn.disabled = false; $('#cg-out').innerHTML = `<p>${made.length} licence(s) ${g.type === 'prof' ? 'professeur' : 'élève'} créée(s), durée : ${esc(durLabel({ dur, until }))}.</p>`;
  };
  const csv = mid => toCSV([['Code', 'Type', 'Manuel', 'Durée', 'À utiliser avant', 'Statut', 'Utilisé par', 'Licence valable jusqu\'au'], ...(groups[mid] || []).map(c => [c.code, c.type === 'prof' ? 'Professeur' : 'Élève', (S.manuals[c.manualId] || {}).title, durLabel(c), c.expires ? new Date(c.expires).toLocaleDateString('fr-BE') : '', c.claim ? 'utilisé' : 'libre', c.claim ? nameOf(c.claim.uid) : '', c.claim && c.claim.until ? new Date(c.claim.until).toLocaleDateString('fr-BE') : ''])]);
  $$('[data-cx]').forEach(b => b.onclick = () => download('licences-' + ((S.manuals[b.dataset.cx] || {}).title || 'manuel').replace(/[^\w-]+/g, '_') + '.csv', csv(b.dataset.cx)));
  $$('[data-cdall]').forEach(b => b.onclick = async () => {
    const mid = b.dataset.cdall, l = groups[mid] || [], t = (S.manuals[mid] || {}).title || 'ce manuel';
    const used = l.filter(c => c.claim).length;
    if (!(await ask('Supprimer tous les codes', `Les ${l.length} code(s) de « ${t} » seront supprimés${used ? `, et les ${used} licence(s) déjà activée(s) avec ces codes seront retirées : ces comptes perdront l'accès au manuel` : ''}.`, 'Tout supprimer', true))) return;
    b.disabled = true; let n = 0;
    for (const c of l) { if (await deleteCode(c.h)) n++; b.textContent = n + ' / ' + l.length; }
    toast(n + ' code(s) supprimé(s)');
  });
  $$('[data-cl]').forEach(b => b.onclick = () => { const l = groups[b.dataset.cl]; const box = modal('Licences', `<div class="row" style="margin-bottom:10px"><button class="btn" id="cl-cp">Copier les codes libres</button></div><div class="scroll"><table class="stack"><thead><tr><th>Code</th><th>Type</th><th>Durée</th><th>Statut</th><th></th></tr></thead><tbody>${l.map(c => `<tr><td><code>${esc(c.code)}</code></td><td>${c.type === 'prof' ? 'Professeur' : 'Élève'}</td><td class="sm">${esc(durLabel(c))}</td><td class="sm">${stat(c)}</td><td><button class="btn s r" data-cd="${esc(c.h)}">Supprimer</button></td></tr>`).join('')}</tbody></table></div>`, { wide: true });
    $('#cl-cp', box).onclick = () => copyText(l.filter(c => !c.claim).map(c => c.code).join('\n'));
    $$('[data-cd]', box).forEach(x => x.onclick = async () => { const c = (S.claims || {})[x.dataset.cd]; if (c && !(await ask('Supprimer ce code', `Ce code a été utilisé par ${nameOf(c.uid)} : sa licence sera retirée.`, 'Supprimer', true))) return; await deleteCode(x.dataset.cd); x.closest('tr') && x.closest('tr').remove(); }); });
});

// ---------- Accès et Smartschool ----------
view('admin:acces', main => {
  main.innerHTML = `<div class="hd"><h1>Accès et Smartschool</h1></div><div class="g2">
   <div class="sheet margin stack"><h2>Qui peut entrer</h2>
    <p>Chacun crée son compte sur le site (adresse e-mail vérifiée, ou Google). Le rôle décide de ce que chacun peut faire, et les règles de sécurité de la base le vérifient :</p>
    <table><tbody><tr><td><b>Élève</b></td><td class="sm">Rôle de tout nouveau compte : rejoindre une classe avec son code, faire les devoirs, s'entraîner, noter, annoter.</td></tr><tr><td><b>Professeur</b></td><td class="sm">Validé par un administrateur : classes, devoirs, ressources, résultats de ses classes.</td></tr><tr><td><b>Administrateur</b></td><td class="sm">Écoles, utilisateurs, rôles, import de manuels, codes d'activation.</td></tr></tbody></table>
    <h3>Inscriptions</h3>${Object.entries(S.schools).map(([id, s]) => `<label class="choice"><input type="checkbox" data-val="${esc(id)}" ${s.access === 'validation' ? 'checked' : ''}> ${esc(s.name)} : valider chaque nouveau compte</label>`).join('')}
    <p class="sm mut">Les comptes en attente apparaissent dans « Rôles et demandes ».</p></div>
   <div class="sheet stack"><h2>Smartschool</h2>
    <div class="note">La connexion Smartschool (identification, synchronisation automatique des classes, envoi vers Skore) n'est pas active. Elle demande un serveur enregistré chez Smartschool qui garde une clé secrète client. Cette plateforme est un site statique, sans serveur : une clé secrète ne peut pas y être gardée en sécurité. Il n'y a donc volontairement pas de champ pour la saisir ici.</div>
    <p>Ce qui fonctionne à la place :</p><ul><li><b>Classes</b> : import d'un CSV (colonne « classe ») dans Classes.</li><li><b>Résultats</b> : export CSV converti sur le total de votre choix, à encoder ou importer dans Skore.</li><li><b>Identification</b> : le compte Abaque de chaque utilisateur (e-mail ou Google).</li></ul>
    <button class="btn" id="ac-csv">Importer des classes (CSV)</button></div></div>`;
  $$('[data-val]').forEach(c => c.onchange = () => W('schools/' + c.dataset.val, { access: c.checked ? 'validation' : 'ouvert' }, 'update'));
  $('#ac-csv').onclick = csvClassImport;
});

boot();
})();
