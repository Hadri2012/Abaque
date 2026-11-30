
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
