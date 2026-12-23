# Étape 5 · Sept jours en autonomie

**En cours.** Lot A codé le 22 décembre 2026.

| Lot | Contenu | État |
| --- | --- | --- |
| A | Installation simple et mises à jour sûres | Codé, signé et publié en brouillon. Reste à l’installer sur le Mac du premier essai |
| B | L’inscription TikTok en vrai | À faire. Le remplissage et le passage de main sont déjà codés |
| C | Moins de travail humain : expéditions, retours, messages | À faire |
| D | Les sept jours réels | À faire |

## Lot A : installation et mises à jour

![Premier lancement](captures/etape5-premier-lancement.jpg)

### Ce que la personne fait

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

### Ce qui n’est pas vérifié

- **Le Mac Intel lui-même.** Le moteur Intel et son Claude démarrent ici sous émulation. La scène 3D y est trop lente pour être jugée. Avec un processeur ralenti quatre fois, elle tient plus de 50 images par seconde, mais sa carte graphique reste une inconnue. Un Mac Intel démarre donc en qualité moyenne.
- **macOS 13 au minimum** est exigé par Electron 45. À vérifier dans le menu Pomme → À propos de ce Mac.
- La réception d’une mise à jour depuis GitHub : elle est vérifiée avec un serveur local, pas encore avec les vraies versions.
- La connexion à Claude jusqu’au bout avec un compte neuf : la page s’ouvre et l’annulation marche, la suite demande un vrai compte.
- Le quota : une équipe entière sur un seul abonnement Claude l’épuisera plus vite qu’avec ChatGPT en renfort.

### Publier

Le certificat « Developer ID Application » (valable jusqu’au 22 janvier 2028), le profil de notarisation et le jeton GitHub (jusqu’au 22 décembre 2027) sont dans le trousseau du Mac de développement. La marche à suivre est dans le README, « Publier une version ». Les versions vivent dans les « Releases » du dépôt public.

## Contrôles

Les 184 tests passent : 11 pour le journal partagé, 32 pour l’interface et la scène, 141 pour le serveur. Les deux tests des alertes, le contrôle TypeScript et la compilation passent aussi.
