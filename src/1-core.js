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
