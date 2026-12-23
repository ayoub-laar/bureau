# Étape 0 : la qualité visuelle

17 décembre 2026

La version 3 de la démo reste à l’étape 0. La validation visuelle précède le passage à l’étape 1.

![Les locaux, de nuit](captures/locaux-nuit.jpg)

## Version 3 — Les employés, le son et les portes vitrées

Chaque pastille donne le prénom et l’humeur de l’employé. En dessous figurent sa fonction et la famille de modèle prévue pour lui dans la démo. Le survol explique l’humeur, et un clic ajoute la mission. Sur téléphone, un toucher ouvre cette fiche en bas de l’écran. Dans les groupes serrés, certaines pastilles se réduisent au prénom et à l’emoji, voire à l’emoji seul sur téléphone. La personne qui parle garde son prénom visible.

Dans **Shop e-commerce**, le retard du fournisseur déçoit Lila 😞 et inquiète Nora 😟. La solution proposée en réunion soulage Lila 😄. Plus tard, Samir fête le premier avis cinq étoiles 🥳.

![Samir annonce la bonne nouvelle](captures/bonne-nouvelle.jpg)

Dans **Réglages → Démo → Quota Claude**, le mode « Presque épuisé » simule 93 % de consommation. Les employés se fatiguent 🥱. En mode « Épuisé », ils rejoignent leur poste et s’endorment 😴. Le mode « Normal » les réveille. Les jauges indiquent la consommation simulée, donc 100 % signifie que le quota est épuisé.

![L’équipe endormie dans la vue Pièce](captures/sommeil-piece.jpg)

Dans **Réglages → Son**, le volume musical initial est de 30 %. Le piano électrique et le kalimba jouent avec des variations. On peut conserver uniquement les bruitages. Le son reste coupé au premier lancement.

Les portes vitrées de la direction et de la salle de réunion coulissent sur rail. Le trajet réserve la place du panneau ouvert et laisse une marge pour les cheveux et les accessoires. La réunion attend que tout le monde soit assis. Une fin de quota en cours de trajet ramène les participants à leur bureau.

![Nora passe le seuil, porte ouverte](captures/porte-direction.jpg)

### Vérifications de la version 3

- Les 17 tests passent, ainsi que le contrôle TypeScript et la compilation de production.
- Les trois équipes ont été simulées avec cinq et huit employés, à 20, 30 et 60 mises à jour par seconde. Aucun contact avec les portes détecté sur ces 18 parcours.
- Dans Brave, le survol, le clic, le toucher simulé, les vues et la simulation du quota ont été vérifiés. Le rendu Web Audio a été contrôlé sur le signal produit. Après une frappe, le signal des bruitages seuls retrouve le silence.

### Correctifs après ton essai de la version 3

| Ton retour | Correction |
| --- | --- |
| Il fallait couper puis rallumer le son pour l'entendre | Un navigateur n'autorise le son qu'après un geste sur la page. Au rechargement, le haut-parleur affichait « son actif » alors que le son attendait ce geste, et ton premier clic le coupait. Maintenant, le haut-parleur affiche « Reprendre le son » (petit triangle orange) : un seul clic, sur lui ou n'importe où dans la scène, lance le son. Si Brave autorise la lecture automatique, le son reprend tout seul. |
| Les jambes disparaissaient dans le canapé | Les figurines s'asseyaient au fond du coussin, trop loin du bord pour leurs jambes courtes. Elles s'assoient maintenant près du bord avant : les cuisses sur le coussin, les mollets et les chaussures devant. |

![Pause sur le canapé : les jambes restent visibles](captures/pause-canape.jpg)

Vérifications :

- 18 tests passent. Un nouveau test vérifie à chaque image, sur les deux places du canapé, que les mollets et les chaussures restent devant le coussin, y compris pendant la lecture et au moment de se lever.
- Le son est vérifié sur le signal audio réel, dans Brave, avec et sans lecture automatique autorisée : premier lancement, nouvel onglet qui reprend le choix mémorisé, clic dans la scène, puis coupure (`npm run test:sound`).
- Le contrôle des types et la compilation de production passent.

### Ajout : des employés GPT dans la démo

Chaque équipe compte maintenant deux employés GPT. La direction et les développeurs sont sur Claude Opus.

- **Shop e-commerce** : Samir (marketing) sur GPT Sol, Hugo (digital) sur GPT Terra.
- **SaaS** : Léa (produit) sur GPT Sol, Chloé (growth) sur GPT Terra.
- **App mobile** : Camille (growth et ASO) sur GPT Sol, Adam (designer) sur GPT Terra.

Sur la pastille, un point de couleur distingue les deux fournisseurs : chaud pour Claude, froid pour GPT. Au survol, au focus ou au clic, la pastille donne le nom complet du modèle et sa version. La barre du haut affiche les jauges des deux abonnements, Claude et ChatGPT. La simulation du quota épuise les deux en même temps, donc toute l'équipe s'endort. En vrai, seuls les employés du fournisseur épuisé dormiront.

![Pastilles GPT et jauges des deux abonnements](captures/equipe-gpt.jpg)

Vérifié : contrôle des types, 18 tests, compilation de production, et captures dans Brave à 1280, 1000 et 820 pixels de large et sur téléphone. Sous 900 pixels, les jauges passent en libellés courts ; sur téléphone, les heures de remise à zéro sont masquées, faute de place.

### Correctifs : chaises, tabourets et croisements

| Ton retour | Correction |
| --- | --- |
| Les avatars traversent parfois une chaise | Les chaises libres de la salle de réunion sont maintenant rangées sous la table ; une chaise ne se tire qu'à l'arrivée de la personne qui s'y assoit, et attend si quelqu'un passe derrière. Les tabourets de la cafétéria sont devenus des obstacles, et la zone des chaises de bureau a été élargie jusqu'au piètement. |
| Les avatars se transpercent (Inès et Samir vers la cafétéria) | Personne ne peut plus avancer à moins d'un corps de quelqu'un. Celui qui voit l'autre devant lui cède le passage : il le suit à distance ou s'arrête. Face à une personne immobile, on la contourne ; face à face dans un passage étroit, l'un recule jusqu'au croisement le plus proche, puis reprend sa route. On ne se lève pas non plus sur quelqu'un qui passe devant son siège. |

Vérifié par un nouveau test : cinq journées simulées de 15 minutes (trois équipes, deux tests à huit agents, à 20, 30 et 60 images par seconde). Personne ne passe à moins d'un corps d'un autre (26 cm entre centres), ni d'une chaise ou d'un tabouret, et personne ne reste bloqué plus de 6 secondes. Sur une heure simulée par équipe, l'écart minimal mesuré est de 29 cm entre deux avatars et de 28 cm avec une chaise ; l'attente la plus longue, 5 s, à la sortie d'une réunion à huit.

## Version 2 : corrections après ta démonstration

| Ton retour | Ce qui a changé |
| --- | --- |
| 1. Nora, Samir… imposés | Trois équipes prêtes à l'emploi (shop e-commerce, SaaS, app mobile), décrites en données. Tu choisis dans Réglages > Démo. La composition et la modification arrivent à l'étape 3. |
| 2. Deux niveaux de réglages | L'écran de base ne garde que le nom de la company, le quota, le son et la vue. Le reste est dans le panneau Réglages (roue dentée). |
| 3. Un seul bureau pour 8 | Locaux complets : chacun a son poste dans l'open space (îlots de 4), la direction a son bureau vitré avec une porte, il y a une salle de réunion, une cafétéria et l'entrée. Un deuxième îlot apparaît au-delà de 4 postes. |
| 4. L'avatar sort du mur | Corrigé. Le volume de la cabine bouchait l'ouverture ; la cabine est maintenant ouverte côté bureau et éclairée de l'intérieur. |
| 5. Quota | Deux jauges comme dans Claude : session de 5 h et semaine, avec leur heure de réinitialisation. Les valeurs sont « Démo » jusqu'à l'étape 2. |
| 6. Pas de plafond par company ou par agent | Noté dans le cahier des charges. Rien à coder avant l'étape 2. |
| 7. Les avatars s'évitent | En place : chacun s'écarte vers sa droite, ralentit derrière quelqu'un d'immobile, et on passe les portes dans un seul sens à la fois. |

Les décisions qui modifient le cahier des charges y sont intégrées directement : [cahier-des-charges.md](cahier-des-charges.md).

**Ce que montre maintenant la démo**

- Le matin, l'équipe est déjà à son poste et un retardataire sort de l'ascenseur.
- Chacun tape (le texte n'avance à l'écran que quand il frappe), réfléchit, boit une gorgée, prend une pause café à la machine ou une pause tablette sur le canapé.
- La direction réfléchit à la fenêtre et passe voir quelqu'un à son poste (échange à deux).
- Une réunion a lieu régulièrement :
  - la direction la convoque et ceux qui tapent se lèvent ;
  - on passe la porte et chacun s'installe autour de la table ;
  - l'ordre du jour s'affiche au tableau, chacun parle à son tour pendant que les autres le regardent, et les décisions s'écrivent au tableau ;
  - puis tout le monde retourne à son poste.

## Plan suivi

1. Monter le dépôt TypeScript à trois paquets : `web`, `server`, `shared`.
2. Construire les pièces en coupe, l'éclairage et les effets (ombres douces, occlusion ambiante, halo).
3. Construire les figurines de 3 têtes de haut, en code.
4. Écrire l'animation : squelette, cinématique inverse, marche aux pieds verrouillés, s'asseoir et se lever, gestes, visage.
5. Écrire la chorégraphie de démonstration, et la vérifier sur des captures et des vidéos réelles.
6. Mesurer les images par seconde, la première image et le glissement des pieds, puis corriger.

## Choix faits

**Figurines faites en code plutôt que les packs Quaternius.** Les proportions de 3 têtes sont exactes d'emblée, il n'y a rien à télécharger, et l'animation de frappe était à créer de toute façon. Le système d'animation pilote un squelette : on pourra plus tard brancher des modèles sculptés sans réécrire les gestes.

**Animation procédurale.** Les pieds en appui sont verrouillés dans le monde, et le pas suivant se pose là où le corps sera. Les jambes et les bras sont placés par cinématique inverse, et le passage d'un geste à l'autre se fait par fondu. Chaque avatar respire et cligne des yeux à son propre rythme.

**Un avatar reçoit des tâches de haut niveau** (aller à, s'asseoir, taper, parler, boire) et en déduit seul les gestes. À l'étape 1, les événements du journal deviendront ces tâches : même journal, même spectacle.

**La lumière suit la vraie position du soleil à Paris.** La nuit, les lampes chaudes portent l'ambiance. Le fond reste sombre à toute heure.

**Qualité adaptative.** La définition baisse d'abord, puis les effets si nécessaire. Un téléphone démarre en qualité moyenne.

## Points ambigus ou risqués relevés dans le cahier des charges

1. « Nocturne par défaut » et « la lumière suit l'heure réelle » : le fond reste sombre et les lampes chaudes ; l'heure fait varier la lumière des fenêtres et la lumière principale.
2. Replay déterministe et sauts dans le temps : la scène se déduit d'un état cible, sans téléportation.
3. Quota Claude : réglé, voir les évolutions (deux jauges, lues par l'Agent SDK à l'étape 2).
4. Sur un VPS, Claude Code devra être connecté au compte (sans doute `claude setup-token`). À vérifier à l'étape 2.
5. Premières ventes et temps forts : réglé, voir les évolutions (tableau de métriques avec preuve).
6. Navigateur visible dans l'app : confirmé, c'est le gros morceau de l'étape 4.
7. Mesurer « 30 images par seconde sur un téléphone récent » nécessitera un vrai téléphone.

## Bilan et mesures de la version 2

| Critère | État | Preuve |
| --- | --- | --- |
| L'avatar entre, marche, s'assoit, tape, parle, boit un café et se lève, sans à-coup ni pied qui glisse | Fait | Glissement mesuré sur la cheville affichée : 0,3 mm au plus. Tests automatiques : aucun glissement en ligne droite, en virage ou en rotation sur place. |
| Aucune forme cubique, lumière et ombres conformes à la direction artistique | Fait | Boîtes arrondies, capsules, profils tournés, extrusions biseautées. Ombres douces, occlusion ambiante, halo sur les écrans et l'enseigne. |
| Trois avatars différents reconnaissables de loin | Fait | Silhouette, coiffure et couleur propres à chacun, dans les trois équipes. |
| 60 images par seconde sur ton ordinateur | Fait, à confirmer chez toi | Fenêtre Brave 1440×900, qualité haute, MacBook Pro M3 Pro : 78 i/s avec l'équipe de 5, 72 à 75 avec 8 agents (y compris en réunion). Aucune image au-delà de 17,8 ms. |
| Tu as envie de laisser la scène ouverte | À juger par toi | |

Autres mesures :

| Mesure | Résultat |
| --- | --- |
| Première image de la scène (version compilée, en local) | 0,6 s (objectif : moins de 4 s) |
| Animation de 8 avatars (processeur) | 0,3 à 0,4 ms par image |
| Appels de dessin | environ 750 avec 5 agents, 1 000 avec 8 |
| Tests automatiques | 10 réussis (cinématique inverse, pieds sans glisse, trajets entre les pièces) |

## Captures

| | |
| --- | --- |
| ![Jour](captures/locaux-jour.jpg) | ![Plan 2D](captures/locaux-plan-2d.jpg) |
| ![Réunion : on parle à tour de rôle](captures/reunion-parole.jpg) | ![Réunion : les décisions au tableau](captures/reunion-decisions.jpg) |
| ![Équipe SaaS](captures/equipe-saas.jpg) | ![Équipe app mobile](captures/equipe-app-mobile.jpg) |
| ![Vue Pièce : la cafétéria](captures/piece-cafeteria.jpg) | ![Test à 8 agents](captures/test-8-agents.jpg) |
| ![Réglages](captures/reglages.jpg) | ![Téléphone](captures/telephone.jpg) |
| ![Arrivée par l'ascenseur](captures/ascenseur-arrivee.jpg) | ![S'asseoir (version 1)](captures/etape0-sasseoir.jpg) |
| ![Gestes (version 1)](captures/etape0-gestes.jpg) | ![Pause café (version 1)](captures/etape0-pause-cafe.jpg) |

Les planches « version 1 » montrent les gestes en détail dans la première pièce. Les gestes n'ont pas changé.

## Limites connues

- Les mains sont des moufles. La frappe anime la main entière, pas les doigts.
- L’équilibre entre musique et bruitages reste à apprécier à l’oreille.
- Lever la main et courir vers une réunion de crise restent prévus pour l’étape 1. Applaudir et courir existent déjà dans le moteur.
- Sur téléphone, la scène occupe tout l'écran. Les pistes (Dit, Décidé, Fait) viendront en dessous à l'étape 1.

## Ce qu'il faut de ta part

1. Regarder la nouvelle version : les trois équipes, une réunion entière, les vues 2D et Pièce, le panneau Réglages.
2. Me dire ce qui te plaît ou non.
3. Donner ton accord pour passer à l'étape 1 : le bureau complet sur un faux journal `demo-day.json`, avec replay.
