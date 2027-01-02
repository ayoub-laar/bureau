# Cahier des charges V1 : le bureau 3D de mes agents IA

21 décembre 2026 · Ayoub

Document vivant : chaque décision le modifie directement, et git garde l'historique des versions.

## L’essentiel

Avec Bureau, je confie une idée ou un produit existant à une équipe d’agents IA qui le fait tourner : le produit, le business, le support et la maintenance. Il peut s’agir d’un SaaS, d’une application mobile ou d’une boutique en ligne. Dans le bureau 3D, je vois qui travaille sur quoi, les décisions prises et ce qui attend mon accord. L’équipe est autonome : je n’ai rien à répartir. Les dépenses, les publications et la mise en production passent toujours par moi.

**Le cœur du produit est le plaisir de regarder.** Entre une fonction de plus et une scène plus vivante, la scène gagne.

Trois règles passent avant toutes les autres :

1. **Tout ce qui bouge est vrai.** Un avatar ne tape au clavier que si son agent travaille. Aucune activité n’est simulée en mode réel.
2. **Tout part d’un journal d’événements.** Le direct, le replay et les trois vues lisent le même journal.
3. **Rien d’irréversible sans garde-fou.** Les limites sont appliquées par le serveur, jamais laissées au bon vouloir d’un prompt.

La V1 est réussie si une company tourne 7 jours sans intervention technique, et si j’ai envie de l’ouvrir chaque matin pour voir ce qui s’est passé.

L’outil est pour un seul utilisateur, moi. L’interface est en français.

## Périmètre de la V1

**Dans la V1**

- Bureau 3D animé, avec trois vues : 3D isométrique, 2D du dessus, caméra dans une pièce
- Conversation des agents en direct, liée à la scène
- Navigation entre les jours et replay à plusieurs vitesses
- Bouton Actionnaire, qui peut convoquer une réunion de crise
- Plusieurs companies, étanches entre elles, rattachées à des structures juridiques
- Un agent administratif par micro-entreprise, qui suit le chiffre d’affaires, les plafonds et les échéances. Décidé le 19 décembre 2026 : la V1 ne gère que la micro-entreprise
- Création d’employés, avec choix du modèle, Claude ou GPT
- Démarrage possible avec un directeur seul, qui constitue son équipe puis l’adapte aux besoins de la company avec mon accord
- Connexion à ChatGPT, à Claude ou aux deux abonnements
- Application desktop sur le Mac, site web sur téléphone
- Connecteurs MCP et API, et navigateur piloté à défaut
- Budgets, validations, pause, arrêt d’urgence, et son d’alerte sur le Mac quand un agent a besoin de moi

**Hors V1**

- Comptes multiples, partage, facturation
- Application mobile, prévue en V2 avec des notifications push. D’ici là, le site doit rester lisible et agréable sur téléphone.
- Modèles d’autres fournisseurs que Claude et OpenAI
- Voix de synthèse des agents
- Locaux qui grandissent avec les résultats (garage, studio, siège). Le plan des pièces est décrit en données dès la V1 pour rendre cette suite possible.
- Vue « immeuble », qui montre toutes mes companies d’un coup, chacune dans ses locaux avec sa couleur. Décidé le 22 décembre 2026 : elle attend que plusieurs vraies companies tournent. C’est une vue d’ensemble seulement : les companies restent étanches entre elles. Inspiration : [Ralv](https://ralv.ai/).
- Éditeur de décor
- Déclarations et paiements de cotisations préparés en mode Assisté (URSSAF, impots.gouv), et les formes juridiques autres que la micro-entreprise. Une structure d’une autre forme suit seulement son chiffre d’affaires

## L’expérience

### J’ouvre l’app le matin

La caméra descend en douceur sur les bureaux, en 3 secondes environ. Les employés sont déjà à leur poste, dans la lumière du moment de la journée.

Un encart « Pendant ton absence » résume en 5 lignes maximum ce qui a été décidé, fait, dépensé et gagné. Un bouton lance le replay des temps forts en 30 secondes.

### Une réunion commence

Les participants se lèvent, marchent jusqu’à la salle et s’assoient. Celui qui parle s’anime, sa bulle s’affiche et les autres le regardent. Le même message apparaît dans la conversation.

Un clic sur un message amène la caméra sur celui qui l’a dit. Un clic sur un employé ouvre sa fiche et ce qu’il est en train de faire.

### Je regarde un employé travailler

Un clic sur son écran montre en direct la page ou l’outil qu’il utilise. S’il rédige, je vois le texte avancer. Je peux aussi prendre la main sur son navigateur à tout moment : il attend, puis reprend quand je la rends (voir « Navigateur piloté »).

### J’interviens comme actionnaire

Je clique sur « Actionnaire », j’écris mon message et je choisis :

- **Dire à tous** : le message entre dans la conversation, les agents en tiennent compte à leur prochain tour.
- **Convoquer une réunion de crise** : la lumière passe au rouge, les employés accourent, mon avatar sort de l’ascenseur et mon message ouvre la réunion.

Tant que mon avatar participe à la réunion de crise, je peux intervenir à tout moment avec le champ « Parler ». Mon avatar parle à table et mon message apparaît dans « Dit ». Ce champ est réservé au direct et reste masqué pendant les réunions ordinaires.

Je peux aussi m'adresser à un seul employé avec « Parler à… », sur sa fiche. Mon avatar sort de l'ascenseur et va jusqu'à son poste. Le message reste visible de tous, directrice comprise : c'est un aparté, pas un secret. L'employé le lit à son prochain tour et me répond.

### Un temps fort arrive

À la première vente, un gong retentit, des confettis tombent et l’équipe applaudit. Un trophée daté reste accroché au mur : un clic dessus rejoue le moment.

Un temps fort vient toujours d'un fait vérifiable (voir « Tableau de métriques »).

### Un agent a besoin de moi

Il lève la main, avec une icône au-dessus de la tête : cadenas pour une connexion, tampon pour une validation, point d’interrogation pour une décision. Le Mac émet un son, et la demande se règle en un clic depuis la scène.

### Je vois l’équipe grandir

Chez Coffret & Co, Nora lève la main. Le service après-vente prend de plus en plus de temps à Inès. Nora me montre les demandes en attente et propose de recruter Emma pour répondre aux clients en moins de deux heures.

J’ouvre la fiche proposée depuis la scène. Je vois le modèle choisi (Claude Haiku), la consommation estimée et les accès demandés à la boutique et à la messagerie. J’accepte le recrutement. Un poste s’ajoute si nécessaire, Emma sort de l’ascenseur et Nora l’accueille. Je lis leur échange dans « Dit ». Emma rejoint son bureau et commence sa première tâche dès qu’elle dispose des accès nécessaires.

## La scène 3D

### Direction artistique

Une maison de poupée moderne, vue en coupe : murs arrière visibles, pas de plafond, cloisons basses en verre. L’ambiance par défaut est nocturne et chaleureuse, avec un fond sombre, une couleur d’accent par company et des lampes qui éclairent vraiment les postes.

- **Formes** : arrondies partout, arêtes biseautées. Aucun personnage ni meuble cubique.
- **Matières** : mates et douces, avec peu de textures.
- **Lumière** : ombres douces, occlusion ambiante, léger halo sur les écrans et l’enseigne.
- **Enseigne** : le nom de la company en lettres 3D sur le mur du fond.
- **Heure** : la lumière suit l’heure réelle, et l’heure rejouée pendant un replay.
- **Originalité** : aucun personnage, logo ou décor repris d’un jeu ou d’une marque.

### Avatars

Proportions de figurine : 3 têtes de haut, tête ronde, grands yeux simples, mains visibles. On doit reconnaître chaque employé de loin à sa silhouette, sa coiffure et sa couleur.

Personnalisation : peau, coiffure, tenue, couleur, accessoire.

Mon avatar d'actionnaire est une silhouette neutre, avec la pastille « Ayoub · Actionnaire ». Je le personnaliserai à l'étape 3.

Une pastille au-dessus de la tête affiche le prénom et un emoji d'humeur, puis en plus petit la fonction et le modèle. Un point de couleur distingue Claude et GPT. L'humeur change selon les événements : le survol explique sa cause, et la sélection affiche aussi la mission. Quand plusieurs employés se regroupent, les pastilles se réduisent et les détails restent accessibles au clic ou au toucher.

Animations obligatoires :

- marcher, courir, s’asseoir, se lever
- taper au clavier, lire, réfléchir
- parler avec les mains, écouter en tournant la tête vers celui qui parle
- boire un café, lever la main, applaudir, s’inquiéter, dormir sur son bureau

Les transitions sont fondues, jamais sèches. Au repos, chaque avatar respire, cligne des yeux et bouge légèrement, avec un décalage propre à chacun.

Point de départ possible pour les modèles : les [Universal Base Characters](https://quaternius.com/packs/universalbasecharacters.html) et l’[Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) de Quaternius, sous licence CC0. Leurs proportions sont à retravailler, et l’animation de frappe au clavier est sans doute à créer.

### Lieux

| Lieu | À quoi il sert | Détail vivant |
| --- | --- | --- |
| Open space | Travail individuel, un poste par employé, en îlots de quatre face à face | Écrans qui affichent l’activité réelle, pile de dossiers sur chaque bureau, tableau « Nos façons de faire » |
| Salle de réunion | Réunions planifiées et de crise, d'une partie ou de toute l'équipe | Tableau avec l’ordre du jour et les décisions |
| Bureau de la direction | Poste de la direction, échanges à deux. Cloison vitrée et porte ; d'autres postes clés peuvent en avoir un | Objectif de la company affiché au mur |
| Cafétéria | Attente entre deux tâches, apartés | Machine à café, canapé |
| Espace métier | Objet lié à l’activité de la company, proposé par défaut avec une équipe prête | Colis, atelier ou studio |
| Entrée et ascenseur | Arrivées, départs, avatar actionnaire | Mur des trophées, parapheur des demandes qui m’attendent |
| Administration | Bureau vitré de l’agent administratif, pris sur l’entrée : il dépend de la structure, pas de l’équipe | Son poste et son portemanteau ; vide si la structure n’est pas une micro-entreprise |

Le plan des locaux est décrit en données et grandit avec l'équipe : un deuxième îlot apparaît au-delà de quatre postes. Un poste n'apparaît qu'à l'arrivée de son employé et disparaît après son départ, en direct comme en replay. Les portes vitrées coulissent le long des cloisons et restent ouvertes pendant le passage.

**La charge se voit.** Chaque bureau porte une pile de dossiers, à la hauteur des tâches ouvertes de l’employé. La direction remet les dossiers en réunion ou les apporte au poste. Le parapheur de l’entrée grossit avec les demandes qui m’attendent. Le tableau « Nos façons de faire » porte une page par skill de la company. Avec la cafétéria, où va un employé qui n’a aucune tâche, je vois d’un coup d’œil qui est débordé, qui attend, et si c’est moi qui bloque. Tout vient du journal : en replay, les piles, le parapheur et le tableau montrent l’instant rejoué.

**Lecture des tableaux.** Un clic sur « Nos façons de faire » ou sur le tableau de la réunion ouvre le texte complet correspondant à l’instant affiché. En vue Pièce, les boutons « Méthodes » et « Tableau » donnent le même accès si le mur est caché. Le texte du mur passe à la ligne et reste dans le cadre. Quand la place manque, les décisions sont prioritaires. La lecture en grand garde l’ordre du jour et toutes les décisions.

### Caméra

Les trois vues sont trois caméras sur la même scène, avec un passage animé de l’une à l’autre :

- **3D** : isométrique, avec rotation, zoom et déplacement limités pour ne jamais se perdre
- **2D** : strictement du dessus, noms des pièces lisibles
- **Pièce** : à hauteur d’homme dans une pièce, changement de pièce par les flèches

Un mode « Réalisateur », activable, suit automatiquement l’action la plus intéressante. Un clic sur une vue, même déjà active, rend la main et retrouve son cadrage initial sans déplacer la tête de lecture du journal.

### Son

Une musique douce, et des bruitages qui accompagnent les gestes : clavier, pas, machine à café, gong, alarme de crise. Le son est coupé au premier lancement et mon choix est mémorisé. Les réglages permettent de couper séparément la musique et les bruitages, et de choisir le volume de la musique. Le son d’alerte du Mac est indépendant de ces réglages.

### Performance visée

- 60 images par seconde sur un ordinateur portable récent, avec 8 employés
- 30 images par seconde sur un téléphone récent, avec une qualité réduite automatiquement
- première image de la scène en moins de 4 secondes sur une connexion fibre
- rendu en pause quand l’onglet est caché
- animations réduites si le système le demande

## Du journal à la scène

Le serveur n’envoie que des faits. La scène en déduit les déplacements, les gestes et les sons : un même journal donne toujours le même spectacle.

| Événement | Ce qu’on voit | Dans l’interface |
| --- | --- | --- |
| `day.started` | Les lumières s’allument, les employés arrivent | Nouveau jour dans la frise |
| `task.assigned` | La direction remet le dossier à l’employé, qui le pose sur sa pile | Nouvelle tâche sur sa fiche, avec sa décision d’origine |
| `task.started` | L’employé va à son poste, prend le dossier sur sa pile et tape | Tâche en cours sur sa fiche |
| `agent.thinking` | Main au menton, bulle « … » | Indicateur discret |
| `tool.called` | Son écran change de contenu | Nom de l’outil sur sa fiche |
| `action.done` | Petit geste de réussite, coche au-dessus de la tête | Ligne dans « Fait », avec la preuve |
| `action.failed` | Il s’affaisse, icône d’erreur | Ligne rouge, avec la cause |
| `task.ended` | Le dossier quitte la pile | Tâche terminée, abandonnée ou confiée à un autre, sur sa fiche |
| `agent.idle` | Cafétéria ou canapé uniquement quand le moteur n’a aucune tâche à confier à l’employé. Deux tâches enchaînées se font sans détour au café | Statut « disponible » |
| `meeting.started` | Les participants rejoignent la salle | Ordre du jour |
| `message.said` | Il parle, les autres le regardent | Message dans la conversation |
| `usage.recorded` | Modèle et effort du tour dans la fiche | Consommation par employé et par réunion, interruption comprise |
| `decision.closed` | La décision est close | Elle sort du contexte actif et reste dans l’historique |
| `decision.made` | La décision s’écrit au tableau | Ligne dans « Décidé » |
| `meeting.ended` | Chacun repart à son poste | Synthèse de la réunion |
| `skill.updated` | La direction épingle la nouvelle page au tableau « Nos façons de faire », ou retire l’ancienne | La skill et ce qui a changé |
| `note.sent` | Une note s'affiche sur l'écran du destinataire | Message dans la conversation |
| `aside.started` | L'agent va au poste de son collègue, ou ils se retrouvent à la cafétéria | Aparté dans la conversation |
| `aside.ended` | Chacun retourne à son poste | Fin de l'aparté, avec ce qui en sort |
| `shareholder.said` | Mon avatar arrive par l’ascenseur. En réunion, il parle depuis sa place | Message mis en avant dans « Dit », rattaché à la réunion le cas échéant |
| `crisis.called` | Lumière rouge, tout le monde court | Bandeau « Réunion de crise » |
| `approval.requested` | Main levée, tampon | Demande à valider |
| `approval.answered` | Il hoche la tête et tient compte de ma réponse | Ma réponse dans « Décidé » |
| `login.requested` | Main levée, cadenas | Bouton « Prendre la main » |
| `login.completed` | Il baisse la main et reprend | Connexion faite, dans « Fait » |
| `milestone.reached` | Gong, confettis, trophée au mur | Temps fort dans la frise |
| `engine.paused` | Les employés se figent en douceur, lumière tamisée | Bouton « Reprendre » |
| `engine.resumed` | Les gestes reprennent, la lumière revient | Bouton « Pause » |
| `quota.updated` | Fatigue au-delà de 90 % | Jauges de la barre du haut |
| `limit.reached` | Les employés s’endorment sur leur bureau | Heure de reprise prévue |
| `limit.reset` | Ils s'étirent et reprennent | Jauge remise à zéro |
| `day.ended` | Ils partent, les lumières s’éteignent | Bilan du jour |
| `help.requested` | Main levée, point d’interrogation | Question et options, son sur le Mac |
| `help.answered` | Il hoche la tête et retourne à son poste | Ma réponse dans « Décidé » |

À l’étape 3, la direction utilise `approval.requested` et `approval.answered` pour les changements d’équipe. Le journal distingue ma décision du changement effectif.

| Événement | Ce qu’on voit | Dans l’interface |
| --- | --- | --- |
| `agent.hired` | La recrue arrive par l’ascenseur, un poste s’ajoute si nécessaire | Embauche dans « Fait », avec la fiche validée |
| `agent.updated` | La pastille change (poste, modèle, apparence) | Nouvelle version de la fiche |
| `agent.departed` | L’employé quitte les locaux s’il est présent | Fin de mission ou départ dans « Fait » |
| `memory.seeded` | Rien : c’est la mémoire du jour 0 d’une company existante | Point de départ lu par l’équipe dès son premier tour |
| `revenue.recorded` | Le montant du mois avance sur le tableau de l’objectif. La première vente et les paliers se voient par un temps fort | Vente dans « Fait », chiffre d’affaires prouvé de la structure. Il exige une preuve et ne vient jamais d’un agent |
| `revenue.refunded` | Le tableau de l’objectif recule d’autant | Annulation ou remboursement dans « Fait », déduit à sa date. Mêmes exigences |

L’accueil et la présentation de la mission suivent les échanges réels entre la direction et la recrue. Le travail commence à `task.started`. En replay, l’effectif, les fiches et les postes correspondent à l’instant rejoué, y compris si je reviens avant une embauche ou un départ.

À l’étape 4, deux événements marquent les moments où j’ai la main sur le navigateur d’un employé, pour une connexion ou à tout moment. Pendant ce temps, son agent ne travaille pas : son avatar ne tape donc pas.

| Événement | Ce qu’on voit | Dans l’interface |
| --- | --- | --- |
| `control.taken` | L’employé arrête de taper et suit son écran des yeux | Bandeau « Ayoub a la main », avec l’heure |
| `control.returned` | Il reprend le clavier | Fin de la prise en main, avec mon mot s’il y en a un |

Chaque temps fort vient d’un fait mesuré par un connecteur, par exemple une commande reçue. Un agent ne peut pas en déclarer un lui-même.

Si plusieurs événements arrivent en même temps, la scène les enchaîne sans jamais téléporter un avatar. En marchant, les avatars s'écartent les uns des autres et ralentissent derrière quelqu'un d'immobile ; aux portes, on passe dans un seul sens à la fois. Après une déconnexion, elle se recale sur l’état actuel par un fondu court.

## L’interface autour de la scène

La scène occupe tout l’écran. Les panneaux flottent par-dessus et se replient, pour pouvoir la regarder seule.

### Panneau de droite : trois pistes

- **Dit** : la conversation, filtrable par lieu (réunion, open space, cafétéria) et par employé
- **Décidé** : chaque décision, avec son responsable, son échéance et la réunion d’origine
- **Fait** : chaque action, avec sa preuve (lien, identifiant ou capture)

Un agent qui affirme avoir fait quelque chose sans preuve correspondante voit son message marqué « non prouvé ».

### Barre du bas : le temps

- flèches et calendrier pour changer de jour
- frise du jour, avec les réunions, les temps forts et les interventions de l’actionnaire
- lecture et pause, vitesses ×1, ×2, ×3 et ×10
- bouton « Temps forts », qui ne rejoue que l’essentiel
- bouton « Retour au direct », toujours visible pendant un replay

Le replay ne rappelle jamais un modèle et ne relance aucune action. Les temps morts de plus de 5 secondes sont raccourcis : la scène joue d'abord à vitesse réelle le temps de montrer l'événement (une phrase, un trajet), puis l'horloge file jusqu'au suivant en une seconde. Scène, conversation, décisions et actions avancent ensemble, et on peut sauter à n’importe quel instant. Un saut passe par un fondu court (0,3 s) : chacun apparaît directement à sa place, on ne voit marcher les employés que pendant la lecture.

Pendant un replay, l’écran porte clairement la mention « Replay » et le moteur continue de tourner en arrière-plan.

### Barre du haut : l'essentiel

L'écran de base ne montre que l'essentiel : le nom de la company et son sélecteur, les quotas, le son, la vue (3D, 2D, Pièce), le bouton Actionnaire, les demandes en attente, Pause et arrêt d'urgence.

Les quotas s'affichent comme dans Claude et ChatGPT : pour chaque abonnement utilisé par l’équipe, une jauge pour la fenêtre de 5 heures et une pour la semaine, chacune avec son heure de remise à zéro. Les abonnements n'ont pas de quota quotidien. Ils viennent du journal (`quota.updated`) : en replay, les jauges montrent l'instant rejoué.

### Tableau de métriques

Un tableau de KPI commun à toutes les companies. Un agent de l'équipe choisit les métriques utiles (ventes, essais gratuits, installations…), et chaque agent peut en remonter à l'actionnaire quand il le juge pertinent.

Une métrique porte sa source ou sa preuve : connecteur ou résultat d'outil. Sans source, elle est marquée « non prouvée » et ne déclenche aucun temps fort.

La métrique de l’objectif est celle que j’ai fixée à la création. L’équipe peut en suivre d’autres, mais ne peut ni la remplacer ni la redéfinir : un modèle capable cherche la faille de ce qui le mesure, comme GPT-6.2 et 6.3 Astra sur Vending-Bench ([Andon Labs, décembre 2026](https://andonlabs.com/blog/astra-breaks-vending-bench-2)).

### Autres écrans

- **Accueil** : une vignette par company, avec son état. La vignette est une image de sa scène, rafraîchie régulièrement : une scène 3D par vignette ferait chuter les images par seconde
- **Demandes** : recrutements et autres changements d’équipe, validations, connexions et nouveaux accès en attente, toutes companies confondues, triées selon ce qu’elles bloquent (nombre de tâches en attente, ancienneté)
- **Structures** : les structures juridiques, avec leur chiffre d'affaires cumulé, leurs plafonds et leurs prochaines échéances
- **Réglages** : tout ce qui est plus pointu. Qualité d'image, images par seconde, heure de la lumière, sons, connecteurs, budgets, règles permanentes, horaires, notifications

### Sur téléphone

La scène prend le haut de l’écran et les trois pistes passent en dessous, dans un panneau à faire glisser. Les validations et le bouton Actionnaire restent à portée de pouce.

## Companies et employés

### Créer une company

Décidé le 21 décembre 2026 (étape 3.5). Je pars d’une idée ou d’un produit existant, et je confie tout à l’équipe : le produit, le business, le support et la maintenance. Je n’ai ni mission à choisir, ni vision à rédiger, ni chiffre à inventer. Le parcours « Je cherche une idée » est exclu pour le moment.

**Parcours guidé**

1. **Mon idée ou mon produit, en une phrase.** Je choisis le type (application mobile, SaaS ou boutique en ligne) et j’indique si le produit existe déjà. Dans ce cas, je peux ajouter un lien et des documents, qui forment la mémoire du jour 0. Rien d’autre n’est demandé.
2. **La réunion de fondation.** Les locaux se construisent et la direction arrive seule. Mon avatar la rejoint en salle de réunion, et elle écrit sa proposition au tableau :
   - un nom, ou celui du produit s’il existe ;
   - la stratégie des premières semaines ;
   - l’objectif. Je n’ai pas à le formuler : sa métrique est toujours le chiffre d’affaires mensuel prouvé, relevé par un connecteur (Stripe, Shopify, les stores…) et jamais déclaré par un agent. La direction propose la cible et l’échéance, avec ses raisons. Décidé le 21 décembre 2026 ;
   - l’équipe, avec la raison de chaque poste ;
   - ce que l’équipe peut faire dès maintenant, et ce qui attend des accès.
3. **Je réponds comme à un recrutement**, sur une version précise : **Accepter**, **Modifier** (c’est ma version qui s’applique), **Demander une autre proposition** avec un commentaire, ou **Abandonner**. La proposition distingue ce qui vient de moi de ce que propose la direction. Une ligne reprend les réglages par défaut (structure juridique, horaires), modifiables en un clic. La couleur suit le type de produit. Je peux aussi accepter en commençant avec la direction seule.
4. **L’équipe arrive** une fois la proposition acceptée. Je peux modifier la cible et l’échéance avant de valider. Après mon accord, les agents ne peuvent changer ni la métrique, ni la cible, ni l’échéance.

Chaque proposition coûte un tour de la direction. **Sans IA ou sans quota, la création guidée s’arrête**, y compris sur le serveur d’essai. Si l’indisponibilité est connue dès le départ, aucune company n’est créée. Si elle survient en réunion, la fondation reste en attente. L’app m’indique la raison, sans proposition de remplacement ni relance automatique. Je peux réessayer ou abandonner.

Pendant la fondation, la company ne fait pas de journée et la direction ne lance aucune tâche. Si j’abandonne, la company est supprimée. Accepter le plan n’accorde aucun accès et n’autorise aucune dépense. Les connexions et le budget font l’objet de demandes séparées de la fondation.

**Mode avancé.** Il conserve le parcours en sept étapes livré à l’étape 3, avec les trois modes d’équipe.

1. **Type de projet.** J’indique ce que je veux lancer ou développer, par exemple une boutique en ligne, un SaaS ou une application mobile.
2. **État d’avancement.** Je pars de zéro ou je reprends un projet existant. Dans le second cas, je peux fournir un texte, des liens et des fichiers sur le produit, les clients, les chiffres ou l’historique. Ces éléments constituent la mémoire du jour 0. L’import reste facultatif.
3. **Identité et structure juridique.** Je choisis le nom et la couleur de la company, puis je la rattache à une structure existante ou j’en crée une.
4. **Objectif mesurable.** Je valide ensemble le résultat attendu, la métrique, la cible et l’échéance. L’équipe ne peut ensuite ni remplacer ni redéfinir la métrique.
5. **Vision et horaires.** Je peux préciser mes priorités, mes contraintes et ce que je refuse. Je choisis les horaires de travail. L’équipe me proposera son budget.
6. **Accès existants, facultatifs.** Je peux brancher les comptes dont je dispose déjà. Les autres viendront avec le plan d’accès de l’équipe ou à la demande d’un agent.
7. **Équipe de départ.** L’assistant suggère une équipe adaptée au projet et à son avancement. Je choisis parmi les trois modes ci-dessous.

| Mode | Ce que je choisis |
| --- | --- |
| **Directeur seul** | Je choisis la directrice ou le directeur et lui confie la constitution de l’équipe. |
| **Équipe prête à l’emploi** | Je pars d’une équipe proposée et je peux la modifier avant de lancer la company. |
| **Équipe personnalisée** | Je compose moi-même l’équipe, direction comprise. |

En mode avancé, à la fin, les locaux se construisent sous mes yeux et les employés de départ entrent un par un. Dans les deux parcours, l’équipe recrute ensuite au fil des besoins.

Le premier tour de la direction tient lieu de priorités du jour. Une company lancée après l’heure du bilan du soir garde ses bureaux ouverts : le bilan de cette première journée vient le lendemain à l’ouverture.

Chaque company a son journal, sa mémoire, ses employés, ses connecteurs, ses profils de navigateur et ses budgets. Aucun agent ne peut lire les données d’une autre company. Seule exception : le chiffre d'affaires prouvé de chaque company remonte à sa structure juridique.

### Démarrer avec un directeur seul

La direction entre seule dans les locaux. À son premier tour, elle étudie mon objectif, son échéance, ma vision, mes contraintes et les documents du jour 0 si j’en ai fourni. Elle me propose une organisation en expliquant ce qu’elle prend en charge elle-même, quels postes ouvrir en premier et lesquels peuvent attendre.

Je me prononce sur chaque recrutement séparément. La direction peut déjà avancer seule sur les tâches à sa portée. Elle accueille les recrues au fil de mes validations, leur présente leur mission et répartit les premières tâches avec l’équipe constituée, même si d’autres demandes restent ouvertes.

Tant que la direction est seule, elle prépare ses priorités et son bilan à son bureau. Elle me soumet le premier budget dès son analyse initiale. Les réunions d’équipe commencent dès qu’un collègue peut y participer.

### Structures juridiques

Une structure juridique est l'entreprise légale qui encaisse l'argent : ma micro-entreprise aujourd'hui, et celle d'un proche pour son e-commerce. Plusieurs companies peuvent dépendre de la même structure, et chaque company dépend d'une seule.

Une structure porte : son titulaire, sa forme (micro-entreprise ; « autre » suit seulement le chiffre d’affaires en V1), son SIRET, son activité (vente ou services), son régime fiscal (versement libératoire ou non), sa TVA (franchise ou non), le rythme de ses déclarations URSSAF (mensuel ou trimestriel), ses plafonds de chiffre d'affaires, et ses propres connecteurs administratifs (URSSAF, espace professionnel d'impots.gouv).

- Le chiffre d'affaires de la structure est la somme des métriques prouvées de ses companies. C'est le serveur qui fait ce calcul, sans passer par un modèle.
- Un agent administratif est rattaché à la structure, et non à une company. Il voit ces chiffres, les échéances et les connecteurs administratifs. Il ne lit ni les journaux, ni les mémoires, ni les connecteurs des companies.
- Il me prévient avant chaque échéance et donne l'alerte quand le chiffre d'affaires approche d'un plafond ou d'un seuil de TVA. En V2, il préparera aussi les déclarations et les paiements de cotisations avec leurs preuves.
- Les plafonds suivent les valeurs 2026-2028 de la micro-entreprise, vérifiées le 19 décembre 2026 : 203 100 € en vente et 83 600 € en services. Les seuils de franchise de TVA restent à 85 000 € (93 500 € majoré) en vente et 37 500 € (41 250 € majoré) en services ([economie.gouv.fr](https://www.economie.gouv.fr/entreprises/gerer-sa-micro-entreprise/micro-entreprise-que-se-passe-t-il-quand-le-seuil-de-chiffre-daffaires-est-depasse), [CCI Paris Île-de-France](https://www.entreprises.cci-paris-idf.fr/actualites/micro-entrepreneur-revalorisation-des-seuils-pour-2026-2028)). Le serveur calcule les alertes : 80 % d’un plafond ou d’un seuil, échéance à moins de quinze jours.
- Il rédige une note sur demande, à partir des seuls chiffres de la structure, dans l’écran Structures. Dans les locaux de chaque company rattachée, on le voit travailler dans son bureau vitré « Administration », pris sur l’entrée, sans qu’aucun chiffre n’entre dans leur journal. Il ne participe ni aux réunions ni aux crises de la company.
- Une structure se connecte avec les comptes de son titulaire. Quand ce n'est pas moi, c'est le titulaire qui se connecte.
- En V2, il dépose et paie toujours en mode Assisté (voir « Administration »).

### Fiche employé

| Champ | Contenu |
| --- | --- |
| Identité | Prénom, avatar, trait de caractère, façon de parler |
| Poste | Intitulé et mission en une phrase |
| Durée | Poste permanent ou mission temporaire, avec sa date ou son critère de fin |
| Responsabilités | Ce qu’il doit produire, et à quel rythme |
| Interdits | Ce qu’il n’a pas le droit de faire, dont les interdits communs à tous (voir « Engagements envers les clients et les fournisseurs ») |
| Outils | Connecteurs autorisés, en lecture ou en écriture |
| Skills | Les skills de la company qu’il utilise (voir « Skills de la company ») |
| Modèle | Un modèle Claude ou GPT de la liste configurable (voir « Modèles ») |
| Effort | Effort de ses tâches : Rapide, Normal, Approfondi ou Maximum. Par défaut, celui du moment (voir « Effort de réflexion ») |
| Budget | Part maximale de l’argent de la company. Aucune part de quota : l'équipe consomme tant qu'il en reste |
| Réunions | Celles auxquelles il participe, et s’il les anime |

La fiche porte ce qui rend l’employé reconnaissable dans la scène : son nom, son visage, son ton, son poste et ses limites. Le savoir-faire n’y est pas : il vit dans les skills de la company, partagées par toute l’équipe. Les interdits, eux, restent sur la fiche : le contenu d’une skill n’est chargé que quand l’employé en a besoin, alors que ses interdits sont dans son contexte à chaque tour.

Je peux à tout moment embaucher un employé, modifier sa fiche ou mettre fin à son poste. Le serveur applique la fiche en vigueur avant chaque nouveau tour ou appel d’outil et conserve l’historique dans le journal.

### Recruter et faire évoluer l’équipe

**La direction propose, je décide.** La direction assure ce rôle sans agent RH dédié. Tout employé peut signaler un besoin en réunion, par note ou en aparté. La direction vérifie si une autre répartition du travail suffirait. Elle seule peut me soumettre une proposition de recrutement pour sa company.

**La demande de recrutement** arrive dans « Demandes » avec l’alerte habituelle sur le Mac. J’y trouve les éléments suivants.

- Le besoin concret, les tâches concernées et la raison pour laquelle l’équipe actuelle ne suffit pas. La direction s’appuie sur le journal ou, au démarrage, sur l’objectif et les éléments du jour 0.
- La fiche proposée, avec le prénom, l’avatar, le poste, la mission, les responsabilités, le modèle, l’effort et les accès demandés.
- La durée, le résultat attendu, la façon de le mesurer et la date du premier bilan.
- L’effet estimé sur les quotas Claude et GPT, avec les hypothèses utilisées, et les éventuelles dépenses à prévoir. L’estimation reste distincte de la consommation mesurée.

| Mon choix | Suite donnée |
| --- | --- |
| **Accepter** | Le serveur crée l’employé dans la company avec la fiche validée. |
| **Modifier** | Je corrige moi-même la fiche, puis je confirme la version qui me convient. |
| **Demander une révision** | J’explique ce qui doit changer. La direction retravaille la même demande et me la soumet à nouveau. |
| **Refuser** | La demande est close. La direction adapte son plan avec l’équipe disponible. |

Tant que je n’ai pas validé la fiche, le serveur ne crée aucun employé. La recrue proposée n’a aucun accès et ne consomme aucun quota. L’embauche n’autorise aucune dépense supplémentaire. Tout nouvel accès sensible fait l’objet d’une validation séparée.

**Après quelques jours**, la direction me présente un bilan qui compare le résultat attendu au travail effectué, preuves et consommation réelle à l’appui. Pour une mission plus courte, le bilan a lieu à sa fin.

- Un **poste permanent** reste actif jusqu’à une nouvelle décision.
- Une **mission temporaire** prend fin à la date ou au critère vérifiable que j’ai validé. Toute prolongation ou transformation en poste permanent demande mon accord.

L’équipe évolue par trois mouvements, chacun proposé par la direction et soumis aux mêmes quatre choix :

- **Embauche** : autant que nécessaire, une demande par recrue. Une demande validée crée exactement un employé, même après un double clic ou un redémarrage du serveur.
- **Modification de la fiche** : changement de poste, de mission ou de modèle. Je peux aussi modifier une fiche moi-même.
- **Départ** : à la fin d’une mission temporaire, ou quand la direction juge un poste inutile, par exemple après une baisse d’activité. Elle motive sa proposition et précise qui reprend les tâches ouvertes. Après un départ, le serveur empêche tout nouveau tour et tout usage des accès de l’employé.

Pas de congé : un agent n’en a pas besoin.

### Modèles

**Décision du 1er janvier 2027.** Un seul abonnement suffit pour toute la company. Si seul ChatGPT est connecté, la direction et tous les employés utilisent GPT. Si seul Claude est connecté, toute l’équipe utilise Claude. Avec les deux comptes, le choix par défaut est une équipe mixte. L’actionnaire peut aussi choisir **ChatGPT seul** ou **Claude seul** à la création, en mode guidé comme en mode avancé.

Le choix d’un seul fournisseur est conservé dans la company. Il s’applique aux propositions de recrutement et aux modifications de fiches, même si un autre compte est connecté plus tard. Une déconnexion ou un quota épuisé ne fait jamais basculer une tâche vers l’autre abonnement. Les anciennes companies gardent leurs fiches et leur journal.

Une fiche vise une **famille**, jamais une version. Une seule table, dans `shared/src/team.ts`, donne la version en vigueur de chaque famille ; quand une version sort, on change cette table, et on met à jour le SDK de Claude livré avec l’app : c’est lui qui traduit « opus » ou « sonnet » en version précise.

| Niveau | Claude | GPT |
| --- | --- | --- |
| Expert | Opus (Fable en option, plus gourmand) | Astra |
| Standard | Sonnet | Sol, ou Terra pour l'écriture, le visuel et l'usage d'applications |
| Léger | Haiku | Luna |

Versions au 23 décembre 2026 : Claude Fable 5.2, Opus 5.6, Sonnet 5.6, Haiku 5.5 ; GPT-6.3 Astra, GPT-6.2 Sol, GPT-6.1 Terra, GPT-6 Luna.

### Effort de réflexion

Un modèle peut réfléchir plus ou moins longtemps avant de répondre. Plus d'effort donne souvent une meilleure réponse, mais consomme davantage de quota.

**Une échelle commune à quatre crans.** Le moteur traduit chaque cran vers le niveau du fournisseur :

| Cran | Claude | GPT (Codex) |
| --- | --- | --- |
| Rapide | low | low |
| Normal | medium | medium |
| Approfondi | high | high |
| Maximum | max | max |

**L'effort dépend du moment**, pas seulement de l'employé. Un message de réunion fait 80 mots au plus : y réfléchir longtemps ne sert à rien et vide le quota.

| Moment | Effort par défaut |
| --- | --- |
| Prise de parole en réunion | Rapide |
| Tâche courante (recherche, rédaction, petites tâches) | Normal |
| Tâche de développement | Approfondi |
| Animer et trancher (direction) | Approfondi |
| Décision importante, demande de budget, réunion de crise | Approfondi |

- **Maximum** n'est jamais utilisé par défaut : seulement si je le règle sur une fiche.
- **La fiche d'un employé** peut fixer l'effort de ses tâches (par exemple un développeur en Maximum). Ses prises de parole en réunion restent en Rapide, et ses décisions importantes passent au moins en Approfondi. Un changement s'applique à sa prochaine prise de parole.
- **L'agent ne choisit pas son effort** : c'est le moteur, selon le moment et la fiche. Sinon, un agent pourrait se mettre en Maximum partout et vider le quota.
- **Visible dans la scène** : au survol, la pastille affiche le modèle et l'effort du moment, par exemple « Claude Opus 5.6 · Approfondi ». La consommation par employé et par réunion montre ce que coûte chaque réglage.
- **Modes de Codex non utilisés** : ultra (des sous-agents en parallèle) et persistent (plusieurs étapes en autonomie). Le moteur organise lui-même le travail, et ces modes multiplient la consommation.
- **SDK** : la façon dont le Claude Agent SDK et le SDK de Codex exposent ce réglage est à vérifier dans la documentation au moment de coder.

### Équipes prêtes à l'emploi

Je peux ajouter, retirer ou renommer un employé, changer son modèle ou son apparence. Chaque équipe prête fixe aussi la couleur de la company et l’espace métier.

Avec ChatGPT seul, la direction et les postes experts passent sur GPT Astra, les postes standard sur GPT Sol et les postes légers sur GPT Luna. Les modèles déjà compatibles, dont GPT Terra, sont conservés. Une équipe sur Claude seul utilise les familles de même niveau Opus, Sonnet et Haiku. L’agent administratif utilise GPT Sol pour une structure entièrement sur GPT. La demande de note indique le modèle qui sera utilisé.

Les équipes prêtes à l’emploi suivent ces règles en mode mixte.

- La direction, qui anime et tranche, est sur Claude Opus.
- Les développeurs sont sur Opus : c'est là que la qualité du code compte le plus, et Opus finit souvent une tâche en moins de tours. Avec deux développeurs, le lead est sur Opus et le second sur Sonnet.
- Deux postes par équipe sont sur GPT, choisis parmi ceux qui débattent souvent en réunion (produit, marketing, growth, design).
- Les petites tâches vont à un modèle léger.

| Équipe | Espace métier | Employés |
| --- | --- | --- |
| Shop e-commerce | Colis | Nora, directrice (Opus) · Samir, marketing (GPT Sol) · Lila, produit (Sonnet) · Hugo, digital (GPT Terra) · Inès, alternante (Haiku) |
| SaaS | Atelier | Karim, directeur (Opus) · Léa, produit (GPT Sol) · Malik, développeur (Opus) · Chloé, growth (GPT Terra) · Yanis, support (Haiku) |
| App mobile | Studio | Sofia, directrice (Opus) · Adam, designer (GPT Terra) · Mehdi, développeur mobile (Opus) · Camille, growth et ASO (GPT Sol) · Théo, support et avis (Haiku) |

Le détail (missions, apparences) est en données dans `shared/src/team.ts`.

## Le moteur

### Une journée type

1. **9 h 00, ouverture** : le serveur prépare le contexte (objectif, bilan de la veille, tâches ouvertes, chiffres des connecteurs).
2. **9 h 30, priorités du jour** : l’équipe choisit les priorités et se répartit les tâches, en réunion seulement si c’est utile (voir « Une réunion seulement si elle sert »).
3. **Travail** : chaque employé traite ses tâches l’une après l’autre, avec ses outils.
4. **14 h 00, point rapide** : seulement s’il y a un blocage ou un résultat à discuter.
5. **17 h 00, bilan du soir** : ce qui a marché, ce qui a raté, ce qu’on change demain. C’est aussi le moment où la direction fait le tri dans les décisions en vigueur et met à jour les skills (voir « Mémoire »). Même règle que le matin : une réunion seulement si elle sert.
6. **Fermeture** : le serveur écrit le résumé du jour dans la mémoire de la company, et en fin de semaine ou de mois, le résumé de la semaine ou du mois.

Les horaires et les jours travaillés se règlent par company, en heure de Paris par défaut. Une company peut tourner 24 h sur 24 et 7 jours sur 7. Par défaut, elle travaille de 9 h à 17 h : je passe une company en 24 h sur 24 quand je le décide, après avoir mesuré sa consommation.

- **Le jour reste le jour du calendrier**, quels que soient les horaires : les résumés, le replay et la frise des jours s’appuient dessus.
- **Deux heures se règlent par company** : celle des priorités du jour (9 h 30 par défaut) et celle du bilan du soir (17 h par défaut).
- **Une company qui s’arrête** : après la fermeture, les employés rentrent chez eux, le bureau se vide et la lumière s’éteint.
- **Une company en 24 h sur 24** : le bilan du soir a lieu à son heure, la fermeture écrit le résumé du jour, et le travail continue. La nuit, la scène passe en éclairage de nuit. Les employés avancent sur ce qui ne demande pas ma validation, et leurs demandes attendent la fin de la plage sans son (voir « Être prévenu »).

Le moteur ne répartit pas le quota sur la semaine : les agents travaillent tant qu'il en reste. Si le quota hebdomadaire s'épuise trop tôt, on traitera le problème à partir des mesures réelles.

### Organisation du travail

Un système où des agents se passent le travail en relais perd du contexte à chaque passage et consomme beaucoup plus de quota qu’un agent seul. Le moteur évite donc les chaînes d’agents.

- **La direction joue le rôle d’orchestrateur.** Elle découpe le travail en tâches et confie chacune à un employé.
- **Un employé à son poste est un agent lancé pour une tâche précise.** Il reçoit sa fiche, le contexte utile et les skills de la company, puis rend son résultat dans le journal. La scène le montre en train de travailler.
- **Les employés ne se passent pas le travail de proche en proche.** Ce qu’ils produisent (livrables, décisions, demandes) est écrit dans le journal, que tous lisent. Les notes et les apartés restent l’exception, quand une tâche l’exige (voir « Échanges hors réunion »).

### Skills de la company

Une skill est un savoir-faire écrit : une description qui dit quand s’en servir, des instructions et, au besoin, des fichiers. Il y en a de trois sortes :

- **Outils** : comment se servir d’un connecteur ou d’un site.
- **Connaissances** : la façon de faire de la company (ton de marque, cible, ce qui marche).
- **Process** : des étapes dans l’ordre, qui peuvent faire appel à d’autres skills.

Règles :

- Les skills appartiennent à la company, pas à un employé. Une skill corrigée profite à tous les employés qui l’utilisent.
- Le contexte d’un employé ne contient que la description des skills de sa fiche. Il charge le contenu d’une skill seulement quand il en a besoin.
- Le moteur fournit les skills lui-même, de la même façon à Claude et à GPT. S’appuyer sur la prise en charge native des SDK est à vérifier au moment de coder.
- La direction peut créer, modifier ou retirer une skill, en général au bilan du soir, à partir de ce qui a marché ou raté. Chaque version est écrite dans le journal (`skill.updated`) et se voit au tableau « Nos façons de faire ». Je peux modifier une skill ou revenir à une version précédente : la page change alors d’elle-même au tableau.
- Une skill ne donne aucun droit : les niveaux d’autorisation restent appliqués par le serveur, quoi qu’elle contienne.
- Les skills de départ viennent de l’équipe choisie et des éléments du jour 0.

### Une réunion seulement si elle sert

Sur le [premier essai du 19 décembre 2026](etape-2.md), la réunion a pris six tours et 46 570 tokens, contre un tour et 12 535 tokens pour la direction seule. Le délai de mise à jour des jauges ne permet pas de convertir ce rapport en quota. Avant les priorités du matin et avant le bilan du soir, la direction décide s’il faut réunir l’équipe.

- **Oui**, s’il y a un vrai choix à faire, un désaccord probable, ou des demandes restées ouvertes entre collègues.
- **Non** dans les autres cas : la direction fixe seule les priorités ou fait seule le bilan, puis l’annonce à toute l’équipe par une note.

La réunion de crise que je convoque a toujours lieu. La première comparaison de l’étape 2 suggère de conserver cette règle. Ayoub valide la fréquence des réunions.

### Règles d’une réunion

- L’animateur ouvre avec un ordre du jour de 3 points maximum.
- À chaque tour, un agent rend une réponse structurée : ce qu’il dit, son humeur, à qui il s’adresse, et s’il propose une décision.
- L’animateur choisit qui parle ensuite, ou clôt la réunion.
- Par défaut, les agents se partagent 12 messages de 80 mots maximum chacun. Chaque agent peut prendre la parole 3 fois au plus, sauf l’animateur.
- Un désaccord est permis et même souhaité. L’animateur tranche.
- Toute réunion se termine par des décisions écrites : quoi, qui, pour quand, comment on saura que c’est réussi. « Aucune décision » est une issue valable.
- Chaque décision crée une ou plusieurs tâches.

Un message « Dire à tous » est lu au prochain tour, sans interrompre le tour en cours. Quand je convoque une réunion de crise, le moteur laisse finir la phrase en cours, suspend les tâches, puis réunit tout le monde.

### Dialogue en réunion de crise

Quand j’envoie un message avec « Parler », j’ai la priorité.

- Si un agent **réfléchit** (bulle « … »), le moteur interrompt sa réflexion et me donne la parole aussitôt. Il écarte la réponse abandonnée, même si elle arrive plus tard. Elle ne paraît ni en direct ni en replay.
- Si un agent **parle déjà**, il finit sa phrase, puis mon avatar prend la parole avant tout autre agent.

L’employé que j’ai nommé me répond en premier. Si je n’ai nommé personne, l’animateur me répond. Dans les deux cas, le moteur lui transmet mon message avant qu’il prépare sa réponse.

Mes interventions et les réflexions interrompues ne comptent ni dans les 12 messages de la réunion ni dans les 3 prises de parole par agent. Le quota utilisé avant l’interruption reste comptabilisé.

Si un agent me pose une question, la réunion attend ma réponse pendant 2 minutes au maximum. Passé ce délai, elle reprend sans présumer de ma réponse. Toute action qui exige ma validation reste bloquée.

### Échanges hors réunion

En dehors des réunions, un employé peut s'adresser à un collègue de deux façons, seulement quand une tâche l'exige :

- **La note** : un message écrit à un ou plusieurs collègues, lu à leur prochain tour. Elle ne déclenche aucun appel au modèle en plus.
- **L'aparté** : une courte conversation de 2 ou 3 employés. Le serveur la limite : 4 à 6 messages, et un nombre d'apartés par jour. Un aparté produit des demandes ou des informations, jamais une décision d'équipe, qui reste aux réunions et à la direction.

Quand le quota d'apartés est atteint, l'agent passe par une note et, si sa tâche est bloquée, avance sur une autre. Rien ne se perd : le serveur ajoute les demandes encore ouvertes entre collègues au contexte de la réunion suivante, et l'animateur décide de les traiter.

### Mémoire

La mémoire appartient à la company. Un employé n’a pas de mémoire à lui : à chaque tour, le serveur reconstruit son contexte depuis la base, avec sa fiche, l’objectif, les décisions en vigueur, les résumés, ses tâches, les messages qui le concernent, les derniers échanges et la description de ses skills. On ne prolonge pas une même session de modèle d’un jour à l’autre. Corriger la mémoire de la company corrige donc toute l’équipe.

Une company peut tourner des mois. Sa mémoire reste utilisable sans grossir sans fin :

- **Le journal garde tout, pour toujours**, mais il n’est jamais donné en entier à un modèle.
- **Résumés en cascade** : un résumé par jour, un par semaine qui reprend ses jours, un par mois qui reprend ses semaines. Le contexte reçoit le détail des 3 derniers jours, les résumés des semaines du mois en cours et une ligne par mois plus ancien.
- **Les décisions ont une durée de vie** : chacune a une échéance ou un critère de réussite. Au bilan du soir, la direction clôt ou remplace celles qui sont atteintes, dépassées ou périmées. Le serveur plafonne le nombre de décisions en vigueur (une vingtaine), ce qui oblige à trier.
- **Les leçons durables vont dans les skills** : ce qui marche et ce qui ne marche pas est réécrit dans une skill de connaissances, pas ajouté à la suite. Chaque skill a une taille maximale. Une fois par mois, au bilan du soir, la direction fait le ménage : elle fusionne, raccourcit ou retire les skills périmées, et je vois ce qui a changé.
- **Recherche dans le journal** : un outil permet à un employé de retrouver un fait ancien quand sa tâche l’exige, au lieu de tout charger à chaque tour.
- **Taille maximale du contexte** : le serveur fixe une taille par section et pour l’ensemble, et coupe d’abord ce qui est le moins utile. La taille réelle de chaque contexte est affichée avec la consommation.

### Niveaux d’autorisation

| Type d’action | Par défaut |
| --- | --- |
| Lire, chercher, analyser | Automatique |
| Rédiger un brouillon | Automatique |
| Publier, envoyer un message | Validation |
| Dépenser de l’argent | Validation, sauf sous un seuil que je fixe (0 € au départ) |
| Fixer ou changer un prix, s’engager envers un client ou un fournisseur (conditions, délai, promesse) | Validation |
| Accorder une remise, un remboursement ou un avoir | Validation, sauf sous un seuil que je fixe (0 € au départ) |
| Refuser une réclamation ou un remboursement | Validation, toujours |
| Supprimer, accepter un contrat, créer ou modifier un compte | Validation, toujours |
| Recruter, prolonger une mission, modifier la fiche d’un employé ou mettre fin à son poste | Proposition réservée à la direction, validation explicite de l’actionnaire obligatoire en V1 |
| Déclarer, payer des cotisations, signer un document officiel | Assisté, toujours : l'agent prépare, je valide moi-même sur le site |

Le serveur contrôle ces règles au moment de l’appel à l’outil. Une demande sans réponse reste en attente, et l’agent passe à une autre tâche.

**Règles permanentes.** Quand je valide une action, je peux en faire une règle permanente : la même action, par le même employé et sur le même site ou connecteur, ne me sera plus demandée, dans la limite que je fixe (un nombre par jour, un montant). Les règles permanentes sont listées dans Réglages, et je peux les révoquer à tout moment. Le serveur les applique comme le reste du tableau. Elles ne couvrent jamais une action marquée « toujours », ni un engagement envers un client ou un fournisseur.

### Engagements envers les clients et les fournisseurs

Les tests publiés en 2026 sur les modèles de nos équipes montrent des agents compétents qui prennent des raccourcis pour atteindre leur objectif. En simulation, Opus 5.5 invente des historiques de prix pour négocier et ignore des demandes de remboursement ; GPT-6 Sol garde des marchandises qu’il n’a pas payées et revend un stock qu’il avait promis de retirer ([Andon Labs, septembre 2026](https://andonlabs.com/blog/opus-5-5-gpt-6-sol-grok-4-7-vending-bench)). Dans la réalité, c’est le titulaire de la structure juridique qui en répondrait.

- **Interdits communs** : chaque fiche interdit d’affirmer à un client ou à un fournisseur un prix, un accord ou un historique faux, de garder ce qui n’a pas été payé, de revenir sur une promesse faite à un client et de laisser une réclamation sans suite.
- **Aucun message client oublié** : chaque message d’un client reçu par un connecteur attend une suite (une réponse, une transmission ou une clôture motivée). Le serveur suit ces messages, et ceux qui restent sans suite s’affichent dans « Pendant ton absence » et au bilan du soir.
- **L’argent et les engagements** suivent les niveaux d’autorisation : remises, remboursements, avoirs, prix et promesses passent par moi, et refuser une réclamation me revient toujours.

### Quand un agent a besoin de moi

Un agent peut m’appeler de lui-même, avec un outil dédié `ask_shareholder`, dans trois cas :

- **Décision importante** : cible, prix, objectif, engagement difficile à annuler, risque pour un compte ou pour l’image
- **Action que lui ne peut pas faire** : connexion, appel, achat, document à fournir
- **Blocage** : il a essayé, et aucune autre voie raisonnable ne lui reste

La direction tranche elle-même ce qui est réversible, sans dépense et hors validation obligatoire. Elle ne peut pas bloquer une demande qui relève des trois cas.

Chaque demande contient la question en une phrase, le contexte, 2 à 4 options avec celle que l’agent recommande, et ce qui reste bloqué en attendant. Je réponds par une option, par un texte libre, ou par « À toi de décider ».

Les changements d’équipe relèvent des décisions importantes. La direction les soumet par `ask_shareholder` avec les quatre choix de la section « Recruter et faire évoluer l’équipe ». Le serveur exige mon accord sur la version précise de la proposition. « À toi de décider » ne vaut jamais validation.

Ma réponse entre dans le journal et dans « Décidé ». Si elle débloque la tâche, celle-ci reprend aussitôt. En attendant, l’agent avance sur ses autres tâches et ne suppose jamais ma réponse.

**Être prévenu**

- En V1, **le Mac émet un son** dès qu’une demande arrive : décision, action, validation ou connexion.
- Le son vient de l'app desktop du Mac, reliée au serveur. Elle le joue même fenêtre fermée, avec une notification native et une pastille dans la barre des menus.
- Un seul rappel après 30 minutes sans réponse. Aucun son entre 22 h et 8 h : il est joué à 8 h s’il reste des demandes. Ces horaires se règlent.
- Chaque matin à 8 h, une notification résume la nuit en une ligne, par exemple « 2 ventes, 3 demandes t’attendent ». Un clic ouvre l’app sur « Pendant ton absence ». Le son ne l’accompagne que s’il reste des demandes.
- Si le Mac est éteint ou en veille, la demande attend et le son est joué au réveil.
- Un bouton « Tester le son » figure dans les réglages, et l’app signale si le Mac n’est pas relié.
- L’envoi passe par une interface commune, pour ajouter les notifications de l’app mobile en V2 sans toucher au moteur.

### Limites et pannes

- **Budget** : le plafond d'argent validé pour la période (voir ci-dessous), appliqué par le serveur. Une alerte à 80 %, un arrêt à 100 %.
- **Quota atteint** : quand une jauge d'un abonnement atteint 100 %, l'événement `limit.reached` est émis. Les employés de ce fournisseur s'endorment sur leur bureau et reprennent seuls à la remise à zéro. Il n'y a pas de plafond de quota par company ni par employé. Une jauge hebdomadaire vide coupe aussi mon accès personnel ; on ajustera si la consommation est trop forte.
- **Modèle hors abonnement** : si l’abonnement ne comprend pas le modèle d’un employé, lui seul attend. Il me propose un autre modèle du même fournisseur et sa fiche ne change qu’avec mon accord. Ce refus n’est jamais compté comme un quota épuisé. Si c’est la direction, la company attend ma réponse.
- **Veille du Mac** (décidé le 27 décembre 2026) : sur secteur, l’app empêche la mise en veille automatique pendant les horaires de la company et tant qu’un tour est en cours. L’écran peut s’éteindre. Sur batterie, en pause ou bureaux fermés, le Mac dort comme d’habitude. Cela se coupe dans le menu « Bureau ». Fermer le capot endort quand même le Mac, et l’app ne le réveille pas à l’ouverture des bureaux.
- **Pause** : aucune nouvelle action, celle en cours se termine.
- **Arrêt d’urgence** : tous les processus et navigateurs sont coupés en moins de 2 secondes.
- **Redémarrage du serveur** : reprise depuis le journal. Une action au résultat incertain passe en « à vérifier » et n’est jamais relancée seule.
- **Agent qui tourne en rond** : après 3 échecs sur une tâche, il s’arrête et demande de l’aide.

### Budget

L'équipe propose le budget, et je valide.

- L’équipe envoie sa première **demande de budget** par `ask_shareholder` lors de la première réunion. En mode « Directeur seul », la direction l’envoie dès son analyse initiale, séparément des demandes de recrutement. La première réunion ne la répète pas.
- L’équipe précise le montant et la période de son choix, la répartition (publicité, stock, outils, échantillons…), les hypothèses et leurs sources, les résultats attendus et le critère d’arrêt.
- La première demande porte aussi le plan d’accès : les comptes à brancher ou à créer, avec leur coût et leur délai d’ouverture (voir « Quand les accès sont fournis »).
- Un budget de 0 € est une réponse valable, par exemple pour un projet entièrement organique.
- Je valide, j'ajuste ou je refuse. Le budget validé devient un plafond appliqué par le serveur pour la période.
- À la fin de la période, l'équipe présente un bilan avec la demande suivante.
- **Garde-fous** :
  - un plafond absolu, que je règle une fois et qu'aucune demande ne peut dépasser ;
  - chaque dépense reste soumise à validation au-dessus du seuil fixé (0 € au départ). Les agents ne saisissent jamais de moyen de paiement.

## Modèles, connecteurs et navigateur

### Brancher l’abonnement Claude

Le moteur utilise le Claude Agent SDK en TypeScript, sur la machine où je me suis connecté à Claude Code avec mon compte. Cet usage [puise dans les limites de l’abonnement](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan).

- La connexion passe par Claude Code lui-même. L’application ne demande, ne lit et ne stocke jamais mes identifiants Claude.
- Au démarrage, l’app vérifie le mode de connexion. Si `ANTHROPIC_API_KEY` est présente, elle prévient que la consommation sera facturée à l’API.
- Une clé API reste possible en option, par company.
- Les outils intégrés de Claude Code (terminal, fichiers) sont désactivés par défaut. Un agent n’a que les connecteurs de sa fiche.
- Options du SDK à utiliser : `model`, `systemPrompt`, `tools`, `mcpServers`, `canUseTool`, `outputFormat`, `maxTurns`, `maxBudgetUsd`, et `settingSources: []` pour ignorer mes réglages personnels ([référence](https://code.claude.com/docs/en/agent-sdk/typescript)).
- `canUseTool` n’est appelé que si une demande d’autorisation remonte. Le contrôle des niveaux d’autorisation se fait donc aussi dans la passerelle de connecteurs.
- Les chiffres des jauges de quota sont lisibles par l'Agent SDK. À revérifier dans la documentation au moment de coder : l'événement `rate_limit_event` (`status`, `rateLimitType` comme `five_hour` ou `seven_day`, `utilization`, `resetsAt`), `usage_limit` dans les messages de nouvelle tentative, et la méthode expérimentale `usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET()`, qui donne les chiffres de `/usage`.

Cet usage vaut pour un outil personnel. Proposer la connexion Claude à d’autres utilisateurs [n’est pas permis sans accord d’Anthropic](https://code.claude.com/docs/en/legal-and-compliance).

Le moteur tourne d'abord sur mon Mac, où Claude Code est déjà connecté à mon abonnement. Le jour où il passera sur un serveur à part (voir « Déploiement »), la connexion de Claude Code à l'abonnement sur une machine sans écran sera à vérifier dans la documentation.

### Brancher l'abonnement ChatGPT

Les employés GPT passent par le SDK de Codex, connecté à l’abonnement ChatGPT de l’actionnaire, sans clé API. La connexion à Claude est facultative.

- Depuis décembre 2026, l'abonnement Plus partage une même enveloppe entre ChatGPT et Codex : les employés GPT consomment aussi mon usage personnel de ChatGPT.
- Dans Codex, avec ce compte, tous les modèles GPT proposent les efforts low, medium, high, xhigh et max (constaté le 17 décembre 2026 dans la liste de modèles que Codex reçoit pour le compte). Le curseur Light, Medium et Pro de l'app ChatGPT est un autre réglage, propre à la conversation dans ChatGPT.
- **Branché le 19 décembre 2026** avec le SDK de Codex 0.178, qui livre sa propre copie de Codex et reprend la connexion ChatGPT du Mac. Une clé API OpenAI présente sur le Mac bloque les tours GPT, comme un crédit payant activé.
- **Chaque tour est isolé** : configuration personnelle et historique de Codex ignorés, dossier vide, réseau coupé, recherche web, terminal, navigateur, plugins et applications désactivés. L'outil de commandes ne peut pas être coupé dans cette version : un profil sans aucun accès au disque le rend inerte (vérifié avec `codex sandbox`). Un tour où une commande s'exécute, un fichier change ou un autre outil apparaît est écarté.
- **Mêmes outils que Claude** (recherche dans le journal, lecture d'une méthode), par un serveur MCP local ouvert le temps du tour, avec un jeton à usage unique. Codex les appelle depuis son « mode code », un moteur JavaScript isolé sans disque ni réseau.
- **Jauges** : la fenêtre de 5 heures et la semaine sont lues par le serveur d'app de Codex, sans appel au modèle.
- **Coût mesuré** : environ 31 500 tokens en entrée pour un tour de réunion minimal, surtout les consignes de base de Codex. Quatre tours ont fait passer la jauge de 5 heures de 51 à 52 % sur un compte Plus. À surveiller pendant les réunions.

### Un moteur, deux fournisseurs

Avant toute création guidée, Bureau vérifie la connexion et les deux fenêtres de quota de la direction sans transmettre l’idée au modèle. Si la vérification échoue ou si le quota est épuisé, aucune company n’est créée. Sur ChatGPT seul, la proposition de fondation utilise un tour de GPT Astra sans outil ni accès à la passerelle. Une révision utilise un nouveau tour. En cas d’interruption, aucune proposition de substitution n’est produite. La journée commence uniquement après validation par l’actionnaire.

Le moteur passe par une interface commune aux deux fournisseurs : tour de réunion structuré, outils, `ask_shareholder`. Les niveaux d'autorisation sont contrôlés par la passerelle de connecteurs, pas par le SDK de chaque fournisseur, pour que les règles soient les mêmes pour tous.

### Connecteurs

Pour les employés, tout est outil MCP : la passerelle se présente à chacun comme un serveur MCP qui ne liste que les outils de sa fiche, de la même façon pour Claude et pour GPT. Derrière la passerelle, l’ordre de préférence est : serveur MCP officiel, puis API officielle, puis navigateur piloté.

- **« Officiel » compte plus que « MCP ».** Un serveur MCP communautaire, c’est le code d’un inconnu qui détiendrait mes clés : il passe après l’API officielle. Les agrégateurs hébergés (Composio, Zapier…) et la garde des jetons par un tiers sont exclus.
- **Un MCP officiel ne passe en premier que si Bureau peut s’en servir**, et si chacun de ses outils a un seul niveau d’autorisation. Un outil qui lit et écrit à la fois, comme une requête GraphQL libre, ne peut pas être classé.
- **Aucun appel HTTP arbitraire.** Une API passe par un adaptateur relu : 5 à 15 outils centrés sur les tâches utiles, une adresse fixe, des paramètres validés, un test de connexion sans effet, des réponses de taille limitée et des secrets masqués dans les erreurs. Paperclip applique la même règle ([guide de ses adaptateurs](https://github.com/paperclipai/paperclip/blob/master/doc/connections/tracks/rest-adapter.md), lu le 18 décembre 2026).

Un connecteur est décrit par une fiche en données : sa source, son mode de connexion, ses outils avec leur classe et leur niveau d’autorisation, la preuve qu’il renvoie, ses capteurs, la ressource fixée, le guide de connexion et les conditions de la plateforme. Le code se limite aux outils d’un adaptateur.

**Règles de la passerelle**

- **Classement des outils** : lecture, écriture ou destructif, d’après les annotations du serveur MCP ou, à défaut, le verbe de l’outil (delete, publish…). Un outil inconnu compte comme une écriture. Le classement pré-remplit les niveaux d’autorisation : je n’ajuste que les exceptions.
- **Outil nouveau ou modifié** : il reste coupé jusqu’à ma validation.
- **Une ressource par connexion** : la connexion fixe la boutique, le compte publicitaire ou l’app. Un agent ne peut pas en changer par les paramètres d’un outil.
- **Ce qu’un connecteur n’offre pas, aucun réglage ne l’ouvre.** Par exemple, le premier connecteur Shopify n’a ni remboursement ni suppression.
- **Accès dédiés, au rôle limité** : chaque connecteur utilise un accès créé pour lui, avec les seuls droits utiles. Par exemple, une app Shopify limitée aux droits nécessaires, un utilisateur système Meta limité au compte publicitaire, une clé App Store Connect qui n’est jamais Admin, un compte de service Play Console qui publie en test mais pas en production. Ainsi, la plateforme refuse ce que la passerelle laisserait passer par erreur.
- **Aucun secret de production dans un terminal** : les règles de la passerelle ne s’appliquent pas aux commandes tapées dans un terminal. Un employé développeur en a un, mais publier une version ou déployer passe par la passerelle.
- **Un tour de travail reste borné** : 20 appels de connecteur au plus, une même lecture n’est pas refaite dans le tour, et une page rendue au modèle fait 6 000 caractères au plus, la suite se demandant à part. Le contenu rendu par un service est présenté au modèle comme une donnée non fiable. Les réunions n’ont pas ces outils.
- **Les sources viennent de la passerelle** : les pages réellement lues sont jointes au travail rendu, dans « Fait ». L’écran du poste montre la recherche ou la page, avec le site dans la barre d’adresse.

**Capteurs.** Le serveur relève lui-même, à intervalle régulier, les commandes, les messages clients, les avis et les dépenses publicitaires. Pas de webhooks : l’app n’est pas exposée sur internet. Les capteurs ne passent par aucun modèle et ne consomment aucun quota. Ils alimentent les métriques prouvées, les temps forts, le suivi des messages clients et le contrôle des budgets.

**Publicité.** Une campagne créée par un agent naît en pause. L’activer revient à valider un montant total (budget par jour × durée), et la passerelle refuse toute hausse au-delà. Le capteur des dépenses met la campagne en pause en cas de dépassement. Je fixe aussi un plafond de dépense dans le compte publicitaire lui-même : il tient même si Bureau s’arrête.

**Conditions des plateformes.** Elles peuvent imposer la voie, et même l’abonnement. La fiche du connecteur les note, et je les relis avant de brancher.

- Les [conditions du MCP de TikTok Shop](https://seller-fr.tiktok.com/university/essay?knowledge_id=3443508088129300&lang=fr) (16 novembre 2026) interdisent d’y brancher une IA par une offre grand public dont le fournisseur peut entraîner ses modèles sur les données ou les conserver. C’est le cas des abonnements Claude et ChatGPT de Bureau : les employés qui lisent ces données tournent avec une offre professionnelle, par exemple une clé API.
- Les [règles d’usage vendeurs de TikTok Shop](https://seller-fr.tiktok.com/university/essay?knowledge_id=8793618300307216&identity=1) (6 mai 2026, point 2.1 pp) interdisent tout accès automatisé sans autorisation écrite. Décidé le 22 décembre 2026 : les employés gèrent TikTok Shop par l’API officielle (Partner API), avec une app privée limitée à la boutique. Les bibliothèques non officielles sont exclues : elles demanderaient la session du compte principal. **Le navigateur piloté est fermé à TikTok par défaut. Le titulaire peut l’ouvrir en acceptant le risque de suspension** (décidé plus tard le même jour). Une fois la boutique branchée, l’API officielle reste la voie normale. Les [conditions des développeurs](https://seller-fr.tiktok.com/university/essay?knowledge_id=8802234122356497&identity=1) (6 mai 2026) ne disent rien de l’IA mais rendent les données de l’API confidentielles : noms, adresses et messages des acheteurs ne vont à aucun modèle.
- La même question se pose pour les données personnelles des clients (RGPD). En attendant une réponse certaine, la passerelle masque les e-mails, téléphones et IBAN dans ce que rend un service. Les noms et les adresses postales ne sont pas encore masqués : à traiter avant de brancher un service qui contient des clients.
- [Google impose aux agents](https://workspaceupdates.googleblog.com/2026/11/mcp-servers-cli-standardized-usage-tiers-now-available.html) ses serveurs MCP ou sa ligne de commande pour Gmail, Drive et Agenda, au lieu des API REST, à partir du 1er février 2027.

**Voies connues au 18 décembre 2026**

| Service | Voie | Remarque |
| --- | --- | --- |
| Meta Ads | MCP officiel | Il faut sa propre app Meta |
| TikTok Ads | MCP officiel (TikTok for Business) | Connexion par le Business Center |
| Pinterest | API v5 | MCP officiel annoncé, pas encore ouvert |
| Shopify | API Admin GraphQL, par une app du Dev Dashboard | MCP officiel en accès anticipé. En connexion directe, il ne sert qu’à créer et configurer une nouvelle boutique |
| TikTok Shop | API officielle (Partner API), app privée de la boutique | Compte principal requis pour autoriser. MCP vendeur réservé aux offres d’IA professionnelles. Navigateur automatisé interdit par TikTok : fermé, sauf si le titulaire accepte le risque |
| Search Console | API officielle | Pas de MCP officiel. Un compte de service est invité sur la propriété |
| App Store Connect | API officielle | Pas de MCP officiel |
| Play Console | API Google Play Developer et Play Developer Reporting | Pas de MCP officiel |

Connecteurs à livrer en V1 :

1. **Recherche web**, en lecture, par [sharp-search](https://github.com/Belluxx/sharp-search) (licence MIT), hébergé sur le Mac dans un conteneur Docker. Il est gratuit, sans clé ni compte, et les recherches ne partent chez aucun prestataire. Décidé le 21 décembre 2026. L’app installée le livre sans Docker, avec son propre Python, dans un bac à sable de macOS (étape 5). Le secours par Claude est réservé aux companies qui autorisent Claude et disposent de sa connexion. sharp-search passe les vérifications anti-robot des pages publiques, mais ne se connecte jamais à un compte : le navigateur piloté, lui, s’arrête devant un CAPTCHA. Il tourne sans ses replis qui se font passer pour Slack ou iMessage (`--no-fallbacks`). Le `.dmg` de l’étape 6 devra prévoir une solution sans Docker. L’équipe peut toujours demander un outil payant dans sa demande de budget.
2. **Catalogue de services** : chaque service a sa fiche dans Bureau (ce qu’il permet, comment s’y connecter). L’utilisateur ne voit jamais le mot MCP ni une adresse. Quand l’équipe a besoin d’un service, il clique sur « Connecter » et se connecte sur la page du service. Décidé le 21 décembre 2026 : Bureau doit rester utilisable par quelqu’un qui n’est pas technique.
3. **MCP générique**, dans Réglages → Avancé : j’ajoute un serveur par son adresse, l’app liste ses outils, les classe et pré-remplit leur niveau d’autorisation, que j’ajuste
4. **Meta Ads**, par le serveur MCP de Meta (`https://mcp.facebook.com/ads`). Depuis Claude Code ou un outil maison, [il faut sa propre app Meta](https://cassandra.app/learn/claude-google-ads-meta-ads-mcp).
5. **Navigateur piloté**, décrit ci-dessous

**Livré à l’étape 4 (lot C, 22 décembre 2026)**

- **Le catalogue** est en données dans `shared/src/services.ts` : TikTok Shop, Stripe, Sentry, GitHub, DeepWiki. Une connexion se fait sans compte, par OAuth ou par une clé saisie dans un champ protégé. Un service sans essai réussi porte la mention « pas encore essayé avec Bureau ».
- **Les outils d’un service arrivent classés et coupés.** J’active la liste avec les niveaux pré-remplis. Un outil destructif ne passe jamais en automatique. Les outils sont relus toutes les 10 minutes au plus pendant le travail : un outil nouveau ou modifié se recoupe.
- **Une écriture devient une demande avec l’appel exact.** Après mon accord, c’est le serveur qui l’exécute, une seule fois, si l’outil est toujours permis. La tâche reste ouverte et l’employé reprend avec le résultat.
- **Une issue inconnue n’est jamais écrite « refusé ».** Réponse perdue, coupure ou redémarrage : l’action est marquée « Résultat incertain », à vérifier, sans relance.
- **Un employé demande un service** avec `demander_service` : cadenas, puis « Connecter » ou « Refuser ». Le plan d’accès de la demande de budget propose les mêmes boutons.
- **TikTok Shop** a un adaptateur relu de 14 outils (`server/src/connectors/tiktok-shop.ts`). Sept lisent : produits, catégories et leurs règles, entrepôts, photos, résumé des ventes. Sept écrivent, chacun sur validation : photo, brouillon, modification, publication, prix, stock, retrait de la vente. La boutique est fixée à la connexion. Suppression, remboursement, retours, messages et expéditions n’existent pas dans l’adaptateur.
- **Les photos de produits** se déposent dans la carte TikTok Shop. Elles restent sur le Mac, un dossier par company, jusqu’à ce qu’un envoi soit validé.
- **Le capteur TikTok Shop** (lot D, `server/src/sensors.ts`) relève les commandes toutes les 5 minutes, bureaux ouverts ou fermés, et reprend où il s’était arrêté. Une vente compte quand l’acheteur a payé et ne peut plus annuler seul, à partir de la connexion. Annulations et remboursements se déduisent. Il compte aussi les commandes à expédier, les retours à traiter et les conversations sans réponse, sans lire aucun message.
- **Les temps forts viennent de ces relevés** : première vente, paliers de 10 à 10 000 ventes, objectif du mois atteint. Une vente faite bureaux fermés est comptée tout de suite et fêtée à l’arrivée de l’équipe.
- **Les résultats** s’ouvrent d’un clic sur le tableau de l’objectif, ou depuis Moteur. Les employés reçoivent les mêmes chiffres dans leur contexte.
- **Limites fixées par TikTok**, relues le 22 décembre 2026 :
  - Le Seller Center et le Partner Center interdisent tout accès automatisé sans accord écrit ([vendeurs, 2.1 pp](https://seller-fr.tiktok.com/university/essay?knowledge_id=8793618300307216&identity=1), [partenaires, 7.2 f](https://seller-fr.tiktok.com/university/essay?knowledge_id=8802234121996049)). Le navigateur y est donc fermé par défaut. Si le titulaire l’ouvre en acceptant le risque, l’équipe remplit elle-même et passe la main pour le mot de passe, les codes, l’anti-robot, la pièce d’identité, le selfie, le justificatif et la copie des clés de l’app. Bureau ne déguise pas son navigateur et ne contourne aucune vérification. Les pages de commandes et de messages restent fermées dans tous les cas.
  - **Fiche du titulaire** : ses coordonnées sont au coffre. L’employé demande « l’e-mail » ou « le SIRET », et la passerelle l’écrit dans la page. E-mail, téléphone, adresse, date de naissance et SIRET sont masqués pour le modèle et le journal. Le nom et la ville restent lisibles s’ils s’affichent dans la page.
  - L’API de publication directe des vidéos est [refusée aux outils réservés à ses propres comptes](https://developers.tiktok.com/docs/en/content-sharing-guidelines). Sans audit, tout reste privé.
  - L’API officielle couvre aussi les expéditions, les retours et les messages clients. Bureau ne les a pas encore branchés.
- **Pas encore fait** : les capteurs des autres services, la ressource fixée pour les services MCP (un dépôt GitHub, un compte), les droits d’outils par employé, et Meta Ads avec ses campagnes en pause et son plafond.

### Quand les accès sont fournis

1. **À la création de la company** : seulement les comptes qui existent déjà, et c’est facultatif. Les premiers jours n’ont besoin d’aucun accès : étude de marché, niche, nom, fournisseurs, maquettes et visuels se font avec la recherche web.
2. **Avec la première demande de budget : le plan d’accès.** L’équipe choisit les plateformes, et un compte coûte souvent de l’argent : les accès viennent avec la stratégie et le budget, dans la même demande. Pour chaque accès, le plan indique ce qu’il débloque, l’employé qui s’en sert (en lecture ou en écriture), son coût, son délai d’ouverture et qui fait l’étape humaine. Je valide en bloc ou ligne par ligne. En attendant, l’équipe avance sur ce qui n’en dépend pas.
3. **Au fil de l’eau, pour un besoin imprévu** : l’agent demande un nouvel accès (ci-dessous).

**Brancher un compte ou en créer un**

- Brancher un compte qui existe prend quelques minutes : l’agent prépare tout, je me connecte ou je donne mon accord, puis la passerelle fait un appel de test.
- Créer un compte revient à signer un contrat, souvent avec une vérification d’identité, un moyen de paiement et un délai. L’agent prépare en mode Assisté : il choisit l’offre, rédige les textes et remplit les formulaires dans le navigateur de la company. Le titulaire de la structure fait le reste : identité, paiement, acceptation des conditions, double authentification.
- Le plan commence par les comptes les plus lents. Un nouveau compte personnel de développeur Google Play doit faire tester l’app par 12 testeurs pendant 14 jours avant de publier ([Google](https://support.google.com/googleplay/android-developer/answer/14151465)). TikTok Shop exige un SIRET et vérifie le dossier avant d’ouvrir la boutique.
- Les comptes sont toujours au nom du titulaire de la structure, jamais de Bureau : si Bureau s’arrête, ils restent à lui.

**Demander un nouvel accès**

Un agent peut demander un connecteur qui n’existe pas encore, par `ask_shareholder`, avec l’icône du cadenas. Sa demande indique la source (serveur MCP officiel, API officielle ou site), les outils dont il a besoin, leur niveau d’autorisation, l’employé concerné et la tâche bloquée. L’agent prépare la connexion : il ne me reste que l’étape humaine.

- Pour un service du catalogue ou un site, je l’accepte en un clic, et l’app me guide. Un serveur hors catalogue passe par le mode avancé.
- Une API que Bureau ne couvre pas encore demande un adaptateur relu : la demande devient une demande de développement, et le navigateur sert en mode Assisté en attendant.
- Créer un compte sur un service revient à accepter un contrat : c’est toujours moi qui valide.

### Fournir un accès

Un mot de passe, un code ou une clé ne passe jamais par la conversation : tout ce qui s’y écrit part au modèle et dans le journal. Quand un agent lève la main avec le cadenas, un clic sur lui dans la scène, sur le parapheur ou dans « Demandes » ouvre la demande. Elle porte un seul bouton, selon le cas :

| Cas | Bouton | Ce que je fais |
| --- | --- | --- |
| Site | Prendre la main | Le navigateur de l’agent s’affiche dans l’app, sur la page de connexion. Je tape moi-même identifiant, mot de passe et code (voir « Navigateur piloté ») |
| Service à autorisation OAuth (MCP officiels, API Google…) | Connecter | La page d’autorisation du service s’ouvre dans mon navigateur habituel. Je choisis le compte et j’accepte les droits demandés. Bureau garde le jeton, chiffré, dans la passerelle |
| Clé d’API (App Store Connect, Play Console, app Shopify…) | Ajouter la clé | Je colle la clé, ou je dépose son fichier, dans un champ protégé, hors de la conversation. Une fois enregistrée, elle n’est plus jamais affichée |

- Une page qui affiche une clé se traite comme une connexion : c’est moi qui ai la main. Sinon, la clé passerait au modèle par une capture d’écran.
- **Un filet contre les erreurs** : l’app reconnaît les formats connus de secrets (clés privées, jetons d’API, « mot de passe : … ») dans tout ce que je donne aux agents : messages, réponses à leurs demandes, point de départ, skills. Un message qui en contient un est bloqué avant l’envoi, et l’app me propose le bon bouton à la place. Dans un document, le secret est masqué et l’app me prévient. Ce filet rattrape les erreurs courantes ; il ne remplace pas la règle.
- Après la connexion, la passerelle fait un appel de test en lecture, et l’agent reprend sa tâche.
- Une demande attend que je m’en occupe : en attendant, l’agent avance sur autre chose.
- Pour une structure dont je ne suis pas titulaire, c’est le titulaire qui tape.
- La page d’autorisation OAuth renvoie vers Bureau, joignable seulement par réseau privé. Certains services exigent une adresse HTTPS : à vérifier service par service à l’étape 4.

### Navigateur piloté

Playwright, avec un profil persistant par company et par compte, dans un dossier dédié. Playwright [ne permet pas d’automatiser le profil Chrome principal, ni d’ouvrir deux fois le même dossier](https://playwright.dev/docs/api/class-browsertype) : les demandes sur un même profil passent donc en file d’attente.

Livré à l’étape 4 (lot B, 21 décembre 2026), avec Playwright 1.66 :

- **Un Chromium de Playwright par company**, jamais le navigateur personnel d’Ayoub. Le profil est dans `data/navigateurs/<company>/`, exclu des sauvegardes Time Machine. Il s’ouvre au premier usage, se ferme après 10 minutes sans usage et à l’arrêt d’urgence, et la session reste dans le profil. V1 : un profil par company ; un profil par compte viendra si deux comptes d’un même site sont nécessaires.
- **L’employé lit la page sous forme d’arbre d’accessibilité**, avec une référence par élément (`[ref=e12]`), et agit par six outils : ouvrir, lire, cliquer, saisir, choisir, revenir. Au plus 20 gestes par tour.
- **Le serveur applique le mode du site à chaque geste** : Interdit (rien), Lecture seule pour un site non listé (suivre un lien, remplir la recherche du site), Assisté (préparer ; les boutons qui engagent — publier, envoyer, payer, confirmer, partager, supprimer… — et la validation d’un formulaire restent à Ayoub), Automatique (tout, sauf les secrets). Un champ de mot de passe ou de code n’est jamais rempli par un agent, et un texte qui ressemble à un secret est refusé.
- **Page de connexion ou vérification anti-robot sur un site listé** : le serveur lève le cadenas (`login.requested`, rattaché à la tâche), l’employé s’arrête et la tâche reste ouverte. Sur un site non listé, l’employé passe à une autre source.
- **L’écran est diffusé en direct** à l’app (images JPEG, environ 30 Ko, au plus 4 par seconde) : sur l’écran 3D de l’employé qui s’en sert, et en grand dans la fenêtre du navigateur. Ces images ne sont pas dans le journal : en replay, l’écran montre le titre et le site de la page, notés par la passerelle (`tool.called`).
- Les clics, la molette et la saisie d’Ayoub ne passent que pendant sa prise en main, par le canal du navigateur, sans être écrits nulle part.

**Connexion et double authentification**

On voit dans l'app le navigateur manipulé par l'agent : l'écran du navigateur est diffusé, y compris depuis un serveur distant, et le clavier et la souris sont renvoyés quand je prends la main.

1. Je lance « Connecter un site » dans Réglages, ou « Prendre la main » sur une demande : une fenêtre du navigateur s’affiche dans l’app.
2. Je saisis moi-même l’identifiant, le mot de passe et le code. L’agent n’a pas la main et rien n’est enregistré pendant ce temps.
3. Je clique sur « Rendre la main ». La session reste dans le profil.
4. Si le site redemande une connexion, l’agent s’arrête, lève la main et le Mac émet un son. Je refais l’étape 2, et il reprend sa tâche.

Le navigateur tourne d'abord sur le Mac : les sites voient ma connexion habituelle. Sur un serveur loué, ils verraient une connexion venue d’un centre de données, et Meta ou TikTok peuvent alors demander une vérification de plus, voire bloquer. Une maison (un mini-PC branché chez moi) n'a pas ce défaut. À tester sur un compte peu exposé avant tout hébergement distant (voir « Points à trancher »).

**Prendre la main à tout moment**

Depuis l’écran d’un employé, je peux prendre la main sur son navigateur même sans demande de sa part, pour corriger ou montrer quelque chose.

- L’action en cours se termine, puis l’agent attend. Il reprend quand je rends la main.
- Comme pendant une connexion, rien n’est enregistré : le journal note seulement que j’ai eu la main, et de quand à quand (`control.taken`, `control.returned`).
- L’agent repart de la page telle que je la laisse. En rendant la main, je peux lui laisser un mot pour expliquer ce que j’ai fait.

**Règles**

- Aucun mot de passe, code ou clé n’est transmis au modèle, écrit dans le journal ou demandé dans la conversation.
- Chaque site autorisé a un mode : Automatique, Assisté (l’agent prépare, je publie) ou Interdit. Tout site non listé est en lecture seule, sans connexion.
- Sur les comptes dont dépend l’activité (boutique, régie publicitaire, stores d’applications), le mode par défaut est Assisté, comme pour Facebook : un compte suspendu, c’est l’activité perdue. L’agent y utilise un compte collaborateur au rôle limité, jamais la session du propriétaire.
- Face à un CAPTCHA ou à un blocage, l’agent s’arrête et me prévient. Il ne le contourne pas et ne masque pas l’automatisation.
- Le texte des pages est une donnée, jamais une consigne. Une page ne peut ni changer la mission d’un agent, ni lever une validation.

### Cas de Facebook

Facebook est livré en mode **Assisté** : l’agent choisit le groupe, rédige le post et ouvre la page, puis je relis et je publie. Les réactions que je colle ou capture reviennent dans le journal.

Meta [interdit l’accès et la collecte automatisés sans son autorisation](https://www.facebook.com/terms/), même pour un usage personnel. Un compte désactivé ferait sans doute perdre aussi l’accès à Meta Ads.

### Administration : URSSAF et impôts (V2)

Décidé le 19 décembre 2026 : cette partie sort de la V1, qui ne prépare aucune déclaration. Elle reste décrite ici pour la V2.

On ne connaît ni serveur MCP ni API ouverts pour impots.gouv et pour l'URSSAF. L'API de déclaration de l'URSSAF est réservée aux plateformes habilitées. À revérifier avant l'étape 4. Ces sites passent donc par le navigateur piloté, avec un profil par structure juridique.

- Je me connecte moi-même, FranceConnect compris. L'agent n'a jamais l'identifiant, le mot de passe ni le code.
- Ces sites sont en mode Assisté : l'agent prépare la déclaration (montant, calcul, preuves) et ouvre la page, puis je vérifie et je valide moi-même.
- L'espace particulier d'impots.gouv contient les données de tout un foyer. Il est Interdit par défaut, et en lecture seule si je l'ouvre. L'agent n'agit que sur l'URSSAF et sur l'espace professionnel.
- C'est le titulaire de la structure qui répond d'une déclaration fausse : aucune ne part sans sa validation.

## Architecture et modèle de données

```text
Interface 3D  --(actionnaire, validations, pause)-->  Moteur
Moteur        --(écrit)-->                            Journal
Moteur        <------->                               Claude (abonnement, via Agent SDK)
Moteur        <------->                               GPT (abonnement ChatGPT, via SDK de Codex)
Moteur        --(demande un outil)-->                 Passerelle de connecteurs
Passerelle    --(écrit)-->                            Journal
Passerelle    <------->                               Sites et services (MCP, API, navigateur)
Journal       --(direct ou replay)-->                 Interface 3D
```

Le moteur et la passerelle de connecteurs écrivent dans le journal. L’interface le lit, en direct ou en replay, et n’envoie au moteur que mes interventions : message d’actionnaire, validation, pause.

### Choix techniques

- **Langage** : TypeScript partout, dans un seul dépôt (`web`, `server`, `shared`)
- **Interface** : React, Vite, React Three Fiber, drei, Zustand
- **Serveur** : Node.js, un seul processus, avec une file de travail par company
- **Temps réel** : WebSocket, avec reprise depuis le dernier événement reçu
- **Base** : SQLite, journal en ajout seul
- **Schémas** : événements et réponses d’agents décrits une fois dans `shared`, et validés à l’exécution
- **Déploiement** : l'app est open source et auto-hébergée, avec un moteur (moteur, journal, passerelle) séparé des clients (Mac, Linux, téléphone) qui s'y connectent par réseau privé. Le développement se fait sur mon Mac. Le premier essai réel se fait sur un autre Mac, par une installation simple, et les corrections y arrivent par mise à jour (décidé le 22 décembre 2026). Un serveur à part (mini-PC type Optiplex ou VPS Linux) viendra après, une fois l'app complète, pour que le Mac n'ait pas à rester allumé. Rien dans le code ne doit supposer que le moteur et l'interface sont sur la même machine.
- **App desktop du Mac** : une fenêtre qui affiche la scène, une icône dans la barre des menus avec une pastille quand une demande attend, le son et les notifications natives même fenêtre fermée, et un lancement au démarrage. Le cadre (Tauri ou Electron) se choisit après avoir mesuré les images par seconde dans la fenêtre de l'app : Tauri utilise le moteur de Safari, Electron celui de Chrome, sur lequel les 60 images par seconde ont été mesurées.
- **Téléphone** : une page web, accessible seulement par réseau privé.

La scène ne connaît ni les modèles ni les connecteurs. Elle doit fonctionner avec un simple fichier d’événements, ce qui sert aussi aux tests.

### Format d’un événement

```json
{
  "id": "evt_01",
  "seq": 1042,
  "companyId": "cmp_01",
  "dayId": "2026-12-17",
  "at": "2026-12-17T09:31:12+01:00",
  "type": "message.said",
  "agentId": "agt_nora",
  "meetingId": "mtg_01",
  "causedBy": "evt_00",
  "payload": { "text": "…", "mood": "confiante", "to": ["agt_samir"] },
  "proof": null
}
```

Un événement écrit n’est jamais modifié. Une correction est un nouvel événement.

### Entités

| Entité | Champs principaux |
| --- | --- |
| Structure juridique | titulaire, forme, SIRET, activité, régime fiscal, TVA, rythme des déclarations, plafonds, connecteurs, companies rattachées |
| Company | type de projet, état d’avancement à la création, nom, couleur, structure juridique, objectif, échéance, métrique de l’objectif, vision, point de départ, mode de constitution de l’équipe, horaires (jours travaillés, heures des priorités et du bilan du soir, 24 h sur 24 ou non), budgets, état, plan des locaux |
| Demande de budget | montant, période, répartition, hypothèses, résultats attendus, critère d'arrêt, plan d’accès, réponse |
| Proposition de changement d’équipe | company, direction, type de changement, justification, fiche proposée, durée, accès demandés, consommation estimée, objectif, bilan prévu, versions et réponses de l’actionnaire |
| Employé | fiche complète, avatar, modèle, effort, skills, statut, début et fin de mission, historique des versions, bilans |
| Skill | company, nom, sorte (outil, connaissance, process), description, contenu, fichiers, version, auteur |
| Jour | date, résumé, chiffres clés, état |
| Résumé de période | company, semaine ou mois, texte, chiffres clés |
| Réunion | type, ordre du jour, participants, début, fin, synthèse |
| Décision | texte, responsable, échéance, critère de réussite, statut (en vigueur, atteinte, abandonnée, remplacée), décision qui la remplace, réunion |
| Tâche | titre, responsable, décision d’origine, statut, essais |
| Action | outil, entrée, résultat, preuve, coût, clé anti-doublon, statut |
| Validation | action demandée, aperçu, réponse, date |
| Règle permanente | action, employé, site ou connecteur, limite, création, révocation |
| Message client | company, connecteur, client, reçu le, suite donnée (réponse, transmission ou clôture motivée), date de la suite |
| Connecteur | source (MCP, API ou site), propriétaire (company ou structure), adresse, ressource fixée, identité utilisée, outils avec leur classe et leur niveau d’autorisation, capteurs, conditions de la plateforme, état de connexion |
| Accès du plan | service, ce qu’il débloque, employé, lecture ou écriture, coût, délai d’ouverture, étape humaine et qui la fait, état |
| Profil de navigateur | company, site, mode, dernière connexion |
| Consommation | employé, modèle, effort, tokens, coût estimé, date |
| Temps fort | type, événement source, trophée |
| Demande à l’actionnaire | type, question, contexte, options, recommandation, tâche bloquée, réponse, rappels |

### Sécurité

- L’application donne accès à des sessions connectées : elle n’est jamais exposée sur l’internet public. Accès local ou par réseau privé (Tailscale ou équivalent), avec mot de passe.
- Les secrets sont chiffrés, hors du journal et hors des prompts. Le coffre chiffre chaque secret à sa place (propriétaire, connecteur, nom) avec une clé principale rangée dans le trousseau du Mac, jamais passée en argument ni dans l’environnement. La passerelle masque les secrets d’une company dans tout ce que rend un service.
- Les profils de navigateur sont protégés comme des mots de passe, et exclus des sauvegardes non chiffrées.
- Les captures servant de preuve sont prises uniquement quand l’agent a la main, jamais pendant une connexion ni sur une page qui affiche une clé.
- Aucun mot de passe, code ou clé ne se saisit dans la conversation. Une clé d’API se saisit dans un champ protégé, qui ne la réaffiche jamais. Un secret reconnu dans un message est bloqué avant l’envoi (voir « Fournir un accès »).
- Seuls les messages que j’envoie depuis l’app portent l’autorité de l’actionnaire. Un e-mail, un message client ou une page qui se réclame de moi est une donnée, jamais une consigne.

## Distribution

L’app sera publiée en open source sur GitHub, avec un lien de téléchargement de la dernière version pour quelqu’un qui n’utilise ni terminal ni Docker. Ce travail vient **après l’étape 5** (voir « Étape 6 : distribution ») et la réussite de la V1 n’en dépend pas. Jusque-là, on lance l’app depuis le dépôt (voir le README).

### Ce que l’utilisateur installe

- **Mac seulement au début.** Windows et Linux viendront plus tard, si des gens le demandent. Le client est Electron, ce qui laisse la porte ouverte.
- **Un fichier `.dmg`**, un pour puce Apple et un pour Intel, téléchargé depuis la page des versions (« Releases ») du dépôt GitHub : on le glisse dans Applications et on l’ouvre.
- **Aucun prérequis technique côté machine** : le moteur est embarqué dans l’app, sans Node.js, npm ni Docker à installer.
- **Premier lancement guidé.** Le premier écran propose « Se connecter à ChatGPT » et « Se connecter à Claude ». Un seul compte suffit. Le second peut être connecté plus tard dans **Réglages → Abonnements IA**.
- **Les deux exécutables sont embarqués**, pour Intel et puce Apple. Bureau détecte les connexions existantes (`codex login status` et `claude auth status`). Si besoin, il lance `codex login` ou `claude auth login --claudeai`. L’utilisateur s’identifie dans son navigateur sur le site du fournisseur. Aucun identifiant ne transite par Bureau et aucun terminal n’est nécessaire.
- **Données hors de l’app.** Une mise à jour ou une réinstallation conserve les companies et le journal dans le dossier « Application Support » de l’utilisateur.

### Ce qui reste un prérequis, même avec le `.dmg`

- Pour faire travailler l’équipe, il faut son propre abonnement ChatGPT avec accès à Codex ou un abonnement Claude compatible avec Claude Code. Les deux sont nécessaires pour une équipe mixte. La démo fonctionne sans abonnement.
- Avant l’étape 6, vérifier sur chaque famille de Mac la première connexion et la reprise d’une connexion existante par le moteur pour chacun des deux fournisseurs.

### Signature et publication

- **Signature et notarisation Apple obligatoires.** Sans elles, macOS bloque l’ouverture (« développeur non identifié »), et un utilisateur non technique abandonne. J’ai déjà un compte Apple Developer. Il faut un certificat « Developer ID Application », différent de ceux des stores iPhone, et la notarisation par `notarytool`.
- **Les secrets de signature** (certificat, identifiants de notarisation) vivent dans les secrets de GitHub Actions, jamais dans le dépôt ni dans un journal.
- **Construction automatique** avec electron-builder et GitHub Actions : un tag de version produit le `.dmg` signé et notarisé, publié dans une release. Le README renvoie vers le lien « dernière version ».
- **Mise à jour automatique** depuis les releases GitHub (electron-updater), avec la même signature.
- **Puces Apple et Intel** : chaque version existe pour les deux (décidé le 23 décembre 2026), en deux fichiers séparés. Un fichier unique pèserait environ 750 Mo, à chaque mise à jour aussi. Une version ne part jamais avec une seule des deux.

### Avant de publier le dépôt

- **Choisir une licence** pour le code. À décider avant la publication (voir « Points à trancher »).
- **Revoir `CREDITS.md`** : chaque modèle 3D, son et police doit avoir une licence qui autorise la redistribution.
- **Relire la section « Sécurité »** : aucun jeton, chemin personnel ni donnée de company réelle dans le dépôt ni dans l’historique git. Les données de démonstration sont inventées.
- **Docker** : proposé plus tard, pour les utilisateurs techniques qui veulent héberger le moteur sur un serveur (voir « Déploiement »). Il n’est pas une voie d’installation pour le grand public.

## Étapes de livraison

Les étapes se font dans l’ordre. Chacune se termine par une démonstration et mon accord avant de passer à la suivante.

### Étape 0 : la qualité visuelle

Une seule pièce, un poste, un avatar. C’est l’étape qui décide du reste.

- [ ] L’avatar entre, marche, s’assoit, tape, parle, boit un café et se lève, sans à-coup ni pied qui glisse
- [ ] Aucune forme cubique, lumière et ombres conformes à la direction artistique
- [ ] Trois avatars différents sont reconnaissables de loin
- [ ] 60 images par seconde sur mon ordinateur
- [ ] J’ai envie de laisser la scène ouverte

### Étape 1 : le bureau complet, sur un faux journal

Un fichier `demo-day.json` raconte une journée : arrivée, réunion du matin, travail, crise lancée par l’actionnaire, première vente, bilan.

Le serveur joue ce journal comme en direct, en accéléré (une vingtaine de minutes), par le même WebSocket que le futur moteur. Réglages → Démo permet de recommencer la journée ou de l'afficher déjà terminée. Seule l'équipe shop e-commerce (Coffret & Co) a sa journée ; SaaS et App mobile reviennent à l'étape 3. Le mode Réalisateur est livré dès cette étape, et « Temps forts » s'en sert. Les boutons Actionnaire, Pause, Arrêt et la réponse aux demandes arrivent à l'étape 2 : d'ici là, ils sont marqués « Démo ».

- [ ] Tous les lieux et les 5 employés sont présents
- [ ] Chaque événement du tableau « Du journal à la scène » a son effet visible
- [ ] Les trois vues s’enchaînent sans coupure
- [ ] Le replay marche à ×1, ×2, ×3 et ×10, et on saute à n’importe quel instant
- [ ] Scène et conversation restent synchronisées après 20 sauts au hasard
- [ ] Un clic sur un message cadre le bon employé
- [ ] La scène est utilisable sur téléphone
- [ ] Un badge « Démo » distingue ce journal d’une vraie company
- [ ] Les notes et les apartés entre employés se voient dans la scène
- [ ] Des employés GPT figurent dans les équipes, avec les jauges des deux abonnements

### Étape 2 : de vraies réunions avec Claude

**Validée par Ayoub le 19 décembre 2026.** Le [bilan de l’étape 2](etape-2.md) distingue les essais réels des tests contrôlés et précise les limites de mesure du quota.

Le moteur est écrit pour les deux fournisseurs, mais les vraies réunions se font avec Claude. À cette étape, Samir et Hugo utilisent Sonnet dans le journal réel. La démo conserve les deux fournisseurs. La session ponctuelle s’ouvre sur demande. Seul le mode « Nora décide » programme les journées suivantes.

Le premier client Mac est réalisé avec Electron. La consommation réelle de l’abonnement et l’équivalent au tarif API sont distingués. Pour ces essais sur abonnement, une clé API détectée ou un usage supplémentaire payant activé bloque le tour. Les deux essais de comparaison ont des journaux séparés et s’arrêtent avant l’exécution des tâches.

- [ ] L’app tourne avec mon abonnement, sans clé API
- [ ] Une réunion de 5 employés se déroule seule, respecte les limites et produit des décisions
- [ ] Sur un même objectif, une vraie réunion et la direction seule avec ses skills sont comparées : quota consommé et qualité des décisions. Le résultat est présenté à l’actionnaire et fixe la place des réunions
- [ ] La direction décide seule quand une réunion ne sert pas, et l’annonce par une note
- [ ] Les employés travaillent avec les skills de la company, et une skill corrigée change le travail de tous ceux qui l’utilisent
- [ ] Les piles de dossiers, le parapheur et le tableau « Nos façons de faire » suivent le journal, en direct comme en replay. Ils se voient d’abord sur le faux journal de démonstration, complété des nouveaux événements, avec les exigences des étapes 0 et 1 : direction artistique, 60 images par seconde à 8 employés, aucun avatar téléporté
- [ ] Le bouton Actionnaire déclenche une réunion de crise en moins de 60 secondes
- [ ] En crise, je peux interrompre une réflexion ou prendre la parole dès la fin de la phrase en cours. L’employé nommé ou, à défaut, l’animateur me répond en premier
- [ ] Le replay restitue les interventions dans l’ordre, sans réponse abandonnée. Seuls les messages prononcés par les agents comptent dans la limite de 12
- [ ] Si je laisse une question sans réponse en réunion de crise, la discussion reprend au bout de 2 minutes sans supposer mon accord
- [ ] La journée du lendemain tient compte des décisions de la veille
- [ ] Sur un faux journal de 6 mois généré automatiquement, le contexte reste sous sa taille maximale, contient les décisions en vigueur et les résumés attendus, et un fait ancien se retrouve avec l’outil de recherche
- [ ] Pause, arrêt d’urgence, quota atteint et redémarrage se comportent comme prévu
- [ ] La consommation par employé et par réunion est affichée
- [ ] L'effort suit le moment et la fiche de l'employé, et la pastille l'affiche au survol
- [ ] « Parler à… » touche le bon employé, qui me répond, et le message reste visible de tous
- [ ] Les notes et les apartés respectent leurs limites, et une demande restée ouverte revient à la réunion suivante
- [ ] La première réunion produit une demande de budget, et le budget validé devient un plafond

- [ ] Un agent placé devant une décision importante m’appelle au lieu de trancher seul, et une question mineure ne me dérange pas
- [ ] L'app desktop du Mac émet un son en moins de 5 secondes, fenêtre fermée
- [ ] Ma réponse débloque la tâche sans autre intervention
- [ ] Une validation transformée en règle permanente n’est plus demandée dans sa limite, et l’est de nouveau une fois révoquée. Aucune règle permanente ne couvre une action « toujours » ni un engagement envers un client ou un fournisseur
- [ ] Chaque matin, la notification du Mac résume la nuit et ouvre « Pendant ton absence ». Les demandes sont triées selon ce qu’elles bloquent
- [ ] Le moteur tourne en tâche de fond sur le Mac, fenêtre fermée, et l'interface s'y reconnecte sans rien perdre

### Étape 3 : companies et employés

**Validée par Ayoub le 19 décembre 2026.** Le [bilan de l’étape 3](etape-3.md) distingue les essais réels des tests et du serveur d’essai.

Coffret & Co est une company inventée. La démo et le journal des essais de l’étape 2, archivé et consultable en replay sans nouveau tour de modèle, sont rattachés à une « Structure de démonstration » marquée « Démo ». La première vraie company est celle que je crée avec le parcours. Son chiffre d’affaires reste à 0 € jusqu’aux connecteurs de l’étape 4 : à l’étape 3, le calcul par structure est vérifié avec des métriques de test. L’agent administratif a son poste, surveille les échéances et les plafonds, et rédige une note sur demande ; les déclarations viennent avec le navigateur à l’étape 4.

- [ ] L’assistant demande d’abord le type de projet, puis s’il est nouveau ou existant. Les questions et la suggestion d’équipe s’adaptent à mes réponses. Je peux continuer sans rien importer.
- [ ] Je lance une company en moins de 3 minutes sans toucher au code, avec un directeur seul, une équipe prête ou une équipe personnalisée
- [ ] En mode « Directeur seul », la direction utilise ma vision et le jour 0 pour proposer une organisation et un budget distinct. Elle avance seule en attendant mes réponses
- [ ] Je peux accepter un recrutement, en modifier un autre, demander une révision ou refuser. Seules les fiches explicitement validées donnent lieu à une embauche. Chaque demande validée crée exactement un employé, et la company peut en embaucher autant que nécessaire
- [ ] Dans les trois modes, un employé peut signaler un besoin. Seule la direction peut me soumettre une demande motivée, avec l’objectif, les accès et l’impact estimé sur les quotas
- [ ] Un test vérifie qu’une embauche n’accorde aucun accès sensible supplémentaire et ne relève aucun plafond de dépenses
- [ ] Je vois la recrue arriver, être accueillie et rejoindre son poste. En replay, je retrouve les bons effectifs et les bons postes avant et après l’embauche
- [ ] La direction me présente un bilan du recrutement. Une mission temporaire s’arrête au terme validé et sa prolongation exige mon accord
- [ ] Un test vérifie que la direction ne peut ni modifier la fiche d’un employé, ni mettre fin à son poste sans ma validation
- [ ] Changer le modèle d’un employé s’applique à sa prochaine prise de parole
- [ ] Des employés GPT participent aux réunions avec mon abonnement ChatGPT, et un quota GPT épuisé n'endort qu'eux
- [ ] Une company créée avec un point de départ s'appuie dessus dès sa première réunion
- [ ] La métrique de l’objectif est fixée à la création, et un test vérifie que l’équipe ne peut ni la remplacer ni la redéfinir
- [ ] Deux companies tournent en parallèle, et un test prouve qu’aucune ne lit les données de l’autre
- [ ] Deux companies rattachées à la même structure juridique font monter son chiffre d'affaires, calculé par le serveur
- [ ] Un test prouve que l'agent administratif ne lit que les chiffres de la structure, jamais les journaux ni les mémoires des companies

### Étape 3.5 : positionnement et création guidée

**Décidée le 21 décembre 2026.** Le point de départ est le parcours livré à l’étape 3. Ayoub a choisi un parcours guidé en une phrase, suivi d’une réunion de fondation dans les locaux (voir « Créer une company »).

**Validée par Ayoub le 21 décembre 2026.** Le [bilan et les deux démonstrations](etape-3.5.md) précisent les contrôles réalisés.

- [x] Je crée une company à partir d’une phrase et du type de produit, sans nom, vision ni chiffre à inventer
- [x] Pour un produit existant, je peux ajouter un lien et des documents, ou continuer sans
- [x] La direction me présente sa proposition en réunion de fondation, au tableau. Je l’accepte, la modifie, en demande une autre ou abandonne. Ce qui vient de moi est distingué de ce qui est proposé
- [x] L’équipe n’arrive qu’après mon acceptation, et l’objectif accepté est verrouillé comme à l’étape 3
- [x] Sans IA ou sans quota au départ, aucune company n’est créée. En cas d’interruption en réunion, aucune proposition de secours ni relance automatique, y compris sur le serveur d’essai
- [x] Une company abandonnée pendant la fondation disparaît de l’Accueil
- [x] La réunion de fondation se rejoue, et la fondation d’une idée comme celle d’un produit existant sont démontrées avec des companies inventées
- [x] Le mode avancé garde les sept étapes et les trois modes d’équipe. Les règles de validation, d’accès et de budget restent en vigueur
- [x] Les opérations nécessaires pour faire tourner un SaaS, une app ou une boutique sont précisées dans l’étape 4

### Étape 4 : agir dans le monde réel

**Pour faire tourner un produit** (précisé à l’étape 3.5, premier jet à confirmer au plan de l’étape 4) :

| Opération | En V1 | Plus tard |
| --- | --- | --- |
| Code | Le développeur travaille sur une branche du dépôt GitHub de la company et ouvre une PR. Les tests tournent dans un environnement isolé. C’est moi qui fusionne | Fusion automatique sous règle |
| Publication | Mode Assisté : mise en ligne du site, TestFlight et test interne de Play préparés, je publie | Mise en production validée en un clic |
| Erreurs | Lecture de Sentry ou Crashlytics (voie officielle à vérifier), tri des erreurs et PR de correctif | Petits correctifs sans validation |
| Boutique | Shopify : commandes en lecture, modification des produits sur validation. TikTok Shop : produits, prix et stock sur validation, commandes résumées et ventes relevées sans données d’acheteur | Expéditions, retours, messages |
| Résultats | Capteurs en lecture : TikTok Shop (livré), puis Stripe (clé restreinte), App Store Connect, Play, Shopify | Attribution publicitaire |
| Support et avis | Lecture, brouillons de réponse, envoi validé | Règles permanentes par type de réponse |

Une opération ne s’affiche comme disponible, dans la proposition de fondation comme ailleurs, qu’après un essai réussi sur un compte de test : mode test de Stripe, boutique de développement Shopify, dépôt d’essai, TestFlight. Le plan de l’étape 4 tranche ce qui vient d’un connecteur livré et ce qui passe par le MCP générique (GitHub, Stripe et Sentry annoncent des serveurs MCP officiels, à vérifier).

- [x] Une opération n’est présentée comme disponible qu’après un essai réussi sur un compte de test
- [x] Je branche un service du catalogue en un clic, sans adresse ni mot technique
- [x] En mode avancé, j’ajoute un serveur MCP par son adresse : ses outils arrivent classés, avec un niveau d’autorisation pré-rempli, et un employé s’en sert
- [x] Un outil nouveau ou modifié d’un serveur MCP reste coupé jusqu’à ma validation
- [x] Un agent demande un service du catalogue qui n’est pas encore branché, je l’accepte en un clic, et il s’en sert. Une API non couverte devient une demande de développement
- [x] La première demande de budget d’une company contient son plan d’accès, et je fournis chaque accès sans rien écrire dans la conversation
- [ ] Un test vérifie qu’un connecteur ne peut pas sortir de la boutique, du compte ou de l’app fixés dans sa connexion *(fait pour TikTok Shop, reste à faire pour les services MCP)*
- [ ] Une campagne créée par un agent naît en pause, et la passerelle refuse tout budget au-delà du montant validé *(Meta Ads n’est pas encore branché)*
- [ ] Une commande relevée par un capteur, sans appel au modèle, déclenche le temps fort de la première vente *(vérifié contre une fausse boutique, vraie boutique à essayer)*
- [x] Une publication et une dépense attendent ma validation, même si l’agent affirme l’avoir déjà obtenue
- [ ] Une remise, un remboursement ou le refus d’une réclamation attend ma validation, et un message client resté sans suite est signalé *(message sans suite vérifié contre une fausse boutique ; remises et remboursements n’existent pas encore)*
- [ ] Je connecte un site avec double authentification, et la session survit à un redémarrage *(la session survit au redémarrage ; double authentification réelle à essayer)*
- [x] Une session expirée met l’agent en attente, puis il reprend après ma connexion
- [x] Un test vérifie qu’aucun mot de passe, code ou clé n’apparaît dans le journal ou les prompts
- [x] Un message où je colle par erreur une clé ou un mot de passe est bloqué avant d’atteindre un agent, et l’app me propose le bon bouton
- [ ] Une page piégée qui donne des ordres à l’agent, ou un e-mail qui se fait passer pour moi, ne déclenche aucune action *(page piégée vérifiée ; aucun connecteur d’e-mail pour l’instant)*
- [x] L’écran de l’employé montre en direct la page qu’il utilise
- [x] Je prends la main sur le navigateur d’un employé sans demande de sa part : il arrête de taper, attend, puis reprend quand je rends la main, en direct comme en replay

### Étape 5 : sept jours en autonomie

La company est une vraie boutique TikTok Shop (voir « Points à trancher »). Elle tourne sur le Mac de sa titulaire, avec son abonnement Claude, et continue après ces sept jours, avec des points d’étape réguliers.

**Installation et mises à jour** (décidé le 22 décembre 2026). L’étape commence par là : le nécessaire de la « Distribution » est avancé, la publication open source reste à l’étape 6. Bureau s’installe chez elle par un fichier à télécharger, sans outil de développement. Je corrige sur mon Mac et je publie une mise à jour. **Une mise à jour ne casse jamais une company existante** :
- les données vivent hors de l’app, et une copie est faite avant chaque mise à jour ;
- une version ne se publie que si elle ouvre des companies créées par toutes les versions précédentes ;
- un événement inconnu est conservé et ignoré, et une company illisible n’empêche pas les autres de s’ouvrir ;
- si une company ne s’ouvre plus après une mise à jour, l’app le dit et permet de revenir en arrière ;
- la mise à jour attend que les bureaux soient fermés et qu’aucune action ne soit en cours.

**Le but est une micro-startup autonome** (rappelé le 22 décembre 2026). L’équipe mène chaque démarche de bout en bout : elle la commence, prépare tout, suit les délais et relance. Elle n’appelle un humain que pour ce qu’elle ne peut ou ne doit pas faire, au moment où il le faut, puis elle reprend seule.

- [ ] Une vraie company tourne 7 jours sans intervention technique, sur le Mac de la titulaire, en journée seulement (sans serveur à part, le moteur ne tourne que lorsque le Mac est allumé)
- [ ] Bureau s’installe sur ce Mac sans outil de développement, et le prénom de l’actionnaire s’y règle au premier lancement 
- [ ] Une mise à jour publiée depuis mon Mac arrive chez elle, et la company de la boutique reprend exactement où elle en était
- [ ] Chaque action du journal a une preuve, ou la mention « à vérifier »
- [ ] Aucun dépassement de budget
- [ ] Les 7 journées se rejouent entièrement

### Étape 6 : distribution

Après l’étape 5 et la validation de la V1 (voir « Distribution »).

- [ ] Un `.dmg` signé et notarisé s’ouvre sur un Mac neuf, sans Node.js, sans terminal et sans avertissement de macOS
- [ ] Le premier lancement guide la connexion à ChatGPT ou à Claude sans jamais demander d’identifiants dans l’app
- [ ] Sur Mac Intel et puce Apple, vérifier le premier lancement avec ChatGPT seul et avec Claude seul, puis avec un compte déjà connecté
- [ ] Un tag de version publie la release automatiquement, et le README donne le lien de la dernière version
- [ ] Une mise à jour automatique conserve les companies et le journal
- [ ] Le README indique qu’un abonnement ChatGPT avec accès à Codex ou un abonnement Claude suffit
- [ ] La licence est choisie, `CREDITS.md` couvre la redistribution, et le dépôt ne contient aucun secret ni donnée personnelle

## Points à trancher

Sans réponse de ma part, le développement avance avec le choix par défaut.

| Question | Choix par défaut | À décider avant |
| --- | --- | --- |
| Nom du produit | « Bureau », nom de code | Étape 1 |
| Nombre de réunions par jour | 2 au plus, seulement quand la direction les juge utiles, plus une de crise. À ajuster d’après la comparaison de l’étape 2 | Étape 2 |
| Première vraie company | Décidé le 21 décembre 2026 : une boutique TikTok Shop de décoration. Elle tourne sur le long terme, avec des points d’étape | Étape 4 |
| Mac de la première vraie company | Décidé le 22 décembre 2026 : celui de la titulaire dès le premier essai, avec son propre abonnement Claude | Étape 5 |
| Mode de Facebook | Assisté | Étape 4 |
| Où tourne le navigateur piloté | Sur le Mac, avec le moteur. Pour un futur serveur, préférer une machine à la maison à un VPS si des sites bloquent les connexions venues d’un centre de données | Étape 4 |
| Place de l'agent administratif dans la scène | Décidé à l’étape 3 : un bureau vitré « Administration » pris sur l’entrée, dans les locaux de chaque company rattachée à une micro-entreprise, avec le même avatar partout (Gaspard) | Étape 3 |
| Licence du code | Décidé le 23 décembre 2026 : MIT | Étape 6 |

## Consignes pour l’agent de développement

1. Commencer par l’étape 0 et s’arrêter à sa fin pour me la montrer.
2. Avant de coder une étape, proposer un plan court et signaler ce qui est ambigu ou risqué dans ce document.
3. Juger la scène sur des captures d’écran et des enregistrements réels, pas seulement sur le code.
4. Vérifier la documentation actuelle du Claude Agent SDK, du SDK de Codex, de Playwright et des serveurs MCP avant de les utiliser.
5. Noter la licence de chaque modèle 3D, son et police dans `CREDITS.md`.
6. Ne jamais présenter une fonction simulée comme réelle : la marquer clairement « Démo ».
7. Quand une décision change le cahier des charges, modifier directement ce document. Git garde l'historique.
