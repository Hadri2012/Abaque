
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
    const why = { db: "la base de données d'Abaque n'est pas disponible dans cette vue", user: "votre identité claude.ai n'est pas transmise à la page", id: "vous n'êtes pas connecté à claude.ai dans cette vue" }[S.dbFail] || ('erreur : ' + String(S.dbFail).replace(/^err:/, ''));
    main.innerHTML = `<div class="sheet margin" style="max-width:640px"><h1>Connexion impossible</h1><p>Abaque n'a pas pu vous reconnaître : <b>${esc(why)}</b>.</p>
      <ul><li>Vérifiez que vous êtes connecté à claude.ai (application ou navigateur).</li><li>Ouvrez Abaque avec le lien partagé par l'administrateur.</li><li>Sur téléphone, si l'application Claude n'y arrive pas, ouvrez le lien dans le navigateur (Safari, Chrome…).</li></ul>
      <button class="btn p" id="retry">Réessayer</button></div>`;
    $('#retry').onclick = () => { main.innerHTML = '<div class="load"><div class="hand">Nouvelle tentative…</div></div>'; boot(); };
    return;
  }
  if (!NEED.every(k => S.loaded.has(k))) return;
  if (loggedOut()) { nav.innerHTML = ''; top.innerHTML = ''; top.dataset.sig = ''; return renderLoggedOut(main); }
  const p = me();
  if (!p) { nav.innerHTML = ''; top.innerHTML = ''; return renderSignup(main); }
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
  const items = NAV[m];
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
// L'identité vient du compte claude.ai : la page ne peut pas fermer cette session-là.
// « Se déconnecter » ferme Abaque sur cet appareil (écran verrouillé, données effacées de l'écran).
// la déconnexion dure le temps de l'onglet (sessionStorage) : elle ne peut plus bloquer la connexion suivante
const OUT_KEY = 'abaque-session-fermee';
function loggedOut() { if (S.out !== undefined) return S.out; try { return sessionStorage.getItem(OUT_KEY) === '1'; } catch { return false; } }
async function logout() {
  if (!(await ask('Se déconnecter', "Abaque se ferme dans cet onglet. Sur un appareil partagé, déconnectez-vous aussi de votre compte claude.ai : sinon, la personne suivante pourrait rouvrir votre espace.", 'Se déconnecter'))) return;
  S.out = true; try { sessionStorage.setItem(OUT_KEY, '1'); } catch { }
  try { S.tts && S.tts.stop(); } catch { }
  closeModal(); closeImm(); S.run = null; S.reader = null; S.mem = null; S.draft = {}; S.mode = null; S.view = 'accueil';
  try { if (location.hash !== '#accueil') location.hash = 'accueil'; } catch { }
  render();
}
function renderLoggedOut(main) {
  main.innerHTML = `<div class="sheet margin" style="max-width:600px"><h1>Vous êtes déconnecté</h1>
    <p>Abaque est fermé sur cet appareil.</p>
    <p class="sm mut">Abaque utilise votre compte claude.ai pour vous reconnaître. Si l'ordinateur est partagé, déconnectez-vous aussi de claude.ai : sinon, la personne suivante pourrait rouvrir votre espace.</p>
    <button class="btn p" id="relog">Se reconnecter</button></div>`;
  $('#relog').onclick = () => { S.out = false; try { sessionStorage.removeItem(OUT_KEY); } catch { } render(); };
}
function renderSignup(main) {
  const schools = Object.entries(S.schools);
  const noSchool = !schools.length;
  main.innerHTML = `<div class="sheet margin" style="max-width:720px">
    <h1>Créer mon compte</h1>
    <p class="mut">Votre compte est lié à votre connexion claude.ai : pas de mot de passe à retenir.</p>
    ${noSchool && !S.isOwner ? `<div class="note">Aucune école n'est encore configurée. L'administrateur (propriétaire de cette page) doit d'abord créer l'établissement.</div>` : ''}
    <form id="su" class="stack">
      <div class="g2"><div><label for="su-f">Prénom</label><input id="su-f" required autocomplete="given-name" value="${esc((S.meName || '').split(' ')[0])}"></div>
      <div><label for="su-l">Nom</label><input id="su-l" required autocomplete="family-name" value="${esc((S.meName || '').split(' ').slice(1).join(' '))}"></div></div>
      ${S.isOwner ? `<div class="note i">Vous êtes le propriétaire de cette page : vous serez <b>administrateur</b> de l'établissement.</div>` : `<div><label>Je suis</label><div class="row"><label class="choice" style="margin:0"><input type="radio" name="su-r" value="eleve" checked> Élève</label><label class="choice" style="margin:0"><input type="radio" name="su-r" value="prof"> Professeur <span class="mut sm">(validé par l'administrateur)</span></label></div></div>`}
      ${noSchool ? (S.isOwner ? `<div><label for="su-sn">Nom de votre établissement</label><input id="su-sn" required placeholder="Ex. Athénée royal de …"></div>` : '') :
      `<div><label for="su-s">École</label><select id="su-s">${schools.map(([id, s]) => `<option value="${esc(id)}">${esc(s.name)}</option>`).join('')}</select></div>`}
      ${S.isOwner ? '' : `<div><label for="su-c">Code de classe (facultatif)</label><input id="su-c" placeholder="Donné par votre professeur" autocomplete="off" style="text-transform:uppercase"></div>`}
      <div class="row"><button class="btn p" ${noSchool && !S.isOwner ? 'disabled' : ''}>Créer mon compte</button><button type="button" class="btn" id="su-ss">Se connecter via Smartschool</button></div>
    </form></div>`;
  $('#su-ss').onclick = smartschoolInfo;
  $('#su').onsubmit = async e => {
    e.preventDefault();
    const first = $('#su-f').value.trim(), last = $('#su-l').value.trim(); if (!first || !last) return;
    let sid = $('#su-s') ? $('#su-s').value : null;
    if (!sid && $('#su-sn')) { sid = nid(); if (!await W('schools/' + sid, { name: $('#su-sn').value.trim() || 'Mon école', access: 'ouvert', createdAt: now() })) return; }
    const r = (document.querySelector('[name=su-r]:checked') || {}).value;
    const prof = { first, last, color: colorFor(S.uid), schoolIds: sid ? [sid] : [], curSchool: sid, classIds: [], activated: [], linked: [], requestedRole: r === 'prof' ? 'prof' : null, createdAt: now() };
    const code = $('#su-c') && $('#su-c').value.trim().toUpperCase();
    if (code) { const c = Object.entries(S.classes).find(([, x]) => x.code === code); if (c) { prof.classIds = [c[0]]; if (c[1].schoolId && !prof.schoolIds.includes(c[1].schoolId)) prof.schoolIds.push(c[1].schoolId); } else toast('Code de classe inconnu : vous pourrez le saisir plus tard.', 'err'); }
    try { await S.db.doc('profiles/' + S.uid).set(prof); toast('Compte créé. Bienvenue !'); }
    catch (er) { if (er && er.code === 'invalid_argument') readOnlyHelp(); else toast(errMsg(er), 'err'); }
  };
}
function readOnlyHelp() {
  modal('Accès en lecture seule', `<p>Votre accès à Abaque ne permet pas d'enregistrer de données : vous l'avez probablement ouvert avec un <b>lien public</b>. Avec un lien public, les personnes extérieures à l'organisation peuvent seulement regarder ; elles ne peuvent pas créer de compte.</p>
   <p>Demandez à l'administrateur de vous <b>inviter</b> depuis le menu Partager de claude.ai :</p><ul><li>élèves : niveau <b>Contributeur</b> ;</li><li>professeurs : niveau <b>Éditeur</b>.</li></ul>`);
}
function smartschoolInfo() {
  modal('Smartschool', `<p>La connexion via Smartschool demande un serveur enregistré auprès de Smartschool, qui échange une clé secrète avec eux. Cette plateforme est une page sans serveur : elle ne peut pas faire cet échange de façon sûre, donc la connexion Smartschool n'est pas active ici.</p>
  <p>Ce qui fonctionne à la place :</p><ul><li>votre compte claude.ai sert d'identifiant ;</li><li>les professeurs peuvent importer leurs classes depuis un fichier CSV (exporté de Smartschool ou d'un tableur) ;</li><li>les résultats s'exportent en CSV pour être encodés dans Skore.</li></ul>`);
}
function renderPending(main) {
  main.innerHTML = `<div class="sheet margin" style="max-width:640px"><h1>Compte en attente</h1><p>Votre établissement valide les nouveaux comptes. Un administrateur doit accepter votre inscription avant que vous puissiez accéder à votre espace.</p><p class="mut sm">Cette page se mettra à jour toute seule dès que ce sera fait.</p></div>`;
}

// ---------- Actions communes ----------
async function joinClass(code) {
  code = String(code || '').trim().toUpperCase(); if (!code) return;
  const c = Object.entries(S.classes).find(([, x]) => x.code === code);
  if (!c) return toast('Aucune classe ne correspond à ce code.', 'err');
  const p = me(); if ((p.classIds || []).includes(c[0])) return toast('Vous êtes déjà dans cette classe.');
  const patch = { classIds: [...(p.classIds || []), c[0]] };
  if (c[1].schoolId && !(p.schoolIds || []).includes(c[1].schoolId)) patch.schoolIds = [...(p.schoolIds || []), c[1].schoolId];
  if (await W('profiles/' + S.uid, patch, 'update')) toast('Vous avez rejoint la classe ' + (c[1].name || ''));
}
// ---------- Licences (codes à usage unique, élève ou professeur, durée définie) ----------
const DUR_U = { j: 'jour(s)', s: 'semaine(s)', m: 'mois', a: 'an(s)' };
function addDur(t, d) {
  const x = new Date(t), n = +d.n || 0;
  if (d.u === 'j') x.setDate(x.getDate() + n); else if (d.u === 's') x.setDate(x.getDate() + 7 * n); else if (d.u === 'm') x.setMonth(x.getMonth() + n); else x.setFullYear(x.getFullYear() + n);
  return x.getTime();
}
const durLabel = d => d && d.until ? "jusqu'au " + new Date(d.until).toLocaleDateString('fr-BE') : d && d.dur ? d.dur.n + ' ' + DUR_U[d.dur.u] + " après l'activation" : 'illimitée';
function licOf(uid, mid, type) {
  const p = S.profiles[uid] || {}, l = (p.licenses || {})[mid + '__' + type];
  if (l && (!l.until || l.until > now())) return l;
  if (type === 'eleve' && (p.activated || []).includes(mid)) return { until: null, legacy: true };
  return null;
}
const licAny = (uid, mid, type) => [uid, ...((S.profiles[uid] || {}).linked || [])].some(u => licOf(u, mid, type));
// accès aux corrigés : administrateur, professeur qui a le manuel, élève qui a une licence professeur
function ansAccess(mid) {
  if (mode() === 'admin' || (mode() === 'prof' && baseRole() === 'admin')) return true;
  if (mode() === 'prof') return accessibleManuals().has(mid);
  return licAny(S.uid, mid, 'prof');
}
// retire une licence d'un compte (clé « manuel__type » ou « old:manuel » pour les anciennes activations)
async function revokeLicense(uid, k) {
  const p = S.profiles[uid]; if (!p) return false;
  if (k.startsWith('old:')) return W('profiles/' + uid, { activated: (p.activated || []).filter(x => x !== k.slice(4)) }, 'update');
  return W('profiles/' + uid, { licenses: { [k]: null } }, 'update');
}
// supprime un code ; s'il a été utilisé, retire aussi la licence qu'il a donnée
async function deleteCode(h) {
  const c = (S.claims || {})[h];
  if (c && c.uid) { const k = c.manualId + '__' + (c.type || 'eleve'), l = ((S.profiles[c.uid] || {}).licenses || {})[k]; if (l && (!l.h || l.h === h)) await revokeLicense(c.uid, k); await W('claims/' + h, null, 'delete'); }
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
  // usage unique : on réserve le code, puis on vérifie que personne ne l'a déjà utilisé
  const cref = S.db.doc('claims/' + h);
  try {
    const lease = await cref.acquire({ holder: S.uid, ttlMs: 15000 });
    if (!lease.acquired) return toast('Ce code est en cours d\'utilisation. Réessayez dans un instant.', 'err');
    const c = await cref.get();
    if (c.exists && c.data().uid) return toast(c.data().uid === S.uid ? 'Vous avez déjà utilisé ce code.' : 'Ce code a déjà été utilisé : chaque code ne vaut qu\'une fois.', 'err');
    const until = d.until || (d.dur ? addDur(now(), d.dur) : null);
    await cref.set({ uid: S.uid, at: now(), manualId: d.manualId, type, until });
    const k = d.manualId + '__' + type, old = (me().licenses || {})[k];
    const lic = { type, until: old && (!old.until || (until && old.until > until)) && (!old.until || old.until > now()) ? old.until : until, at: now(), h };
    if (!(await W('profiles/' + S.uid, { licenses: { [k]: lic } }, 'update'))) return;
    const fin = lic.until ? " jusqu'au " + new Date(lic.until).toLocaleDateString('fr-BE') : '';
    toast(type === 'prof' && role === 'eleve' ? `Licence professeur activée sur un compte élève : accès aux corrigés de « ${m.title} »${fin}.` : `Licence ${type === 'prof' ? 'professeur' : 'élève'} activée : « ${m.title} »${fin}.`);
  } catch (e) { toast(errMsg(e), 'err'); }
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
  const p = S.profiles[uid] || {}, users = [uid, ...(p.linked || [])];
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
  const p = S.profiles[uid] || {};
  return [...Object.entries(p.licenses || {}).filter(([, l]) => l).map(([k, l]) => ({ k, mid: k.split('__')[0], ...l, ok: !l.until || l.until > now() })),
    ...(p.activated || []).map(mid => ({ k: 'old:' + mid, mid, type: 'eleve', until: null, ok: true, legacy: true }))].filter(l => S.manuals[l.mid]);
}

view('profil', main => {
  const p = me(), r = baseRole();
  const links = Object.keys(S.profiles).filter(u => u !== S.uid && ((p.linked || []).includes(u) || (S.profiles[u].linked || []).includes(S.uid)));
  const schools = Object.entries(S.schools);
  main.innerHTML = `<div class="hd"><h1>Mon profil</h1></div>
  <div class="g2">
   <div class="sheet stack"><h2>Informations personnelles</h2>
    <form id="pf"><div class="g2"><div><label for="pf-f">Prénom</label><input id="pf-f" value="${esc(p.first)}" required></div><div><label for="pf-l">Nom</label><input id="pf-l" value="${esc(p.last)}" required></div></div>
    <label for="pf-c">Couleur de l'avatar</label><input type="color" id="pf-c" value="${esc(p.color || colorFor(S.uid))}">
    <div class="row" style="margin-top:14px"><button class="btn p">Enregistrer</button></div></form>
    <p class="sm mut">Rôle : <b>${esc({ admin: 'Administrateur', prof: 'Professeur', eleve: 'Élève', attente: 'En attente' }[r] || r)}</b>${p.requestedRole === 'prof' && r === 'eleve' ? ' · demande de rôle professeur envoyée' : ''}</p>
    ${r === 'eleve' && p.requestedRole !== 'prof' ? `<button class="btn" id="pf-rq">Demander le rôle professeur</button>` : ''}
    ${r === 'prof' && !S.canEdit ? `<div class="note">Pour créer des classes et des devoirs, le propriétaire de la page doit vous partager Abaque avec le niveau <b>Éditeur</b>. Votre rôle professeur est validé, mais votre niveau de partage actuel ne permet que la lecture.</div>` : ''}
   </div>
   <div class="sheet stack"><h2>Écoles</h2>
    <p class="sm mut">Associez plusieurs établissements, puis basculez de l'un à l'autre dans la barre du haut.</p>
    ${schools.map(([id, s]) => `<label class="choice"><input type="checkbox" data-sch="${esc(id)}" ${(p.schoolIds || []).includes(id) ? 'checked' : ''}> ${esc(s.name)} ${id === curSchool() ? '<span class="pill">active</span>' : ''}</label>`).join('') || '<p class="mut">Aucune école.</p>'}
   </div>
   <div class="sheet stack"><h2>Comptes liés</h2>
    <p class="sm mut">Associez un autre compte Abaque (par exemple celui d'une autre école) pour retrouver aussi ses manuels dans votre bibliothèque.</p>
    ${links.length ? links.map(u => `<div class="row">${avatar(u)}<b>${esc(nameOf(u))}</b><div class="sp"></div>${(p.linked || []).includes(u) ? `<button class="btn s r" data-unlink="${esc(u)}">Retirer</button>` : '<span class="pill n">lié par l\'autre compte</span>'}</div>`).join('') : '<p class="mut">Aucun compte lié.</p>'}
    <div class="row"><button class="btn" id="lk-gen">Générer un code de liaison</button><button class="btn" id="lk-use">Saisir un code de liaison</button></div>
   </div>
   <div class="sheet stack"><h2>Mes licences</h2>
    ${licList().map(l => `<div class="row"><b class="sp">${esc(S.manuals[l.mid].title)}</b><span class="pill ${l.type === 'prof' ? 'r' : ''}">${l.type === 'prof' ? (mode() === 'eleve' ? 'Professeur · corrigés seulement' : 'Professeur') : 'Élève'}</span><span class="pill ${l.ok ? 'g' : 'n'}">${l.ok ? (l.until ? "jusqu'au " + esc(new Date(l.until).toLocaleDateString('fr-BE')) : 'sans limite') : 'expirée'}</span></div>`).join('') || '<p class="mut">Aucune licence activée.</p>'}
    <button class="btn" id="pf-act2">Activer une licence</button></div>
   <div class="sheet stack"><h2>Classes et manuels</h2>
    <p>${(p.classIds || []).map(c => S.classes[c] ? `<span class="pill">${esc(S.classes[c].name)}</span> ` : '').join('') || '<span class="mut">Aucune classe.</span>'}</p>
    <div class="row"><button class="btn" id="pf-join">Rejoindre une classe</button><button class="btn" id="pf-act">Code d'activation</button><button class="btn" id="pf-ss">Smartschool</button></div>
   </div>
  </div>`;
  $('#pf').onsubmit = e => { e.preventDefault(); W('profiles/' + S.uid, { first: $('#pf-f').value.trim(), last: $('#pf-l').value.trim(), color: $('#pf-c').value }, 'update').then(ok => ok && toast('Profil enregistré')); };
  const rq = $('#pf-rq'); rq && (rq.onclick = () => W('profiles/' + S.uid, { requestedRole: 'prof', requestedAt: now() }, 'update').then(ok => ok && toast("Demande envoyée à l'administrateur")));
  $$('[data-sch]').forEach(c => c.onchange = () => {
    let ids = new Set(p.schoolIds || []); c.checked ? ids.add(c.dataset.sch) : ids.delete(c.dataset.sch);
    ids = [...ids]; W('profiles/' + S.uid, { schoolIds: ids, curSchool: ids.includes(p.curSchool) ? p.curSchool : (ids[0] || null) }, 'update');
  });
  $$('[data-unlink]').forEach(b => b.onclick = () => W('profiles/' + S.uid, { linked: (p.linked || []).filter(x => x !== b.dataset.unlink) }, 'update'));
  $('#lk-gen').onclick = async () => {
    const code = mkCode(10);
    if (await W('links/' + S.uid, { hash: await sha(code), expires: now() + DAY })) modal('Code de liaison', `<p>Saisissez ce code dans l'autre compte (valable 24 heures) :</p><p class="code">${esc(code)}</p>`);
  };
  $('#lk-use').onclick = () => promptBox('Lier un compte', 'Code de liaison', async v => {
    let q; try { q = await S.db.collection('links').where('hash', '==', await sha(v)).limit(1).get(); } catch (e) { return toast(errMsg(e), 'err'); }
    const d = q.docs[0]; if (!d || d.data().expires < now()) return toast('Code inconnu ou expiré.', 'err');
    if (d.id === S.uid) return toast("C'est le code de ce compte-ci.", 'err');
    if (await W('profiles/' + S.uid, { linked: [...new Set([...(p.linked || []), d.id])] }, 'update')) toast('Comptes liés');
  });
  $('#pf-join').onclick = () => promptBox('Rejoindre une classe', 'Code de classe', joinClass);
  $('#pf-act').onclick = $('#pf-act2').onclick = () => promptBox("Activer une licence", "Code d'activation", activateCode);
  $('#pf-ss').onclick = smartschoolInfo;
});
