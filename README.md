# Abaque — plateforme scolaire

Abaque est un site statique (hébergé sur **GitHub Pages**) qui utilise **Firebase** pour les comptes et les données :

- **Firebase Authentication** : comptes par adresse e-mail + mot de passe (avec vérification de l'e-mail et « mot de passe oublié »), ou « Continuer avec Google » ;
- **Cloud Firestore** : toutes les données, y compris les fichiers (PDF des manuels, corrigés, images, vidéos), découpés en morceaux de 900 Ko ;
- **règles de sécurité** (`firestore.rules`) : c'est le serveur de Google qui vérifie chaque lecture et chaque écriture.

Tout fonctionne avec le **forfait gratuit Spark** : il n'y a pas de Cloud Storage ni de Cloud Functions (voir « Limites » plus bas).

> Les intitulés de la console Firebase changent parfois un peu. Si un bouton ne porte pas exactement le nom indiqué ici, cherchez l'intitulé le plus proche.

---

## Contenu du dossier

| Fichier | Rôle |
|---|---|
| `index.html` | la page et tout le CSS |
| `app.js` | le script complet (**généré** : concaténation de `src/1-core.js` … `src/7-admin.js`) |
| `src/` | le code, découpé par partie (cœur, état, coquille, élève, lecteur de manuel, professeur, administrateur) |
| `firebase-adapter.js` | la couche d'adaptation : connexion, base de données, fichiers, téléchargements, lecture à voix haute |
| `firebase-config.js` | **la configuration de votre projet Firebase (à remplir)** |
| `firestore.rules` | les règles de sécurité de la base |
| `firebase.json`, `firestore.indexes.json` | configuration pour l'outil `firebase` (déploiement des règles, émulateurs) |
| `confidentialite.html` | la page « Confidentialité » (modèle à compléter) |
| `tests/` | les tests des règles de sécurité (émulateur) |
| `build.sh` | reconstruit `app.js` après une modification dans `src/` |
| `exemples/` | une fiche PDF vierge et son corrigé, pour tester l'import |

---

## Mise en place, pas à pas

### 1. Créer le projet Firebase

1. Allez sur <https://console.firebase.google.com> et connectez-vous avec un compte Google (de préférence un compte de l'école).
2. Cliquez sur **Créer un projet** (ou « Ajouter un projet »). Nom : par exemple `abaque-monecole`.
3. Google Analytics : vous pouvez le **désactiver** (Abaque ne l'utilise pas).
4. Le projet est créé avec le **forfait Spark (sans frais)**. N'ajoutez pas de carte bancaire : rien dans Abaque n'en a besoin.

### 2. Activer les comptes (Authentication)

1. Menu de gauche : **Créer** → **Authentication** → **Commencer**.
2. Onglet **Mode de connexion** (Sign-in method) :
   - **Adresse e-mail/Mot de passe** → Activer → Enregistrer (laissez « Lien par e-mail » désactivé) ;
   - **Google** → Activer → choisissez l'adresse e-mail d'assistance → Enregistrer.
3. Onglet **Modèles** : choisissez la langue **français** pour les e-mails (vérification d'adresse, réinitialisation du mot de passe).
4. Onglet **Paramètres** → **Domaines autorisés** : ajoutez le domaine de votre site GitHub Pages, par exemple `hadri2012.github.io` (sans `https://` ni chemin). Sans cela, « Continuer avec Google » est refusé.

### 3. Créer la base de données (Cloud Firestore)

1. Menu : **Créer** → **Firestore Database** → **Créer une base de données**.
2. Édition : **Standard**.
3. **Emplacement** : choisissez une région européenne, par exemple `europe-west1` (Belgique). ⚠️ L'emplacement ne peut plus être changé ensuite.
4. Mode : **production** (tout est fermé par défaut ; les règles d'Abaque ouvriront ce qu'il faut à l'étape 5).

### 4. Coller la configuration

1. Roue dentée en haut à gauche → **Paramètres du projet** → onglet **Général**.
2. En bas, **Vos applications** → icône **Web** (`</>`). Nom : `Abaque`. Ne cochez pas « Firebase Hosting ». → **Enregistrer l'application**.
3. Firebase affiche un bloc `const firebaseConfig = { apiKey: "...", authDomain: "...", projectId: "...", ... }`.
4. Ouvrez `firebase-config.js` et remplacez les 4 valeurs par les vôtres :

```js
window.ABAQUE_FIREBASE = {
  apiKey: 'AIza…',
  authDomain: 'abaque-monecole.firebaseapp.com',
  projectId: 'abaque-monecole',
  appId: '1:123…:web:abc…'
};
```

Cette configuration **n'est pas secrète** (elle est visible par tout visiteur du site) : ce sont les règles de sécurité qui protègent les données. Ne mettez **aucune autre clé** dans le code.

### 5. Publier les règles de sécurité

**Méthode simple (console) :**

1. **Firestore Database** → onglet **Règles**.
2. Effacez tout le contenu, puis collez **tout** le contenu du fichier `firestore.rules`.
3. Cliquez sur **Publier**.

**Méthode avec l'outil en ligne de commande** (si Node.js est installé) :

```bash
npm install -g firebase-tools
```

```bash
firebase login
```

```bash
firebase deploy --only firestore:rules --project abaque-monecole
```

### 6. Publier le site sur GitHub Pages

1. Le code doit être sur la branche **`main`** du dépôt (fusionnez la branche de travail si besoin).
2. Sur GitHub : dépôt → **Settings** → **Pages**.
3. **Source** : *Deploy from a branch* ; **Branch** : `main`, dossier **`/ (root)`** → **Save**.
4. Après une à deux minutes, le site est en ligne, par exemple à `https://hadri2012.github.io/Abaque/`.
5. Vérifiez que le domaine (`hadri2012.github.io`) est bien dans les **Domaines autorisés** (étape 2.4).

### 7. Devenir le premier administrateur

1. Ouvrez le site, cliquez sur **Créer un compte**, utilisez votre adresse e-mail, puis cliquez sur le lien reçu par e-mail et sur « J'ai cliqué sur le lien ».
2. Dans la console Firebase : **Authentication** → onglet **Utilisateurs** → copiez votre **UID utilisateur** (une longue suite de lettres et de chiffres).
3. **Firestore Database** → onglet **Données** → **Commencer une collection** :
   - ID de la collection : `config`
   - ID du document : `admins`
   - champ : `uids`, type **array** (tableau), avec une valeur de type **string** : votre UID collé.
   - **Enregistrer**.
4. Rechargez le site : il vous propose de créer votre profil et **le nom de votre établissement**. Vous êtes administrateur.

Pour ajouter un autre administrateur plus tard : dans Abaque, **Utilisateurs** → choisissez le rôle **Administrateur** (inutile de retoucher `config/admins`).

### 8. Utilisation

- Tout nouveau compte est **élève**. Un professeur coche « Professeur » à l'inscription ; un administrateur valide sa demande dans **Rôles et demandes**.
- **Parents** : un parent coche « Parent » à l'inscription (mêmes droits qu'un élève, sans validation). Dans « Mes enfants », il génère un code valable 24 heures ; l'enfant le saisit dans **Profil → Mes parents**. Le parent voit alors, en lecture seule, les résultats des devoirs, l'entraînement, les récompenses et les messages personnels des professeurs de cet enfant ; pas les notes des évaluations, ni les notes et annotations privées. L'enfant peut retirer le lien à tout moment.
- L'administrateur importe les manuels (**Manuels (import)** : texte structuré, ou PDF élève + PDF corrigé) et crée les **codes d'activation**.
- Le professeur crée ses classes ; les élèves les rejoignent avec le **code de classe**.

---

## Modifier le code

Modifiez les fichiers de `src/`, puis reconstruisez `app.js` :

```bash
./build.sh
```

## Tester les règles de sécurité (émulateur)

Il faut Node.js (version 20 ou plus) et Java (version 11 ou plus).

```bash
cd tests && npm install && npm test
```

Les tests (`tests/rules.test.mjs`) vérifient notamment : chacun ne modifie que son profil et ne change ni son rôle ni ses licences ; un élève ne lit que ses propres résultats, messages, notes et annotations ; un professeur ne lit que ceux de ses classes ; un élève ne modifie pas un score déjà envoyé ; les réponses et les PDF corrigés restent fermés sauf tentative, licence professeur ou partage ; les codes sont à usage unique, leur durée est contrôlée, la date de fin est vérifiée par les règles ; les fichiers sont limités à 20 Mo et à certains types.

Pour essayer tout le site en local avec les émulateurs, lancez `npx firebase emulators:start --only auth,firestore --project demo-abaque` dans `tests/`, servez le dossier avec un petit serveur web local, et dans `firebase-config.js` utilisez `projectId: 'demo-abaque'` et ajoutez la ligne `window.ABAQUE_EMULATORS = { auth: 9099, firestore: 8080 };` (**à retirer avant de publier**).

---

## Limites du forfait gratuit (Spark) et choix faits

Sources : [tarifs Firebase](https://firebase.google.com/pricing), [FAQ Cloud Storage](https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024), [quotas Firestore](https://firebase.google.com/docs/firestore/quotas) (consultés le 29 novembre 2026).

- **Cloud Storage** exige désormais le forfait payant Blaze (FAQ Firebase). Les fichiers sont donc stockés **dans Firestore**, en morceaux.
- **Quotas Firestore gratuits** : 1 Gio de données au total, 50 000 lectures, 20 000 écritures et 20 000 suppressions par jour, 10 Gio de transfert sortant par mois ; une seule base gratuite par projet.
- Conséquences :
  - un PDF de 15 Mo coûte environ 17 lectures et 15 Mo de transfert **la première fois** qu'un élève l'ouvre ; ensuite, il est gardé sur l'appareil (cache du navigateur, effacé à la déconnexion) ;
  - avec beaucoup d'élèves et de gros PDF, les **10 Gio par mois** peuvent être atteints : préférez des PDF légers, et des **liens** (YouTube…) plutôt que des fichiers vidéo ;
  - quand un quota est atteint, Firestore refuse les opérations jusqu'au lendemain (ou au mois suivant pour le transfert) : rien n'est facturé sur Spark.
- **Correction sans Cloud Function** : un élève ne peut lire la réponse d'un exercice qu'**après** avoir enregistré sa propre tentative (non modifiable). Pour une évaluation dont la correction n'est pas encore visible, les réponses restent fermées et c'est l'ordinateur du professeur qui calcule la note quand il ouvre l'évaluation.

---

## Ce qui n'a pas pu être fait ou vérifié (honnêtement)

1. **Testé seulement avec les émulateurs Firebase**, pas avec un vrai projet Firebase : les tests des règles passent, et un scénario complet a été joué dans un navigateur (administrateur, professeur, élève, import texte et PDF, devoir, évaluation, licences, partage du corrigé, déconnexion). La connexion **Google**, l'envoi réel des **e-mails** de vérification et la publication sur GitHub Pages n'ont pas été testés.
2. **Score des devoirs calculé dans le navigateur** de l'élève : un élève qui contourne l'interface pourrait envoyer un faux score (il ne peut pas le modifier après l'envoi). Le professeur voit les réponses données et peut **modifier le résultat**. Seule une Cloud Function (forfait Blaze) supprimerait ce risque.
3. Après sa première tentative sur un exercice, un élève peut relire sa réponse attendue. Si le même exercice revient plus tard dans une évaluation, il la connaît déjà (c'était déjà le cas dans la version d'origine).
4. Les **énoncés** des exercices et les ressources marquées « publiques » sont lisibles par tout compte connecté (pas les réponses).
5. **Comptes liés** : ils sont seulement notés dans le profil ; ils ne partagent plus les licences (les règles ne peuvent pas le vérifier de façon sûre).
6. Un professeur ne peut ajouter à sa classe qu'un manuel auquel **il** a accès ; ses élèves y accèdent ensuite par la classe, et les co-titulaires aussi.
7. Le niveau de différenciation de chaque élève est enregistré dans la classe : un élève de la classe pourrait le lire en contournant l'interface (avec des identifiants techniques, sans les noms).
8. Quand un **administrateur** supprime un compte, le compte de connexion reste dans **Authentication** : supprimez-le aussi dans la console. Quand l'**utilisateur** supprime lui-même son compte (Profil), tout est effacé, sauf la trace d'utilisation de ses codes d'activation et son document de rôle.
9. La connexion **Smartschool** n'est toujours pas possible (il faut un serveur).
10. Le code d'origine contenait un défaut : les formules mathématiques (MathJax) ne s'affichaient jamais. Il est corrigé (`src/1-core.js`).

## Points à faire valider par la direction de l'école

Ceci n'est pas un avis juridique.

- Le texte de `confidentialite.html` (responsable, contact, durée de conservation, région d'hébergement).
- L'**âge** à partir duquel un élève peut consentir seul à l'inscription, et la manière d'informer les parents.
- Le recours à Google (Firebase) comme hébergeur des données d'élèves mineurs, et la région choisie.
- Qui reçoit le rôle administrateur, et la procédure de suppression des comptes en fin de scolarité.
- Le lien parent-enfant : c'est l'élève qui l'accepte en saisissant le code ; Abaque ne vérifie pas que la personne est réellement son parent. À l'inverse, un parent ne peut pas suivre son enfant sans son accord dans l'application.
