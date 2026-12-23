# Étape 4 · Agir dans le monde réel

**Validée par Ayoub le 22 décembre 2026.** Les quatre lots sont codés. TikTok Shop n’a pas encore été essayé sur une vraie boutique.

## Le plan validé

Ayoub a validé le plan le 21 décembre 2026, avec trois décisions reportées dans le cahier des charges.

1. La recherche web passe par sharp-search, auto-hébergé dans Docker, au lieu d’Exa.
2. L’utilisateur ne voit jamais le mot MCP. Un catalogue de services propose un bouton « Connecter ». L’ajout par adresse reste dans le mode avancé.
3. La première vraie company sera une boutique TikTok Shop de décoration. Elle tournera sur le long terme, avec des points d’étape.

| Lot | Contenu | État |
| --- | --- | --- |
| A | Passerelle, coffre et recherche web | Fait |
| B | Navigateur piloté et prise en main | Fait |
| C | Catalogue de services et TikTok Shop par l’API officielle | Codé. TikTok Shop reste à essayer sur une vraie boutique |
| D | Capteurs, ventes prouvées et bilan | Codé. Vérifié contre une fausse boutique seulement |

## La démonstration

### [Prise en main du navigateur de Nora, 43 s](captures/etape4-navigateur.mp4)

La vidéo a été tournée sur le serveur d’essai, sans modèle et sans quota. La company « Lanternes Essai » est inventée.

1. Nora ouvre une page publique fixe avec son navigateur. Cette page est l’unique geste prévu pour l’essai, et elle apparaît en direct sur l’écran 3D de Nora.
2. Ayoub prend la main. Le bandeau « Ayoub a la main » s’affiche et Nora cesse de taper.
3. Dans la fenêtre du navigateur, Ayoub saisit une adresse, clique dans la page et la fait défiler.
4. Il rend la main en laissant un mot.

Les cookies refusés lors d’une prise précédente sont restés dans le profil.

![Nora devant la page, pendant qu’Ayoub a la main](captures/etape4-prise-en-main.jpg)

![La fenêtre du navigateur, pendant la prise en main](captures/etape4-navigateur.jpg)

## Ce qui est livré

**Passerelle (lot A).**
- Une tâche est une vraie session de travail, avec des outils. Claude et GPT reçoivent les mêmes outils, par la même passerelle.
- Chaque appel s’affiche sur l’écran du poste. Le site lu apparaît dans la barre d’adresse et sur la pastille.
- Les pages réellement lues sont jointes au brouillon, dans « Fait ».
- Un tour fait 8 appels de recherche ou de lecture au plus. Une même lecture n’est pas refaite dans le tour, et une page rendue au modèle compte 6 000 caractères au plus.
- Le contenu du web est présenté au modèle comme une donnée non fiable. Les clés et jetons reconnaissables sont masqués.

**Recherche web.**
- sharp-search tourne dans un conteneur verrouillé : disque en lecture seule, aucun privilège, mémoire bornée.
- L’image est figée par son empreinte, et ses replis qui se font passer pour Slack ou iMessage sont coupés.
- Le service ne s’annonce « Disponible » qu’après une vraie recherche d’essai. Si ses outils changent, il se coupe.
- Une panne ou l’absence de Docker le rend « Indisponible », et une nouvelle vérification a lieu au plus une fois par minute.

**Coffre.**
- Chaque secret est chiffré en AES-256-GCM et lié à sa place (propriétaire, connecteur, nom).
- La clé principale est rangée dans le trousseau du Mac, sans passer en argument ni dans l’environnement.
- La passerelle masque les secrets d’une company dans tout ce que rend un service. L’abandon d’une company efface ses secrets.

**Navigateur piloté (lot B).**
- Chaque company a son propre Chromium de Playwright, avec son profil. La session survit à la fermeture du navigateur.
- L’employé dispose de six outils : ouvrir, lire, cliquer, saisir, choisir et revenir. Il fait au plus 20 gestes par tour.
- Le serveur applique le mode du site à chaque geste :
  - **Lecture seule**, pour un site non listé : l’employé suit les liens et utilise la recherche du site.
  - **Assisté** : l’employé prépare. Les boutons qui engagent la company et la validation d’un formulaire restent à Ayoub.
  - **Automatique** : l’employé peut tout faire, sauf saisir un secret.
  - **Interdit** : rien n’est possible.
- Un agent ne remplit jamais un champ de mot de passe ni de code.

**Connexion et prise en main.**
- Sur un site listé, une page de connexion ou une vérification anti-robot affiche un cadenas sur l’employé. Il s’arrête, et la tâche reste ouverte.
- Ayoub peut prendre la main depuis la demande, depuis le bandeau ou depuis la fiche de l’employé.
- Le journal note `control.taken` et `control.returned`, sans rien de ce qu’Ayoub a fait. Rendre la main termine la connexion et débloque la tâche.
- L’arrêt d’urgence ferme le navigateur.

**Scène.**
- L’employé dont Ayoub a la main revient à son poste et regarde son écran.
- L’écran 3D affiche la page en direct. En replay, il affiche le titre et le site notés dans le journal.
- La journée de démonstration contient maintenant cette prise en main.

**Réglages.**
- La section **Moteur → Services** indique l’état de la recherche web.
- La section **Moteur → Sites du navigateur** fixe le mode de chaque site.

## Lot C : les services

### [Brancher un service et valider un appel, 46 s](captures/etape4-services.mp4)

Tournée sur le serveur d’essai : les réponses de Nora sont écrites d’avance, le service DeepWiki est réel. Ayoub le connecte, active ses outils, puis valide une question que Nora lui soumet. Le serveur l’exécute et la réponse arrive dans « Fait ». L’attente du milieu est coupée.

![L’appel exact, avant l’accord](captures/etape4-appel-exact.jpg)

![Le catalogue de services](captures/etape4-catalogue.jpg)

Le détail du fonctionnement est dans le cahier des charges, section « Connecteurs ».

### TikTok Shop

Ayoub veut que les employés gèrent la boutique. Trois voies ont été comparées le 22 décembre 2026.

| Voie | Verdict |
| --- | --- |
| **API officielle (Partner API)** | Retenue. TikTok prévoit un profil de développeur interne et une app privée pour sa propre boutique |
| Navigateur piloté | Écarté : les [règles d’usage vendeurs](https://seller-fr.tiktok.com/university/essay?knowledge_id=8793618300307216&identity=1) (point 2.1 pp) interdisent tout accès automatisé sans accord écrit |
| Bibliothèque non officielle | Écartée : même interdiction, et elle demanderait la session du compte principal |

L’adaptateur propose 14 outils, 7 en lecture et 7 en écriture. Chaque écriture attend l’accord d’Ayoub sur l’appel exact. Un produit naît en brouillon, et sa publication est une demande à part.

**Ce qui est vérifié** : 10 tests contre une fausse API qui recalcule chaque signature, et la forme des réponses d’erreur des vrais serveurs avec de faux identifiants.

**Ce qui ne l’est pas, faute de boutique** :
- l’adresse de retour en `http://127.0.0.1` : si TikTok la refuse, il faudra en déclarer une autre et coller l’adresse obtenue ;
- la version de l’arbre des catégories pour la France, sur laquelle deux pages de TikTok se contredisent ;
- la publication d’un brouillon par une modification sans autre changement ;
- le délai d’inscription : une source parle de 2 à 3 jours ouvrés, une autre de 5.

**Défauts trouvés à la relecture, corrigés et testés :**
- une réponse perdue était notée « refusé », alors que l’action avait pu avoir lieu ;
- un résultat contenant un mot filtré, comme « code : 1234 », faisait passer une réussite pour un échec ;
- une commande refusée pendant un appel laissait l’exécution ouverte ;
- un outil coupé après la demande pouvait encore s’exécuter ;
- un lien ou une redirection pouvait mener l’employé vers le Mac ou le réseau local.

## Lot D : les capteurs

### [La première vente, 36 s](captures/etape4-vente.mp4)

Tournée sur le serveur d’essai, avec une **fausse boutique** : les commandes sont inventées et marquées « [Essai] ». Le relevé, le calcul et la scène sont ceux de la vraie app.

1. Une commande est payée. Le serveur la relève, le gong sonne et l’équipe applaudit.
2. Ayoub ouvre le tableau de la direction et lit les résultats.
3. Une deuxième vente et un remboursement de 10 € arrivent. Le chiffre se corrige.

![La première vente](captures/etape4-premiere-vente.jpg)

![Les résultats, après une deuxième vente et un remboursement](captures/etape4-resultats.jpg)

**Le relevé.**
- Le serveur interroge TikTok Shop toutes les 5 minutes, bureaux ouverts ou fermés, sans modèle ni quota. « Relever maintenant » le lance tout de suite.
- Après une coupure du Mac, il reprend où il s’était arrêté. Chaque commande ne compte qu’une fois : c’est le journal qui fait foi.
- Pause et arrêt d’urgence le suspendent. Une panne ne met jamais le moteur en pause, et l’écran dit de quand date le dernier relevé.
- Aucun nom, adresse, e-mail ou message d’acheteur ne sort de l’adaptateur.

**Ce qui compte comme une vente.**
- Une commande payée, une fois passé le délai pendant lequel l’acheteur peut annuler seul. Le gong peut donc sonner un peu après l’achat.
- Ni les échantillons, ni les remplacements, ni les ventes d’avant la connexion.
- Une annulation ou un remboursement se déduit à sa date, par un nouvel événement, `revenue.refunded`.
- Le montant est celui payé par l’acheteur. Les remises offertes par TikTok n’y figurent pas : il faut vérifier le relevé de TikTok avant de déclarer.

**Les temps forts.**
- Première vente, puis 10, 50, 100, 500 et 1 000 ventes, et l’objectif du mois atteint.
- Une vente faite la nuit est comptée tout de suite, et fêtée quand l’équipe arrive.
- Si la boutique vendait déjà avant Bureau, le trophée dit « Première vente avec Bureau ».

**Où le lire.**
- Le tableau de l’objectif, dans le bureau de la direction, affiche le montant du mois. Un clic ouvre « Résultats » : chiffre, ventes, remboursements, commandes à expédier, retours à traiter et messages sans réponse.
- « Fait » liste chaque vente avec sa preuve. « Pendant ton absence » résume les gains et ce qui attend dans la boutique.
- Chaque employé reçoit ces chiffres dans son contexte, avec la consigne de n’en annoncer aucun autre.

**Défaut trouvé à la relecture, corrigé et testé :** si le capteur et un employé appelaient TikTok au même moment, le second renouvellement du jeton pouvait couper la connexion.

**Pas encore vérifié, faute de boutique :**
- les noms exacts des états sur de vraies commandes, et le code d’erreur d’un droit manquant (105005), trouvé chez des développeurs et absent de la documentation lue ;
- l’obtention du droit « Customer Service » pour une app privée. Sans lui, les ventes comptent, mais les messages sans réponse ne sont pas suivis, et l’écran le dit.

## Où en sont les critères de l’étape

| Critère du cahier | État |
| --- | --- |
| Brancher un service en un clic, sans adresse ni mot technique | Fait avec DeepWiki. Un service avec compte reste à essayer |
| Ajout par adresse en mode avancé, outils classés et coupés, outil modifié recoupé | Fait, par des tests |
| Un employé demande un service ; une API non couverte devient une demande de développement | Fait, par des tests |
| Plan d’accès dans la demande de budget | Fait |
| Un connecteur ne sort pas de sa boutique ou de son compte | Fait pour TikTok Shop. **Reste à faire** pour les services MCP |
| Une vente relevée sans modèle déclenche le temps fort | Fait contre une fausse boutique |
| Une publication attend l’accord, même si l’agent affirme l’avoir | Fait, par des tests |
| Un message client sans suite est signalé | Fait contre une fausse boutique, si le droit est accordé |
| Session conservée après redémarrage, reprise après connexion | Fait, par des tests. La double authentification réelle reste à essayer |
| Aucun secret dans le journal ni les prompts ; un secret collé est bloqué, avec le bon bouton | Fait |
| Une page piégée ne déclenche aucune action | Fait, par des tests |
| Campagne publicitaire en pause et plafonnée | **Pas fait** : Meta Ads n’est pas branché |
| Rien n’est présenté comme disponible sans essai réussi | Fait : TikTok Shop affiche « pas encore essayé avec Bureau » |

## Contrôles

- Les 172 tests passent : 11 pour le journal partagé, 32 pour l’interface et la scène, 129 pour le serveur. Les deux tests des alertes du Mac, le contrôle TypeScript, la compilation et les deux modes audio passent aussi.
- Les nouveaux tests couvrent la classification des outils, le masquage des secrets, le refus des adresses locales et le conteneur verrouillé.
- Ils vérifient aussi la page piégée, une publication affirmée « déjà validée » et le coffre.
- Les tests du navigateur passent sur de vraies pages locales : modes de chaque site, champ de mot de passe, connexion, anti-robot, prise en main, session conservée et arrêt d’urgence.

| Essai réel | Résultat |
| --- | --- |
| sharp-search, conteneur verrouillé | Démarrage en 0,4 s, recherche en 2 à 3 s, lecture d’une page en 0,5 s. Conteneur retiré à la fermeture |
| Un tour de travail réel de Lila (Claude Sonnet 5.5), hors company | 2 recherches et 6 lectures en 20 s. 59 100 jetons en entrée et 2 027 en sortie. Brouillon sourcé, sans prix inventé |
| Second tour réel de Lila (Claude Sonnet 5.5), hors company | 9 s, 14 667 jetons en entrée et 905 en sortie. Elle ouvre une page et relève un prix, TikTok lui est refusé, sa question à DeepWiki attend l’accord puis le serveur l’exécute. Elle n’a ni cliqué ni saisi |
| DeepWiki, service public sans compte | Connexion, classement des 3 outils, lecture et appel validé |
| Stripe et Sentry | Inscription automatique de Bureau acceptée et page d’autorisation obtenue. Connexion à un compte non essayée |
| Navigateur, Playwright 1.66 | Lancement en 3 s. Images de 960 × 600 d’environ 32 Ko, au plus 4 par seconde |

La jauge de cinq heures est passée de 28,4 % à 31 % pendant le tour de Lila. Cette mesure inclut aussi la session de développement en cours : elle ne mesure pas le tour seul. Lila a relu deux fois deux des pages. La passerelle évite maintenant ces doublons.

Aucun tour GPT n’a été lancé, et aucun compte n’a été connecté. Les clics et la saisie dans le navigateur ne sont vérifiés que par les tests, pas encore par un vrai modèle. Aucune dépense n’a eu lieu.

## Limites connues

- La liste des boutons qui engagent est une liste de mots, en français et en anglais. Elle est volontairement large, mais un site peut nommer autrement un bouton de publication. Sur un compte dont dépend l’activité, le mode reste Assisté.
- Un profil par company. Deux comptes d’un même site demanderont un profil par compte.
- Les images du navigateur ne sont pas conservées : le replay montre le titre et le site de la page, pas la page elle-même.
- La recherche web exige Docker. Le `.dmg` de l’étape 6 devra prévoir une solution sans Docker.

- Les noms et les adresses postales des clients ne sont pas masqués, seulement les e-mails, téléphones et IBAN.
- Facebook : Meta interdit aussi l’accès automatisé (voir « Cas de Facebook »). Le mode Assisté du cahier prévoit encore que l’employé ouvre la page : à revoir avant de s’en servir.

## Ce qui reste après l’étape 4

1. **TikTok Shop sur une vraie boutique**, dès que l’app du Partner Center existe : connexion, brouillon, publication, puis premier relevé.
2. **Meta Ads**, seulement si la boutique fait de la publicité.
3. **Services MCP** : essai avec un compte de Stripe, Sentry ou GitHub, ressource fixée par connexion, droits d’outils par employé, capteur Stripe. Utiles pour un SaaS ou une app, pas pour la boutique.
4. **Clics et saisie dans le navigateur** par un vrai modèle.
