/* What changed in each version (shown on the home page). Newest first. */
self.CHANGELOG = [
  { v: '3.24', d: '2026-12-17', items: [
    'Tickets : chaque ticket affiche son identifiant unique (ID), repris dans « Réponses pour Claude ». Les versions qui règlent un ticket le désignent par cet ID, et non plus par son numéro, qui peut exister en double entre deux appareils.',
  ] },
  { v: '3.23', d: '2026-12-17', items: [
    'Tickets : quand une nouvelle version règle un ticket, il passe automatiquement « Terminé » avec un message de Claude qui explique ce qui a été fait. Rouvrir le ticket reste possible : il ne sera pas refermé.',
    '« 📋 Réponses pour Claude » télécharge un fichier ZIP avec les réponses et tous les fichiers joints aux tickets (et copie toujours le texte) : il suffit de joindre ce ZIP à la conversation avec Claude.',
  ] },
  { v: '3.22', d: '2026-12-17', items: [
    'Tickets : les fichiers joints avec une ancienne version de l’appli (📎 affiché mais aucun fichier dans le ticket) réapparaissent. Les questions de Claude ont maintenant chacune leur propre dossier de fichiers.',
  ] },
  { v: '3.21', d: '2026-12-17', resout: [
    { t: 'Q4', m: 'Les meubles ne sortent que de l’assiette des droits ; les émoluments restent calculés sur le prix total (c’était déjà le calcul de la pré-taxe).' },
    { t: 'Q5', m: 'Contrat en mains : mêmes frais, payés par le vendeur. Le décompte vendeur / acquéreur est noté pour plus tard.' },
    { t: 'Q8', m: 'Remises : le champ reste dans la pré-taxe, signalé comme rare.' },
    { t: 'Q10', m: 'Toutes les cases servent au calcul ; la case « Débours » existe dans la pré-taxe (montant modifiable).' },
    { t: 'Q11', m: 'On garde le Google Drive.' },
  ], items: [
    'Pré-taxe : prise en compte des réponses de Justine — « contrat en mains » = mêmes frais payés par le vendeur ; les remises sont signalées comme rares.',
  ] },
  { v: '3.20', d: '2026-12-17', items: [
    'Tickets : dès qu’il y a une réponse (message, ou fichier joint à une question), le ticket passe automatiquement « En cours ». Les tickets déjà répondus sont corrigés à l’ouverture.',
    'Les questions de Claude enregistrées par erreur en « Nouvelle fonctionnalité » redeviennent des « Question ».',
    '« 📋 Réponses pour Claude » copie désormais toutes les réponses, quel que soit l’auteur choisi, les textes de question modifiés, les noms des fichiers joints et les autres tickets.',
  ] },
  { v: '3.19', d: '2026-12-17', items: [
    'Adresses directes : chaque écran a sa propre adresse (ex. …/#fiche/actes/Vente, #ticket/claude-q4, #pretaxe). Copie-la depuis la barre d’adresse ou avec le bouton « 🔗 Lien » (fiche, ticket, pré-taxe) et colle-la pour y revenir directement.',
    'Recharger la page reste sur l’écran en cours au lieu de revenir à l’accueil.',
    'Tickets : la question (ou la demande) et les réponses s’affichent comme une discussion, en bulles avec l’auteur et l’heure ; les changements de statut apparaissent en petit entre les messages. Le texte de la question se modifie dans « Détails ». Ctrl+Entrée envoie le message.',
  ] },
  { v: '3.18', d: '2026-12-17', resout: [
    { t: 'Q12', m: 'Le gel des avoirs est une formalité de l’onglet Formalités ; les formalités se cochent dans chaque acte et leur total entre dans la pré-taxe.' },
  ], items: [
    'Pré-taxe : les émoluments de formalités viennent des formalités cochées dans la fiche de l’acte (Actes › fiche › « 2. Émoluments de formalités »), avec le détail ligne par ligne ; le forfait ne sert plus qu’à défaut.',
    'Tickets : bouton « 📋 Réponses pour Claude » qui copie les réponses aux questions, à coller dans la conversation avec Claude.',
    'Pré-taxe : une ligne ouverte reste ouverte quand le calcul se met à jour.',
  ] },
  { v: '3.17', d: '2026-12-17', items: [
    'Tickets : les questions de Claude arrivent automatiquement comme tickets « Q1, Q2… » de nature « Question » ; Justine y répond dans les échanges (bouton « Répondre »).',
    'Chaque ticket et chaque échange indique son auteur : Justine, Maxime ou Claude ; filtres par nature et par auteur.',
  ] },
  { v: '3.16', d: '2026-12-17', items: [
    'Ticket #1 : la fiche de taxation d’un acte a trois parties. 1. Émoluments d’acte : montant fixe affiché, ou case « Montant à indiquer » et calcul pour un barème proportionnel. 2. Émoluments de formalités : toutes les formalités de la rubrique Formalités en liste à cocher, avec montant, quantité et total. 3. Droits d’enregistrement (calcul à venir).',
    'Total des émoluments HT de la fiche (acte + formalités cochées).',
    'Correction : la dernière tranche d’un barème (« Plus de 60 000 € ») est bien lue depuis Légifrance ; un barème enregistré incomplet est signalé avec un bouton pour le compléter.',
  ] },
  { v: '3.15', d: '2026-12-17', items: [
    'Nouvel espace 🧮 Pré-taxe (menu Tarif) : catalogue des actes, et première pré-taxe calculable, la vente dans l’ancien (version 0, à valider).',
    'Vente dans l’ancien : émoluments par tranches (A. 444-91), remise jusqu’à 20 %, écrêtement à 10 %, TVA, CSI, droits de mutation selon le département (taux DGFiP au 1er juin 2026), primo-accédant, meubles ; aide sur chaque question ; calcul mis à jour en direct et détaillé ligne par ligne.',
    'Formalités et débours : forfaits provisoires modifiables en attendant la liste de Justine.',
    'Pré-taxes enregistrées, dupliquées et exportées en PDF ; lien direct …/#pretaxe et raccourci « Pré-taxe » sur l’icône de l’application.',
  ] },
  { v: '3.14', d: '2026-12-16', items: ['Mobile : le menu défile jusqu’en bas (Contrôler une taxe, Tickets, Fiche de paie, Google Drive…).'] },
  { v: '3.13', d: '2026-12-16', items: [
    'Formalités : quand un nouveau PDF (nouvelle version du commentaire) est ajouté ou remplace l’ancien, la base des émoluments reprend son montant, même si elle avait été saisie à la main. L’ancienne valeur s’affiche sous la case avec « Rétablir » et « OK ».',
  ] },
  { v: '3.12', d: '2026-12-16', items: [
    'Geste « retour » (et bouton retour) : revient à l’écran précédent au lieu de fermer l’application ; ferme d’abord le menu ; demande avant d’abandonner des modifications non enregistrées.',
    'Connexion Google : la session survit à la fermeture de l’application et se renouvelle toute seule au premier geste quand elle arrive à sa fin (une fenêtre Google s’ouvre et se ferme seule), sur le même compte.',
  ] },
  { v: '3.11', d: '2026-12-16', items: [
    'Formalités : quand le PDF n’a pas de paragraphe « Base de perception », la base des émoluments reprend le montant de la « Tarification » (ex. 0,19 € pour l’archivage numérisé des actes). Toutes les fiches sont relues automatiquement.',
  ] },
  { v: '3.10', d: '2026-12-16', items: [
    'Formalités : lecture de la « Base de perception » plus tolérante (montant découpé ou séparé de « euro(s) » dans le texte du PDF). Les fiches sont relues automatiquement.',
  ] },
  { v: '3.9', d: '2026-12-16', items: [
    'Tickets (menu Outils) : idées, améliorations et erreurs à corriger dans Not’axe, avec la partie concernée (Acte, Formalité…), la nature, une description, des fichiers et un statut.',
    'Captures d’écran collées directement dans la description (Ctrl+V), échanges sur chaque ticket, historique des changements de statut.',
  ] },
  { v: '3.8', d: '2026-12-16', items: [
    'Synchronisation : une fenêtre liste les changements venant des autres appareils (ajout, modification, renommage, suppression) et les conflits, avant qu’ils soient appliqués.',
    'Chaque changement peut être accepté ou refusé ; « Comparer les versions » montre les différences (champs de la fiche, lignes de texte, taille des PDF).',
    'En cas de conflit : garder les deux versions, garder la sienne ou prendre celle de Drive.',
    'Réglage dans « Google Drive et import » : changements des autres appareils (recommandé), tous les changements, ou synchro automatique sans fenêtre.',
  ] },
  { v: '3.7', d: '2026-12-16', items: [
    'Formalités : la « Base de perception » du PDF est bien reprise (ex. 11,24 € pour les actes de l’état civil), y compris quand le montant est écrit « 11, 24 euro(s) ». Les fiches déjà enregistrées sont corrigées automatiquement.',
    'Menu réorganisé : Actes et Formalités en tête, chacun avec sa couleur, puis Textes de référence, Documents et Outils.',
    'Badge « Acte » ou « Formalité » en haut de chaque fiche.',
  ] },
  { v: '3.6', d: '2026-12-16', items: [
    'Accueil enrichi : rendez-vous du jour reliés à leurs dossiers, tâches de la semaine par dossier, calculette express, accès épinglés, note du moment.',
    'Suivi de la qualité : derniers contrôles de taxe (réouvrables), fiches incomplètes, articles modifiés à revoir, anomalies les plus fréquentes.',
    'Valeurs à jour (TVA, CSI, droits de mutation, plafond de la Sécurité sociale, point notariat), activité de la semaine.',
    'Accueil personnalisable : choix et ordre des cartes (bouton « Personnaliser »).',
    'Les rendez-vous créés depuis une fiche restent reliés à ce dossier.',
    'Formalités : plus de journal des cas particuliers ni de tâches par dossier.',
  ] },
  { v: '3.5', d: '2026-12-16', items: ['Les rendez-vous vont dans un agenda « Not’axe » dédié ; modification et suppression depuis l’accueil.'] },
  { v: '3.4', d: '2026-12-16', items: ['Ajout de rendez-vous Google Agenda depuis l’accueil et depuis une fiche.'] },
  { v: '3.3', d: '2026-12-16', items: ['Liste « À faire » (générale et par dossier), synchronisée avec Drive.', 'Prochains rendez-vous Google Agenda sur l’accueil.'] },
  { v: '3.2', d: '2026-12-15', items: ['Fiches en pleine largeur, informations en double retirées.', 'Badges de connexion Google Drive et Légifrance sur l’accueil.'] },
];
