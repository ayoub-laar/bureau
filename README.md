<h1><img src="desktop/icon.png" width="40" height="40" alt="" align="absmiddle"> Bureau</h1>

**Une entreprise dont tous les employés sont des agents IA, et que tu regardes travailler en 3D.**

<a href="https://github.com/ayoub-laar/bureau/releases/latest"><img src="docs/captures/bureau.webp" width="100%" alt="Le bureau en 3D : l’équipe travaille, se réunit, court en réunion de crise, fête sa première vente sous les confettis, rentre le soir et revient le matin"></a>

<p align="center"><sub>Démo : une journée de Coffret & Co, une entreprise inventée, filmée dans l’app.</sub></p>

<p align="center"><a href="https://github.com/ayoub-laar/bureau/releases/latest"><b>⬇ Télécharger pour Mac</b></a> · puce Apple ou Intel, macOS 13 ou plus récent</p>

Tu décris ton idée en une phrase. La direction te propose un nom, un objectif et une équipe, en réunion. Tu valides, et l’équipe se met au travail : elle cherche sur le web, utilise un navigateur, se réunit et décide. Tout ce que tu vois dans la scène vient du journal de l’entreprise.

<table>
<tr>
<td width="50%"><img src="docs/captures/readme-crise.jpg" alt="L’équipe et l’actionnaire autour de la table, sous une lumière rouge"><br><b>Convoque une réunion de crise.</b> Toute l’équipe lâche son poste et te rejoint.</td>
<td width="50%"><img src="docs/captures/readme-postes.jpg" alt="Hugo et Inès à leur poste, la directrice dans son bureau vitré"><br><b>Chacun a son rôle, son humeur et son modèle.</b> Claude ou GPT, affiché sur sa pastille.</td>
</tr>
<tr>
<td width="50%"><img src="docs/captures/readme-interface.jpg" alt="L’interface complète : la scène, le panneau de ce qui a été fait et la frise de la journée"><br><b>Vérifie ce qui a été dit, décidé et fait.</b> La frise du bas rejoue n’importe quel moment.</td>
<td width="50%"><img src="docs/captures/readme-nuit.jpg" alt="Le bureau de nuit, la directrice s’en va"><br><b>La lumière suit l’heure.</b> Le soir, l’équipe éteint et rentre.</td>
</tr>
</table>

En vidéo : [partir d’une idée](docs/captures/etape3-5-idee.mp4) · [partir d’un produit existant](docs/captures/etape3-5-existant.mp4) · [un employé dans son navigateur](docs/captures/etape4-navigateur.mp4)

## Installer

1. Télécharger la [dernière version](https://github.com/ayoub-laar/bureau/releases/latest), pour puce Apple ou pour Intel.
2. Ouvrir le fichier et glisser Bureau dans Applications.
3. Se connecter à son abonnement ChatGPT ou Claude. Un seul suffit.

Rien d’autre à installer. Les mises à jour arrivent toutes seules.

## Tu gardes la main

- **Tu décides de ce qui part.** Dans un service connecté, chaque écriture attend ta validation, avec l’appel exact. Sur le web, l’équipe lit seulement, tant que tu n’as pas ouvert un site.
- **Tes données restent sur ton Mac**, dans un journal local. Ce que les employés lisent et écrivent passe par Claude ou ChatGPT, avec ton abonnement.
- **Pas de facture surprise.** Bureau refuse les clés API et l’usage supplémentaire payant. Quota épuisé, les employés dorment.

## Où en est le projet

La création guidée, les réunions, la recherche web, le navigateur et les services connectés fonctionnent. TikTok Shop est branché, mais n’a pas encore été essayé sur une vraie boutique. Prochaine étape : sept jours en autonomie ([bilan en cours](docs/etape-5.md)).

## Lancer depuis le code

Avec Node.js 24 :

```bash
npm install
npx playwright install chromium   # navigateur piloté des employés
npm run dev                       # puis ouvrir http://127.0.0.1:5173
```

**Un seul abonnement suffit**, ChatGPT avec accès à Codex ou Claude. Connecte ton compte dans **Réglages → Abonnements IA**. Avec les deux comptes, tu peux choisir une équipe mixte, ChatGPT seul ou Claude seul à la création de chaque company.

Le fonctionnement détaillé, l’organisation du dépôt, les vérifications et la publication sont dans [docs/developpement.md](docs/developpement.md). Toutes les décisions sont dans le [cahier des charges](docs/cahier-des-charges.md).

## Licence

[MIT](LICENSE). Les polices et bibliothèques gardent la leur : voir [CREDITS.md](CREDITS.md).
