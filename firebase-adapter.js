// ============================================================
// Abaque — couche d'adaptation Firebase
// Recrée l'API window.claude.use('db' | 'user' | 'assets' | 'downloads' | 'tts')
// au-dessus de Firebase Authentication et de Cloud Firestore, pour que le reste
// du code change le moins possible. Affiche aussi l'écran de connexion.
// ============================================================
const SDK = 'https://www.gstatic.com/firebasejs/12.19.0/';
const CHUNK = 900 * 1024;            // taille d'un morceau de fichier (un document Firestore ≤ 1 Mio)
const MAX_FILE = 20 * 1024 * 1024;   // 20 Mo

let fb = null;          // modules Firebase chargés
let app, auth, fs;      // instances
let readyUser = null;   // promesse résolue quand l'utilisateur est connecté et vérifié
let resolveUser;
readyUser = new Promise(r => { resolveUser = r; });

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- API publique : window.claude.use ----------
const caps = {};
window.claude = Object.freeze({
  use(name) {
    if (!caps[name]) caps[name] = readyUser.then(() => make(name)).catch(e => { console.warn(e); return null; });
    return caps[name];
  }
});
// fonctions utilitaires pour le code de l'application (connexion, déconnexion, suppression du compte)
window.abaqueAuth = { signOut: () => signOutAll(), deleteAccount: () => deleteAccount(), email: () => auth && auth.currentUser && auth.currentUser.email };

function make(name) {
  if (name === 'db') return makeDb();
  if (name === 'user') return makeUser();
  if (name === 'assets') return makeAssets();
  if (name === 'downloads') return makeDownloads();
  if (name === 'tts') return makeTts();
  return null;
}

// ---------- Erreurs : mêmes codes que l'ancienne API ----------
function mapErr(e) {
  const c = e && e.code || '';
  const code = c === 'permission-denied' ? 'invalid_argument'
    : c === 'resource-exhausted' ? 'resource_exhausted'
    : c === 'unavailable' || c === 'deadline-exceeded' ? 'unavailable'
    : c === 'invalid-argument' ? 'invalid_argument'
    : c === 'not-found' ? 'invalid_argument'
    : c === 'failed-precondition' ? 'invalid_argument'
    : c || 'unavailable';
  const err = new Error(c === 'permission-denied' ? 'Action refusée par les règles de sécurité.' : (e && e.message) || String(e));
  err.code = code; err.fbCode = c;
  return err;
}

// ---------- db ----------
function wrapDocSnap(s) {
  return { id: s.id, exists: s.exists(), data: () => (s.exists() ? s.data() : undefined), metadata: { fromCache: s.metadata.fromCache, hasPendingWrites: s.metadata.hasPendingWrites } };
}
function wrapQuerySnap(q) {
  const docs = q.docs.map(wrapDocSnap);
  return { docs, size: docs.length, empty: !docs.length, metadata: { fromCache: q.metadata.fromCache, hasPendingWrites: q.metadata.hasPendingWrites },
    docChanges: () => q.docChanges().map(c => ({ type: c.type, doc: wrapDocSnap(c.doc), oldIndex: c.oldIndex, newIndex: c.newIndex })) };
}
function docRef(path) {
  const r = fb.fs.doc(fs, path);
  return {
    id: r.id, path,
    async get() {
      try { return wrapDocSnap(await fb.fs.getDoc(r)); }
      catch (e) { if (e.code === 'permission-denied') return { id: r.id, exists: false, data: () => undefined, metadata: { fromCache: false, hasPendingWrites: false } }; throw mapErr(e); }
    },
    async set(data) { try { await fb.fs.setDoc(r, data); } catch (e) { throw mapErr(e); } },
    // fusion des objets imbriqués, comme l'ancienne API (les tableaux sont remplacés)
    async update(data) { try { await fb.fs.setDoc(r, data, { merge: true }); } catch (e) { throw mapErr(e); } },
    async delete() { try { await fb.fs.deleteDoc(r); } catch (e) { throw mapErr(e); } },
    onSnapshot(next, error) {
      return fb.fs.onSnapshot(r, { includeMetadataChanges: false }, s => next(wrapDocSnap(s)), e => {
        // un document interdit se comporte comme un document absent
        if (e.code === 'permission-denied') next({ id: r.id, exists: false, data: () => undefined, metadata: { fromCache: false, hasPendingWrites: false } });
        error && error(mapErr(e));
      });
    },
    collection: sub => collRef(path + '/' + sub)
  };
}
function queryRef(path, cons) {
  const build = () => fb.fs.query(fb.fs.collection(fs, path), ...cons);
  return {
    where: (f, op, v) => queryRef(path, [...cons, fb.fs.where(f, op, v)]),
    orderBy: (f, dir) => queryRef(path, [...cons, fb.fs.orderBy(f, dir || 'asc')]),
    limit: n => queryRef(path, [...cons, fb.fs.limit(n)]),
    async get() { try { return wrapQuerySnap(await fb.fs.getDocs(build())); } catch (e) { throw mapErr(e); } },
    onSnapshot(next, error) { return fb.fs.onSnapshot(build(), q => next(wrapQuerySnap(q)), e => error && error(mapErr(e))); }
  };
}
function collRef(path) {
  const q = queryRef(path, []);
  return { ...q, path, doc: id => docRef(id ? path + '/' + id : fb.fs.doc(fb.fs.collection(fs, path)).path), add: async d => { const r = docRef(fb.fs.doc(fb.fs.collection(fs, path)).path); await r.set(d); return r; } };
}
function makeDb() {
  return {
    doc: docRef,
    collection: collRef,
    // écritures groupées (tout ou rien), utilisées pour activer une licence
    batch() {
      const b = fb.fs.writeBatch(fs);
      return {
        set(path, data) { b.set(fb.fs.doc(fs, path), data); return this; },
        update(path, data) { b.set(fb.fs.doc(fs, path), data, { merge: true }); return this; },
        delete(path) { b.delete(fb.fs.doc(fs, path)); return this; },
        async commit() { try { await b.commit(); } catch (e) { throw mapErr(e); } }
      };
    },
    arrayUnion: (...v) => fb.fs.arrayUnion(...v),
    arrayRemove: (...v) => fb.fs.arrayRemove(...v)
  };
}

// ---------- user ----------
function makeUser() {
  const u = auth.currentUser;
  return {
    id: async () => (auth.currentUser || u).uid,
    isOwner: async () => false,   // remplacé par les rôles stockés dans Firestore
    canEdit: async () => true,    // les règles de sécurité décident de chaque écriture
    me: async () => ({ name: (auth.currentUser || u).displayName || '', email: (auth.currentUser || u).email || '' })
  };
}

// ---------- assets : fichiers découpés en morceaux dans Firestore ----------
// files/{id} = { kind, manualId, resId, owner, size, type, name, n, shared, at }
// files/{id}/c/{i} = { d: octets }
const blobCache = new Map();
function idb() {
  return new Promise(res => {
    try { const r = indexedDB.open('abaque-fichiers', 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); }
    catch { res(null); }
  });
}
async function cacheGet(id) { const d = await idb(); if (!d) return null; return new Promise(res => { try { const q = d.transaction('f').objectStore('f').get(id); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); } catch { res(null); } }); }
async function cachePut(id, blob) { const d = await idb(); if (!d) return; try { d.transaction('f', 'readwrite').objectStore('f').put(blob, id); } catch { } }
async function cacheClear() { try { indexedDB.deleteDatabase('abaque-fichiers'); } catch { } }

function makeAssets() {
  return {
    // opts : { kind: 'manual' | 'answers' | 'res', manualId, resId, onProgress }
    async upload(file, opts = {}) {
      if (file.size > MAX_FILE) { const e = new Error('Fichier trop lourd : 20 Mo maximum.'); e.code = 'invalid_argument'; throw e; }
      const type = file.type || 'application/octet-stream';
      if (!/^(application\/pdf|image\/(png|jpeg|gif|webp)|video\/(mp4|webm|ogg|quicktime))$/.test(type)) { const e = new Error('Type de fichier non accepté (PDF, image PNG/JPEG/GIF/WebP ou vidéo MP4/WebM).'); e.code = 'invalid_argument'; throw e; }
      const id = fb.fs.doc(fb.fs.collection(fs, 'files')).id;
      const buf = new Uint8Array(await file.arrayBuffer()), n = Math.max(1, Math.ceil(buf.length / CHUNK));
      const meta = { kind: opts.kind || 'res', manualId: opts.manualId || null, resId: opts.resId || null, owner: auth.currentUser.uid, size: buf.length, type, name: String(file.name || '').slice(0, 200), n, shared: [], at: Date.now() };
      try {
        await fb.fs.setDoc(fb.fs.doc(fs, 'files', id), meta);
        for (let i = 0; i < n; i++) {
          await fb.fs.setDoc(fb.fs.doc(fs, 'files', id, 'c', String(i)), { d: fb.fs.Bytes.fromUint8Array(buf.subarray(i * CHUNK, (i + 1) * CHUNK)) });
          opts.onProgress && opts.onProgress((i + 1) / n);
        }
      } catch (e) { throw mapErr(e); }
      const blob = new Blob([buf], { type }); blobCache.set(id, blob); cachePut(id, blob);
      return { id, url: '', sizeBytes: buf.length, contentType: type };
    },
    // contenu d'un fichier (Blob), avec cache local (les fichiers ne changent jamais)
    async blob(id) {
      if (blobCache.has(id)) return blobCache.get(id);
      const c = await cacheGet(id); if (c) { blobCache.set(id, c); return c; }
      try {
        const m = await fb.fs.getDoc(fb.fs.doc(fs, 'files', id));
        if (!m.exists()) throw Object.assign(new Error('Fichier introuvable.'), { code: 'invalid_argument' });
        const meta = m.data(), parts = [];
        for (let i = 0; i < meta.n; i++) { const s = await fb.fs.getDoc(fb.fs.doc(fs, 'files', id, 'c', String(i))); parts.push(s.data().d.toUint8Array()); }
        const blob = new Blob(parts, { type: meta.type }); blobCache.set(id, blob); cachePut(id, blob);
        return blob;
      } catch (e) { if (e.code === 'permission-denied') throw Object.assign(new Error("Vous n'avez pas accès à ce fichier."), { code: 'invalid_argument' }); throw e.fbCode ? e : mapErr(e); }
    },
    async url(id) { return URL.createObjectURL(await this.blob(id)); },
    async meta(id) { try { const m = await fb.fs.getDoc(fb.fs.doc(fs, 'files', id)); return m.exists() ? m.data() : null; } catch { return null; } },
    async setShared(id, cid, on) { try { await fb.fs.updateDoc(fb.fs.doc(fs, 'files', id), { shared: on ? fb.fs.arrayUnion(cid) : fb.fs.arrayRemove(cid) }); return true; } catch (e) { console.warn(e); return false; } },
    async delete(id) {
      try {
        const m = await fb.fs.getDoc(fb.fs.doc(fs, 'files', id)); if (!m.exists()) return;
        for (let i = 0; i < m.data().n; i++) await fb.fs.deleteDoc(fb.fs.doc(fs, 'files', id, 'c', String(i)));
        await fb.fs.deleteDoc(fb.fs.doc(fs, 'files', id));
      } catch (e) { throw mapErr(e); }
    }
  };
}

// ---------- downloads ----------
function makeDownloads() {
  return {
    async save({ filename, data }) {
      const blob = data instanceof Blob ? data : new Blob([data], { type: /\.csv$/i.test(filename) ? 'text/csv;charset=utf-8' : /\.json$/i.test(filename) ? 'application/json' : 'text/plain;charset=utf-8' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }
  };
}

// ---------- tts : lecture à voix haute avec la synthèse vocale du navigateur ----------
function makeTts() {
  const ss = window.speechSynthesis; if (!ss || !window.SpeechSynthesisUtterance) return null;
  let lineCbs = new Set(), rate = 1, cur = null;
  const voice = () => { const v = ss.getVoices(); return v.find(x => /^fr(-|_)BE/i.test(x.lang)) || v.find(x => /^fr(-|_)FR/i.test(x.lang)) || v.find(x => /^fr/i.test(x.lang)) || null; };
  return {
    speak(text, opts = {}) {
      ss.cancel(); if (cur) { cur.reject({ code: 'interrupted' }); cur = null; }
      const lines = (Array.isArray(text) ? text : [{ text }]).map(l => typeof l === 'string' ? { text: l } : l).filter(l => l.text);
      if (opts.rate) rate = opts.rate;
      return new Promise((resolve, reject) => {
        const me = cur = { reject: e => { if (cur === me) cur = null; reject(e); } };
        let i = 0;
        const next = () => {
          if (cur !== me) return;
          if (i >= lines.length) { cur = null; return resolve(); }
          const u = new SpeechSynthesisUtterance(lines[i].text); u.lang = 'fr-BE'; const v = voice(); if (v) u.voice = v; u.rate = rate;
          const n = i; u.onstart = () => lineCbs.forEach(cb => { try { cb({ line: n }); } catch { } });
          u.onend = () => { i++; next(); }; u.onerror = e => { if (cur === me) { cur = null; reject({ code: e.error === 'interrupted' || e.error === 'canceled' ? 'stopped' : 'error', message: e.error }); } };
          ss.speak(u);
        };
        next();
      });
    },
    stop() { const c = cur; cur = null; ss.cancel(); c && c.reject({ code: 'viewer_stopped' }); },
    setRate(r) { rate = r; },
    onLine(cb) { lineCbs.add(cb); return () => lineCbs.delete(cb); }
  };
}

// ---------- Déconnexion et suppression des données locales ----------
async function signOutAll() {
  try { await fb.auth.signOut(auth); } catch (e) { console.warn(e); }
  try { await fb.fs.terminate(fs); await fb.fs.clearIndexedDbPersistence(fs); } catch (e) { console.warn(e); }
  await cacheClear();
  try { sessionStorage.clear(); } catch { }
  location.hash = ''; location.reload();
}
async function deleteAccount() {
  const u = auth.currentUser; if (!u) return;
  try { await fb.auth.deleteUser(u); }
  catch (e) {
    if (e.code === 'auth/requires-recent-login') {
      const err = new Error('Par sécurité, reconnectez-vous puis recommencez la suppression.'); err.code = 'reauth'; throw err;
    }
    throw e;
  }
  await signOutAll();
}

// ---------- Démarrage et écran de connexion ----------
const AUTH_ERR = {
  'auth/invalid-email': 'Adresse e-mail invalide.',
  'auth/missing-password': 'Indiquez votre mot de passe.',
  'auth/invalid-credential': 'E-mail ou mot de passe incorrect.',
  'auth/wrong-password': 'E-mail ou mot de passe incorrect.',
  'auth/user-not-found': 'E-mail ou mot de passe incorrect.',
  'auth/email-already-in-use': 'Un compte existe déjà avec cette adresse. Connectez-vous, ou utilisez « Mot de passe oublié ».',
  'auth/weak-password': 'Mot de passe trop faible : 8 caractères au moins.',
  'auth/too-many-requests': 'Trop de tentatives. Réessayez dans quelques minutes.',
  'auth/popup-closed-by-user': 'Fenêtre Google fermée avant la fin.',
  'auth/popup-blocked': 'Le navigateur a bloqué la fenêtre Google : autorisez les fenêtres pour ce site.',
  'auth/network-request-failed': 'Pas de connexion à Internet.',
  'auth/unauthorized-domain': "Ce domaine n'est pas autorisé dans la console Firebase (Authentication → Paramètres → Domaines autorisés)."
};
const authMsg = e => AUTH_ERR[e && e.code] || ('Erreur : ' + ((e && (e.message || e.code)) || 'inconnue'));

function shell(html) {
  const main = $('#main'), nav = $('#nav'), top = $('#topctl');
  if (nav) nav.innerHTML = ''; if (top) { top.innerHTML = ''; top.dataset.sig = ''; }
  main.innerHTML = `<div class="sheet margin" style="max-width:520px;margin-inline:auto">${html}</div>`;
  return main;
}
function note(text, kind = 'r') { const n = $('#au-msg'); if (n) { n.className = 'note ' + kind; n.textContent = text; n.hidden = !text; } }

function loginView(mode = 'in') {
  const up = mode === 'up';
  shell(`<h1>${up ? 'Créer un compte' : 'Connexion'}</h1>
    <p class="mut">${up ? 'Votre compte Abaque est gratuit. Il vous faut seulement une adresse e-mail.' : 'Connectez-vous avec votre adresse e-mail ou votre compte Google.'}</p>
    <div id="au-msg" class="note r" hidden role="alert"></div>
    <form id="au" class="stack">
      <div><label for="au-e">Adresse e-mail</label><input id="au-e" type="email" autocomplete="email" required></div>
      <div><label for="au-p">Mot de passe${up ? ' (8 caractères au moins)' : ''}</label><input id="au-p" type="password" autocomplete="${up ? 'new-password' : 'current-password'}" required minlength="${up ? 8 : 1}"></div>
      ${up ? `<div><label for="au-p2">Confirmez le mot de passe</label><input id="au-p2" type="password" autocomplete="new-password" required minlength="8"></div>
      <p class="sm mut" style="margin:0">En créant un compte, vous acceptez la <a href="confidentialite.html" target="_blank" rel="noopener">politique de confidentialité</a>. Votre prénom et votre nom vous seront demandés à l'étape suivante.</p>` : ''}
      <button class="btn p" type="submit">${up ? 'Créer mon compte' : 'Se connecter'}</button>
    </form>
    <div class="row" style="margin-top:12px"><button class="btn" id="au-g" type="button">Continuer avec Google</button></div>
    <div class="row" style="margin-top:12px">${up ? '<button class="btn s" id="au-sw" type="button">J\'ai déjà un compte</button>' : '<button class="btn s" id="au-sw" type="button">Créer un compte</button><button class="btn s" id="au-fg" type="button">Mot de passe oublié ?</button>'}</div>
    <p class="sm mut" style="margin-top:16px"><a href="confidentialite.html" target="_blank" rel="noopener">Confidentialité</a></p>`);
  $('#au-sw').onclick = () => loginView(up ? 'in' : 'up');
  const fg = $('#au-fg'); fg && (fg.onclick = async () => {
    const email = $('#au-e').value.trim(); if (!email) return note("Indiquez d'abord votre adresse e-mail ci-dessus.");
    try { await fb.auth.sendPasswordResetEmail(auth, email); note('Si un compte existe pour cette adresse, un e-mail de réinitialisation vient d\'être envoyé.', 'i'); }
    catch (e) { note(authMsg(e)); }
  });
  $('#au-g').onclick = async () => {
    try { await fb.auth.signInWithPopup(auth, new fb.auth.GoogleAuthProvider()); }
    catch (e) {
      if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') { try { await fb.auth.signInWithRedirect(auth, new fb.auth.GoogleAuthProvider()); return; } catch (e2) { return note(authMsg(e2)); } }
      note(authMsg(e));
    }
  };
  $('#au').onsubmit = async ev => {
    ev.preventDefault(); const email = $('#au-e').value.trim(), pw = $('#au-p').value;
    const btn = ev.target.querySelector('button[type=submit]'); btn.disabled = true;
    try {
      if (up) {
        if (pw !== $('#au-p2').value) { btn.disabled = false; return note('Les deux mots de passe ne sont pas identiques.'); }
        const c = await fb.auth.createUserWithEmailAndPassword(auth, email, pw);
        await fb.auth.sendEmailVerification(c.user);
      } else await fb.auth.signInWithEmailAndPassword(auth, email, pw);
    } catch (e) { note(authMsg(e)); btn.disabled = false; }
  };
}
function verifyView(user) {
  shell(`<h1>Vérifiez votre adresse e-mail</h1>
    <p>Un e-mail de confirmation a été envoyé à <b>${esc(user.email)}</b>. Ouvrez-le et cliquez sur le lien, puis revenez ici.</p>
    <p class="sm mut">Pas reçu ? Regardez dans les courriers indésirables, ou renvoyez-le.</p>
    <div id="au-msg" class="note r" hidden role="alert"></div>
    <div class="row"><button class="btn p" id="vf-ok">J'ai cliqué sur le lien</button><button class="btn" id="vf-re">Renvoyer l'e-mail</button><button class="btn" id="vf-out">Se déconnecter</button></div>`);
  $('#vf-ok').onclick = async () => {
    try { await user.reload(); if (auth.currentUser.emailVerified) { await auth.currentUser.getIdToken(true); start(auth.currentUser); } else note("L'adresse n'est pas encore vérifiée."); }
    catch (e) { note(authMsg(e)); }
  };
  $('#vf-re').onclick = async () => { try { await fb.auth.sendEmailVerification(user); note('E-mail renvoyé.', 'i'); } catch (e) { note(authMsg(e)); } };
  $('#vf-out').onclick = () => signOutAll();
}
function configMissing() {
  shell(`<h1>Configuration manquante</h1><p>Le fichier <code>firebase-config.js</code> ne contient pas encore la configuration de votre projet Firebase.</p><p class="sm mut">Suivez l'étape « Coller la configuration » du fichier README.md.</p>`);
}

let started = false;
function start(user) {
  if (started) { location.reload(); return; }
  started = true;
  // le chargement des données de l'application commence ici
  const main = $('#main'); main.innerHTML = '<div class="load"><div class="hand">Ouverture du cahier…</div></div>';
  resolveUser(user);
}

async function init() {
  const cfg = window.ABAQUE_FIREBASE;
  if (!cfg || !cfg.apiKey || /COLLEZ|VOTRE/i.test(cfg.apiKey)) return configMissing();
  const [appM, authM, fsM] = await Promise.all([import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-firestore.js')]);
  fb = { app: appM, auth: authM, fs: fsM };
  app = appM.initializeApp(cfg);
  auth = authM.getAuth(app); auth.languageCode = 'fr';
  const emu = window.ABAQUE_EMULATORS;   // tests locaux uniquement
  let cache;
  try { cache = emu ? fsM.memoryLocalCache() : fsM.persistentLocalCache({ tabManager: fsM.persistentMultipleTabManager() }); } catch { cache = fsM.memoryLocalCache(); }
  fs = fsM.initializeFirestore(app, { localCache: cache, ignoreUndefinedProperties: true });
  if (emu) { authM.connectAuthEmulator(auth, 'http://127.0.0.1:' + (emu.auth || 9099), { disableWarnings: true }); fsM.connectFirestoreEmulator(fs, '127.0.0.1', emu.firestore || 8080); }
  try { await authM.getRedirectResult(auth); } catch (e) { console.warn(e); }
  authM.onAuthStateChanged(auth, user => {
    if (!user) { if (started) location.reload(); else loginView('in'); return; }
    if (!user.emailVerified) return verifyView(user);
    start(user);
  });
}
init().catch(e => { console.error(e); shell(`<h1>Connexion impossible</h1><p>${esc(e.message || e)}</p><button class="btn p" onclick="location.reload()">Réessayer</button>`); });
