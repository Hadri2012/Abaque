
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
