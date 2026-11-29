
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
