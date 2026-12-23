# Étape 3 · Companies et employés

**Étape validée par Ayoub le 19 décembre 2026.**

Le plan suivait six lots : A plusieurs companies étanches, B GPT par le SDK de Codex, C parcours de création, D effectif, E structures et agent administratif, F vérification. Ayoub a fixé les règles au plan. Coffret & Co est une company inventée. Le congé disparaît. Une embauche, une modification de fiche ou un départ passe toujours par sa validation. Une demande validée crée exactement un employé, et la company embauche autant que nécessaire.

## Plusieurs companies

![L’Accueil : la démo et les deux archives de l’étape 2](captures/etape3-accueil.jpg)

Chaque company a son fichier SQLite, son moteur et sa file de travail. Un registre à part liste les structures et les companies. Le nom de la company, en haut à gauche, ouvre l’**Accueil**. Chaque carte montre une image de la scène, rafraîchie toutes les 30 secondes pendant qu’on regarde la company, avec son état et ses demandes. Une seule scène 3D tourne à la fois. La cloche ajoute les demandes des autres companies. On change de company sans recharger la page.

La démo et les deux essais de l’étape 2 dépendent de la « Structure de démonstration ». Les essais « réunion à cinq » et « Nora seule » sont archivés : leurs journaux restent dans `data/comparaisons/`, se relisent sans tour de modèle et refusent toute commande. Leur horloge est figée à la fin du journal, et la barre du temps affiche « Fin de l’archive ».

## GPT avec l’abonnement ChatGPT

Les employés GPT passent par le SDK de Codex 0.178, qui livre sa copie de Codex et reprend la connexion ChatGPT du Mac. Une clé API OpenAI présente bloque les tours GPT, comme un crédit payant activé.

- **Isolement.** Chaque tour ignore la configuration personnelle de Codex et ne laisse aucun historique. Il tourne dans un dossier vide, sans réseau ni recherche web, avec le terminal, le navigateur, les plugins et les applications coupés.
- **Aucun accès au disque.** L’outil de commandes de Codex ne peut pas être coupé dans cette version. Un profil sans aucun accès au disque le rend inerte : avec `codex sandbox`, même `/bin/echo` est refusé. Un tour où une commande s’exécute, un fichier change ou un outil inconnu apparaît est écarté, et l’échec nomme l’élément en cause.
- **Mêmes outils que Claude.** La recherche dans le journal et la lecture d’une méthode passent par un serveur MCP local, ouvert le temps du tour, avec un jeton à usage unique. Codex les appelle depuis son « mode code », un moteur JavaScript isolé sans disque ni réseau.
- **Jauges.** La fenêtre de 5 heures et la semaine sont lues par le serveur d’app de Codex, sans appel au modèle. Un quota GPT épuisé n’endort que les employés GPT : en test, la réunion continue avec les employés Claude, et chacun se réveille à la remise à zéro.

**Essai réel, le 19 décembre.** La jauge ChatGPT de la semaine était à 95 %. Ayoub a autorisé un tour à la fois : Samir, sur GPT Sol en effort Rapide.

| Tour | Résultat |
| --- | --- |
| 1 | Arrêt avant le modèle : Codex refusait le réglage `features.pets`, retiré depuis. |
| 2 | Recherche appelée, réponse écartée : élément `exec` inconnu du filtre. |
| 3 | Mode code coupé : la recherche n’est plus appelée et un autre `exec` apparaît. Mode code rétabli. |
| 4 | Recherche « budget », réponse structurée valide et en français. |

Chaque tour coûte environ 31 500 tokens en entrée, surtout les consignes de base de Codex. Les quatre tours ont fait passer la jauge de 5 heures de 51 à 52 %. La jauge de la semaine est restée à 95 %.

## Créer une company

[Voir la création d’Atelier Sésame, 41 secondes en vitesse ×1,5](captures/etape3-creation.mp4). La vidéo vient du serveur d’essai, avec des réponses écrites d’avance.

| Avancement et jour 0 | Équipe prête, fiche ouverte |
| --- | --- |
| ![Projet existant, jour 0](captures/etape3-avancement.jpg) | ![Fiche de Nora](captures/etape3-equipe.jpg) |

L’assistant demande d’abord le type de projet, puis s’il est nouveau ou existant. Les questions, les métriques proposées et l’équipe suggérée en dépendent. Un SaaS ou une app neufs n’ont pas encore de support. Sur une boutique existante, Inès passe au service client et les missions partent des clients et des chiffres. Le jour 0 accepte un texte, des liens et jusqu’à huit fichiers texte. Il reste facultatif.

Les sept étapes ont des valeurs proposées partout. Le script de capture remplit le parcours en une dizaine de secondes. Un mot de passe, un code ou une clé, même dans le jour 0, fait refuser la création, sans rien laisser.

| Les locaux se construisent | L’équipe arrive |
| --- | --- |
| ![Construction](captures/etape3-construction.jpg) | ![Arrivées](captures/etape3-arrivees.jpg) |

À la création, le sol, les murs puis chaque meuble surgissent en quatre secondes environ. Ensuite, les employés de départ sortent de l’ascenseur un par un, toutes les 5 secondes. Ils viennent d’événements `agent.hired` : en replay, l’effectif suit l’instant rejoué. La métrique de l’objectif est figée à la création. Ni les commandes, ni une décision ou une méthode de l’équipe ne la changent, même après un redémarrage.

**Essai réel en directeur seul, le 19 décembre.** La company « Essai Bougies Sésame », avec des données inventées, a reçu un jour 0 fictif : « 42 ventes en novembre, panier moyen 28 € ». Nora est arrivée, puis a fait un seul tour d’Opus en effort Approfondi : 9 461 tokens en entrée et 2 718 en sortie. Sa note reprend le jour 0 et liste les données manquantes. Elle propose d’ouvrir d’abord un poste Contenu Instagram. Elle a demandé un budget séparé de 0 € sur 14 jours, avec un plan d’accès sans mot de passe. La company a été mise en pause juste après ce tour.

## Recruter et faire évoluer l’équipe

| La demande, dans les demandes | Nora accueille la recrue |
| --- | --- |
| ![Demande de recrutement d’Emma](captures/etape3-demande.jpg) | ![Accueil d’Emma](captures/etape3-accueil-recrue.jpg) |

Seule la direction soumet un changement d’équipe : embauche, modification de fiche ou départ. Un employé signale un besoin, qui remonte dans le contexte de la direction. La demande indique :
- le besoin concret ;
- la fiche proposée, dont le serveur complète l’apparence ;
- la durée ;
- le résultat attendu et sa mesure ;
- la date du premier bilan ;
- les accès demandés, chacun à valider plus tard ;
- l’effet sur les quotas. L’estimation du serveur est distincte de la consommation mesurée.

Ayoub répond sur la **version affichée** : **Accepter**, **Modifier** (c’est sa fiche qui s’applique), **Demander une révision** (la même demande revient en version 2) ou **Refuser**. « À toi de décider » ne vaut jamais validation. Une demande déjà réglée est refusée par le serveur, ce qui empêche une double embauche.

- **La recrue sort de l’ascenseur**, même si la scène se reconstruit pour lui donner un poste. Son poste n’apparaît qu’à son arrivée, avec un léger rebond, et disparaît après son départ : on ne voit jamais de poste vide réservé d’avance. La direction l’accueille dans un aparté de quatre messages.
- **Une embauche n’accorde aucun accès** : le plafond, le budget et les règles permanentes ne changent pas.
- **Un départ** confie ses tâches ouvertes à un collègue, clôt ses demandes et le retire des méthodes. Une mission temporaire s’arrête seule le lendemain de son terme. Une prolongation passe par une modification validée.
- **Au premier bilan**, la direction compare le résultat attendu aux mesures du serveur : actions faites avec preuve et tokens consommés.
- **Ayoub peut aussi modifier une fiche lui-même**, depuis la fiche de l’employé. Un changement de modèle s’applique à la prochaine prise de parole.

![Emma accueillie par Nora dans la démo](captures/etape3-emma-demo.jpg)

La journée de démo raconte maintenant l’histoire d’Emma, prévue au cahier des charges. Après la première vente, Inès signale six messages clients en attente. Nora propose une mission temporaire en service client, sur Haiku. Ayoub accepte, Emma arrive et Nora l’accueille. Emma répond aux six clientes, puis part à 17 h 04, au terme validé. La mission de Hugo s’enrichit des vidéos après le compliment d’Ayoub. Un deuxième îlot apparaît dans l’open space.

Ton avatar d’actionnaire se règle dans **Réglages** : couleur, peau, cheveux, coiffure, tenue et accessoire. Il est enregistré sur le serveur, donc il est le même sur le Mac et sur le téléphone.

## Structures et agent administratif

| Le bureau vitré de Gaspard, dans l’entrée | Gaspard en vue Pièce |
| --- | --- |
| ![Bureau de l’administration](captures/etape3-gaspard.jpg) | ![Gaspard à son bureau](captures/etape3-bureau-admin.jpg) |

![L’écran Structures](captures/etape3-structures.jpg)

**Décidé le 19 décembre, après la livraison.** La V1 ne gère que la micro-entreprise, ce qui couvre les structures prévues. Une structure d’une « autre forme » suit seulement son chiffre d’affaires : ni plafonds, ni échéances, ni agent administratif. La préparation des déclarations et des paiements en mode Assisté passe en V2 et sort de l’étape 4. Les règles fiscales tiennent dans un seul module, qu’une autre forme pourra compléter.

Le chiffre d’affaires d’une structure est la somme des ventes prouvées de ses companies, calculée par le serveur. Une vente (`revenue.recorded`) exige une preuve et ne vient jamais d’un agent. À l’étape 3, seuls les tests et la démo en produisent : une vraie company reste à 0 € jusqu’aux connecteurs de l’étape 4.

- **Plafonds 2026 de la micro-entreprise, vérifiés le 19 décembre** : 203 100 € en vente et 83 600 € en services.
- **Seuils de franchise de TVA, inchangés** : 85 000 € et 37 500 €.
- **Échéances URSSAF** : mensuelles ou trimestrielles.
- **Alertes du serveur** : à 80 % d’un plafond, et quinze jours avant une échéance.

Gaspard, l’agent administratif, a son bureau vitré « Administration », pris sur l’entrée, dans chaque company rattachée à une micro-entreprise. La démo l’a aussi, puisque sa structure fictive est une micro. Il y travaille face à la façade, et la vue Pièce passe par son bureau. Pour lui faire la place, l’espace métier longe maintenant le mur de l’entrée, le parapheur est accroché au nord de l’ascenseur, et le portemanteau est dans son bureau. Sa porte coulisse sur un rail intérieur : la journée de démo entière ne compte aucun contact avec un vantail. Il ne participe ni aux réunions ni aux crises. Sur demande, il rédige une note à partir des seuls chiffres de la structure. Le test l’établit : rien d’un journal, d’un jour 0, d’une vision ou d’un message n’entre dans son tour, et ses outils de recherche ne renvoient rien. Dans les locaux, on le voit travailler, sans qu’aucun montant n’entre dans le journal de la company.

## Mesures et contrôles

Les 95 tests passent : 11 pour le journal partagé, 31 pour l’interface et la scène, 51 pour le serveur et 2 pour les alertes du Mac. Le contrôle TypeScript, la compilation et les deux modes audio de Brave passent aussi.

| Essai | Observation |
| --- | --- |
| Brave en vraie fenêtre, 1 440 × 900, facteur 1,5, 8 employés, version compilée | 100, 100 et 100 i/s en qualité haute. Première image à 0,39 s. |
| Journée de démo entière avec Emma | Aucun avatar téléporté. Glissement des pieds inférieur à 1 mm. Chaque type d’événement a son effet visible. |
| Deux companies en parallèle | Aucun texte de l’une dans les consignes, les recherches ou le journal de l’autre. Un fichier par company. |
| Création lancée après 17 h | Les bureaux restent ouverts. Le bilan de la première journée vient le lendemain à l’ouverture. |
| Captures sans quota | Serveur d’essai à part (`BUREAU_ESSAI=1`, port 8790), réponses marquées « [Essai] », arrêté après usage. |

## Limites des vérifications

- **Aucune réunion réelle avec des employés GPT.** La semaine ChatGPT d’Ayoub est à 95 %, jusqu’au jeudi 24 décembre à 22 h 12. GPT a fait un tour réel isolé, et la réunion mixte n’a été vérifiée qu’avec un fournisseur de test. Le coût d’un tour GPT reste à surveiller.
- **Ce qui n’a pas tourné avec Claude.** La révision, l’acceptation, l’accueil, le bilan et la fin de mission n’ont été vérifiés qu’en tests et sur le serveur d’essai. Avec Claude, seul le premier tour de la direction seule a tourné. La note de Gaspard n’a pas encore été demandée à Claude.
- **Le bureau de Gaspard** est vide pour une structure d’une autre forme.
- **Ce qui reste à faire pour les companies.** Le mode 24 h sur 24 est codé, mais n’a pas de test dédié. Les alertes des structures s’affichent à l’écran, sans son sur le Mac. Les demandes des autres companies sont triées par ancienneté, sans compter les tâches qu’elles bloquent. On ne peut pas encore supprimer une company ni une structure : « Essai Bougies Sésame » et sa « Structure d’essai » restent dans le registre, en pause.
- **La vignette d’une company** ne se rafraîchit que lorsqu’on la regarde.
- **La passerelle MCP des employés GPT** n’ouvre que la recherche et la lecture des méthodes. Les connecteurs arrivent à l’étape 4.

## Suite prévue

Prochaines étapes : une réunion réelle avec Samir et Hugo sur GPT, quand la jauge de la semaine le permet, puis l’étape 4, « agir dans le monde réel ».
