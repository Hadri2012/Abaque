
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
