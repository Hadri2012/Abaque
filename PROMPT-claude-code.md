# Prompt pour Claude Code — Abaque hors de claude.ai

> Ouvrez Claude Code **dans ce dossier** (`abaque-source`), puis copiez-collez tout le texte ci-dessous, à partir de « Contexte ».

---

## Contexte

Ce dossier contient **Abaque**, une plateforme scolaire (type Scoodle) qui fonctionne aujourd'hui comme une page hébergée sur claude.ai :

- `index.html` : la page et tout le CSS ;
- `app.js` : le script complet (c'est la concaténation des fichiers de `src/`, dans l'ordre 1 → 7) ;
- `src/1-core.js` … `src/7-admin.js` : le même code découpé par partie (cœur, état, coquille, élève, lecteur de manuel, professeur, administrateur) ;
- `exemples/` : une fiche PDF vierge et son corrigé, pour tester l'import.

Le code actuel utilise une API propre à claude.ai, `window.claude.use(...)`, pour :

- `db` : la base de données (documents JSON : `doc`, `collection`, `get`, `set`, `update` avec fusion des objets imbriqués, `delete`, `onSnapshot`, `where`, `limit`, `acquire`) ;
- `user` : l'identité (`id()`, `isOwner()`, `canEdit()`, `me()`) ;
- `assets` : l'envoi de fichiers (`upload(file)` → `{ id, url }`, servi à `/_blob/<id>`) ;
- `downloads` : le téléchargement de fichiers générés (`save({ filename, data })`) ;
- `tts` : la lecture à voix haute.

**Problème :** sur claude.ai, chaque utilisateur doit avoir un compte Claude (donc avoir 18 ans), et les personnes extérieures ne peuvent pas avoir un accès « contributeur ». Mes élèves (12 à 18 ans, en Belgique) ne peuvent donc pas créer de compte.

## Objectif

Faire d'Abaque un **site indépendant** où **n'importe qui peut créer son compte**, sans compte Claude, en gardant **toutes** les fonctionnalités et l'apparence actuelles.

Pile technique souhaitée :

- **Hébergement :** GitHub Pages (site statique) ;
- **Comptes :** Firebase Authentication (e-mail + mot de passe, et « Continuer avec Google ») ;
- **Données :** Cloud Firestore ;
- **Fichiers (PDF des manuels, corrigés, images, vidéos) :** Cloud Storage for Firebase.

Avant de commencer, **vérifie dans la documentation officielle de Firebase** ce qui est inclus dans le forfait gratuit (Spark) aujourd'hui, en particulier pour Cloud Storage et Cloud Functions. Si une fonctionnalité exige le forfait payant (Blaze), dis-le-moi clairement et propose une alternative gratuite avant de continuer.

## Méthode de travail

1. Lis tout le code de `src/` pour comprendre les fonctionnalités et le modèle de données.
2. Propose-moi un plan court (fichiers, étapes, ce que je dois faire moi-même dans la console Firebase), et attends mon accord.
3. Crée une **couche d'adaptation** (`firebase-adapter.js`) qui recrée `window.claude.use('db' | 'user' | 'assets' | 'downloads' | 'tts')` au-dessus de Firebase, pour modifier le moins possible le reste du code. Remplace par du code direct seulement là où l'adaptation ne suffit pas.
4. Garde le français partout dans l'interface.
5. Teste chaque étape avec l'**émulateur Firebase** (Auth, Firestore, Storage) avant de me demander de déployer.
6. À la fin, écris un `README.md` en français, très pas à pas, pour : créer le projet Firebase, activer les services, coller la configuration, déployer les règles, publier sur GitHub Pages, et devenir le premier administrateur.

## Comptes et rôles

- Page de connexion / inscription : e-mail + mot de passe (avec « mot de passe oublié » et vérification de l'e-mail) et Google.
- Le bouton **« Se déconnecter »** doit vraiment déconnecter (Firebase `signOut`).
- Rôles : `eleve`, `prof`, `admin`. Tout nouveau compte est **élève**. Une demande de rôle professeur est validée par un administrateur (écran « Rôles et demandes », déjà dans le code).
- Le **premier administrateur** est défini par une procédure simple décrite dans le README (par exemple : un document `config/admins` que je crée à la main dans la console).
- Remplace la logique `isOwner()` / `canEdit()` par les rôles stockés dans Firestore.
- Un administrateur peut passer en « Espace professeur » et « Espace élève » (déjà dans le code) ; en « Espace élève », il est traité exactement comme un élève.

## Sécurité (le plus important)

Écris des **règles de sécurité Firestore et Storage** strictes, vérifiées côté serveur, et des tests pour ces règles (émulateur + `@firebase/rules-unit-testing`) :

- un utilisateur ne peut créer et modifier **que son propre profil**, et ne peut **pas** changer lui-même son rôle ni ses licences ;
- les rôles ne sont modifiables que par un administrateur ;
- un élève ne lit **que ses propres résultats, messages personnels, notes et annotations** ; un professeur lit ceux des élèves de **ses** classes ; un administrateur lit tout ;
- seuls les professeurs et administrateurs créent classes, devoirs, évaluations, ressources ; seuls les administrateurs importent les manuels et gèrent les écoles et les codes ;
- un élève ne peut pas modifier un score après l'envoi (le professeur, lui, peut ajuster un résultat) ;
- les **réponses des exercices et les PDF corrigés** ne doivent pas être lisibles par un élève, sauf : élève qui a une **licence professeur** valide pour ce manuel (corrigés uniquement), ou corrigé **partagé** par le professeur avec sa classe, ou évaluation dont la correction a été rendue visible. Pour cela, sépare les réponses des énoncés (par exemple une collection `answers` distincte). Si corriger les exercices sans exposer les réponses demande une Cloud Function, explique-moi le choix (et le coût éventuel) avant de le faire ;
- **licences** (codes d'activation) — garde le fonctionnement actuel, mais rends-le sûr côté serveur :
  - chaque code est **à usage unique** (un seul compte, une seule fois) ;
  - type **élève** ou **professeur**, avec une **durée** définie par l'administrateur (X jours/semaines/mois/ans après activation, ou jusqu'à une date, ou sans limite) et une date limite d'utilisation du code ;
  - une licence élève ne s'active que sur un compte élève ; une licence professeur activée par un élève ne donne **que** la lecture du manuel et ses corrigés ;
  - supprimer un code utilisé **retire** la licence correspondante ;
  - la validité (date de fin) doit être vérifiée **dans les règles**, pas seulement dans l'interface ;
  - les codes en clair ne sont lisibles que par les administrateurs (le code actuel stocke un hachage SHA-256 ; garde ce principe ou propose mieux) ;
- les fichiers Storage : lecture des PDF élève selon l'accès au manuel, lecture des PDF corrigés selon les règles ci-dessus, écriture réservée aux administrateurs (manuels) et aux professeurs (ressources) ; limite de taille (20 Mo) et types autorisés (PDF, images, vidéos).

## Fonctionnalités à conserver (toutes déjà dans le code)

- **Élève :** création de compte, profil, comptes liés, plusieurs écoles, code de classe, codes d'activation, bibliothèque, manuels numériques, devoirs, exercices interactifs (réponse courte, QCM, 3 niveaux), entraînement libre, parcours adaptatif, MemoryLab (répétition espacée), lecteur immersif, remédiation, vidéos, résultats, messages, récompenses.
- **Professeur :** classes (code, élèves, déplacement, différenciation, manuels et ordre/masquage des chapitres, entraînement libre autorisé ou non, co-titulaires), import CSV de classes, bibliothèque et ressources (création, masquage, partage par classe, partage Teams / Google Classroom), préparation (fiches, corrigés, synthèses, méthodologies, remédiation, exercices), devoirs et tâches (standard, adaptatif, complémentaire, remédiation, programmation, élèves ciblés), évaluations (collectives, correction visible ou non, PDF imprimable, export Skore en CSV), résultats (tableau et suivi individuel, modification d'un résultat), communication, agenda, horaire, planification.
- **Manuel :** navigation, zoom, déplacement horizontal (glisser, barre, Maj + flèches), taille du texte, fond de page, stylo, surligneur, gomme, notes collantes, notes par page, rapporteur numérique, lecteur immersif, double affichage, pièces jointes, réponses (prof), **cadre réponse** (tracer un cadre → le corrigé apparaît dans la zone), partage des réponses et des annotations, export/import des annotations.
- **Administrateur :** écoles (inscription libre ou validée), utilisateurs (rôles, licences, retrait, suppression, export CSV), rôles et demandes, classes, import de manuels (texte structuré, ou **PDF élève + PDF corrigé**), codes d'activation, page « Accès ».

La lecture à voix haute utilise aujourd'hui une capacité de claude.ai : remplace-la par l'API du navigateur `speechSynthesis` (voix française).

## Contraintes

- Site **statique** (pas de serveur à moi), sauf si une Cloud Function est vraiment nécessaire et que je l'accepte.
- **Mobile d'abord** : tout doit bien fonctionner sur téléphone (le CSS actuel est déjà adapté, garde-le).
- Accessibilité : grands boutons, police lisible (Lexend), bon contraste.
- **Données d'élèves mineurs (RGPD, Belgique)** : ne collecte que le nécessaire (prénom, nom, e-mail), ajoute une page « Confidentialité » simple et une case de consentement à l'inscription, et une suppression complète du compte par l'utilisateur. Signale-moi les points à faire valider par la direction de l'école ; ne présente rien comme un avis juridique.
- Ne mets **aucune clé secrète** dans le code. (La configuration web de Firebase n'est pas secrète, mais les règles doivent tout protéger.)
- Pas de nom ni de logo de marques existantes (Scoodle, Plantyn, etc.).

## Ce que j'attends à la fin

1. Le site complet dans ce dossier, prêt pour GitHub Pages.
2. `firestore.rules`, `storage.rules`, `firebase.json` et les tests des règles.
3. Le `README.md` pas à pas.
4. La liste de ce que tu n'as pas pu faire ou vérifier, honnêtement.
