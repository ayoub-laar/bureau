# Étape 3.5 · Positionnement et création guidée

**Validée par Ayoub le 21 décembre 2026.**

## Les deux démonstrations

Les projets et leurs données sont inventés. Les propositions viennent de Claude Opus. Les vidéos sont des captures de Bureau sur le Mac, accélérées par endroits, sans son. Les clics de validation concernent uniquement ces essais isolés.

### [Baladog · idée neuve, 1 min 19](captures/etape3-5-idee.mp4)

« Une app pour organiser des promenades entre voisins qui ont un chien. » Sofia propose de tester un quartier, de commencer avec Adam et Mehdi et de viser 200 € par mois au 30 juin 2027. Le plan est accepté tel quel. L’enseigne s’allume et les deux recrues arrivent l’une après l’autre.

La séquence à table utilise le bouton **Fondation** de la frise. Elle rejoue le même journal avec le cadrage corrigé, sans rappeler Claude. La saisie, la validation et l’arrivée de l’équipe ont été filmées en direct.

![Sofia présente son plan à Ayoub. Le tableau est lisible en grand en cliquant dessus.](captures/etape3-5-reunion.jpg)

### [Lune de Lin · produit existant, 1 min 31](captures/etape3-5-existant.mp4)

Le dossier contient une phrase, un lien fictif et un bilan de novembre. La première réponse de Claude a été rejetée. La vidéo montre la réunion en attente, puis le clic sur **Réessayer**. Le moteur n’a lancé aucun autre tour de lui-même.

Nora reprend les 30 commandes à 28 € du bilan. Les 840 € restent déclaratifs. Aucun chiffre d’affaires n’est enregistré. Nora propose 1 200 € par mois au 30 avril 2027. Dans la vidéo, la cible passe à 1 350 € et l’option **Commencer avec la direction seule** est cochée. Le journal conserve la proposition et la décision sur cette version.

![La cible modifiée et l’hypothèse initiale de Nora dans le tableau](captures/etape3-5-modification.jpg)

## Le parcours livré

- Dans **Accueil → + Nouvelle company**, choisir application mobile, SaaS ou boutique, puis idée neuve ou produit existant. L’équipe prend en charge tout le produit. Le **Mode avancé** conserve les sept étapes et les trois modes d’équipe.
- Pour un produit existant, le lien et les documents sont facultatifs. Le lien reste fermé. Les fichiers texte sont conservés dans le journal du jour 0. Le contexte d’un tour reprend au maximum 8 000 caractères de texte, dans l’ordre des documents.
- Avant toute création, Bureau vérifie l’abonnement Claude et ses quotas de cinq heures et de sept jours. Une vérification impossible, un quota épuisé, un usage supplémentaire payant activé ou le serveur d’essai bloquent la création.
- Pendant le formulaire, guidé ou avancé, la scène montre un terrain vide. Les locaux, l’équipe et les bulles de la company précédente disparaissent, et la vignette de l’Accueil n’est pas mise à jour. Les locaux de la nouvelle company ne se construisent qu’à l’arrivée de son journal. Si on ferme le formulaire, la company précédente revient telle quelle.
- La direction rejoint seule les locaux, puis retrouve Ayoub à table. La proposition sépare le point de départ, la stratégie, les postes et leurs raisons, le travail possible immédiatement et les opérations qui attendent un accès.
- **Réglages** permet de changer de structure et d’horaires. Par défaut, Bureau reprend la première structure réelle du registre. À défaut, il crée « Ma micro-entreprise » au nom d’Ayoub, avec l’activité vente pour une boutique et services pour une app ou un SaaS. Les horaires initiaux sont 9 h à 17 h, du lundi au vendredi, heure de Paris.
- **Accepter** ou **Valider ma version** verrouille la cible, la date et la métrique de chiffre d’affaires mensuel prouvé. Seul un connecteur pourra apporter la preuve. Le premier jour commence après la décision, sans autorisation de dépense ni d’accès. Les journées suivantes sont programmées.
- **Demander une autre proposition** nécessite un commentaire et un nouveau tour. Une ancienne version ne peut plus être acceptée. Une interruption laisse le choix de réessayer ou d’abandonner, même après redémarrage. L’abandon supprime la company, ses documents, son journal et sa vignette. Une structure partagée reste en place.

## Contrôles et limites

Les 119 tests passent, dont 11 pour le journal partagé, 32 pour l’interface et la scène, 74 pour le serveur et 2 pour les alertes du Mac. Le contrôle TypeScript, la compilation et les deux modes audio passent également.

Les tests couvrent notamment les réponses périmées, la correction du plan, le commentaire de révision, le refus d’une proposition contenant un secret, la coupure de quota, l’arrêt d’urgence, l’abandon pendant un tour et la reprise du registre depuis le journal. Le test 3D vérifie la présence des deux interlocuteurs à table, le contenu du tableau et l’absence des recrues en remontant avant la décision.

| Essai réel | Résultat |
| --- | --- |
| Baladog | Un tour Claude, 3 111 jetons en entrée et 1 707 en sortie |
| Lune de Lin | Deux tours Claude, dont le premier rejeté. Au total, 6 718 jetons en entrée et 3 029 en sortie |
| Brave en fenêtre, 1 440 × 900, facteur 1,5 | Une première lecture à 30 i/s avec réduction automatique de la qualité. Une seconde à 102–111 i/s en qualité haute, fenêtre au premier plan. Aucun contact avec les portes, glissement des pieds maximal de 0,33 mm |
| Format téléphone, 390 × 844 | Formulaire, refus du serveur d’essai, accès au mode avancé, cadrage de la réunion et lecture du plan vérifiés sur captures |

La cause détaillée de la première réponse invalide de Nora n’est pas connue. Le journal garde le motif générique et la consommation, sans conserver la réponse rejetée. La révision avec commentaire et les pannes de quota ont été vérifiées avec des fournisseurs de test.

Les deux moteurs de démonstration utilisaient des dossiers temporaires. Leur exécution s’est arrêtée après la validation et les arrivées, avant les tours de travail. Aucun tour GPT, aucun connecteur et aucune dépense réelle. Les opérations externes sont prévues à l’étape 4.
