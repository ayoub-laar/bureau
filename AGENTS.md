# Bureau : consignes pour les agents

Bureau montre en 3D une entreprise dont tous les employés sont des agents IA. Ayoub en est l'actionnaire et valide chaque étape. L'interface est en français, et on échange avec lui en français.

## À lire avant de travailler

1. `docs/cahier-des-charges.md` : le cahier des charges, à jour de toutes les décisions.
2. Le dernier `docs/etape-N.md` : le bilan de l'étape en cours, qui dit où on en est et ce qui reste à faire. Les bilans précédents ne servent qu'en cas de besoin.
3. `docs/developpement.md` : lancer l'app, la vérifier, l'organisation du dépôt. `README.md` est la vitrine publique : la scène 3D d'abord, le détail technique ailleurs.

## Où on en est

- Étape 0, « la qualité visuelle » : validée par Ayoub le 18 décembre 2026.
- Étape 1, « le bureau complet, sur un faux journal » : validée par Ayoub le 18 décembre 2026 (`docs/etape-1.md`). Les étapes 0 et 1 sont dans `main`.
- Étape 2, « de vraies réunions avec Claude », validée par Ayoub le 19 décembre 2026 (`docs/etape-2.md`). Le moteur n’émet `agent.idle` que s’il n’a aucune tâche à confier à l’employé.
- Étape 3, « companies et employés » : validée par Ayoub le 19 décembre 2026 (`docs/etape-3.md`), dans `main`. Coffret & Co est inventée : la démo et les archives de l’étape 2 dépendent d’une « Structure de démonstration ». Embauche, modification de fiche et départ passent toujours par la validation d’Ayoub, sur une version précise. La V1 ne gère que la micro-entreprise ; les déclarations sont en V2. Pour capturer sans consommer de quota : `PORT=8790 BUREAU_ESSAI=1 BUREAU_DATA=<dossier à part> node server/src/index.ts`, après `npm run build`. Demander à Ayoub avant tout tour réel GPT.
- Étape 3.5, « positionnement et création guidée » : validée par Ayoub le 21 décembre 2026 (`docs/etape-3.5.md`), dans `main`. Une company se crée à partir d’une phrase et d’un type de produit. La direction propose nom, objectif et équipe en réunion de fondation, et Ayoub valide une version précise. Le mode avancé reste disponible. L’équipe fait tourner tout le produit en autonomie. **Sans IA ou sans quota, rien n’est créé et aucun substitut n’est proposé**, y compris sur le serveur d’essai. Le moteur attend l’acceptation avant `day.started` et toute tâche.
- Étape 4, « agir dans le monde réel » : validée par Ayoub le 22 décembre 2026 (`docs/etape-4.md`), dans `main`. Plan validé le 21 décembre 2026 : A passerelle, coffre et recherche web ; B navigateur piloté ; point d’étape ; C catalogue de services et TikTok Shop ; D capteurs et vraies ventes. Les quatre lots sont faits. Le capteur des ventes (`server/src/sensors.ts`) relève TikTok Shop sans modèle ; le journal est le seul registre, et aucune donnée d’acheteur n’y entre. `server/src/__tests__/fake-shop.ts` est la fausse boutique des tests et des démonstrations. Les employés gèrent TikTok Shop par l’API officielle (`server/src/connectors/tiktok-shop.ts`), la voie normale. TikTok interdit d’automatiser ses sites : le navigateur y est fermé par défaut, et le titulaire peut l’ouvrir en acceptant le risque (décidé le 22 décembre 2026). Aucun déguisement ni contournement de vérification. L’adaptateur n’a pas encore été essayé sur une vraie boutique, car aucune n’est encore activée : c’est la première tâche de la suite. La première vraie company sera une boutique TikTok Shop, sur le long terme (contexte privé dans `CLAUDE.local.md`, hors de git). L’utilisateur ne voit jamais le mot MCP : catalogue de services et bouton « Connecter », ajout par adresse seulement en mode avancé. Rester sur l’outil : pas de conseil business ni de calendrier pour la boutique.
- **Étape 5, « sept jours en autonomie » : en cours** (`docs/etape-5.md`). Lots : A installation et mises à jour (codé) ; B inscription TikTok en vrai ; C expéditions, retours, messages ; D les sept jours. Le Mac visé est un MacBook Pro Intel de 2018 : tout doit exister en `darwin-x64`, sans Docker, sans ChatGPT ni outil installé. Chaque version sort pour Intel **et** puce Apple, jamais une seule des deux (décidé le 23 décembre 2026). Construction : `scripts/app.ts` ; publication : `scripts/publier.ts` et `scripts/puces.ts` ; copies des données : `server/src/backup.ts` ; mises à jour : `desktop/updates.mjs`. recherche web livrée avec l’app : `scripts/recherche.ts` et `desktop/recherche/`, performante et sans quota, c’est une exigence d’Ayoub. Dans les textes, écrire « l’actionnaire », jamais un prénom.
- Déploiement : pas de VPS avant la fin de l'étape 5. Le développement se fait sur le Mac d'Ayoub. Le premier essai réel (étape 5) se fait sur un autre Mac, chez une personne non technique, avec son abonnement Claude, par une installation simple ; les corrections lui arrivent par mise à jour (décidé le 22 décembre 2026). **Une mise à jour ne casse jamais une company existante** : ne jamais retirer ni durcir un événement ou un champ déjà publié, ni modifier un échantillon de `server/src/__tests__/versions/`. Le but est une micro-startup autonome : l'équipe mène chaque démarche et n'appelle un humain que lorsqu'il le faut. Garder le moteur séparé de l'interface (WebSocket), pour pouvoir le déplacer plus tard sur un serveur (voir « Déploiement » dans le cahier des charges).

## Dépôt public

Le code est public. Aucun secret, e-mail, nom de tiers, société ou détail de vie privée dans un fichier suivi, un message de commit ou une capture. `main` local garde l’historique complet et ne se pousse jamais tel quel : `npm run pousser -- "message"` contrôle le contenu, puis envoie un instantané.

- **`npm run pousser` est la seule façon d’envoyer du code.** Jamais de `git push` : ni branche, ni tag, ni `--all` ou `--mirror`, ni vers une adresse écrite à la main. Les branches et les références locales contiennent le même historique privé que `main`.
- L’adresse d’envoi d’`origin` est volontairement invalide. Ne pas la « réparer ».
- Si le contrôle refuse l’envoi, corriger le contenu. Ne pas contourner le script, ni retirer un motif de `.prive`.
- La règle vaut aussi pour tout ce qui est publié hors du code : notes de version, fichiers joints, tickets, captures et vidéos.

## Règles de travail

Elles viennent de la section « Consignes pour l'agent de développement » du cahier des charges.

- Les étapes se font dans l'ordre. Chacune se termine par une démonstration et l'accord d'Ayoub avant de passer à la suivante.
- Avant de coder une étape, proposer un plan court et signaler ce qui est ambigu ou risqué.
- Juger la scène sur des captures et des vidéos réelles, pas seulement sur le code : `node scripts/capture.ts`, avec `HEADED=1` pour mesurer les images par seconde dans une vraie fenêtre.
- Vérifier la documentation actuelle du Claude Agent SDK, du SDK de Codex, de Playwright et des serveurs MCP avant de les utiliser.
- Noter la licence de chaque modèle 3D, son et police dans `CREDITS.md`.
- Ne jamais présenter une fonction simulée comme réelle : la marquer « Démo ».
- Quand une décision modifie le cahier des charges, modifier directement `docs/cahier-des-charges.md`. Pas de fichier d'évolutions à part : git garde l'historique.
- Relire la section « Sécurité » du cahier des charges avant de brancher Claude ou GPT, les connecteurs ou le navigateur. L'app n'est jamais exposée sur l'internet public, et aucun mot de passe ni code n'est demandé, journalisé ou transmis au modèle.

## Vérifier avant de rendre

```bash
npm run typecheck
npm test
npm run build
npm run test:sound   # avec le serveur de dev lancé (npm run dev : serveur du journal + interface)
```
