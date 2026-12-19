/* What changed in each version (shown on the home page). Newest first. */
self.CHANGELOG = [
  { v: '4.05', d: '2026-12-19', items: [
    'Fiche d’un acte : nouvelle carte « 📌 À savoir » avec ce qui a été vérifié pour l’acte (lien Légifrance, tarif) et les notes utiles (base à utiliser, arrondis…). Premier acte traité : Abandon de biens ou droits (A. 444-118).',
  ], resout: [] },
  { v: '4.04', d: '2026-12-19', items: [
    'Actes › catégories : le menu déroulant d’une catégorie liste les actes généraux qui y sont classés et les actes ajoutés sous leur propre nom (ex. « Apport d’un bien propre à la communauté »). Un clic ouvre toujours la fiche du tarif à appliquer (pour l’apport : le contrat de mariage / changement de régime). Chaque acte a son étoile ☆ pour Mes favoris.',
    '« + Ajouter un acte dans la catégorie » : on donne le nom de l’acte, puis on choisit le tarif à appliquer. L’acte apparaît dans le menu de la catégorie, pas dans la liste générale « Tous les actes », qui ne garde que les fiches de tarif.',
    'Les pré-taxes ne sont plus listées dans les menus des catégories : elles se lancent depuis la fiche du tarif (« Faire une pré-taxe ») ou depuis « Mes pré-taxes ».',
  ], resout: [] },
  { v: '4.03', d: '2026-12-19', items: [
    'Actes › catégories : un clic sur un acte du menu déroulant (ex. Droit de la famille › « Contrat de mariage sans apport ») ouvre la fiche du tarif correspondant (ici « Contrat de mariage, contre-lettre, changement de régime matrimonial », n° 41), et non plus la pré-taxe. La pré-taxe se lance ensuite depuis la fiche.',
    'Si la fiche du tarif n’est pas encore importée (ou si l’acte n’a pas de tarif, comme la promesse de vente), la pré-taxe s’ouvre directement, avec un message.',
  ], resout: [] },
  { v: '4.02', d: '2026-12-19', items: [
    'Fiche d’un acte : bouton « ↪ Actes liés (n) » sur la ligne « Catégorie ». Il déroule la liste des actes taxés avec ce tarif sous un autre nom (ex. sur « Contrat de mariage » : « Apport d’un bien propre à la communauté »). Un clic sur un acte lié ouvre sa pré-taxe avec ce tarif ; « + Ajouter un acte lié » en ajoute un.',
    'Premier acte lié ajouté : « Apport d’un bien propre à la communauté » → tarif du contrat de mariage (A. 444-82).',
  ], resout: [] },
  { v: '4.01', d: '2026-12-19', items: [
    'Fiche d’un acte : la partie « Droits d’enregistrement » est retirée (les droits se saisissent dans la pré-taxe). Ce qui y était noté reste enregistré.',
  ], resout: [] },
  { v: '4.00', d: '2026-12-19', items: [
    'Fiche d’un acte, plus compacte : le lien vers l’article sur Légifrance est directement sous le titre (la carte « Références » disparaît) ; le bouton « 🧮 Faire une pré-taxe » est sur la ligne « Catégorie », en taille normale.',
  ], resout: [] },
  { v: '3.98', d: '2026-12-19', items: [
    'Fiche d’un acte : le bouton « 🧮 Faire une pré-taxe » est au milieu, en grand, sous le titre.',
    'Quand une situation suit un barème, il est présenté en tableau sous la situation (tranche d’assiette | taux), dans la fiche comme dans la pré-taxe.',
  ], resout: [] },
  { v: '3.97', d: '2026-12-19', items: [
    'Fiche d’un acte : la carte « À faire pour ce dossier » est retirée (une fiche de tarif n’est pas un dossier client). Les tâches restent dans « À faire ».',
    'Fiche d’un acte : la ligne « Émolument fixe » et son montant sous les situations sont retirés, puisque le montant est déjà écrit sous chaque situation. Pour un barème, la case « Assiette » et le calcul restent.',
  ], resout: [] },
  { v: '3.96', d: '2026-12-19', items: [
    'Sous chaque situation d’un tarif, l’émolument correspondant est indiqué (ex. « 26,41 € HT » pour l’abandon par acte séparé ; « Barème : 1,935 % de 0 à 6 500 € ; … » pour l’abandon accepté), dans la fiche comme dans la pré-taxe.',
  ], resout: [] },
  { v: '3.95', d: '2026-12-19', items: [
    'Fiche d’un acte : un seul bouton « 🧮 Faire une pré-taxe », à droite de la ligne « Catégorie ». Il est retiré de la fiche de taxation et des boutons du haut.',
  ], resout: [] },
  { v: '3.94', d: '2026-12-19', items: [
    'Quand un acte a plusieurs tarifs (situations 1°, 2°…), ils sont affichés directement, les uns sous les autres, avec une case à cocher pour chacun, au lieu d’un menu déroulant. Dans la fiche comme dans la pré-taxe.',
    '« Faire une pré-taxe » reprend la situation et l’assiette choisies dans la fiche.',
  ], resout: [] },
  { v: '3.93', d: '2026-12-19', items: [
    'Pré-taxes : les mentions « droits seuls » et « honoraires en plus » sont retirées des noms (Promesse de vente, Location-gérance, Option du conjoint survivant, Quasi-usufruit).',
    'Case « Honoraires (€ HT) » sous le montant tarifé : pour la promesse de vente et la location-gérance, et dans toute pré-taxe faite depuis une fiche (ex. règlement de copropriété : on choisit le tarif, puis on saisit les honoraires). Le montant est hors taxe et la TVA de 20 % s’ajoute.',
  ], resout: [] },
  { v: '3.92', d: '2026-12-19', items: [
    'Actes : le menu déroulant d’une catégorie liste ses pré-taxes les unes sous les autres (Vente dans l’ancien, Promesse de vente, Prêt hypothécaire…), chacune avec son étoile ☆. Un clic sur l’étoile l’ajoute à « Mes favoris », un clic sur le nom lance la pré-taxe. Les fiches de tarif de la catégorie sont repliées en dessous.',
    'Les étoiles ne sont plus sur les fiches de tarif, et le bouton « Favori » est retiré des fiches d’acte. « Mes favoris » montre les pré-taxes favorites en liste (puis les fiches marquées dans les autres rubriques).',
  ], resout: [] },
  { v: '3.91', d: '2026-12-19', items: [
    'Actes : les catégories (Immobilier, Droit de la famille, Divorce, Société, Autres actes) sont de nouveau sur une ligne en haut. Un clic sur une catégorie ouvre un menu déroulant avec ses actes en liste, chacun avec son étoile ☆, et ses pré-taxes 🧮 en tête. Un second clic ou ✕ le referme. En dessous, la liste de tous les actes reste affichée.',
  ], resout: [] },
  { v: '3.90', d: '2026-12-19', items: [
    'Actes : les catégories sont présentées l’une sous l’autre (Immobilier, Droit de la famille, Divorce, Société, Autres actes, Tous les actes). Un clic sur une catégorie déroule ses actes en liste, avec ses pré-taxes 🧮 en tête ; un second clic la replie. « Tous les actes » est déroulé à l’ouverture.',
    'Chaque acte a une étoile ☆ au début de sa ligne : un clic l’ajoute à « Mes favoris » (★) sans ouvrir la fiche, un second clic l’en retire.',
  ], resout: [] },
  { v: '3.89', d: '2026-12-19', items: [
    'Menu de gauche : « ⭐ Mes favoris », sous « Mes pré-taxes ». On y retrouve, par ordre alphabétique, les fiches marquées favorites (actes, formalités, textes…).',
    'Dans une fiche, le bouton « Épingler » devient « ☆ Favori ». Les favoris restent aussi sur l’accueil (carte « Mes favoris », ex-« Accès épinglés »).',
  ], resout: [] },
  { v: '3.88', d: '2026-12-19', items: [
    'Fiche d’un acte : le bouton « 🔗 Lien » est retiré aussi.',
  ], resout: [] },
  { v: '3.87', d: '2026-12-19', items: [
    'Fiche d’un acte : les boutons « Renommer » et « Supprimer » sont retirés (les fiches de tarif ne se modifient pas). Ils restent pour les pré-taxes enregistrées et dans les autres rubriques.',
  ], resout: [] },
  { v: '3.86', d: '2026-12-19', items: [
    'Fiche d’un acte : la partie « Émoluments de formalités » est retirée (les formalités déjà cochées restent enregistrées). À la place, un bouton « 🧮 Faire une pré-taxe », aussi en haut de la fiche.',
    'Ce bouton ouvre une pré-taxe qui reprend la fiche : nom de l’acte, article et situations du tarif (ex. abandon par acte séparé : 26,41 € ; abandon accepté : barème sur l’assiette). On y saisit l’assiette, les formalités, les droits et les débours ; remise possible. Elle s’enregistre dans « Mes pré-taxes ». Pour la vente, le prêt et les actes à montant fixe, le bouton ouvre toujours leur pré-taxe dédiée.',
  ], resout: [] },
  { v: '3.85', d: '2026-12-19', items: [
    'Fiche d’un acte : la carte « Références » ne montre plus que le lien vers l’article sur Légifrance (ex. « Code de commerce, article A. 444-118 sur Légifrance ↗ »), qui ouvre directement l’article. Les autres références restent enregistrées mais ne s’affichent plus.',
    'Les boutons Lexis 360 de la version 3.84 sont retirés.',
  ], resout: [] },
  { v: '3.84', d: '2026-12-19', items: [
    'Fiche d’un acte : bouton « 📘 Chercher dans Lexis 360 ». Il ouvre Lexis 360 (connexion avec ton propre compte) et copie la référence de l’acte (nom, n° du tableau 5, article) pour la coller dans la recherche.',
    'Fiche d’un acte : « Enregistrer le lien du commentaire ». Une fois le lien Lexis 360 du commentaire collé, le bouton devient « Ouvrir dans Lexis 360 » et y mène directement. Rien n’est copié depuis Lexis 360 : seul le lien est gardé.',
  ], resout: [] },
  { v: '3.83', d: '2026-12-19', items: [
    'Actes : la case de recherche garde une largeur suffisante sur les écrans moyens (elle était écrasée par les boutons).',
  ], resout: [] },
  { v: '3.82', d: '2026-12-19', items: [
    '« Mes pré-taxes » quitte l’onglet Actes et revient dans le menu de gauche, sous Formalités : les pré-taxes enregistrées et les boutons pour en commencer une.',
    'Actes : à l’ouverture, la liste de tous les actes s’affiche (« Tous les actes », par ordre alphabétique). On choisit ensuite une catégorie si besoin.',
    'Pré-taxe : le bouton retour ramène à la page d’où on l’a ouverte (Actes, Formalités ou Mes pré-taxes).',
  ], resout: [] },
  { v: '3.81', d: '2026-12-19', items: [
    'Actes : plus de sous-catégories. Chaque catégorie (Immobilier, Droit de la famille, Divorce, Société, Autres actes) affiche tous ses actes dans une seule liste par ordre alphabétique (ex. Immobilier : ventes, prêts, mainlevées, baux… ensemble), avec ses pré-taxes 🧮 en haut.',
    'Fiche d’un acte : le choix « Catégorie » propose les catégories seulement (Immobilier, Droit de la famille, Divorce, Société).',
  ], resout: [] },
  { v: '3.80', d: '2026-12-19', items: [
    'Actes : tous les actes du tableau 5 ont maintenant une place. Cahiers des charges, adjudication, expropriation et transports de droits litigieux vont dans Immobilier › Ventes ; ordre amiable, cession de biens et quittances dans Prêts et garanties ; devis et marchés dans Construction ; associations dans Société. Les actes de toutes matières (actes complémentaires et rectificatifs, décharges, dépôts, procès-verbaux, prorogation, attestations…) sont dans « Autres actes › Actes courants ».',
    'Actes : chaque sous-famille est classée par ordre alphabétique. Le nombre d’actes s’affiche sur chaque catégorie. La « Table alphabétique » n’est plus comptée comme un acte.',
  ], resout: [] },
  { v: '3.79', d: '2026-12-19', items: [
    'Actes : les fiches de tarif sans n° du tableau 5 sont rangées d’après le nom de l’acte (ex. « Partage » → Droit de la famille › Partages et Divorce ; « Divorce » → Divorce ; « Donation » → Donations…). Avant, elles n’apparaissaient que dans « Autres actes ».',
    'Fiche d’un acte : choix « Catégorie » (Automatique par défaut) pour ranger soi-même une fiche dans une famille et une sous-famille.',
  ], resout: [] },
  { v: '3.78', d: '2026-12-19', items: [
    'Actes : aucune catégorie n’est sélectionnée à l’ouverture. On choisit Immobilier, Droit de la famille, Divorce, Société… (ou on cherche un acte). Au retour d’une fiche ou d’une pré-taxe, la catégorie choisie est gardée.',
  ], resout: [] },
  { v: '3.77', d: '2026-12-19', items: [
    'Prêt (vente + prêt et prêt seul) : deux choix « Prêt particulier » et « Prêt professionnel », aucun coché par défaut. Tant que le type de prêt n’est pas choisi, la pré-taxe ne se calcule pas et le rappelle.',
    'Prêt : la case « Pages de la copie exécutoire » est retirée. La copie exécutoire reste comptée sur la base du modèle (50 pages) ; l’écart éventuel est couvert par la provision sur débours. Les pré-taxes enregistrées gardent leur type de prêt.',
  ], resout: [] },
  { v: '3.76', d: '2026-12-19', items: [
    'Actes : les boutons de pré-taxe (🧮) de chaque sous-famille sont alignés côte à côte au lieu d’être empilés au centre.',
  ], resout: [] },
  { v: '3.75', d: '2026-12-19', items: [
    'Caution (vente + prêt et prêt seul) : le montant cautionné ne peut pas dépasser le montant du prêt. S’il est plus élevé, il est ramené au montant du prêt et un avertissement s’affiche.',
  ], resout: [] },
  { v: '3.74', d: '2026-12-19', items: [
    'Prêt dans la vente : case à cocher « Caution ». Caution d’un tiers dans l’acte : le quart des émoluments du prêt (A. 444-127), calculé sur le montant cautionné (tout le prêt si la case « Montant cautionné » reste vide).',
  ], resout: [] },
  { v: '3.73', d: '2026-12-19', items: [
    'Prêt (dans la vente et prêt seul) : case « Montant du prêt », case à cocher « Prêt professionnel » (non cochée : prêt particulier) et case « Montant de l’hypothèque conventionnelle ». Le reste du prêt est un privilège de prêteur de deniers (PPD), calculé et affiché sous la case.',
    'Calcul : taxe de publicité foncière (0,715 %, 25 € au minimum) sur la seule hypothèque conventionnelle + accessoires ; CSI d’inscription (0,05 %) sur tout le prêt + accessoires. Sans montant d’hypothèque, tout le prêt est en PPD. Les pré-taxes déjà enregistrées gardent leur garantie.',
  ], resout: [] },
  { v: '3.72', d: '2026-12-19', items: [
    'Pré-taxe de vente : « Remise des émoluments » devient une simple case à cocher. La remise ne touche que les émoluments du notaire (acte et formalités) ; les droits, la CSI et les débours restent dans la provision.',
    'Cotisations : une seule ligne « Cotisations (3 × 4 %) » = 12 % du sous-total HT brut, et la TVA de 20 % sur ce total, sans le détail par organisme.',
  ], resout: [] },
  { v: '3.71', d: '2026-12-19', items: [
    'Pré-taxe, remise totale : la troisième cotisation de 4 % s’appelle « Cotisation Chambre des notaires » (à côté de la CRPCEN et du CSN).',
  ], resout: [] },
  { v: '3.70', d: '2026-12-19', items: [
    'Pré-taxe de vente, remise totale : les cotisations (3 × 4 %) sont calculées sur le sous-total HT brut (émoluments d’acte, formalités et honoraires), sans tenir compte de l’écrêtement, qui n’apparaît plus dans ce cas.',
  ], resout: [] },
  { v: '3.69', d: '2026-12-19', items: [
    'Pré-taxe de vente : la case « Remise sur émoluments (%) » devient « Remise totale des émoluments » (oui / non). Avec une remise totale, les émoluments d’acte et de formalités sont mis à zéro, mais trois cotisations de 4 % (CRPCEN, CSN et une troisième) restent dues sur ces émoluments, avec une TVA de 20 % sur chacune. Vérifié au centime sur la simulation Notafrais de Justine (100 000 € à Paris : cotisations 281,94 €, TVA 56,40 €, total 6 788,48 €).',
  ], resout: [] },
  { v: '3.68', d: '2026-12-19', items: [
    'Pré-taxe de vente : la case « Taux pour les primo-accédants » est retirée. Le taux de droit commun du département (4,50 % presque partout) est pris automatiquement dans le tableau de la DGFiP. Restent « Primo-accédant : oui / non » et la quote-part du prix.',
  ], resout: [] },
  { v: '3.67', d: '2026-12-19', items: [
    'La pré-taxe « Frais préalables d’une vente » passe d’Actes › Immobilier › Ventes à l’onglet Formalités (bouton en haut de la liste).',
  ], resout: [] },
  { v: '3.66', d: '2026-12-19', items: [
    'Nouvelle organisation : l’onglet « Pré-taxe » est fusionné dans « Actes ». En haut, un menu par famille : Immobilier, Droit de la famille, Divorce, Société, plus « Autres actes », « Tous les tarifs » et « Mes pré-taxes ».',
    'Chaque famille range ses actes par sous-famille (ex. Immobilier › Ventes, Prêts et garanties, Mainlevées, Baux…), d’après le n° du tableau 5 de chaque fiche. Les pré-taxes disponibles (🧮) sont en tête de chaque sous-famille.',
    'Fiche d’un acte : bouton « 🧮 Faire une pré-taxe » quand le calcul existe pour ce tarif (vente, prêt, actes à émolument fixe).',
    'Les pré-taxes enregistrées sont toutes conservées, dans « Mes pré-taxes ». Les anciens liens vers la pré-taxe fonctionnent toujours.',
  ], resout: [
    { t: '707ffcad', ouvert: true, pour: 'Justine', m: 'C’est en place (version 3.66) : un seul onglet « Actes », avec le menu Immobilier / Droit de la famille / Divorce / Société en haut. L’onglet Pré-taxe a disparu, mais rien n’est supprimé : tes pré-taxes enregistrées sont dans « Mes pré-taxes ». Chaque fiche est rangée d’après son n° du tableau 5 (un acte peut être dans deux familles, ex. un partage en Droit de la famille et en Divorce). Les fiches sans n° sont dans « Autres actes ». Regarde si le classement des sous-familles te convient, et dis-moi ce qu’il faut déplacer.' },
  ] },
  { v: '3.65', d: '2026-12-19', items: [
    'Fiche d’acte : le champ « Base des émoluments » est retiré : c’est le montant tapé pour le calcul qui sert de base. Il reste dans les fiches de formalité, où il donne le montant du PDF.',
    'Fiche d’acte : « Montant à indiquer » devient « Assiette de l’émolument ».',
  ], resout: [] },
  { v: '3.64', d: '2026-12-19', items: [
    'Actes : à l’import d’un PDF, les références à droite du nom de l’acte sont reprises (ex. « ABANDON DE BIENS OU DROITS PAR ACTE SÉPARÉ. – Tableau 5, n° 98. – C. com., art. A. 444-118 ») : nom de la fiche, n° du tableau 5 et article principal. Les fiches déjà importées sont mises à jour toutes seules.',
    'Fiche d’acte : le n° du tableau 5 et l’article sont vérifiés sur Légifrance. « ✓ Vérifié » s’ils concordent, sinon un avertissement propose l’article que donne Légifrance.',
  ], resout: [
    { t: '707ffcad', ouvert: true, pour: 'Justine', m: 'Fait pour « Abandon de biens ou droits par acte séparé » : à l’import du PDF, Not’axe reprend les références à droite du titre (Tableau 5, n° 98 et C. com., art. A. 444-118) et les vérifie sur Légifrance (l’A. 444-118 vise bien le n° 98 du tableau 5 : « ✓ Vérifié » s’affiche dans la fiche). Les fiches déjà importées sont mises à jour toutes seules ; si une fiche a un article qui ne correspond pas à son n°, un bouton propose l’article de Légifrance. Dis-moi si c’est bon sur ta fiche, et on fait pareil pour les autres actes.' },
  ] },
  { v: '3.63', d: '2026-12-19', items: [
    'Actes : nouvelle rubrique « Actes taxés avec le tarif d’une autre fiche » en bas de la liste. Un clic sur l’acte ouvre directement la fiche du tarif. Premier acte : « API suite dissolution de SCI ». La recherche trouve aussi ces actes.',
    'Actes : bouton « Acte sous un autre nom » pour en ajouter soi-même, et ✎ sur chaque ligne pour changer le tarif. La fiche du tarif indique « Ce tarif sert aussi pour : … ».',
  ], resout: [
    { t: '707ffcad', ouvert: true, pour: 'Justine', m: 'Premier essai avec ta capture : « API suite dissolution de SCI » est dans l’onglet Actes, en bas de la liste (rubrique « Actes taxés avec le tarif d’une autre fiche »). Un clic dessus ouvre la fiche du tarif. Une question : Notafrais indique « Art. A. 444-163-5 », mais cet article n’existe pas dans le tarif sur Légifrance (l’A. 444-163, ce sont les actes complémentaires à 75,46 €). Je n’ai donc pas pu relier l’acte tout seul. La première fois, clique dessus et choisis la fiche du tarif à appliquer : ce choix est gardé et synchronisé. Dis-moi quel tarif tu as choisi, et si ça te convient pour les autres captures.' },
  ] },
  { v: '3.62', d: '2026-12-19', items: [
    'Tickets : « Décomptes vendeur / acquéreur » passe en « Plus tard » : on se concentre sur la pré-taxe pour l’instant.',
  ], resout: [
    { t: 'cl-decomptes', ouvert: true, statut: 'plustard', m: 'Remis à plus tard : on se concentre sur les taxes pour l’instant. Ta fiche Excel est gardée pour quand on s’y remettra.' },
  ] },
  { v: '3.61', d: '2026-12-19', items: [
    'Tickets : le ticket « Prochains actes de la pré-taxe » est clos ; les actes à émolument proportionnel continuent dans le ticket « NOUVELLE ORGANISATION ».',
  ], resout: [
    { t: 'cl-catalogue', m: 'Clos : les 54 pré-taxes sont reçues et les 11 actes à montant fixe sont dans la pré-taxe. Les actes à émolument proportionnel (donations, partages, apports, cessions, baux…) se poursuivent dans le ticket « NOUVELLE ORGANISATION », avec tes captures. Pour tes captures, je ne prendrai que l’acte et la colonne « Mode de calcul », pas les montants.' },
  ] },
  { v: '3.60', d: '2026-12-18', items: [
    'Calendrier fiscal : une case à cocher devant chaque déclaration. Une fois cochée, l’échéance suivante s’affiche, et la case cochée se retrouve sur les autres appareils. Une échéance oubliée reste affichée en rouge une semaine.',
    'Calendrier fiscal : quand la date tombe un week-end ou un jour férié, l’échéance est avancée au jour ouvré précédent. IFU chaque mois le 15, plus la déclaration annuelle en janvier ; CRPCEN en janvier, avril, juillet et octobre.',
    'Pré-taxe de vente : choix « Usage du bien » (habitation ou professionnel). Pour des bureaux, un commerce ou un local de stockage en Île-de-France, la taxe additionnelle de 0,60 % (CGI, art. 1599 sexies) s’ajoute aux droits.',
  ], resout: [
    { t: 'cl-echeances', m: 'Fait : une case à cocher devant chaque déclaration, l’échéance avancée au jour ouvré précédent quand elle tombe un week-end ou un jour férié, l’IFU chaque mois + la déclaration annuelle en janvier, la CRPCEN en janvier, avril, juillet et octobre. Je te redemanderai la date de la déclaration annuelle de l’IFU début janvier.' },
    { t: 'eddeb062', m: 'Bien vu, c’est la taxe additionnelle de 0,60 % au profit de la région Île-de-France (CGI, art. 1599 sexies). Elle porte sur les ventes de bureaux, de locaux commerciaux et de locaux de stockage en Île-de-France. Elle ne s’applique pas aux locaux achevés depuis moins de 5 ans ni aux ventes exonérées. La pré-taxe de vente a maintenant un choix « Usage du bien » : habitation ou professionnel. Pour un local professionnel en Île-de-France, les 0,60 % s’ajoutent aux droits.' },
    { t: '707ffcad', ouvert: true, pour: 'Justine', m: 'Parfait. Je pars sur quatre familles : Immobilier, Droit de la famille, Divorce et Société, et je garde l’onglet Formalités. J’attends tes captures pour relier chaque acte à son tarif.' },
  ] },
  { v: '3.59', d: '2026-12-18', items: [
    'Pré-taxe de vente : un menu « Régime des droits » remplace les cases Acquéreur et Engagement de revendre. Le droit commun est choisi par défaut. Les autres régimes sont calculés : taux réduit de 0,715 % (immeuble neuf ou terrain à bâtir avec TVA, preneur en place), engagement de revendre ou de construire (droit fixe de 125 €), exonération (SAFER, État, collectivités). Les pré-taxes déjà enregistrées gardent leur choix.',
    'Accueil : nouvelle carte « Calendrier fiscal » avec les prochaines échéances de l’étude (TVA le 11, DSN et IFU le 15, enregistrement sur état le 19, CRPCEN le 15 du trimestre) et le nombre de jours restants. Une échéance à 3 jours ou moins est surlignée.',
    'Sous le choix du département, un lien vers la règle sur Légifrance (CGI, art. 1594 D) en plus du tableau des taux.',
  ], resout: [
    { t: 'Q19', m: 'Merci ! On garde cette disposition. Si une autre idée me vient, je te la proposerai dans un ticket.' },
    { t: 'cl-droits-reduits', m: 'Fait comme tu le proposais : un menu « Régime des droits » dans la pré-taxe de vente, avec le droit commun par défaut. Les autres régimes sont calculés : taux réduit de 0,715 % (immeuble neuf ou terrain à bâtir avec TVA, preneur en place), engagement de revendre ou de construire (droit fixe de 125 €), exonération (SAFER, État, collectivités).' },
    { t: 'cl-echeances', ouvert: true, pour: 'Justine', m: 'Merci ! Le calendrier est sur l’accueil (carte « Calendrier fiscal »). Trois précisions : 1) l’IFU, c’est chaque mois le 15 ou une seule fois par an (en février) ? 2) La CRPCEN : le 15 de quels mois (janvier, avril, juillet, octobre ?) 3) Quand la date tombe un week-end ou un jour férié, l’échéance passe-t-elle au jour ouvré suivant ?' },
    { t: 'cl-baremes', ouvert: true, m: 'Non, ce sont deux choses différentes. Le tableau d’impots.gouv donne les taux des droits de mutation des départements (vérifiés chaque jour depuis la 3.58). Les barèmes de ce ticket sont ceux des émoluments du notaire (Code de commerce, articles A. 444), sur Légifrance : je les vérifierai acte par acte.' },
    { t: 'cl-pdf-dossier', ouvert: true, m: 'Noté, je m’en occupe.' },
    { t: 'cl-catalogue', ouvert: true, m: 'Merci, c’est bien ce tarif que Not’axe applique pour la prestation de serment.' },
    { t: '707ffcad', ouvert: true, pour: 'Justine', m: 'Oui, la capture aide beaucoup : la colonne « Mode de calcul » donne l’article exact (ici Art. A. 444-82, 2°), ce qui relie l’acte à son tarif même quand les noms diffèrent. Oui, fais-le pour toutes les pré-taxes à émolument proportionnel (pas besoin pour les actes à montant fixe, déjà faits). Une capture par acte suffit, la partie haute du tableau avec la colonne « Mode de calcul ». Pour les familles du menu, je pars de celles de la pré-taxe actuelle : on ajustera ensemble. L’onglet Formalités reste à part pour l’instant.' },
  ] },
  { v: '3.58', d: '2026-12-18', items: [
    'Taux départementaux des droits de mutation : GitHub vérifie chaque jour le tableau officiel de la DGFiP (impots.gouv.fr). Quand un nouveau tableau sort, ses taux sont lus pour les 101 départements et la pré-taxe les applique d’elle-même. Les départements qui ont changé de taux sont signalés en rouge dans le choix du département.',
    'Sous le choix du département : la date du tableau, le jour de la dernière vérification et un lien vers le tableau officiel. Si la vérification ne tourne plus depuis plus d’une semaine, la pré-taxe le signale.',
    'Primo-accédant : le taux par défaut est maintenant celui du département (taux de droit commun du tableau) et non plus 4,50 % partout.',
  ], resout: [
    { t: 'cl-taux-dept', m: 'Fait : vérification automatique chaque jour sur le site des finances publiques, nouveaux taux appliqués automatiquement et signalés, lien vers le tableau officiel sous le choix du département. Le tableau en vigueur (1er juin 2026) donne exactement les mêmes taux que la pré-taxe.' },
  ] },
  { v: '3.57', d: '2026-12-18', items: [
    'Pré-taxe du prêt : la caution se calcule sur le montant cautionné (tout le prêt si la case est vide), quel que soit le nombre de cautions. Sans hypothèque conventionnelle, plus de taxe de publicité foncière (les 25 € minimum ne s’appliquent qu’avec une hypothèque conventionnelle). La consultation Infogreffe n’est comptée que pour un prêt professionnel.',
    'Actes à émolument fixe : 11 actes ajoutés d’après les modèles de l’étude (procuration, notoriété, renonciation à succession, inventaire, prestation de serment, récépissé + constatation, frais préalables, promesse de vente, option du conjoint survivant, quasi-usufruit, location-gérance).',
    'Pré-taxe : une case « Commentaires » pour noter ce qu’il faut vérifier (elle n’est pas imprimée).',
    'Tickets : nouveau statut « Plus tard » pour ce qui attend (il ne compte pas dans les tickets ouverts). Les tickets de l’hébergement y passent : Not’axe n’est pas vendu pour l’instant.',
  ], resout: [
    { t: 'Q24', m: 'Les 4 réponses sont appliquées : 1) sans hypothèque conventionnelle, plus de taxe de publicité foncière (ta pré-taxe n° 4990 avait 25 €, Not’axe met 0 : 2 457,25 € au lieu de 2 482,25 €) ; 2) Infogreffe compté pour tout prêt pro, plus pour un prêt particulier ; 3) états gardés ; 4) caution sur le montant cautionné, quel que soit le nombre de cautions (nouvelle case « Montant cautionné »).' },
    { t: 'Q25', m: 'Merci. 200 pré-taxes par an, c’est très peu de place. Les pré-taxes ne s’enregistrent pas toutes seules : seulement quand tu cliques sur « Enregistrer ». Dis-moi dans un ticket si tu préfères l’enregistrement automatique. Pas de pièces jointes : à la place, une case « Commentaires » est ajoutée à la pré-taxe.' },
    { t: 'maxime-ntfy-justine', m: 'Notifications en place sur le téléphone de Justine.' },
    { t: '009e255a', m: 'La suite de cette idée continue dans ton ticket « NOUVELLE ORGANISATION ».' },
    { t: 'cl-catalogue', ouvert: true, m: 'Merci pour les 54 pré-taxes ! Déjà fait : 11 actes à montant fixe ajoutés dans « Actes à émolument fixe ». Les actes à émolument proportionnel (donations, partages, apports, cessions, baux, licitation, attestation de propriété…) viendront avec la nouvelle organisation (ton ticket NOUVELLE ORGANISATION), car il faut d’abord relier chaque acte à son tarif. Une question : ta pré-taxe « Prestation de serment » utilise la ligne « Inventaire par acte (continuation + clôture) », 75,46 €. Est-ce bien le tarif à appliquer ?' },
    { t: '707ffcad', ouvert: true, pour: 'Justine', m: 'Bonne idée, je la vois comme ça. Dis-moi si c’est bien ça :\n1. Un seul onglet « Actes » qui remplace Pré-taxe et Actes. En haut, une barre de familles comme dans Notafrais.\n2. Clic sur une famille : ses actes, rangés par sous-famille (ex. Immobilier › Ventes, Prêts, Mainlevées).\n3. Clic sur un acte : le ou les tarifs à appliquer (fiche du tarif avec le PDF et les commentaires), même quand le tarif porte un autre nom. Ex. « Apport d’un bien propre à la communauté » renvoie à « Contrat de mariage / changement de régime ». Et le bouton « Faire une pré-taxe » quand le calcul existe.\n4. Les pré-taxes enregistrées restent dans une liste « Mes pré-taxes ».\nTrois questions :\na) Quelles familles en haut : celles de Notafrais ? Une capture de leur menu m’aiderait.\nb) Oui pour les captures où Notafrais indique le tarif de chaque acte : je pourrai vérifier les montants et les relier à Légifrance. Tes 54 pré-taxes donnent déjà le tarif de beaucoup d’actes par leur première ligne.\nc) L’onglet « Formalités » reste-t-il à part ?' },
    { t: 'cl-taux-dept', ouvert: true, m: 'Je m’en occupe. Les taux des départements ne sont pas sur Légifrance mais sur le site des finances publiques (DGFiP) : la pré-taxe aura un lien direct vers leur tableau.' },
    { t: 'cl-baremes', ouvert: true, m: 'Noté : chaque acte proportionnel aura son barème vérifié contre Légifrance, au fur et à mesure qu’il entre dans la pré-taxe.' },
    { t: 'cl-jeton-github', ouvert: true, m: 'Rien à faire de ton côté : c’est la clé qui permet à Not’axe d’envoyer les notifications sur ton téléphone. Elle expire au bout d’un moment ; je ferai en sorte que Maxime soit prévenu avant.' },
    { t: 'cl-pdf-dossier', ouvert: true, m: 'Oui, c’est déjà possible : le bouton « 🖨️ PDF » de la pré-taxe imprime le Projet de taxe, ou l’enregistre sur l’ordinateur (choisir « Enregistrer au format PDF » comme imprimante). Ce ticket ajoutera seulement l’enregistrement direct dans le dossier du Drive.' },
    { t: 'cl-import-pretaxe', ouvert: true, m: 'Pour tous les actes : tu déposes le PDF d’une pré-taxe Notafrais, Not’axe en lit les lignes et propose d’en faire le modèle de l’acte. C’est ce que j’ai fait à la main avec tes 54 pré-taxes.' },
    { t: 'cl-serveur-synchro', ouvert: true, statut: 'plustard', pour: 'Maxime', m: 'Entendu, pas de vente pour l’instant : en attente.' },
    { t: 'cl-comptes-etude', ouvert: true, statut: 'plustard', pour: 'Maxime' },
    { t: 'cl-sauvegardes', ouvert: true, statut: 'plustard', pour: 'Maxime' },
    { t: 'cl-espace-etude', ouvert: true, statut: 'plustard', pour: 'Maxime' },
    { t: 'cl-migration-test', ouvert: true, statut: 'plustard', pour: 'Maxime', m: 'C’est le passage de tes données du Google Drive vers le futur serveur, s’il y a un jour une version vendue. Rien à faire pour l’instant.' },
    { t: 'maxime-serveur', ouvert: true, statut: 'plustard' },
    { t: 'maxime-rgpd', ouvert: true, statut: 'plustard' },
  ] },
  { v: '3.56', d: '2026-12-18', items: [
    'Tickets : une nouvelle version peut aussi indiquer qui doit maintenant agir sur un ticket resté ouvert.',
    'Q16 est close : les actes à émolument fixe sont dans la pré-taxe depuis la version 3.42. Le ticket « Calendrier fiscal sur l’accueil » passe pour Justine, qui doit fournir la liste des échéances.',
  ], resout: [
    { t: 'Q16', m: 'Les actes à émolument fixe sont dans la pré-taxe depuis la version 3.42, d’après ta liste. Pour les actes suivants, classe-les dans le ticket « Prochains actes de la pré-taxe ».' },
    { t: 'cl-echeances', ouvert: true, pour: 'Justine', m: 'Je reste en attente de ta liste : chaque échéance (TVA, IFU, CRPCEN, IS, enregistrements sur état…) et sa date habituelle. Ensuite je construis le calendrier sur l’accueil.' },
  ] },
  { v: '3.55', d: '2026-12-18', items: [
    'Le menu revient sur la gauche de l’écran, avec une icône devant chaque entrée.',
    'Le bouton ☰ en haut à gauche le replie en une étroite colonne d’icônes, pour laisser plus de place à la page ; un second clic le déplie. Menu replié, survoler ou toucher 📚 Textes, 📁 Documents, 🧰 Outils ou ⚙️ Backoffice ouvre leur liste à côté. Le choix est gardé d’une visite à l’autre.',
    'Sur téléphone, rien ne change : ☰ ouvre le menu par-dessus la page.',
  ] },
  { v: '3.54', d: '2026-12-17', items: ['Nouveau logo : le N de Not’axe, dont la diagonale forme un % et dont le dernier trait se termine par un sceau. Il remplace l’ancienne icône dans la barre du haut, l’onglet du navigateur et l’appli installée (Android, iPhone, ordinateur).'] },
  { v: '3.53', d: '2026-12-17', items: [
    'Tickets : chaque ticket a un destinataire, la personne qui doit agir (Justine, Claude ou Maxime). Il s’affiche à côté de l’auteur (Claude → Justine), se change dans les détails du ticket et sert de filtre.',
    'En haut de la liste, « À traiter par Justine / Claude / Maxime » compte les tickets ouverts qui attendent chacun ; un clic n’affiche que ceux-là.',
    'Quand le destinataire répond, le ticket repart vers son auteur (par exemple : Justine répond à une question de Claude, le ticket passe pour Claude). Le changement apparaît dans la discussion et dans la notification.',
  ] },
  { v: '3.52', d: '2026-12-17', items: ['Tickets : question Q25 (nombre de pré-taxes par an, archivage des Projets de taxe) et 7 tickets pour héberger Not’axe sur un serveur : synchronisation avec le serveur, comptes par étude, sauvegardes, espace utilisé, passage de l’étude TEST, commande du serveur, RGPD et conditions d’utilisation.'] },
  { v: '3.51', d: '2026-12-17', items: [
    'Google Drive : un dossier par étude. Le dossier Not’axe contient maintenant « Études » (un sous-dossier par étude : TEST pour l’instant, avec ses actes, formalités, tâches, pré-taxes et tickets) et « Commun » (textes de référence partagés : dispositions générales, règlements, code de déontologie, circulaires, ainsi que la liste des études et leurs paramètres).',
    'Au premier lancement de cette version, le contenu existant est rangé automatiquement dans Études/TEST et Commun, rien n’est supprimé. Les autres appareils voient le nouveau rangement à leur prochaine synchronisation.',
    'Nouvelle étude (Backoffice) : son dossier est créé avec les actes et formalités de l’étude active comme point de départ ; changer d’étude relance l’appli sur le dossier de cette étude. Renommer une étude renomme aussi son dossier.',
  ] },
  { v: '3.50', d: '2026-12-17', items: ['Backoffice : bouton « ✏️ Renommer » pour changer le nom de l’étude active ; ses paramètres sont conservés et la pastille de la barre du haut suit.'] },
  { v: '3.49', d: '2026-12-17', items: ['Barre du haut : une pastille 🏛️ indique l’étude sur laquelle l’appareil travaille (TEST pour l’instant) ; un clic ouvre le Backoffice pour en changer.'] },
  { v: '3.48', d: '2026-12-17', resout: [
    { t: 'cl-parametres-etude', m: 'Fait : bouton ⚙️ en haut à droite › Backoffice › Paramètres de l’étude (étude TEST pour l’instant : c’est là que tu peaufines les modèles). Identité de l’office (en tête du Projet de taxe), département par défaut, provision sur débours, arrondi de la provision à demander, modèles de formalités (copropriété, maison, terrain, prêt dans la vente, prêt seul), débours et forfaits des actes fixes. Chaque partie peut être rétablie aux valeurs d’origine (celles de ton étude).' },
  ], items: [
    'Nouveau Backoffice (bouton ⚙️ en haut à droite) : études clientes, paramètres de l’étude, Google Drive, notifications, tickets et nouveautés des versions.',
    'Études clientes : chaque étude a ses propres paramètres. Le premier client est l’étude TEST, où Justine peaufine les modèles ; une nouvelle étude part des paramètres de l’étude active.',
    'Paramètres de l’étude : identité sur le Projet de taxe, département par défaut, provision sur débours, arrondi, modèles de formalités, débours et forfaits des actes fixes, modifiables sans toucher au code et partagés entre les appareils.',
    'Sur un écran moyen (moins de 1 380 px), le menu passe dans le bouton ☰ pour que la barre du haut tienne sur une ligne.',
  ] },
  { v: '3.47', d: '2026-12-17', items: ['Tickets : écran « Paramètres de l’étude » et import d’une pré-taxe Notafrais, pour pouvoir configurer d’autres études.'] },
  { v: '3.46', d: '2026-12-17', items: ['Tickets : 6 nouveaux tickets (prochains actes de la pré-taxe, validation en double avec Notafrais, taux départementaux, contrôle des barèmes, jeton GitHub, Projet de taxe dans le dossier ou par e-mail).'] },
  { v: '3.45', d: '2026-12-17', items: ['Thème sombre : le bouton 🌙 / ☀️ en haut à droite passe du thème clair au thème sombre, et le choix est mémorisé sur l’appareil. Sans choix, Not’axe suit le réglage de l’appareil. Les impressions et PDF restent en clair.'] },
  { v: '3.44', d: '2026-12-17', resout: [
    { t: 'Q23', m: 'Corrigé : la CSI du prêt dans une vente est maintenant la CSI d’inscription à 0,05 %, arrondie à l’euro (120 € au lieu de 240 € dans ton exemple vente + prêt).' },
    { t: 'cl-caution', m: 'Fait : la pré-taxe « Prêt hypothécaire » a une case « Caution » (A. 444-127) : caution d’un tiers dans l’acte = le quart des émoluments du prêt, par acte séparé = la moitié. Elle retombe sur ta pré-taxe n° 59408 (émoluments 701,56 €, caution 175,39 €, CSI 63 € sur 126 500 €). Trois petites différences entre tes deux pré-taxes de prêt pro sont dans la question Q24.' },
  ], items: [
    'Pré-taxe : CSI du prêt à 0,05 % (inscription), arrondie à l’euro, aussi dans la vente + prêt.',
    'Pré-taxe du prêt : caution dans l’acte (¼ des émoluments du prêt) ou par acte séparé (½), avec le nombre de cautions.',
    'Pré-taxe : le résumé en haut du résultat s’adapte au type d’acte (prêt, acte à émolument fixe).',
    'Nouvelle question Q24 sur les prêts professionnels.',
  ] },
  { v: '3.43', d: '2026-12-17', resout: [
    { t: 'b46566a7-d88b-417e-9c81-0837ffb5781c', m: 'C’est fait depuis la version 3.42 : la rubrique « Tarif » (avec l’ancien tarif) a disparu de la pré-taxe de vente, seul le tarif en vigueur est appliqué. Si tu la vois encore, recharge l’appli.' },
  ], items: ['Tickets : réponse au ticket « Prétaxes » (rubrique Tarif retirée en 3.42).'] },
  { v: '3.42', d: '2026-12-17', resout: [
    { t: 'f67f447d-89ac-4bfa-99be-9221260878de', m: 'Corrigé : la réponse en cours d’écriture est gardée quand tu joins un fichier (et même si la page se recharge). Tu peux aussi coller une capture d’écran directement dans la réponse.' },
    { t: 'Q22', m: 'Fait : le prêt professionnel suit son propre barème (A. 444-139 : 2,128 % / 0,878 % / 0,585 % / 0,439 %). Nouvelle pré-taxe « Prêt hypothécaire » (prêt seul) : particulier ou pro, hypothèque légale / conventionnelle / les deux / sans inscription, enregistrement 125 €, CSI d’inscription 0,05 %, TPF 0,715 % sur la part conventionnelle (25 € au minimum). Elle retombe au centime sur ta pré-taxe de prêt pro (2 482,25 €) et sur le simulateur Notafrais (931 € d’émoluments, 858 € de TPF, 180 € de CSI). La vente + prêt propose aussi le prêt pro. Une question reste sur la CSI du prêt dans une vente : Q23.' },
    { t: 'cl-actes-fixes', m: 'Fait avec ta liste : Pré-taxe › « Actes à émolument fixe » propose les 12 actes et leur montant à demander, plus les demandes d’état civil (3,84 € en France, 0,66 € à l’étranger) et d’autres frais éventuels. Pas besoin des pré-taxes détaillées pour l’instant.' },
    { t: 'cl-pret-garanties', m: 'Fait : prêt professionnel, hypothèque légale et/ou conventionnelle, sans inscription. Les émoluments de caution sont suivis dans un nouveau ticket « Émoluments de caution ».' },
    { t: 'cl-terrain', m: 'Fait : ta pré-taxe « Terrain » devient le modèle (formalités et débours sans MICEN), choisi avec le type de bien « Terrain ». Not’axe retombe au centime (2 818,96 € sans la provision ; la provision de 400 € s’ajoute par défaut).' },
    { t: 'cl-ancien-tarif', m: 'Entendu : seulement le tarif en vigueur. L’option « Ancien tarif » est retirée de la pré-taxe.' },
    { t: 'cl-ecretement-2-notaires', m: 'Entendu : pas de partage d’émoluments quand il y a écrêtement, donc rien à ajouter.' },
    { t: 'cl-droits-reduits', ouvert: true, m: 'Oui, c’est ça : une case pour choisir le régime des droits (droit commun, preneur en place, engagement de revendre…), qui change le taux des droits de mutation. En fais-tu souvent ? Si c’est rare, on peut laisser l’avertissement actuel.' },
    { t: 'cl-decomptes', ouvert: true, m: 'Merci pour la fiche Excel : je m’en inspirerai quand on attaquera les décomptes, après le reste.' },
    { t: 'cl-echeances', ouvert: true, m: 'D’accord, plutôt un calendrier fiscal de l’étude. Peux-tu lister ici les échéances et leur date habituelle (ex. TVA : le … de chaque mois ; IFU : … février ; CRPCEN : … ; enregistrements sur état : … ; IS : acomptes et liasse) ? Je les afficherai sur l’accueil avec un rappel quelques jours avant.' },
    { t: '009e255a-05d3-4f78-9fde-dfdb60f42d44', ouvert: true, m: 'Proposition : un seul espace « Actes ». Chaque fiche d’acte (tarif + commentaires) garde tout ce qu’elle a, avec en plus : 1) une liste « Autres actes taxés avec ce tarif » (ex. sur Contrat de mariage / changement de régime : « apport d’un bien propre à la communauté »), que la recherche trouve aussi ; 2) un bouton « Faire une pré-taxe » quand le calcul existe pour ce tarif. L’onglet Pré-taxe ne garderait que les pré-taxes enregistrées et un champ « Quel acte ? » qui cherche dans les noms des fiches ET dans ces autres actes. Ça te va ?' },
  ], items: [
    'Pré-taxe : nouvelle pré-taxe « Prêt hypothécaire » seul (particulier ou professionnel, hypothèque légale, conventionnelle, les deux ou sans inscription), vérifiée sur les pré-taxes de l’étude.',
    'Pré-taxe : nouvelle pré-taxe « Actes à émolument fixe » avec les montants à demander de l’étude (donation entre époux, testament, PACS, contrat de mariage…) et les demandes d’état civil.',
    'Pré-taxe : modèle de l’étude pour un terrain ; prêt professionnel dans la vente + prêt ; option « Ancien tarif » retirée.',
    'Tickets : la réponse en cours est gardée quand on joint un fichier ; on peut coller une capture dans la réponse.',
    'Nouvelle question Q23 (CSI du prêt dans une vente) et nouveau ticket « Émoluments de caution ».',
  ] },
  { v: '3.41', d: '2026-12-17', resout: [
    { t: 'Q21', m: 'Pris en compte : 1) prêt professionnel : suite en Q22 (il me faut une pré-taxe pour voir son tarif) ; 2) sans hypothèque conventionnelle, la pré-taxe ne met plus que la CSI à 0,10 % sur le prêt + accessoires ; 3) la case « Accessoires (%) » est à 20 % par défaut et modifiable selon l’offre de prêt ; 4) une case « Provision sur débours » (400 € par défaut) s’applique à toutes les pré-taxes, et le total est arrondi à la centaine d’euros supérieure (« Provision à demander »).' },
    { t: 'cl-pret-garanties', ouvert: true, m: 'Le prêt sans hypothèque conventionnelle (CSI seule) et le taux d’accessoires modifiable sont faits. Reste le prêt professionnel : en attente d’une pré-taxe (question Q22).' },
  ], items: [
    'Pré-taxe : une « Provision sur débours » de 400 € par défaut s’ajoute à toutes les pré-taxes, et la provision à demander est arrondie à la centaine d’euros supérieure (aussi sur le Projet de taxe imprimé).',
    'Pré-taxe : prêt sans hypothèque conventionnelle = CSI seule (0,10 % du prêt + accessoires).',
    'Nouvelle question Q22 sur le prêt professionnel.',
  ] },
  { v: '3.40', d: '2026-12-17', items: ['Menu intégré à la barre du haut : logo, menu, recherche et Drive tiennent sur une seule ligne. Sur un écran moyen (tablette, petit portable), le menu passe dans le bouton ☰.'] },
  { v: '3.39', d: '2026-12-17', items: ['Nouveau thème : couleur bleu Tiffany, menu en haut de l’écran (Accueil, À faire, Pré-taxe, Actes, Formalités, Tickets, puis menus déroulants Textes de référence, Documents, Outils) ; sur téléphone, le menu ☰ reste latéral. Barre du haut blanche, cartes aérées avec ombre douce, titres en Raleway et texte en Roboto (polices intégrées, disponibles hors ligne). La pré-taxe imprimée suit les mêmes couleurs.', 'Tickets : les messages de Claude apparaissent dans l’ordre des versions.'] },
  { v: '3.38', d: '2026-12-17', resout: [
    { t: 'b4ca71ba-1005-45bd-b558-a7b0ace71582', m: 'La vente dans l’ancien est faite (modèles copropriété et maison, nombre de pages, prêt, Projet de taxe imprimable). La suite, les actes à émolument fixe, se poursuit dans le ticket « Pré-taxe des actes à émolument fixe » et la question Q16.' },
  ], items: ['Tickets : le ticket « Prétaxe » de Justine est clos, sa suite est suivie dans le ticket des actes à émolument fixe.'] },
  { v: '3.37', d: '2026-12-17', items: ['Tickets : la liste des travaux à venir est maintenant dans les tickets (actes à émolument fixe, prêts, terrain, droits réduits, ancien tarif, écrêtement entre deux notaires, décomptes, échéances légales).'] },
  { v: '3.36', d: '2026-12-17', items: ['Tickets : les numéros (#1, #2…) suivent l’ordre de création et sont les mêmes sur tous les appareils ; deux tickets ne peuvent plus avoir le même numéro. Les fichiers joints restent à leur place.'] },
  { v: '3.35', d: '2026-12-17', resout: [
    { t: 'Q14', m: 'Confirmé avec ta simulation Notafrais : primo-accédant à Paris = 4,50 %, soit 17 420 € de droits pour 300 000 €. Not’axe donne le même montant quand la case est cochée.' },
    { t: 'Q15', m: 'Modèle de formalités mis à jour d’après tes pré-taxes de décembre (purge de tout droit de préemption × 2, protection des parties, 300 pages) : 1 249,52 € HT.' },
    { t: 'Q17', m: 'La pré-taxe calcule maintenant le prêt dans l’acte de vente (« Prêt dans l’acte ») : émolument A. 444-143, copie exécutoire, notification assurance, bordereau, TPF 0,715 % et CSI sur prêt + accessoires, provision de 400 € sur débours. Elle retombe au centime sur ta pré-taxe (27 388,33 €). Les autres cas (prêt pro, sans hypothèque, 15 %) sont en question Q21.' },
    { t: 'Q18', m: 'Ta pré-taxe « bien individuel » devient le modèle maison : il est choisi automatiquement quand le type de bien est « Maison individuelle » (1 136,33 € HT de formalités).' },
    { t: 'Q20', m: 'Entendu : la 3e partie de la fiche d’acte reste un rappel, les droits sont calculés par la pré-taxe.' },
    { t: 'Q19', ouvert: true, m: 'Voici ma proposition : le bouton « Imprimer / PDF » de la pré-taxe sort maintenant un « Projet de taxe » dans l’esprit de Notafrais (lignes détaillées avec code, base, montant unitaire, puis récapitulatif émoluments / formalités / HT / TVA / Trésor / débours / total). Essaie-le et dis-moi ce que tu changerais.' },
    { t: 'Q16', ouvert: true, m: 'D’accord pour les actes simples à émolument fixe. Pour les brancher dans la pré-taxe, liste-moi ici les 5 à 10 actes de ce type que tu fais le plus souvent (ex. procuration, attestation, mainlevée…) et, si tu en as, joins une pré-taxe réelle de l’un d’eux.' },
  ], items: [
    'Pré-taxe : modèle de formalités de l’étude mis à jour (vente de lots de copropriété, 300 pages par défaut) et nouveau modèle « maison individuelle », choisi selon le type de bien.',
    'Pré-taxe : prêt dans l’acte de vente (émolument, formalités du prêt, taxe de publicité foncière et CSI sur prêt + accessoires, provision sur débours).',
    'Pré-taxe : « Imprimer / PDF » sort un Projet de taxe détaillé (lignes avec code, base, montant unitaire, puis récapitulatif).',
    'Nouvelle question Q21 sur les différents prêts et garanties.',
  ] },
  { v: '3.34', d: '2026-12-17', items: ['Tickets : nouvelles questions de Claude Q16 à Q20 pour la suite (actes suivants, vente + prêt, maison, présentation de la pré-taxe, droits dans la fiche d’acte).'] },
  { v: '3.33', d: '2026-12-17', items: ['Tickets : les questions de Claude affichent leur vraie heure de création (elles apparaissaient à 01:00).'] },
  { v: '3.32', d: '2026-12-17', resout: [
    { t: 'Q13', m: 'Merci pour les 3 pré-taxes : Not’axe retombe au centime sur chacune (24 139,66 €, 20 929,66 € avec les meubles, 596,14 € avec l’écrêtement). Les droits sont désormais arrondis à l’euro pour chaque part, comme dans Notafrais (18 956 € au lieu de 18 955,50 €). Le tableau d’écrêtement : oui, plafond à 10 % de la valeur du bien ; le partage entre deux notaires au prorata de leurs émoluments (60/40, 50/50) est noté pour plus tard.' },
    { t: 'Q2', m: 'Les 3 pré-taxes de Q13 sont devenues des cas de test : chaque nouvelle version doit retomber sur leurs montants.' },
  ], items: [
    'Pré-taxe : droits de mutation arrondis à l’euro pour chaque part (département, commune, frais d’assiette), comme dans les pré-taxes de l’étude.',
    'Trois pré-taxes réelles de l’étude (vente simple, meubles, écrêtement) servent de cas de test : Not’axe retombe au centime.',
    'Nouvelles questions Q14 (primo-accédant) et Q15 (mise à jour du modèle de formalités).',
  ] },
  { v: '3.31', d: '2026-12-17', items: ['Tickets : nouveau ticket de Maxime pour abonner le téléphone de Justine aux notifications ntfy (le sujet se copie depuis 🔔).'] },
  { v: '3.30', d: '2026-12-17', items: ['Notifications : ntfy.sh refusant les envois faits depuis une page web, Not’axe demande à GitHub d’envoyer la notification (comme FI-tools). Il suffit d’un jeton GitHub limité au dépôt, à saisir dans 🔔. Délai : 20 à 60 secondes.'] },
  { v: '3.29', d: '2026-12-17', items: ['Notifications : envoi vers ntfy sous la forme la plus simple (sujet dans l’adresse, texte brut), comme la commande curl qui fonctionne.'] },
  { v: '3.28', d: '2026-12-17', items: ['Notifications : envoi vers ntfy identique à celui de FI-tools (format JSON déclaré).'] },
  { v: '3.27', d: '2026-12-17', items: ['Notifications : le test ntfy indique la cause quand le serveur ne répond pas (hors ligne, ou blocage par le réseau, le DNS ou une extension).'] },
  { v: '3.26', d: '2026-12-17', items: [
    'Tickets : notifications avec l’application ntfy (bouton 🔔 dans Tickets). Justine reçoit une notification à chaque nouveau ticket, message, changement de statut ou ticket réglé par une version — sauf pour ses propres changements. Toucher la notification ouvre le ticket.',
  ] },
  { v: '3.25', d: '2026-12-17', resout: [
    { t: 'Q1', m: 'On commence par la vente dans l’ancien : c’est l’acte construit dans la pré-taxe.' },
    { t: 'Q6', m: 'Ton modèle de taxe (vente de lots de copropriété) est devenu les formalités par défaut de la pré-taxe : 25 lignes, 1 060,65 € HT. Pour une maison, coche les formalités dans la fiche de l’acte.' },
    { t: 'Q7', m: 'Les débours de ton modèle sont repris par défaut : état sur formalités 12 €, état hors formalités 12 €, ADSN – MICEN 7,14 € (31,14 €).' },
    { t: 'Q9', m: 'Ta pré-taxe n° 59011 sert de modèle et de cas de test : Not’axe retombe sur les mêmes montants au centime (émoluments 19,73 €, formalités 1 060,65 €, écrêtement −990,38 €, TVA 18 €, CSI 15 €, débours 31,14 €).' },
    { t: 'Q2', ouvert: true, m: 'Merci pour la pré-taxe n° 59011 : elle est devenue un cas de test. Quand tu en as, 2 ou 3 pré-taxes réelles avec un vrai prix (et leurs droits) m’aideraient à vérifier le reste du calcul.' },
    { num: 2, titre: 'Prétaxe', ouvert: true, m: 'On garde la vente dans l’ancien en premier, comme tu l’as dit en Q1 : ton modèle est maintenant repris tel quel (mêmes formalités), et une case « Nombre de pages » fait varier la copie d’archivage (code 214). Les actes à émolument fixe viendront juste après : la fiche d’acte sait déjà les calculer, il restera à les brancher dans la pré-taxe.' },
  ], items: [
    'Pré-taxe : les formalités et débours par défaut sont ceux du modèle de taxe de l’étude (vente de lots de copropriété, pré-taxe n° 59011), reproduits au centime. On peut toujours choisir les formalités d’une fiche d’acte ou un forfait.',
    'Pré-taxe : nouvelle case « Nombre de pages de l’acte », qui fixe la quantité de la copie d’archivage numérisé (code 214).',
    'Tickets : réponses de Claude aux questions Q1, Q2, Q6, Q7, Q9 et au ticket #2 ; nouvelle question Q13 sur les droits d’enregistrement.',
  ] },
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
