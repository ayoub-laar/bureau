<img src="assets/icon.svg" width="64" height="64" alt="">

# Bureau

Une entreprise dont tous les employés sont des agents IA, montrée en 3D. On ouvre l'app, on regarde ses employés travailler, se réunir et décider.

**Où en est le projet.** Une phrase suffit pour présenter une idée ou un produit. La direction propose un plan en réunion 3D, l’actionnaire valide, puis l’équipe travaille : recherche web, navigateur, services connectés, boutique TikTok Shop. Chaque écriture attend un accord. L’étape 5 prépare l’essai de sept jours en autonomie ([bilan en cours](docs/etape-5.md)). TikTok Shop n’a pas encore été essayé sur une vraie boutique.

[Idée neuve · Baladog](docs/captures/etape3-5-idee.mp4) · [Produit existant · Lune de Lin](docs/captures/etape3-5-existant.mp4) · [Mode avancé](docs/captures/etape3-creation.mp4)

![Sofia présente Baladog à Ayoub en réunion de fondation](docs/captures/etape3-5-reunion.jpg)

## Télécharger

La [dernière version](https://github.com/ayoub-laar/bureau/releases/latest) existe pour les Mac à puce Apple et pour les Mac Intel, avec macOS 13 ou plus récent. Ouvrir le fichier, glisser Bureau dans Applications, puis se connecter à son abonnement Claude. Rien d’autre à installer. Les mises à jour arrivent toutes seules.

## Lancer depuis le code

Utiliser Node.js 24 et lancer les commandes depuis la racine du dépôt.

```bash
npm install
npx playwright install chromium   # navigateur piloté des employés
npm run dev
```

La recherche web est [sharp-search](https://github.com/Belluxx/sharp-search), sans clé ni quota. L’app installée la livre, avec son propre Python. En développement, `node scripts/recherche.ts` l’assemble dans `build/` ; sans cet assemblage, Bureau utilise le conteneur Docker. L’outil de Claude ne sert qu’en secours.

- [Bureau](http://127.0.0.1:5173/) rouvre la dernière company vue, la démo au premier lancement. Le nom de la company, en haut à gauche, ouvre l’**Accueil** : une carte par company, **+ Nouvelle company** et **Structures**.
- La démo rejoue la journée inventée de Coffret & Co. Les deux essais de l’étape 2 sont archivés : ils se relisent sans aucun tour de modèle.
- **+ Nouvelle company** ouvre la création guidée. Choisir le type, indiquer si le produit existe et le décrire en une phrase. On peut joindre un lien et des documents pour un produit existant. Le lien reste une référence.
- **Rejoindre la réunion** vérifie l’abonnement et le quota de Claude avant de créer la company. Chaque tentative de proposition utilise un tour. En cas d’interruption en réunion, choisir **Réessayer** ou **Abandonner**. La frise permet ensuite de rejouer la **Fondation** sans appel de modèle.
- **Lire la proposition** ouvre le tableau. La validation lance la journée et programme les suivantes, ce qui peut consommer les quotas Claude et ChatGPT selon l’équipe retenue. Les accès et dépenses nécessitent des accords distincts.
- **Mode avancé** conserve les sept étapes et les trois modes d’équipe de [l’étape 3](docs/etape-3.md). La case **Lancer tout de suite** y déclenche l’arrivée de l’équipe et les premiers tours.
- Le serveur local écoute sur le port 8787 et Vite sur le port 5173. Pour la version compilée, lancer `npm run build` puis `npm start` et ouvrir <http://127.0.0.1:8787>.
- `npm run mac` compile et ouvre le client Electron. Il se connecte au moteur local, ou le démarre si nécessaire. Fermer la fenêtre conserve la barre des menus et les alertes. Quitter Bureau arrête le moteur s’il a été démarré par ce client.
- Sur le Mac, `npm run mac:login` installe le lanceur à la prochaine ouverture de session. Faire au préalable une compilation. Pour retirer le lanceur, utiliser `npm run mac:login -- --retirer`.

### Utiliser Claude et GPT

Bureau utilise l’exécutable de Claude livré avec le SDK : il suffit qu’un abonnement Claude soit connecté sur le Mac. L’app installée propose la connexion au premier lancement. La présence d’une clé API ou d’un jeton Anthropic dans l’environnement bloque les appels. L’activation de l’usage supplémentaire payant les bloque aussi. Les jauges viennent du SDK et peuvent être inconnues. L’équivalent en dollars est une estimation au tarif API.

Les employés GPT passent par le SDK de Codex, avec la connexion ChatGPT du Mac (`codex login`), sans clé API. Chaque tour ignore la configuration personnelle de Codex et n’a aucun accès au disque, au réseau ni au terminal. Une clé API OpenAI présente, ou un crédit payant activé, bloque les tours GPT. Un quota épuisé n’endort que les employés de ce fournisseur.

Dans le panneau **Moteur** d’une company, **Réunion d’équipe** et **Direction seule** ouvrent une session ponctuelle. **La direction décide** active aussi les journées suivantes, aux horaires de la company. Toute exécution réelle consomme le quota du compte. Arrêt d’urgence désactive cette programmation. Une demande de vérification doit être traitée avant la reprise d’un tour incertain.

Le panneau **Moteur** permet de consulter les tours, les quotas, le plafond, les méthodes, les règles de partage et l’état du Mac. **Actionnaire** permet de parler à tous ou de convoquer une crise. La fiche d’un employé permet de lui parler en public ou de **modifier sa fiche**. Les demandes de recrutement, de modification ou de départ arrivent dans la cloche : **Accepter**, **Modifier**, **Demander une révision** ou **Refuser**, sur la version affichée. L’écran **Structures** montre le chiffre d’affaires, les plafonds, les échéances, et la note de l’agent administratif sur demande. La V1 ne gère que la micro-entreprise : une autre forme suit seulement son chiffre d’affaires, et les déclarations viennent en V2. Ton avatar se règle dans **Réglages**.

Pour comparer les décisions sur un objectif constant, `npm run compare` consomme le quota Claude. Il exécute deux essais isolés et s’arrête avant les brouillons. Les résultats complets restent dans `data/comparaisons/`. La dernière paire complète apparaît dans **Moteur**. Pour reconstruire le rapport à partir des deux journaux sans rappeler Claude, utiliser `npm run compare -- --rapport`. Les tests automatiques ne contactent jamais Claude.

### Agir dans le monde réel (étape 4)

- **Recherche web** : sharp-search tourne sur le Mac, dans un bac à sable qui lui interdit les fichiers personnels et le trousseau (ou dans un conteneur verrouillé). Sa version est figée par son empreinte. Un employé au travail peut faire 20 recherches ou lectures par tour. Les pages lues sont jointes à son brouillon dans « Fait ».
- **Navigateur piloté** : chaque company a son Chromium, avec son profil dans `data/navigateurs/`. L’employé ouvre, lit, clique et remplit, au plus 20 gestes par tour, selon le mode du site réglé dans **Moteur → Sites du navigateur** : un site non listé se lit seulement, en Assisté c’est toi qui publies, paies ou envoies. L’écran de l’employé montre la vraie page en direct.
- **Prendre la main** : depuis le cadenas d’une demande de connexion, le bandeau « Tu as la main » ou la fiche de l’employé (**Voir son navigateur**). Tu te connectes toi-même, double authentification comprise. Rien n’est enregistré pendant ce temps. **Rendre la main** permet de laisser un mot.
- **Services** : **Moteur → Services** propose un catalogue. **Connecter** ouvre la page du service, ou demande une clé dans un champ protégé. Ses outils arrivent coupés : vérifier leur niveau, puis **Activer les outils**. Une lecture passe seule. Une écriture arrive dans les demandes avec l’appel exact, que le serveur exécute après ton accord. L’ajout par adresse est en bas du panneau, en mode avancé.
- **TikTok Shop** passe par l’API officielle. La carte du service donne les étapes : créer une app privée au Partner Center, copier l’adresse de retour, saisir les trois identifiants, autoriser avec le compte principal. Les photos de produits se déposent sur la même carte. Si la page de retour ne s’ouvre pas, coller son adresse dans le champ prévu.
- **Inscription menée par l’équipe** : dans **Moteur → Sites du navigateur**, remplir la fiche du titulaire, puis ouvrir TikTok à l’équipe. TikTok interdit l’accès automatisé et peut suspendre le compte : c’est au titulaire d’accepter ce risque.
- **Les ventes** se relèvent toutes les 5 minutes, sans modèle, dès que la boutique est connectée. Elles se lisent en cliquant sur le tableau de l’objectif, dans le bureau de la direction, ou par **Moteur → Voir les résultats**. Le code est dans `server/src/sensors.ts`.
- **Coffre** : les secrets des connecteurs sont chiffrés dans `data/coffre.sqlite`, avec une clé principale rangée dans le trousseau du Mac (service « Bureau coffre »).

### Construire et publier l’app du Mac (étape 5)

`npm run app -- --arch x64` construit l’app pour un Mac Intel dans `build/versions-x64/`, et `--arch arm64` pour une puce Apple. La construction s’arrête si un seul programme livré n’est pas fait pour la puce visée. Sans certificat « Developer ID Application », l’app ne s’ouvre que sur ce Mac. `--essai <dossier>` construit une app d’essai, sans modèle, avec ses données à part.

**Publier une version.** Trois choses sont dans le trousseau du Mac, une fois pour toutes :

1. le certificat « Developer ID Application » du compte développeur Apple ;
2. le profil de notarisation « bureau », créé avec `xcrun notarytool store-credentials bureau` et un mot de passe **d’app** (account.apple.com), jamais le mot de passe du compte ;
3. un jeton GitHub limité à ce dépôt (Contents, en écriture), sous le nom « Bureau versions ».

Ensuite, à chaque version :

```bash
npm version patch --no-git-tag-version && git commit -am "Version suivante"
npm run publier                      # tests, échantillon, les deux apps signées et notarisées, brouillon sur GitHub
npm run pousser -- "Ce qui change"   # le code, sans l’historique local
```

Une version contient toujours les deux apps, Intel et Apple, et un seul fichier `latest-mac.yml` où chaque Mac trouve l’archive de sa puce (`scripts/puces.ts`). Rien n’arrive chez personne avant la publication du brouillon sur GitHub. Les Macs installés la reçoivent ensuite dans l’heure.

**Ne jamais casser une company existante** : un type d’événement publié ne se retire pas, et un champ publié ne se durcit pas. Un nouveau champ est facultatif. Les échantillons de `server/src/__tests__/versions/` ne se modifient jamais.

### Accès privé

Bureau écoute uniquement sur `127.0.0.1`. Garder Vite en local. Pour protéger aussi l’accès local, utiliser `BUREAU_AUTH=1` avec une entrée de mot de passe générique dans le trousseau macOS, service « Bureau accès privé », compte « ayoub », au moins 16 caractères. La saisie se fait dans le trousseau, hors de Bureau. En l’absence de cette entrée, le démarrage protégé échoue.

Pour le téléphone, seule la version compilée est prévue derrière [Tailscale Serve](https://tailscale.com/docs/features/tailscale-serve) en HTTPS sur le réseau privé. `BUREAU_TAILSCALE` doit correspondre au nom exact du Mac en `.ts.net`. Ce mode impose le trousseau, le contrôle du nom, de l’origine et de l’en-tête d’identité privé. Le client Mac peut viser ce serveur par `BUREAU_URL`. Ne jamais activer Funnel ni ouvrir de port public. L’installation ne modifie aucun réglage réseau.

Les journaux, les résumés et la file de travail sont sur le Mac dans `data/`, hors de Git. Ils contiennent les conversations. Aucun mot de passe, code ni clé dans un message, un objectif ou une méthode.

## Ce que montre la démo

**Une journée racontée par son journal.** À 9 h, les lumières s'allument et l'équipe sort de l'ascenseur. Viennent ensuite la réunion du matin, le travail (outils, notes, apartés, un échec), des demandes à l'actionnaire (validation, connexion, question), ta réunion de crise, un quota Claude épuisé, une pause, la première vente avec ses confettis, le bilan et les départs. Le détail est dans [docs/etape-1.md](docs/etape-1.md).

**Le direct et le replay.** Le serveur publie la journée au rythme du replay ×1, une vingtaine de minutes. La barre du bas réunit :

- la frise du jour ;
- la lecture à ×1, ×2, ×3 et ×10 ;
- le saut à n'importe quel instant, d'un clic sur la frise ;
- « Temps forts » et « Retour au direct ».

Dans **Réglages → Démo**, on peut recommencer la journée, l'afficher déjà terminée, ou lancer le test de charge à 8 agents.

**Les trois pistes**, à droite : Dit, Décidé et Fait, avec les preuves et la mention « non prouvé ». Un clic sur une ligne cadre l'employé.

**La scène** traduit chaque événement en gestes :

- marcher, courir, s'asseoir, taper, réfléchir, parler, écouter ;
- lever la main (cadenas, tampon, question), s'affaisser, applaudir, dormir, se figer ;
- les notes (post-it sur l'écran), les apartés, ton avatar d'actionnaire ;
- la lumière rouge de la crise, le gong, les confettis et le trophée daté.

**Les locaux**, en coupe façon maison de poupée : l'open space en îlots de quatre, le bureau vitré de la direction, la salle de réunion et son tableau, la cafétéria, l'entrée avec l'ascenseur et le mur des trophées.

**Les pastilles** montrent le prénom et l'humeur, puis la fonction et le modèle. Un clic ouvre la fiche : la raison de l'humeur, ce que fait l'employé en ce moment, sa mission.

**Trois vues**, avec des transitions animées : 3D, 2D (plan) et Pièce (à hauteur d'œil, flèches pour changer de pièce). Le mode **Réalisateur** (icône caméra) suit l'action la plus intéressante. Cliquer sur **3D**, même quand cette vue est déjà sélectionnée, remet le bureau au centre et coupe le suivi automatique.

Un clic sur le tableau de l’open space ou de la salle de réunion ouvre la [lecture en grand](docs/captures/etape2-lecture.mp4). Les boutons **Méthodes** et **Tableau** en vue Pièce permettent aussi de lire les textes quand le mur est masqué. Échap ferme la fiche.

**La lumière** suit l'heure du journal, avec la vraie position du soleil à Paris : l'heure du direct, ou l'heure rejouée.

**Le son** est coupé au premier lancement. Active le haut-parleur en haut à droite. Dans **Réglages → Son**, tu peux garder les bruitages seuls ou régler la musique.

**Sur téléphone**, la scène occupe le haut de l'écran. En dessous viennent la vue, les demandes, la barre du temps et les pistes, dans un panneau à faire glisser.

## Mesures de l'étape 1

| Mesure | Résultat | Comment |
| --- | --- | --- |
| Images par seconde, 8 agents | 76 à 86 i/s ; image la plus lente : 14,5 ms | Fenêtre Brave 1440 × 900 sur Retina, MacBook Pro M3 Pro, qualité haute |
| Première image de la scène | 0,4 à 0,5 s | Version compilée, en local |
| Contacts sur une journée entière | Aucun (personne à moins de 26 cm d'un autre, d'une chaise ou d'un tabouret ; aucune porte touchée) | Test, à 5 et 8 agents |
| Glissement d'un pied en appui | 0,3 mm à 5 et à 8 agents | Test sur la journée entière (arrêts, demi-tours, course) |

Le détail est dans [docs/etape-1.md](docs/etape-1.md). Le cahier des charges, à jour de toutes les décisions, est dans [docs/cahier-des-charges.md](docs/cahier-des-charges.md).

## Organisation du dépôt

```text
web/      interface : React, Vite, React Three Fiber, drei, Zustand
  src/journal/        lecteur du journal (direct, replay, sauts), WebSocket, pistes et frise
  src/scene/regie/    la régie : le journal devient des gestes ; le Réalisateur
  src/scene/avatar/   figurines, squelette, cinématique inverse, marche, gestes
  src/scene/world/    plan des locaux (en données), navigation, état du décor
  src/ui/             barre du haut, barre du temps, pistes, demandes, réglages
server/   un moteur par company (SQLite), registre des structures, Claude Agent SDK,
          SDK de Codex et sa passerelle MCP, agent administratif, journal WebSocket, démo
desktop/  fenêtre Electron, menu Mac, rappels et alertes
shared/   format des événements, état du bureau déduit du journal, temps du replay, équipes,
          parcours de création, structures (plafonds, échéances)
  demo/               demo-day.json (5 agents) et demo-day-8.json (test de charge)
scripts/  captures réelles, test du son, génération du journal de démo et de la police
docs/     cahier des charges, bilan de chaque étape, captures
```

## Vérifier

```bash
npm run typecheck   # types des trois paquets
npm test            # journal, régie (journée entière, 20 sauts), animation, serveur (reprise du direct)
npm run test:sound  # son réel dans Brave, avec et sans lecture automatique (serveur de dev lancé)
npm run build       # version de production
```

Pour juger la scène sur des images réelles :

```bash
node scripts/capture.ts <dossier> <étapes.json>
```

Ce script pilote le moteur de Brave en arrière-plan, avec un profil vierge. Il faut ajouter `HEADED=1` pour mesurer les images par seconde dans une vraie fenêtre. En développement, la page expose `__bureauPlayer` (sauts, vitesse), `__bureauStore` et `__bureauCam`.

Le journal de démonstration s'écrit depuis un scénario lisible : `npm run demo-day`.

Le serveur d’essai permet de vérifier le mode avancé dans un dossier à part, avec des réponses écrites d’avance et marquées « [Essai] ». Il refuse toute création guidée, qui nécessite Claude et du quota.

```bash
npm run build
PORT=8790 BUREAU_ESSAI=1 BUREAU_DATA=/tmp/bureau-essai/ node server/src/index.ts
```

Crédits et licences : [CREDITS.md](CREDITS.md).

## Licence

[MIT](LICENSE). Les polices et bibliothèques gardent la leur : voir [CREDITS.md](CREDITS.md).
