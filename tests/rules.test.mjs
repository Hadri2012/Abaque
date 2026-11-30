// Tests des règles de sécurité Firestore (émulateur + @firebase/rules-unit-testing)
// Lancer depuis le dossier tests : npm test
import { test, before, after, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, updateDoc, deleteDoc, getDocs, collection, query, where, writeBatch, Bytes } from 'firebase/firestore';

let env;
const DAY = 86400000;
const NOW = Date.now();

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-abaque',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8080 }
  });
});
after(async () => { await env.cleanup(); });

// jeu de données : admin A, professeur P (classe c1), autre professeur Q (classe c2), élèves E (c1) et F (c2)
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    const s = (p, d) => setDoc(doc(db, p), d);
    await s('config/admins', { uids: ['A'] });
    await s('config/admins2', { uids: 'A' });
    await s('roles/A', { role: 'admin', approved: true });
    await s('roles/P', { role: 'prof', approved: true });
    await s('roles/Q', { role: 'prof', approved: true });
    await s('schools/s1', { name: 'École', access: 'ouvert' });
    await s('manuals/m1', { title: 'Payant', free: false, chapters: [] });
    await s('manuals/m2', { title: 'Gratuit', free: true, chapters: [] });
    await s('manuals/m3', { title: 'Autre payant', free: false, chapters: [] });
    await s('classes/c1', { name: '1A', teacherUid: 'P', coTeachers: [], code: 'AAA111', manualIds: ['m1'], schoolId: 's1' });
    await s('classes/c2', { name: '2B', teacherUid: 'Q', coTeachers: [], code: 'BBB222', manualIds: [], schoolId: 's1' });
    await s('classcodes/AAA111', { classId: 'c1' });
    await s('classcodes/BBB222', { classId: 'c2' });
    const prof = (first, cls, t) => ({ first, last: 'X', color: '#000', schoolIds: ['s1'], curSchool: 's1', classIds: cls, teacherUids: t, teachersBy: {}, linked: [], requestedRole: null, consentAt: NOW, createdAt: NOW });
    await s('profiles/E', prof('E', ['c1'], ['P']));
    await s('profiles/F', prof('F', ['c2'], ['Q']));
    await s('profiles/P', prof('P', [], []));
    await s('work/E', { practice: {}, results: { t1: { score: 2, max: 5, at: NOW } }, teacherUids: ['P'] });
    await s('work/F', { practice: {}, results: {}, teacherUids: ['Q'] });
    await s('tasks/t1', { classId: 'c1', title: 'Devoir', owner: 'P' });
    await s('tasks/t2', { classId: 'c2', title: 'Devoir 2', owner: 'Q' });
    await s('msgs/g1', { classId: 'c1', from: 'P', text: 'Bonjour 1A', at: NOW });
    await s('msgs/g2', { classId: 'c2', from: 'Q', text: 'Bonjour 2B', at: NOW });
    await s('exercises/x1', { manualId: 'm1', chId: 'ch1', type: 'court', q: '1+1 ?', level: 1 });
    await s('answers/x1', { manualId: 'm1', chId: 'ch1', answer: '2', correct: 0, expl: '', shared: [] });
    await s('chap/m1.ch1', { manualId: 'm1', pages: [] });
    await s('chap/m3.ch1', { manualId: 'm3', pages: [] });
    await s('files/f1', { kind: 'manual', manualId: 'm3', owner: 'A', size: 10, type: 'application/pdf', n: 1 });
    await s('files/f1/c/0', { d: Bytes.fromUint8Array(new Uint8Array([1, 2, 3])) });
    await s('files/fa', { kind: 'answers', manualId: 'm3', owner: 'A', size: 10, type: 'application/pdf', n: 1, shared: [] });
    await s('files/fa/c/0', { d: Bytes.fromUint8Array(new Uint8Array([4])) });
    await s('codes/hE', { manualId: 'm3', type: 'eleve', dur: { n: 1, u: 'a' }, until: null, expires: null });
    await s('codes/hP', { manualId: 'm3', type: 'prof', dur: null, until: null, expires: null });
    await s('codes/hX', { manualId: 'm3', type: 'eleve', dur: null, until: null, expires: NOW - DAY });
    await s('codesecret/hE', { code: 'E123-4567', manualId: 'm3' });
    await s('data/users/E/notes', { 'm1:ch1:0': 'ma note' });
    await s('resources/r1', { title: 'Fiche 1A', cat: 'doc', classIds: ['c1'], private: true, owner: 'P', hidden: false });
    await s('resources/r2', { title: 'Corrigé privé', cat: 'corrige', classIds: [], private: true, owner: 'P', manualId: 'm3', hidden: false });
  });
});

const as = (uid, verified = true) => env.authenticatedContext(uid, { email_verified: verified }).firestore();
const anon = () => env.unauthenticatedContext().firestore();

// ---------- Profils et rôles ----------
test('non connecté ou e-mail non vérifié : aucun accès', async () => {
  await assertFails(getDoc(doc(anon(), 'manuals/m2')));
  await assertFails(getDoc(doc(as('E', false), 'profiles/E')));
});
test("un utilisateur crée seulement son propre profil, sans rôle ni licence", async () => {
  const p = { first: 'N', last: 'Ouveau', color: '#123', schoolIds: ['s1'], curSchool: 's1', classIds: [], teacherUids: [], teachersBy: {}, linked: [], requestedRole: null, consentAt: NOW, createdAt: NOW };
  await assertSucceeds(setDoc(doc(as('N'), 'profiles/N'), p));
  await assertFails(setDoc(doc(as('N'), 'profiles/Z'), p));
  await assertFails(setDoc(doc(as('M'), 'profiles/M'), { ...p, role: 'admin' }));
  await assertFails(setDoc(doc(as('M'), 'profiles/M'), { ...p, licenses: { m1__prof: { until: null } } }));
  await assertFails(setDoc(doc(as('M'), 'profiles/M'), { ...p, consentAt: null }));
});
test("rejoindre une classe exige son code", async () => {
  await assertFails(updateDoc(doc(as('E'), 'profiles/E'), { classIds: ['c1', 'c2'] }));
  await assertFails(updateDoc(doc(as('E'), 'profiles/E'), { classIds: ['c1', 'c2'], joinCode: 'AAA111' }));
  await assertSucceeds(updateDoc(doc(as('E'), 'profiles/E'), { classIds: ['c1', 'c2'], joinCode: 'BBB222', teacherUids: ['P', 'Q'] }));
});
test("l'utilisateur ne peut pas changer son rôle ; seul l'administrateur le peut", async () => {
  await assertFails(setDoc(doc(as('E'), 'roles/E'), { role: 'prof' }));
  await assertFails(setDoc(doc(as('P'), 'roles/E'), { role: 'prof' }));
  await assertSucceeds(setDoc(doc(as('A'), 'roles/E'), { role: 'prof' }));
});
test("amorçage : une personne listée dans config/admins se donne le rôle administrateur", async () => {
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'config/admins'), { uids: ['A', 'B'] }));
  await assertSucceeds(setDoc(doc(as('B'), 'roles/B'), { role: 'admin' }));
  await assertFails(setDoc(doc(as('E'), 'roles/E'), { role: 'admin' }));
});
test("un élève ne lit pas le profil d'un autre ; le professeur lit ceux de ses élèves", async () => {
  await assertFails(getDoc(doc(as('E'), 'profiles/F')));
  await assertSucceeds(getDoc(doc(as('P'), 'profiles/E')));
  await assertFails(getDoc(doc(as('P'), 'profiles/F')));
  await assertSucceeds(getDocs(query(collection(as('P'), 'profiles'), where('teacherUids', 'array-contains', 'P'))));
  await assertFails(getDocs(collection(as('P'), 'profiles')));
  await assertSucceeds(getDocs(collection(as('A'), 'profiles')));
});

// ---------- Résultats ----------
test("un élève lit seulement ses résultats ; le professeur ceux de ses classes ; l'admin tout", async () => {
  await assertSucceeds(getDoc(doc(as('E'), 'work/E')));
  await assertFails(getDoc(doc(as('E'), 'work/F')));
  await assertSucceeds(getDoc(doc(as('P'), 'work/E')));
  await assertFails(getDoc(doc(as('P'), 'work/F')));
  await assertSucceeds(getDocs(collection(as('A'), 'work')));
});
test("un élève ne modifie pas un score déjà envoyé ; le professeur peut l'ajuster", async () => {
  await assertFails(setDoc(doc(as('E'), 'work/E'), { results: { t1: { score: 5, max: 5, at: NOW } } }, { merge: true }));
  await assertFails(updateDoc(doc(as('E'), 'work/E'), { 'results.t1.score': 5 }));
  await assertSucceeds(setDoc(doc(as('E'), 'work/E'), { results: { t9: { score: 1, max: 5, at: NOW } } }, { merge: true }));
  await assertFails(setDoc(doc(as('E'), 'work/E'), { rewards: { r: { label: '★' } } }, { merge: true }));
  await assertSucceeds(setDoc(doc(as('P'), 'work/E'), { results: { t1: { adjusted: 4, adjustedBy: 'P' } } }, { merge: true }));
  await assertFails(setDoc(doc(as('Q'), 'work/E'), { results: { t1: { adjusted: 0 } } }, { merge: true }));
});

// ---------- Messages, notes, annotations ----------
test("messages de classe : les élèves de la classe seulement", async () => {
  await assertSucceeds(getDocs(query(collection(as('E'), 'msgs'), where('classId', '==', 'c1'))));
  await assertFails(getDocs(query(collection(as('E'), 'msgs'), where('classId', '==', 'c2'))));
  await assertFails(setDoc(doc(as('E'), 'msgs/x'), { classId: 'c1', from: 'E', text: 'spam', at: NOW }));
  await assertSucceeds(setDoc(doc(as('P'), 'msgs/x'), { classId: 'c1', from: 'P', text: 'ok', at: NOW }));
  await assertFails(setDoc(doc(as('P'), 'msgs/y'), { classId: 'c2', from: 'P', text: 'pas ma classe', at: NOW }));
});
test("notes et annotations privées : personne d'autre, même pas l'admin", async () => {
  await assertSucceeds(getDoc(doc(as('E'), 'data/users/E/notes')));
  await assertFails(getDoc(doc(as('F'), 'data/users/E/notes')));
  await assertFails(getDoc(doc(as('A'), 'data/users/E/notes')));
  await assertFails(setDoc(doc(as('P'), 'data/users/E/notes'), { x: 1 }));
});

// ---------- Création de contenus ----------
test("seuls professeurs et admins créent classes, devoirs, ressources", async () => {
  await assertFails(setDoc(doc(as('E'), 'classes/cx'), { name: 'x', teacherUid: 'E', coTeachers: [], manualIds: [] }));
  await assertSucceeds(setDoc(doc(as('P'), 'classes/cx'), { name: 'x', teacherUid: 'P', coTeachers: [], manualIds: [] }));
  await assertFails(setDoc(doc(as('E'), 'tasks/tx'), { classId: 'c1', title: 'x' }));
  await assertSucceeds(setDoc(doc(as('P'), 'tasks/tx'), { classId: 'c1', title: 'x' }));
  await assertFails(setDoc(doc(as('P'), 'tasks/ty'), { classId: 'c2', title: 'pas ma classe' }));
  await assertFails(setDoc(doc(as('E'), 'resources/rx'), { title: 'x', owner: 'E', classIds: [] }));
  await assertSucceeds(setDoc(doc(as('P'), 'resources/rx'), { title: 'x', owner: 'P', classIds: [], private: true }));
});
test("seuls les admins importent les manuels et gèrent écoles et codes", async () => {
  await assertFails(setDoc(doc(as('P'), 'manuals/mx'), { title: 'x' }));
  await assertSucceeds(setDoc(doc(as('A'), 'manuals/mx'), { title: 'x' }));
  await assertFails(setDoc(doc(as('P'), 'schools/sx'), { name: 'x' }));
  await assertFails(setDoc(doc(as('P'), 'codes/hz'), { manualId: 'm1', type: 'prof' }));
  await assertSucceeds(setDoc(doc(as('A'), 'codes/hz'), { manualId: 'm1', type: 'prof' }));
});
test("un professeur ne met dans sa classe qu'un manuel auquel il a accès", async () => {
  await assertFails(updateDoc(doc(as('Q'), 'classes/c2'), { manualIds: ['m3'], lastManual: 'm3' }));
  await assertSucceeds(updateDoc(doc(as('Q'), 'classes/c2'), { manualIds: ['m2'], lastManual: 'm2' }));
});

// ---------- Réponses et corrigés ----------
test("les réponses ne sont pas lisibles avant la tentative de l'élève", async () => {
  await assertSucceeds(getDoc(doc(as('E'), 'exercises/x1')));
  await assertFails(getDoc(doc(as('E'), 'answers/x1')));
  await assertSucceeds(setDoc(doc(as('E'), 'attempts/E_x1'), { uid: 'E', exId: 'x1', a: '3', at: NOW }));
  await assertSucceeds(getDoc(doc(as('E'), 'answers/x1')));
  // la tentative ne se modifie pas
  await assertFails(setDoc(doc(as('E'), 'attempts/E_x1'), { uid: 'E', exId: 'x1', a: '2', at: NOW }));
  await assertFails(setDoc(doc(as('E'), 'attempts/F_x1'), { uid: 'F', exId: 'x1', a: '2', at: NOW }));
});
test("réponses partagées par le professeur avec la classe", async () => {
  await assertFails(getDoc(doc(as('E'), 'answers/x1')));
  await env.withSecurityRulesDisabled(c => updateDoc(doc(c.firestore(), 'answers/x1'), { shared: ['c1'] }));
  await assertSucceeds(getDoc(doc(as('E'), 'answers/x1')));
  await assertFails(getDoc(doc(as('F'), 'answers/x1')));
});
test("un énoncé ne peut pas contenir sa réponse (sauf carte MemoryLab)", async () => {
  await assertFails(setDoc(doc(as('P'), 'exercises/x9'), { manualId: 'm1', type: 'court', q: 'q', answer: '2' }));
  await assertSucceeds(setDoc(doc(as('P'), 'exercises/x9'), { manualId: 'm1', type: 'carte', q: 'recto', answer: 'verso' }));
});
test("PDF corrigé : refusé à l'élève, accordé avec une licence professeur ou un partage", async () => {
  await assertFails(getDoc(doc(as('E'), 'files/fa/c/0')));
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'licenses/E_m3_prof'), { uid: 'E', manualId: 'm3', type: 'prof', until: null, h: 'hP', at: NOW }));
  await assertSucceeds(getDoc(doc(as('E'), 'files/fa/c/0')));
  await assertFails(getDoc(doc(as('F'), 'files/fa/c/0')));
  await env.withSecurityRulesDisabled(c => updateDoc(doc(c.firestore(), 'files/fa'), { shared: ['c2'] }));
  await assertSucceeds(getDoc(doc(as('F'), 'files/fa/c/0')));
});

// ---------- Manuels et fichiers ----------
test("PDF élève et pages : seulement avec l'accès au manuel", async () => {
  await assertFails(getDoc(doc(as('E'), 'files/f1/c/0')));
  await assertFails(getDoc(doc(as('E'), 'chap/m3.ch1')));
  // m1 est donné par la classe c1 : l'élève déclare la classe (grant), qui est revérifiée
  await assertFails(getDoc(doc(as('E'), 'chap/m1.ch1')));
  await assertFails(setDoc(doc(as('F'), 'grants/F_m1'), { uid: 'F', manualId: 'm1', via: 'c1' }));
  await assertSucceeds(setDoc(doc(as('E'), 'grants/E_m1'), { uid: 'E', manualId: 'm1', via: 'c1' }));
  await assertSucceeds(getDoc(doc(as('E'), 'chap/m1.ch1')));
  // le professeur retire le manuel de la classe : l'accès disparaît
  await env.withSecurityRulesDisabled(c => updateDoc(doc(c.firestore(), 'classes/c1'), { manualIds: [] }));
  await assertFails(getDoc(doc(as('E'), 'chap/m1.ch1')));
});
test("envoi de fichiers : type, taille et rôle contrôlés", async () => {
  const meta = { kind: 'res', owner: 'P', size: 1000, type: 'application/pdf', n: 1, resId: 'r1' };
  await assertFails(setDoc(doc(as('E'), 'files/fe'), { ...meta, owner: 'E' }));
  await assertSucceeds(setDoc(doc(as('P'), 'files/fp'), meta));
  await assertFails(setDoc(doc(as('P'), 'files/fq'), { ...meta, size: 21 * 1024 * 1024 }));
  await assertFails(setDoc(doc(as('P'), 'files/fr'), { ...meta, type: 'text/html' }));
  await assertFails(setDoc(doc(as('P'), 'files/fs'), { ...meta, kind: 'manual' }));
  await assertSucceeds(setDoc(doc(as('A'), 'files/ft'), { ...meta, owner: 'A', kind: 'manual', manualId: 'm1' }));
  await assertSucceeds(setDoc(doc(as('P'), 'files/fp/c/0'), { d: Bytes.fromUint8Array(new Uint8Array(10)) }));
  await assertFails(setDoc(doc(as('Q'), 'files/fp/c/1'), { d: Bytes.fromUint8Array(new Uint8Array(10)) }));
});

// ---------- Licences ----------
async function claim(uid, h, until, type = 'eleve', mid = 'm3') {
  const db = as(uid), b = writeBatch(db);
  b.set(doc(db, 'claims/' + h), { uid, at: NOW, manualId: mid, type, until });
  b.set(doc(db, `licenses/${uid}_${mid}_${type}`), { uid, manualId: mid, type, until, h, at: NOW });
  return b.commit();
}
test("code à usage unique : un seul compte, une seule fois", async () => {
  await assertSucceeds(claim('E', 'hE', NOW + 300 * DAY));
  await assertFails(claim('F', 'hE', NOW + 300 * DAY));
  await assertFails(claim('E', 'hE', NOW + 300 * DAY));
});
test("la durée de la licence ne peut pas être allongée par l'élève", async () => {
  await assertFails(claim('E', 'hE', NOW + 5 * 366 * DAY));
  await assertFails(claim('E', 'hE', null));
});
test("code expiré refusé ; licence élève refusée à un professeur", async () => {
  await assertFails(claim('E', 'hX', null));
  await assertFails(claim('P', 'hE', NOW + 100 * DAY));
  await assertSucceeds(claim('P', 'hP', null, 'prof'));
});
test("une licence ne se crée pas sans code", async () => {
  await assertFails(setDoc(doc(as('E'), 'licenses/E_m3_eleve'), { uid: 'E', manualId: 'm3', type: 'eleve', until: null, h: 'inexistant', at: NOW }));
});
test("la licence donne l'accès ; expirée, elle ne donne plus rien (vérifié par les règles)", async () => {
  await assertSucceeds(claim('E', 'hE', NOW + 300 * DAY));
  await assertSucceeds(getDoc(doc(as('E'), 'files/f1/c/0')));
  await env.withSecurityRulesDisabled(c => updateDoc(doc(c.firestore(), 'licenses/E_m3_eleve'), { until: NOW - 1000 }));
  await assertFails(getDoc(doc(as('E'), 'files/f1/c/0')));
});
test("licence professeur activée par un élève : manuel et corrigés seulement", async () => {
  await assertSucceeds(claim('E', 'hP', null, 'prof'));
  await assertSucceeds(getDoc(doc(as('E'), 'files/f1/c/0')));
  await assertSucceeds(getDoc(doc(as('E'), 'files/fa/c/0')));
  await assertSucceeds(getDoc(doc(as('E'), 'resources/r2')));
  // il reste élève : pas de création de classe ni de devoir
  await assertFails(setDoc(doc(as('E'), 'classes/cz'), { name: 'x', teacherUid: 'E', coTeachers: [], manualIds: [] }));
});
test("supprimer un code utilisé retire la licence (l'admin supprime la licence)", async () => {
  await assertSucceeds(claim('E', 'hE', NOW + 300 * DAY));
  await assertFails(deleteDoc(doc(as('P'), 'licenses/E_m3_eleve')));
  await assertSucceeds(deleteDoc(doc(as('A'), 'licenses/E_m3_eleve')));
  await assertSucceeds(deleteDoc(doc(as('A'), 'claims/hE')));
  await assertFails(getDoc(doc(as('E'), 'files/f1/c/0')));
});
test("codes en clair : administrateurs seulement ; pas de liste des codes", async () => {
  await assertFails(getDoc(doc(as('P'), 'codesecret/hE')));
  await assertSucceeds(getDoc(doc(as('A'), 'codesecret/hE')));
  await assertFails(getDocs(collection(as('E'), 'codes')));
  await assertSucceeds(getDoc(doc(as('E'), 'codes/hE')));
  await assertFails(getDocs(collection(as('E'), 'classcodes')));
});

// ---------- Devoirs ----------
test("un élève voit les devoirs de sa classe, pas ceux des autres", async () => {
  await assertSucceeds(getDocs(query(collection(as('E'), 'tasks'), where('classId', '==', 'c1'))));
  await assertFails(getDocs(query(collection(as('E'), 'tasks'), where('classId', '==', 'c2'))));
  await assertFails(getDocs(collection(as('E'), 'tasks')));
});
test("ressources : partagées avec la classe, ou publiques", async () => {
  await assertSucceeds(getDoc(doc(as('E'), 'resources/r1')));
  await assertFails(getDoc(doc(as('F'), 'resources/r1')));
  await assertFails(getDoc(doc(as('E'), 'resources/r2')));
  await assertSucceeds(getDocs(query(collection(as('E'), 'resources'), where('classIds', 'array-contains', 'c1'))));
});

// ---------- Requêtes réellement utilisées par l'application ----------
test("requêtes de l'élève acceptées par les règles", async () => {
  const E = as('E'), q = (c, ...w) => getDocs(query(collection(E, c), ...w.map(x => where(...x))));
  await assertSucceeds(q('licenses', ['uid', '==', 'E']));
  await assertSucceeds(q('resources', ['private', '==', false]));
  await assertSucceeds(q('resources', ['classIds', 'array-contains', 'c1']));
  await assertSucceeds(q('answers', ['shared', 'array-contains', 'c1']));
  await assertFails(q('answers', ['shared', 'array-contains', 'c2']));
  await assertSucceeds(q('ann', ['classId', '==', 'c1']));
  await assertSucceeds(q('attempts', ['uid', '==', 'E']));
  await assertSucceeds(q('grants', ['uid', '==', 'E']));
  await assertSucceeds(getDocs(collection(E, 'data/users/E')));
  await assertSucceeds(getDocs(collection(E, 'exercises')));
  await assertSucceeds(getDocs(collection(E, 'staff')));
  await assertSucceeds(getDocs(collection(E, 'manuals')));
  await assertSucceeds(getDocs(collection(E, 'schools')));
  await assertFails(q('answers', ['manualId', '==', 'm3']));
  await assertSucceeds(claim('E', 'hP', null, 'prof'));
  await assertSucceeds(q('answers', ['manualId', '==', 'm3']));
  await assertSucceeds(q('resources', ['cat', '==', 'corrige'], ['manualId', '==', 'm3']));
});
test("requêtes du professeur acceptées par les règles", async () => {
  const P = as('P'), q = (c, ...w) => getDocs(query(collection(P, c), ...w.map(x => where(...x))));
  await assertSucceeds(q('classes', ['teacherUid', '==', 'P']));
  await assertSucceeds(q('classes', ['coTeachers', 'array-contains', 'P']));
  await assertSucceeds(q('work', ['teacherUids', 'array-contains', 'P']));
  await assertSucceeds(q('tasks', ['classId', '==', 'c1']));
  await assertSucceeds(q('msgs', ['classId', '==', 'c1']));
  await assertSucceeds(q('answers', ['manualId', '==', 'm2']));
  await assertSucceeds(q('answers', ['owner', '==', 'P']));
  await assertFails(q('answers', ['manualId', '==', 'm3']));
  await assertSucceeds(getDocs(collection(P, 'roles')));
  await assertSucceeds(getDocs(collection(P, 'resources')));
  // manuel de sa classe (m1) : accès aux réponses après déclaration de la classe
  await assertSucceeds(setDoc(doc(P, 'grants/P_m1'), { uid: 'P', manualId: 'm1', via: 'c1' }));
  await assertSucceeds(q('answers', ['manualId', '==', 'm1']));
});
test("requêtes de l'administrateur acceptées par les règles", async () => {
  const A = as('A');
  for (const c of ['profiles', 'roles', 'classes', 'work', 'tasks', 'msgs', 'ann', 'answers', 'licenses', 'codesecret', 'claims', 'resources']) await assertSucceeds(getDocs(collection(A, c)));
});
test("le professeur synchronise les professeurs d'un élève et partage les réponses", async () => {
  await assertSucceeds(setDoc(doc(as('P'), 'profiles/E'), { classIds: [], teachersBy: { c1: [] }, teacherUids: [] }, { merge: true }));
  await assertSucceeds(setDoc(doc(as('P'), 'answers/x1'), { shared: ['c1'] }, { merge: true }));
});
test("amorçage : uids accepté aussi sous forme de texte", async () => {
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'config/admins'), { uids: 'B' }));
  await assertSucceeds(getDoc(doc(as('B'), 'config/admins')));
  await assertSucceeds(setDoc(doc(as('B'), 'roles/B'), { role: 'admin' }));
  await assertFails(setDoc(doc(as('E'), 'roles/E'), { role: 'admin' }));
});
test("parent : mêmes droits qu'un élève", async () => {
  const p = { first: 'Pa', last: 'Rent', color: '#123', schoolIds: ['s1'], curSchool: 's1', classIds: [], teacherUids: [], teachersBy: {}, linked: [], requestedRole: 'parent', consentAt: NOW, createdAt: NOW };
  await assertSucceeds(setDoc(doc(as('G'), 'profiles/G'), p));
  await assertSucceeds(claim('G', 'hE', NOW + 100 * DAY));
  await assertFails(setDoc(doc(as('G'), 'classes/cg'), { name: 'x', teacherUid: 'G', coTeachers: [], manualIds: [] }));
  await assertFails(getDoc(doc(as('G'), 'answers/x1')));
  await assertFails(getDoc(doc(as('G'), 'work/E')));
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'roles/H'), { role: 'parent' }));
  await assertFails(setDoc(doc(as('H'), 'tasks/th'), { classId: 'c1', title: 'x' }));
});
test("lien parent-enfant : seul l'enfant ouvre l'accès, en lecture seule", async () => {
  await assertSucceeds(setDoc(doc(as('G'), 'parentcodes/hg'), { uid: 'G', name: 'Parent G', expires: NOW + DAY }));
  await assertFails(getDocs(collection(as('E'), 'parentcodes')));
  await assertSucceeds(getDoc(doc(as('E'), 'parentcodes/hg')));
  // avant le lien : rien
  await assertFails(getDoc(doc(as('G'), 'profiles/E')));
  await assertFails(getDoc(doc(as('G'), 'work/E')));
  // un parent ne peut pas s'ajouter lui-même au profil de l'enfant
  await assertFails(setDoc(doc(as('G'), 'profiles/E'), { parentUids: ['G'] }, { merge: true }));
  // l'enfant ajoute le parent
  await assertSucceeds(setDoc(doc(as('E'), 'profiles/E'), { parentUids: ['G'], parentNames: { G: 'Parent G' } }, { merge: true }));
  await assertSucceeds(getDoc(doc(as('G'), 'profiles/E')));
  await assertSucceeds(getDoc(doc(as('G'), 'work/E')));
  await assertSucceeds(getDocs(query(collection(as('G'), 'profiles'), where('parentUids', 'array-contains', 'G'))));
  // lecture seule ; pas d'accès aux autres enfants, aux notes privées ni aux devoirs de la classe
  await assertFails(setDoc(doc(as('G'), 'work/E'), { results: { t1: { adjusted: 5 } } }, { merge: true }));
  await assertFails(getDoc(doc(as('G'), 'work/F')));
  await assertFails(getDoc(doc(as('G'), 'data/users/E/notes')));
  // l'enfant retire le parent
  await assertSucceeds(setDoc(doc(as('E'), 'profiles/E'), { parentUids: [] }, { merge: true }));
  await assertFails(getDoc(doc(as('G'), 'work/E')));
});
