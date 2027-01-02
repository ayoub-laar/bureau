# Étape 5 · Sept jours en autonomie

**En cours.** Lot A codé le 22 décembre 2026, versions 0.5.0, 0.5.1, 0.5.3, 0.5.4 et 0.5.5 publiées le 23 décembre, 0.5.6 le 27 et 0.5.8 le 2 janvier 2027. La 0.5.3 est la première pour Intel et puce Apple.

| Lot | Contenu | État |
| --- | --- | --- |
| A | Installation simple et mises à jour sûres | Codé, signé, notarisé et publié pour Intel et puce Apple. Reste à l’essayer sur le Mac visé |
| B | L’inscription TikTok en vrai | À faire. Le remplissage et le passage de main sont déjà codés |
| C | Moins de travail humain : expéditions, retours, messages | À faire |
| D | Les sept jours réels | À faire |

## Lot A : installation et mises à jour

![Premier lancement](captures/etape5-premier-lancement.jpg)

### Ce que la personne fait en version 0.5.6

1. Ouvrir le fichier `.dmg` de la dernière version et glisser Bureau dans Applications.
2. Donner son prénom et se connecter à Claude sur la page d’Anthropic.
3. Attendre le navigateur de l’équipe, qui se télécharge tout seul, puis créer sa company.

Aucun terminal, et rien d’autre à installer : ni Node.js, ni Claude Code, ni Docker.

### Ce qui a changé

- **Les données vivent hors de l’app**, dans « Application Support ». Une mise à jour remplace l’app en entier sans y toucher.
- **La recherche web complète est livrée dans l’app** (0.5.1), sans Docker, sans clé et sans quota : c’est sharp-search, avec son propre Python. La 0.5.0 passait par Claude et ne lisait rien sur Reddit.
- **Sans ChatGPT, toute l’équipe tourne sur Claude.** Samir et Hugo auraient échoué à chaque tâche chez elle.
- **Le prénom se règle**, et l’équipe l’utilise. « Ayoub » n’est plus écrit dans les consignes ni dans l’interface.
- Les liens et les pages de connexion s’ouvrent dans le navigateur de l’utilisateur. L’app de bureau les bloquait.
- Bureau s’ouvre au démarrage du Mac. Cela se coupe dans son menu.

### La recherche web, mesurée

18 sites difficiles, le 23 décembre 2026 : Reddit, Amazon, Etsy, Leboncoin, AliExpress, Trustpilot, Dealabs, Le Monde…

| Réglage | Pages lues |
| --- | --- |
| 0.5.0 sans Docker (Claude et lecture directe) | 8 sur 18, rien sur Reddit |
| sharp-search avec le réglage de l’étape 4 | 13 sur 18 |
| 0.5.1, sharp-search livré avec tous ses replis | 15 sur 18 |

- Une recherche prend 1 à 3 secondes, une page moins de 2 secondes. L’outil occupe environ 190 Mo de mémoire.
- Restent illisibles : Amazon, Quora et X. L’employé peut les ouvrir avec son navigateur.
- Les replis relisent une page refusée en se présentant comme un aperçu de lien. Ils avaient été coupés à l’étape 4 et sont rétablis, à la demande d’Ayoub.
- L’outil est enfermé : il ne lit ni les fichiers personnels, ni les données de Bureau, ni le trousseau, et n’écrit que dans son dossier. Vérifié point par point.
- La limite passe de 8 à 20 recherches ou lectures par tour. « Sans quota » vaut pour l’outil : les moteurs interrogés peuvent ralentir une rafale de requêtes.

### Une mise à jour ne casse pas une company

| Protection | Vérifiée par |
| --- | --- |
| La mise à jour attend que les bureaux soient fermés et que rien ne soit en cours | Essai réel et tests |
| Tout est copié avant que la nouvelle version n’ouvre les données. Sans copie possible, elle ne démarre pas | Essai réel et tests |
| Une version ne se publie que si elle ouvre les données de toutes les versions publiées | Tests, sur un échantillon de 303 événements couvrant les 46 types |
| Un événement inconnu est gardé et ignoré. Avant, un seul empêchait toute l’app de démarrer | Tests |
| Une company illisible n’empêche pas les autres de s’ouvrir. Sa copie se remet d’un clic | Tests |
| Retour à la version d’avant d’un clic. La version écartée n’est pas reprise | Essai réel |
| Si le nouveau moteur ne démarre pas du tout, l’app propose elle-même ce retour | Essai réel |

**L’essai réel** : une 0.5.0 installée, avec une company au travail, a reçu une 0.5.1 servie par ce Mac. Elle a attendu la fermeture des bureaux, puis s’est installée en 14 secondes. Les 25 événements étaient identiques, avant comme après le retour à la 0.5.0. Ces essais ont eu lieu sur une puce Apple, avec une signature de développement.

### Mac Intel et puce Apple

À partir de la 0.5.3, chaque version existe pour les deux, en deux fichiers. La 0.5.2 n’a jamais été publiée.

| Point | Puce Apple | Intel |
| --- | --- | --- |
| Signature, notarisation, ouverture acceptée par macOS | Vérifié | Vérifié |
| Aucun programme livré pour l’autre puce | Vérifié à chaque construction | Vérifié à chaque construction |
| Moteur, Claude embarqué, recherche web | Vérifié | Vérifié sous émulation |
| Scène 3D | 98 à 106 images par seconde, qualité haute (M3 Pro, fenêtre visible) | Pas vérifiable ici |
| Mise à jour depuis un fichier de version commun | Essai réel, depuis GitHub | Choix de l’archive vérifié par un test |

- **Un Intel ouvert sur une puce Apple** : à la prochaine mise à jour, une 0.5.1 Intel devient la version Apple. L’essai a duré trois minutes, l’installateur tournant sous émulation. Une version plus récente propose tout de suite de télécharger la bonne.
- **macOS 13** : Playwright n’y livre plus de navigateur, sur aucune puce. L’équipe reçoit celui de macOS 14, qui accepte macOS 13. Installation et lancement vérifiés en simulant ce système, pas sur un vrai Mac.
- **Deux moteurs sur les mêmes données** : ouverte depuis l’image disque puis rangée dans Applications, l’ancienne copie laissait un moteur actif. Présent en 0.5.0 et 0.5.1, corrigé en 0.5.3, avec un test (`desktop/main.test.mjs`).

### Claude 5.6 (0.5.4)

Les fiches visent une famille, et le Claude livré avec l’app la traduit en version. La 0.5.3 s’arrêtait à Opus 5.5 et Sonnet 5.5. La 0.5.4 livre Claude Code 2.1.357.

| Famille | 0.5.3 | 0.5.4 | Vérifié par un tour réel, le 23 décembre 2026 |
| --- | --- | --- | --- |
| Opus | 5.5 | 5.6 | Réunion, et travail avec un outil |
| Sonnet | 5.5 | 5.6 | Réunion, et travail avec un outil |
| Haiku | 5.5 | 5.5 | Réunion |
| Fable | 5.2 | 5.2 | Refusé : ce modèle demande des crédits payants sur l’abonnement essayé |

**Un modèle hors abonnement ne bloque que son employé (0.5.5).** Avant, ce refus de Fable était lu comme un quota épuisé : un seul employé réglé sur Fable endormait toute l’équipe Claude jusqu’au 1er janvier.

- L’employé pose une question : « Passer sur Opus » ou « Réessayer Fable ». Changer le modèle sur sa fiche y répond aussi.
- Les autres continuent : réunions, tâches et réponses à l’actionnaire. Si c’est la direction, la company attend la réponse.
- Vérifié le 23 décembre 2026 avec un vrai refus d’Anthropic, l’employée concernée étant la seule à appeler Claude : la réunion s’est terminée sans elle, puis elle a répondu sur Opus 5.6.

### Le Mac ne s’endort plus pendant le travail (0.5.6)

Jusqu’à la 0.5.5, un Mac laissé sans personne s’endormait, et l’équipe s’arrêtait avec lui.

- **Sur secteur**, Bureau empêche la veille automatique pendant les horaires de la company, puis jusqu’à dix minutes après le dernier tour. L’écran peut s’éteindre. Une company ouverte en continu garde le Mac éveillé jour et nuit.
- **Sur batterie, en pause ou bureaux fermés**, rien ne change.
- Actif par défaut. Cela se coupe dans le menu « Bureau ».
- **Limites** : fermer le capot endort le Mac, et Bureau ne le réveille pas le matin. S’il dort à 9 h, la journée commence quand on l’ouvre.
- Vérifié le 27 décembre 2026 : macOS enregistre puis lève le blocage (`pmset -g assertions`), le secteur étant simulé. Pas encore essayé sur une journée entière, ni dans l’app installée.

### ChatGPT seul · 1er janvier 2027 · en développement

La connexion à ChatGPT suffit dès le premier lancement. Avec les deux abonnements, la création guidée et le mode avancé proposent une équipe mixte par défaut, ChatGPT seul ou Claude seul. Le choix d’un fournisseur unique est conservé après redémarrage, y compris pour les recrutements. Les companies existantes gardent leurs fiches.

Un essai réel sous Linux, avec une idée fictive dans un dossier temporaire, a produit une proposition de GPT Astra et deux recrues GPT en un seul tour. Seule la jauge ChatGPT a été utilisée. La company est restée en attente de validation, sans démarrage de journée. La révision, la validation, la reprise, les notes et les recrutements sont couverts par des tests avec des modèles simulés.

Le script de construction embarque Codex, son lanceur et son hôte d’outils. Les exécutables Intel et puce Apple ont été contrôlés pour les deux architectures. Sur un Mac à puce Apple, les deux apps 0.5.7 ont été construites et signées. Leur moteur, lancé sans fenêtre (l’Intel par Rosetta), détecte les deux abonnements et lit les jauges. L’Intel y a mis 35,7 s la première fois : l’app attend maintenant son moteur jusqu’à 90 s, au lieu de 30. Restent à vérifier la première connexion à ChatGPT et un vrai Mac Intel.

Le 2 janvier 2027, un essai réel sur le moteur de l’app Apple, sans fenêtre, a mené une company fictive de la fondation à sa première tâche : 5 tours GPT en 276 s, 18 recherches et lectures web réussies, 3 % de la fenêtre de 5 h, aucun tour Claude. La 0.5.7 a ensuite été signée, notarisée et envoyée en brouillon, sans être publiée. Elle est remplacée par la 0.5.8, signée, notarisée et publiée le même jour pour les deux puces. Trois défauts avaient été trouvés :

- **Arrêt bloqué.** Quitter pendant la vérification de la recherche web relançait celle-ci, et le moteur restait actif. Plus rien ne redémarre après l’arrêt, et le moteur se coupe au bout de 5 s au plus. Vérifié sur les apps 0.5.8 : 16 arrêts sur 16, en 2 s environ au plus, sans programme restant.
- **Échéance absurde.** GPT avait fixé l’objectif en 3067. Une échéance à plus de cinq ans est refusée, dans la proposition comme dans la réponse de l’actionnaire.
- **ChatGPT vu « non connecté »** au premier lancement de l’app Intel sous Rosetta. **Pas entièrement corrigé.** Le contrôle attend 15 s au lieu de 5, mais le tout premier lancement du programme de ChatGPT prend 33 s sous Rosetta. Un nouveau contrôle 10 s plus tard réussit, et les lancements suivants sont immédiats. L’écran de bienvenue refait ce contrôle seul. Attendre plus longtemps retarderait l’ouverture de l’app.

### Ce qui n’est pas vérifié

- **Le Mac Intel lui-même.** Le moteur Intel et son Claude démarrent ici sous émulation. La scène 3D y est trop lente pour être jugée. Avec un processeur ralenti quatre fois, elle tient plus de 50 images par seconde, mais sa carte graphique reste une inconnue. Un Mac Intel démarre donc en qualité moyenne.
- **macOS 13 au minimum** est exigé par Electron 45. À vérifier dans le menu Pomme → À propos de ce Mac.
- La réception d’une mise à jour depuis GitHub **sur un Mac Intel**. Sur puce Apple, elle est vérifiée : le 23 décembre 2026, une 0.5.2 installée est passée seule en 0.5.3, données copiées avant, un seul moteur après. Elle ne contenait aucune company.
- La connexion à Claude jusqu’au bout avec un compte neuf : la page s’ouvre et l’annulation marche, la suite demande un vrai compte.
- Le quota : une équipe entière sur un seul abonnement Claude l’épuisera plus vite qu’avec ChatGPT en renfort.

### Publier

Le certificat « Developer ID Application » (valable jusqu’au 22 janvier 2028), le profil de notarisation et le jeton GitHub (jusqu’au 22 décembre 2027) sont dans le trousseau du Mac de développement. La marche à suivre est dans `docs/developpement.md`, « Publier une version ». Les versions vivent dans les « Releases » du dépôt public.

## Contrôles

Au 2 janvier 2027, les 231 tests passent, dont 11 pour le journal partagé, 32 pour l’interface et la scène, 179 pour le serveur et 9 pour l’app du Mac et sa publication. Le contrôle TypeScript et la compilation passent aussi.
