# Étape 1 : le bureau complet, sur un faux journal

18 décembre 2026

La scène ne joue plus une chorégraphie : elle lit un journal d'événements. La journée de Coffret & Co est écrite dans `shared/demo/demo-day.json`. Le serveur la diffuse comme en direct, en accéléré, et tout peut se rejouer. Aucun agent ne tourne encore : la company, les quotas et les demandes portent la mention « Démo ».

![La réunion du matin : Lila parle, la conversation suit](captures/etape1-reunion-matin.jpg)

## Essayer

```bash
npm run dev        # le serveur du journal et l'interface
```

Puis ouvrir <http://127.0.0.1:5173>.

- La journée démarre avec le serveur, à 8 h 58 dans le journal. À 9 h, les lumières s'allument et l'équipe sort de l'ascenseur. Le direct accéléré dure environ 20 minutes.
- Dans **Réglages → Démo**, « Recommencer la journée » repart de 8 h 58. « Afficher la journée terminée » publie tout d'un coup, pour tout parcourir en replay. Le test de charge à 8 agents s'y trouve aussi.

## La journée de Coffret & Co

| Heure | Ce qui se passe |
| --- | --- |
| 9 h | Les lumières s'allument, chacun sort de l'ascenseur et rejoint son poste |
| 9 h 04 | Réunion du matin : trois points, deux décisions au tableau |
| 9 h 18 | Lila laisse une note à Hugo : un post-it apparaît sur son écran |
| 9 h 20 | Samir lève la main avec un tampon : il demande ta validation pour 45 € de publicité |
| 9 h 24 | Hugo va voir Lila à son poste (aparté) |
| 9 h 33 | Hugo lève la main avec un cadenas : la session de la boutique a expiré |
| 9 h 50 | L'envoi du questionnaire échoue : Inès s'affaisse, puis te pose une question |
| 10 h 40 | Tu dis à tous « Bravo pour le lancement » : ton avatar sort de l'ascenseur |
| 11 h 20 | Tu convoques une réunion de crise : lumière rouge, alarme, tout le monde court |
| 12 h 41 | Quota Claude épuisé : Nora, Lila et Inès s'endorment ; Samir et Hugo, sur GPT, continuent |
| 13 h 20 | Remise à zéro : les dormeurs s'étirent et reprennent |
| 14 h | Point rapide : Inès annonce un envoi qui n'a pas eu lieu, son message est marqué « non prouvé » |
| 14 h 30 | Pause du moteur : tout le monde se fige, la lumière baisse |
| 14 h 45 | Aparté de Samir et Hugo au mange-debout de la cafétéria |
| 15 h 12 | Première vente : gong, confettis, applaudissements, trophée daté au mur |
| 16 h 20 | Tu parles à Hugo : ton avatar va jusqu'à son poste, il te répond |
| 17 h | Bilan du jour, puis chacun repart par l'ascenseur et les lumières s'éteignent |

![La réunion de crise : ton avatar en bout de table](captures/etape1-crise-reunion.jpg)

## Ce que montre maintenant l'app

**Le journal.** Le cahier des charges comptait 23 événements ; il en compte maintenant 29. Les six nouveaux ferment ce qui restait ouvert : `aside.ended`, `engine.resumed`, `limit.reset`, `quota.updated`, `approval.answered` et `login.completed`. Chaque événement est décrit une fois dans `shared` et vérifié à la lecture. Une fonction calcule l'état du bureau à n'importe quel instant à partir du journal seul : qui est où, qui fait quoi, les humeurs, le tableau, les trophées et les quotas.

**La régie** remplace la chorégraphie de l'étape 0. Elle amène chaque employé là où le journal le place, en se levant, en marchant et en s'asseyant, sans jamais le téléporter pendant la lecture. Nouveaux gestes et effets :

- lever la main, avec un cadenas, un tampon ou un point d'interrogation au-dessus de la tête ;
- la coche de réussite, avec un petit geste du poing, et l'icône d'erreur, avec un affaissement ;
- hocher la tête quand une réponse arrive ;
- courir vers la réunion de crise ;
- se figer en douceur pendant une pause ;
- le gong, les confettis et le trophée daté (un clic dessus rejoue le moment) ;
- l'alarme et la lumière rouge de la crise ;
- le post-it sur l'écran, et l'écran qui montre l'outil utilisé ;
- l'arrivée et le départ par l'ascenseur, les lumières qui s'allument et s'éteignent ;
- ton avatar : une silhouette neutre, avec la pastille « Ayoub · Actionnaire ».

![Première vente : confettis et équipe en fête](captures/etape1-premiere-vente.jpg)

**Le temps**, dans la barre du bas :

- la frise du jour, avec les réunions (la crise en rouge), les temps forts, tes interventions et les demandes ;
- la lecture et la pause, aux vitesses ×1, ×2, ×3 et ×10 ;
- un clic ou un glissé sur la frise saute à n'importe quel instant : un fondu de 0,3 s, et chacun apparaît à sa place ;
- « Temps forts » rejoue l'essentiel en une trentaine de secondes, caméra en mode Réalisateur ;
- « Retour au direct », et la mention « Replay » en haut, qui précise que le moteur continue en direct ;
- les flèches et le calendrier changent de jour. La démo n'a qu'un jour : ils ont été testés sur un faux journal de deux jours.

À ×1, un temps mort de plus de 5 s est raccourci. La scène joue d'abord à vitesse réelle le temps de montrer l'événement (une phrase, un trajet), puis l'horloge file jusqu'au suivant en une seconde. La lumière suit l'heure du journal : celle du direct, ou l'heure rejouée.

**Les pistes**, dans le panneau de droite :

- **Dit** : la conversation, les notes, tes messages, les débuts et fins de réunion et d'aparté, filtrables par lieu et par employé ;
- **Décidé** : chaque décision, avec son responsable, son échéance, son critère de réussite et sa réunion, ainsi que tes réponses ;
- **Fait** : chaque action avec sa preuve (lien, identifiant ou capture), les échecs en rouge avec leur cause, les temps forts.

Un clic sur une ligne cadre l'employé ; le petit ↺ rejoue ce moment. Le panneau se replie, et l'image se décale pour que les locaux restent au centre de la partie visible.

**Le reste de l'écran** :

- La cloche donne les **demandes en attente**, avec la question, le contexte, les options et celle que l'agent recommande. Les boutons sont marqués « Démo » : ta réponse vient du journal.
- Un clic sur une pastille ouvre la **fiche** : l'humeur et sa raison, ce que l'employé fait en ce moment, sa mission.
- Les bandeaux affichent la crise, la pause et le quota épuisé, avec l'heure de reprise.
- L'encart **Pendant ton absence** résume ce qui a été décidé, fait, dépensé et gagné depuis ta dernière visite, et propose les temps forts.
- Le **bilan du jour** s'affiche à la fermeture.
- Le mode **Réalisateur** (icône caméra) suit, dans l'ordre : un temps fort, la crise, celui qui parle en réunion, ton avatar, un aparté, une main levée, une action qui vient de réussir ou d'échouer. Un geste sur la scène lui reprend la main.

**Le téléphone.** La scène occupe le haut de l'écran. En dessous viennent la vue, les demandes, la barre du temps, puis les pistes dans un panneau à faire glisser. Un toucher sur une pastille ouvre la fiche en bas de l'écran.

| | |
| --- | --- |
| ![Pendant ton absence](captures/etape1-pendant-ton-absence.jpg) | ![Arrivées par l'ascenseur](captures/etape1-arrivee.jpg) |
| ![Aparté au poste de Lila](captures/etape1-aparte-poste.jpg) | ![Échec et question d'Inès](captures/etape1-echec.jpg) |
| ![La crise : tout le monde court](captures/etape1-crise.jpg) | ![Quota Claude épuisé : seuls les employés Claude dorment](captures/etape1-quota-claude.jpg) |
| ![Pause du moteur](captures/etape1-pause.jpg) | ![Trophée daté](captures/etape1-trophee.jpg) |
| ![Plan 2D : aparté à la cafétéria](captures/etape1-plan-2d.jpg) | ![Vue Pièce : la cafétéria](captures/etape1-piece-cafeteria.jpg) |
| ![Bilan du jour](captures/etape1-bilan.jpg) | ![Téléphone](captures/etape1-telephone.jpg) |

## Bilan des critères

| Critère | État | Preuve |
| --- | --- | --- |
| Tous les lieux et les 5 employés sont présents | Fait | Captures ; la journée passe par l'open space, la direction, la salle de réunion, la cafétéria et l'entrée |
| Chaque événement du tableau a son effet visible | Fait | Test : les 29 types se voient. Sur la journée, 169 effets sur 173 apparaissent dans le délai fixé. Les 4 autres sont recouverts par l'événement suivant (un outil appelé pendant le retour de la cafétéria, une fin de réunion suivie du départ). |
| Les trois vues s'enchaînent sans coupure | Fait | Changer de vue ne coupe pas la lecture ; captures 3D, 2D et Pièce |
| Le replay marche à ×1, ×2, ×3 et ×10, et on saute à n'importe quel instant | Fait | Tests ; la journée entière est rejouée à ×10 dans les tests |
| Scène et conversation restent synchronisées après 20 sauts au hasard | Fait | Test : après chaque saut et après 4 s de lecture, chacun est à sa place, et chaque bulle à l'écran est une phrase déjà dans la conversation |
| Un clic sur un message cadre le bon employé | Fait | Vérifié dans Brave |
| La scène est utilisable sur téléphone | Fait, en émulation | Captures à 390 × 844 dans Brave. Ton vrai téléphone attendra l'accès par Tailscale (étape 2). |
| Un badge « Démo » distingue ce journal d'une vraie company | Fait | Barre du haut, quotas, demandes, réglages |
| Les notes et les apartés se voient dans la scène | Fait | Post-it sur l'écran ; apartés au poste et à la cafétéria |
| Des employés GPT, avec les jauges des deux abonnements | Fait | À 12 h 41, seul le quota Claude s'épuise : Samir et Hugo, sur GPT, continuent |

## Mesures

| Mesure | Résultat | Comment |
| --- | --- | --- |
| Images par seconde, 8 agents | 76 à 86 i/s ; image la plus lente : 14,5 ms | Fenêtre Brave 1440 × 900 sur Retina, qualité haute : arrivée en réunion, crise, confettis, lecture à ×10 |
| Images par seconde, 5 agents, crise | 78 i/s | Même machine |
| Première image de la scène | 0,4 à 0,5 s | Version compilée, servie en local |
| Contacts sur une journée entière | Personne ne passe à moins de 26 cm d'un autre, ni d'une chaise, ni d'un tabouret ; aucun contact avec une porte ; personne bloqué plus de 6 s | Test, à 5 et à 8 agents |
| Glissement d'un pied en appui | 0,3 mm au plus à 5 et à 8 agents | Test sur la journée entière, avec les arrêts, les demi-tours et la course de la crise. La chorégraphie de l'étape 0, sans course ni foule, restait à 0,3 mm. |
| Téléportation pendant la lecture | Aucune | Test : déplacement au sol jamais plus rapide qu'une course avec un écart d'évitement |
| Même journal, même spectacle | Vérifié | Test : deux lectures donnent exactement les mêmes positions |

Tests : 43 (11 sur le journal, 27 sur l'interface et la scène, 5 sur le serveur), plus le son réel dans Brave (`npm run test:sound`), le contrôle des types et la compilation de production.

## Choix faits

- **Le direct de la démo** : le serveur publie le journal au rythme du replay ×1. Le WebSocket du direct reprend depuis le dernier événement reçu après une coupure, et la scène se recale par un fondu court. Le vrai moteur de l'étape 2 passera par le même chemin.
- **Une seule journée**, celle de Coffret & Co. SaaS et App mobile reviennent à l'étape 3, à la création des companies.
- **En réunion**, on entre en commençant par le fond de la salle et on sort en commençant par la porte. Une chaise ne se tire que si personne ne passe derrière elle.
- **En replay**, les jauges montrent les quotas de l'instant rejoué.
- Les tests sur la journée entière ont révélé trois défauts du moteur d'animation de l'étape 0, corrigés :
  - une chaise tirée pouvait bloquer quelqu'un indéfiniment ;
  - un recalcul de trajet faisait faire un petit saut de côté ;
  - un demi-tour sur place allait plus vite que les pas, et le pied glissait de 2 cm.

## Limites connues

- Tes boutons arriveront à l'étape 2, avec le moteur : Actionnaire, Pause, Arrêt d'urgence, et la réponse aux demandes. Le son d'alerte du Mac arrivera avec l'app desktop.
- Le nom du produit reste « Bureau », choix par défaut du cahier des charges, faute d'autre décision.
- En vue Pièce, on voit aussi les pastilles des employés des pièces voisines, à travers les vitres.
- L'encart « Pendant ton absence » se souvient de ta dernière visite dans chaque navigateur, pas d'un appareil à l'autre.
- Un clic sur l'écran d'un employé pour voir sa page en direct arrive à l'étape 4.

## Correctif après ton essai

| Ton retour | Correction |
| --- | --- |
| Pendant la course vers la réunion de crise, la démarche devient bizarre : ils rebondissent et plient complètement les genoux à chaque pas | La course faisait des foulées d'environ 50 cm pour des jambes de 26 cm. Pour que le pied touche le sol, le bassin plongeait de 22 à 24 cm à chaque pas, puis remontait. Les figurines courent maintenant à petits pas rapides (1,05 m/s, foulées de 20 cm au plus), genoux à peine fléchis : le bassin bouge de moins de 2,5 cm. Le passage de la marche à la course se fait en fondu. |

![La course corrigée : droite, à petits pas](captures/etape1-course.jpg)

En vérifiant la course sur toute la journée, deux petits sauts de côté ont aussi disparu : l'écart pris pour éviter quelqu'un revenait d'un coup quand l'allée se resserrait. Il revient maintenant en douceur.

Vérifié par un nouveau test : chaque employé de l'équipe court en ligne droite. Le bassin reste à moins de 3,5 cm de sa hauteur debout et rebondit de moins de 2,5 cm ; aucun pied en appui ne glisse de plus de 4 mm. Avec l'ancienne course, le même test échoue : le bassin plongeait de 22 à 24 cm. Sur la journée entière, le glissement maximal d'un pied tombe à 6,4 mm à 8 agents (13 mm avant).

## Deuxième passe sur la démo

- Les réglages masquent temporairement les pistes. À la fermeture, on retrouve la même piste avec ses filtres et son défilement. Vérifié dans Brave de 390 à 1 440 pixels de large.
- Les avatars raccourcissent leur pas quand un appui s'éloigne trop de la hanche. Sur toute la journée, la descente maximale du bassin en position debout, ramenée à la taille standard, atteint 3,5 cm à cinq employés et 5,4 cm à huit.
- Les avatars font demi-tour un peu plus loin de la chaise et attendent qu’elle soit en place pour s’asseoir. Le coussin est moins profond et les pieds se balancent à partir des genoux. Les tests vérifient que les cuisses et les mollets restent hors du coussin pendant l’approche, l’assise, la rotation et le lever, sur les deux journées de démo.
- À 11 h 50, Lila emporte sa tasse vide. Le café monte sous la buse. Quand sa tâche arrive à 12 h 05, elle finit de reprendre sa tasse puis retourne au bureau. Chaque gorgée fait baisser le niveau.
- À 17 h 10, les employés prennent l'ascenseur un par un. La régie attend la fermeture des portes avant de retirer le passager de la scène. Les tests vérifient chaque départ, y compris ceux de l'actionnaire.

## Ce qu'il faut de ta part

1. Regarder la journée en direct accéléré, puis la parcourir terminée : les sauts, les vitesses, « Temps forts », le Réalisateur, les trois vues et le téléphone.
2. Me dire ce qui te plaît ou non.
3. Donner ton accord pour passer à l'étape 2 : de vraies réunions avec Claude.
