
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
