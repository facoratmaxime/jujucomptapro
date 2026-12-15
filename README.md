# Not'axe

Outil de taxation pour les notaires taxateurs (actuellement utilisé par une étude).

Application web (PWA) : partie **Comptabilité** prête, partie **Ressources humaines** à venir.

## Principe
- **Le code** de l'application est hébergé sur GitHub Pages (public, sans aucune donnée) :
  `https://facoratmaxime.github.io/jujucomptapro/`
- **Les données** (PDF, notes, fiches de taxation) sont enregistrées **sur chaque appareil** (stockage du navigateur)
  et **synchronisées avec Google Drive**, dans le dossier *Mon Drive › Not'axe*. Elles ne passent jamais par GitHub.
- **Hors ligne** : l'application s'ouvre et fonctionne sans connexion (service worker + données locales).
  Les modifications partent dans Drive dès que le réseau revient ; celles faites sur les autres appareils sont récupérées.
- Fonctionne sur le PC du cabinet, un ordinateur perso et un téléphone, sans rien installer
  (Chrome, Edge, Firefox ou Safari récents).

## Synchronisation Google Drive
- Connexion Google dans l'application (menu *Données › Google Drive et import*).
- Droit demandé : `drive.file` — l'application ne voit **que les fichiers qu'elle a créés elle-même**,
  pas le reste du Drive.
- Synchro automatique : quelques secondes après chaque modification, au retour du réseau, à l'ouverture de l'appli
  et toutes les 5 minutes. Le bouton en haut à droite indique l'état et lance une synchro.
- La session Google dure environ 1 heure : ensuite le bouton passe à « 🔑 Reconnecter Google » (un clic).
  Rien n'est perdu entre-temps, les modifications attendent sur l'appareil.
- Conflit (même fichier modifié sur deux appareils avant synchro) : la version de l'appareil est gardée et celle de
  Drive est enregistrée à côté sous le nom « … (conflit Drive <date>) ». Rien n'est écrasé sans copie.
- Suppression : un fichier supprimé dans l'appli va dans la **corbeille** Google Drive (récupérable 30 jours).
- ⚠ Les fichiers ajoutés directement dans Drive (site web ou Drive pour ordinateur) ne sont pas visibles par
  l'appli (limite du droit `drive.file`). Toujours ajouter les documents depuis l'application.

## Configuration Google Cloud (une seule fois)
1. https://console.cloud.google.com/ › créer un projet (ex. `Notax`).
2. *API et services › Bibliothèque* › activer **Google Drive API**.
3. *API et services › Écran de consentement OAuth* (Google Auth Platform) : type **Externe**, nom « Not'axe »,
   e-mail d'assistance. Champ d'application : `.../auth/drive.file` (non sensible, pas de validation Google nécessaire).
   Dans *Audience*, ajouter le compte Gmail de Justine comme **utilisateur test** (ou publier l'application).
4. *Identifiants › Créer des identifiants › ID client OAuth* : type **Application Web**,
   origines JavaScript autorisées : `https://facoratmaxime.github.io` (et `http://localhost:8000` pour tester en local).
   Pas d'URI de redirection nécessaire.
5. Copier l'ID client (`xxxx.apps.googleusercontent.com`) dans `config.js` (`window.GOOGLE_CLIENT_ID = '…'`) et pousser,
   ou le coller dans l'appli : *Données › Google Drive et import › Réglage technique*.

## Reprise des données de l'ancienne version
L'ancienne version écrivait dans un dossier de Google Drive pour ordinateur. Pour reprendre son contenu :
*Données › Google Drive et import › Choisir le dossier à importer*, sélectionner le dossier qui contient
`Comptabilité`. Tout est copié dans l'appli puis envoyé dans *Mon Drive › Not'axe*.

## Import des PDF
- *Actes* / *Formalités* : « Importer des PDF » lit le titre entre `Tableau 5, Actes. – …` (ou `Formalités`) et `. – Tableau 5, n° …`,
  te montre la liste des dossiers proposés pour vérification, puis crée un dossier par acte avec le PDF dedans.
- Chaque dossier contient : PDF, fiche de taxation (tarif, base des émoluments, émoluments de formalités, droits de mutation),
  dossier « Modèles de taxe », et « Commentaires / observations » (enregistré aussi en `Commentaires-Observations.md`).

## Structure (dans l'appli et dans *Mon Drive › Not'axe*)
```
Comptabilité/ Actes · Formalités · Dispositions générales · Règlements · Modifications règlements 2018
              Code de déontologie · Circulaires · Documents créés · Clôture annuelle et DAP
Ressources humaines/
```

## Fichiers
`index.html` · `style.css` · `app.js` (écrans) · `store.js` (stockage local IndexedDB) · `drive.js` (synchro Google Drive)
· `config.js` (ID client Google) · `sw.js` (hors ligne) · `manifest.webmanifest` + icônes · `lib/` (pdf.js)

## Textes Légifrance (API officielle)
Une tâche GitHub (`.github/workflows/legifrance.yml`) télécharge chaque lundi les articles du tarif des notaires
(Code de commerce, A444-1 à A444-200) depuis l'API Légifrance de la DILA, via le portail PISTE, dans `data/legifrance.json`.
L'app les utilise pour : afficher le texte des articles dans les fiches et le glossaire, remplir les situations du
« Tarif à utiliser » sans copier-coller, et signaler les articles modifiés (alerte dans la fiche, bloc « Veille Légifrance » sur l'accueil).

Mise en place (une seule fois) :
1. Créer un compte sur https://piste.gouv.fr (gratuit) et confirmer l'adresse e-mail.
2. Dans PISTE, créer une application (ex. « Notaxe ») et l'abonner à l'API **Légifrance** (accepter ses conditions d'utilisation).
3. Récupérer le couple **Client ID / Client Secret** (OAuth) de l'application.
4. Dans GitHub : dépôt › *Settings › Secrets and variables › Actions › New repository secret* :
   `PISTE_CLIENT_ID` et `PISTE_CLIENT_SECRET`. Ne jamais les mettre dans le code ni les envoyer par message.
   (Pour essayer d'abord l'environnement de test de PISTE : variable de dépôt `PISTE_SANDBOX` = `1`.)
5. Onglet *Actions › Mise à jour Légifrance › Run workflow* pour un premier lancement.

Script : `scripts/legifrance-sync.mjs` (Node 22, sans dépendance). Il n'enregistre le fichier que si un texte a changé,
et tient un journal des changements (nouveau, modifié, abrogé, retiré).
