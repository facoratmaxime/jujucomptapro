# Base de taxation – Fortier Associés

Application web (PWA) : partie **Comptabilité** prête, partie **Ressources humaines** à venir.

## Principe
- **Le code** de l'application est hébergé sur GitHub Pages (public, sans aucune donnée).
- **Les données** (PDF, notes, fiches de taxation) sont enregistrées dans un dossier de ton Google Drive
  (Google Drive pour ordinateur) : elles ne passent jamais par GitHub.
- **Hors ligne** : l'application se met en cache (service worker) et ton dossier Drive est « Disponible hors connexion ».

## Mise en ligne sur GitHub Pages
1. Crée un dépôt GitHub (ex. `base-taxation`). **Ne mets aucun PDF dedans.**
2. Dépose-y tout le contenu de ce dossier (`index.html`, `app.js`, `style.css`, `sw.js`, `manifest.webmanifest`, `icon.svg`, `lib/`).
3. *Settings › Pages › Build and deployment › Deploy from a branch › main / (root)*.
4. L'adresse sera `https://<ton-compte>.github.io/base-taxation/`.

## Première utilisation
1. Installe **Google Drive pour ordinateur**, crée un dossier `Base de taxation` dans Mon Drive,
   clic droit › *Disponibilité hors connexion › Disponible hors connexion*.
2. Ouvre l'adresse dans **Chrome ou Edge** (ordinateur), clique sur « Choisir le dossier de données » et sélectionne ce dossier.
3. Optionnel : icône « Installer » dans la barre d'adresse pour l'ouvrir comme une application.
4. Au début de chaque session, un clic sur « Reconnecter le dossier » peut être demandé (sécurité du navigateur).

## Import des PDF
- *Actes* / *Formalités* : « Importer des PDF » lit le titre entre `Tableau 5, Actes. – …` (ou `Formalités`) et `. – Tableau 5, n° …`,
  te montre la liste des dossiers proposés pour vérification, puis crée un dossier par acte avec le PDF dedans.
- Chaque dossier contient : PDF, fiche de taxation (tarif, base des émoluments, émoluments de formalités, droits de mutation),
  dossier « Modèles de taxe », et « Commentaires / observations » (enregistré aussi en `Commentaires-Observations.md`).

## Structure créée dans le dossier choisi
```
Comptabilité/ Actes · Formalités · Dispositions générales · Règlements · Modifications règlements 2018
              Code de déontologie · Circulaires · Documents créés · Clôture annuelle et DAP
Ressources humaines/
```
