# Étape 2 · Les réunions avec Claude

**Étape validée par Ayoub le 19 décembre 2026.**

## La réunion réelle

[Voir les extraits du replay avec Claude, 24 secondes](captures/etape2-claude.mp4). Les cinq employés débattent du premier coffret à tester. La vidéo passe de Lila à Hugo, puis à la conclusion de Nora et aux décisions. Elle utilise une copie du journal, sans nouveau tour de modèle.

![Hugo propose un écart minimal pour départager les coffrets](captures/etape2-claude.jpg)

Le 19 décembre, la fenêtre de cinq heures était épuisée au premier essai. La comparaison a démarré à 15 h 57 sur l’abonnement Claude connecté au Mac. Deux journaux neufs, le même objectif et les mêmes méthodes. Chaque essai s’arrête après les décisions, avant tout travail sur les dossiers.

**Objectif commun.** Choisir entre un coffret gourmand et un coffret papeterie. Préparer un test de sept jours, sans budget, pour recueillir dix intentions d’achat qualifiées. Aucune publication et aucun contact autorisés.

| Mesure | Nora seule | Réunion à cinq |
| --- | ---: | ---: |
| Tours Claude | 1 | 6 |
| Tokens en entrée, cache inclus | 8 970 | 38 534 |
| Tokens en sortie | 3 565 | 8 036 |
| Total | 12 535 | 46 570 |
| Décisions avec responsable, échéance et critère de réussite | 4 | 5 |
| Budget proposé pour sept jours | 0 € | 0 € |
| Jauge de cinq heures au début et à la fin | 0 % → 0 % | 0 % → 2 % |

L’équipe a utilisé **3,72 fois le volume de tokens** de Nora seule. Le SDK a affiché deux points de plus sur les cinq heures pour les deux essais réunis. Le délai de mise à jour et les arrondis empêchent d’attribuer précisément ce quota à chaque essai. La jauge de la semaine a varié entre 13 % et 13,4 %. On ne peut pas en déduire une consommation hebdomadaire fiable par essai.

**Nora seule** choisit provisoirement la papeterie pour éviter les contraintes des denrées périssables. Elle donne trois critères de qualification et une règle simple. À dix intentions, continuer. Entre cinq et neuf, ajuster. En dessous de cinq, étudier le gourmand. C’est le plan le plus direct si l’objectif est de commencer par une seule piste.

**En réunion**, Lila propose de comparer les coffrets. Samir craint de disperser le test et Hugo veut un écart minimal. Inès précise le comptage. Nora retient deux présentations au même format, dix intentions au total et trois d’avance pour le gagnant. Sinon, une seule prolongation avant de changer de piste. L’équipe propose un meilleur moyen de comparer les offres, mais elle reporte le choix demandé. Ces seuils sont des hypothèses de travail. Aucune intention d’achat n’a été observée.

Dans les deux cas, la direction demande l’accord d’Ayoub avant toute diffusion. Chaque décision a créé un dossier. Le journal de réunion compte six prises de parole de 30, 38, 46, 43, 34 et 78 mots. L’audit a retrouvé les cinq employés, la demande de budget et aucune tâche entamée ni autorisation accordée. Les demandes de ces essais restent isolées de la journée principale.

**Recommandation issue de l’essai.** Garder Nora seule pour les choix réversibles simples. Réunir l’équipe si un désaccord peut modifier la décision, si une demande entre collègues reste ouverte ou si Ayoub appelle une crise. Ce premier essai ne suffit pas à généraliser le rapport de consommation.

Le détail de la dernière comparaison est visible dans **Moteur → Comparaison sur le même objectif**. La commande `npm run compare -- --rapport` relit les deux journaux sans appeler Claude. La commande `npm run compare` lance deux nouveaux essais avec l’abonnement.

## Lire les tableaux et retrouver la vue d’ensemble

[Voir les deux tableaux et le retour en 3D en vidéo](captures/etape2-lecture.mp4). Dans la vue Pièce, le bouton **Méthodes** ou **Tableau** agrandit le contenu, même si un employé cache le mur. On peut aussi cliquer directement sur la surface. Échap, la croix ou un clic à côté ferment la fiche. En replay, elle reprend les méthodes, l’ordre du jour et les décisions de l’instant affiché.

| [Nos façons de faire](captures/etape2-methodes.jpg) | [Ordre du jour et décisions](captures/etape2-tableau.jpg) |
| --- | --- |
| ![Méthodes et employés concernés](captures/etape2-methodes.jpg) | ![Texte des cinq décisions](captures/etape2-tableau.jpg) |

En cliquant sur **3D**, même si le bouton est déjà actif, on quitte le mode Réalisateur et on retrouve la vue d’ensemble. Dans Brave, la position, le point visé et l’angle de champ ont été comparés avant et après le suivi automatique et un zoom. Le replay reste en pause pendant cet essai. À huit employés dans la crise de la démo, les trois relevés en vraie fenêtre ont donné 75 images par seconde. Sur téléphone émulé, la navigation de la pièce est placée sous la scène, au-dessus des commandes de vue.

## Démonstration sur le journal fictif

[Voir la remise des dossiers, les postes et le parapheur en vidéo](captures/etape2-demo.mp4). Cette séquence vient de la démo, sur le journal fictif de Coffret & Co.

![Remise du dossier en réunion dans la démo](captures/etape2-remise.jpg)

| Les dossiers aux postes | Deux demandes à l’entrée |
| --- | --- |
| ![Open space](captures/etape2-dossiers.jpg) | ![Parapheur](captures/etape2-parapheur.jpg) |

Pour voir le moteur réel, lancer `npm run dev` puis ouvrir [Claude](http://127.0.0.1:5173/?source=claude). La première ouverture affiche l’objectif, le choix du mode et le plafond initial de 0 €. La démo conserve son journal et ses jauges fictives.

- **Réunion à cinq** donne la parole à Nora, Samir, Lila, Hugo et Inès. Samir et Hugo utilisent Sonnet en attendant GPT à l’étape 3.
- **Nora seule** produit une note et des décisions sans réunir l’équipe.
- **Nora décide** laisse Nora trancher selon le sujet et active les journées suivantes. Les horaires par défaut sont ceux de Paris. Les crises ont priorité.
- **Actionnaire** transmet un message ou appelle une crise. En crise, **Parler** interrompt la réflexion en cours ou attend la fin de la phrase. Un prénom donne la priorité à l’employé concerné. Dans la fiche d’un employé, **Parler à…** permet aussi un échange public hors réunion.
- **La cloche** ouvre les demandes. Le budget, les règles de partage interne, la consommation, les méthodes et le test du son figurent dans **Moteur**. **Fait → Lire le résultat** ouvre un brouillon. Aucune connexion métier, publication ni dépense externe.
- **Pause** laisse finir le tour engagé. **Arrêt** interrompt le processus et désactive la programmation. Un tour au résultat incertain doit être vérifié avant de repartir.

## Mesures et contrôles

Les 70 tests passent, dont 11 pour le journal partagé, 31 pour l’interface et la scène, 26 pour le serveur et 2 pour les notifications Mac. Le contrôle TypeScript, la compilation, les deux modes audio de Brave et le contrôle des différences Git passent aussi.

| Essai | Observation |
| --- | --- |
| Brave en vraie fenêtre, 1 440 × 900, huit employés, crise de la démo | 73, 75 puis 74 i/s en qualité haute, facteur de définition 1,5. Première image à 1,03 s. Un premier essai à facteur 1 sous charge a donné 43 à 55 i/s. |
| Electron, huit employés, même crise | 77 i/s en qualité haute. Première image à 2,55 s. |
| Alerte Mac, fenêtre fermée | L’appel de test du serveur a déclenché le son système. Lecture terminée en 3,09 s. Les rappels et le silence nocturne ont été testés sur horloge contrôlée. |
| Téléphone émulé, 390 × 844 | [Quota Claude réellement épuisé](captures/etape2-quota-mobile.jpg), heure de reprise et arrêt d’urgence. |
| Redémarrage et reconnexion | Tests avec SQLite sur disque et WebSocket. Un tour interrompu est marqué à vérifier. Le rattrapage du journal ne rappelle aucun modèle. |
| Six mois | 183 bilans générés. Les trois derniers jours, les semaines du mois, les mois précédents et les décisions actives sont présents sous la limite de 32 000 caractères. La recherche retrouve un fait ancien. |
| Crise, reprise et règles | Les tests injectent un fournisseur contrôlé, y compris une réponse tardive, un silence de deux minutes, trois échecs et une remise à zéro du quota. |
| Tâches | Le test enchaîne deux dossiers au même poste. Le premier `agent.idle` arrive après la dernière fin de tâche. |

Les événements d’un même instant conservent le temps du geste le plus long. Avant cette correction, deux avatars s’approchaient à 24,6 cm dans le test à huit. Le contrôle de distance conserve son seuil de 26 cm.

## Limites des vérifications

- L’accès privé est prévu derrière Tailscale Serve avec une entrée dédiée du trousseau macOS. Aucun changement de réseau, lancement automatique ou accès depuis un téléphone physique n’a été activé. Par défaut, le serveur reste sur la boucle locale. Le mot de passe est facultatif sur le Mac et obligatoire pour l’accès privé à distance.
- Les règles permanentes s’exercent ici sur le partage interne de brouillons. Les connecteurs et l’exécution des dépenses relèvent de l’étape 4. La mémoire hebdomadaire et mensuelle utilise des extraits des bilans.
- Dans la démo, Nora rejoint Samir à 16 h 22 et le tableau à 16 h 41. Le geste accompagne le changement de la pile ou de la page, qui est daté par le journal dès la décision. [Voir les deux trajets](captures/etape2-trajets.mp4).
- Le test de son mesure le lancement et la fin de la lecture locale. L’affichage des bannières natives dépend des autorisations macOS et du mode Concentration.
- L’essai réel porte sur la réunion, les décisions et les demandes. Les interruptions, les reprises de tâches, les règles permanentes et les journées suivantes ont été vérifiées avec un fournisseur de test. L’ordre de parole est planifié par Nora en ouverture, puis le moteur donne priorité aux interventions d’Ayoub.

## Suite prévue

L’étape 3 concerne les companies et les employés. Ayoub a validé le principe du [parcours de création](cahier-des-charges.md#créer-une-company). Le type de projet et son avancement guident les questions et la suggestion d’équipe. Le parcours reste à implémenter.
