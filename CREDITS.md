# Crédits et licences

Le code de Bureau est sous [licence MIT](LICENSE). Ce fichier note la licence de chaque modèle 3D, son, police et bibliothèque.

## Modèles 3D

Aucun modèle externe. Les figurines, les meubles, la pièce, l'ascenseur, les trophées et les confettis sont générés par le code (`web/src/scene`), à partir de formes simples arrondies. Ce sont des créations originales, sans personnage, logo ni décor repris d'un jeu ou d'une marque.

Les packs Quaternius suggérés dans le cahier des charges ne sont pas utilisés à ce stade.

## Sons

Web Audio synthétise les pas, le clavier, les portes, l’ascenseur, la machine à café, le gong des temps forts, l’alarme de crise, le carillon d’une main levée et le post-it d’une note dans `web/src/scene/sound.ts`. La musique originale de `web/src/scene/music.ts` combine piano électrique, basse, nappe et kalimba avec des variations générées en direct. Aucun enregistrement externe n’est utilisé.

## Textures

Aucune image externe. Le parquet, le clavier et l'écran sont dessinés par le code dans des canvas.

## Polices

| Police | Usage | Auteurs | Licence |
| --- | --- | --- | --- |
| Fredoka | Titres, enseigne 3D | The Fredoka Project Authors (github.com/hafontia/Fredoka-One) | SIL Open Font License 1.1 |
| Nunito | Interface | The Nunito Project Authors (github.com/googlefonts/nunito) | SIL Open Font License 1.1 |

Les deux polices sont embarquées via les paquets `@fontsource/fredoka` et `@fontsource/nunito`. L'enseigne utilise une conversion de Fredoka SemiBold (`web/src/assets/fredoka-600.typeface.json`, produite par `npm run fonts`), qui reste sous la même licence OFL.

## Bibliothèques

| Bibliothèque | Licence |
| --- | --- |
| three.js | MIT |
| React, React DOM | MIT |
| @react-three/fiber, @react-three/drei, @react-three/postprocessing | MIT |
| postprocessing | Zlib |
| n8ao (occlusion ambiante) | ISC |
| three-stdlib, maath | MIT |
| Zustand | MIT |
| Zod | MIT |
| Fastify, @fastify/static, @fastify/compress, @fastify/websocket | MIT |
| ws (WebSocket côté serveur, via @fastify/websocket) | MIT |
| Vite, Vitest | MIT |
| opentype.js (conversion de la police, développement seulement) | MIT |
| Playwright (navigateur de l’équipe) | Apache-2.0 |
| electron-updater (mises à jour), electron-builder (construction) | MIT |
| Electron (client Mac) | MIT |
| Claude Agent SDK | Conditions d’Anthropic, voir le [paquet](https://www.npmjs.com/package/@anthropic-ai/claude-agent-sdk) |
| [Codex](https://github.com/openai/codex), son SDK et son hôte d’outils | Apache-2.0 |
| Prettier (développement seulement) | MIT |

## Programmes livrés avec l’app

La recherche web est assemblée par `scripts/recherche.ts` à partir de versions figées et vérifiées par leur empreinte (`desktop/recherche/`). Elle tourne à part de Bureau, dans son propre processus.

| Programme | Licence |
| --- | --- |
| [sharp-search](https://github.com/Belluxx/sharp-search) 1.2.1, non modifié | MIT |
| [SearXNG](https://github.com/searxng/searxng) 2026.11.23, non modifié, avec son code source complet dans l’app | AGPL-3.0 |
| Python 3.14, par [python-build-standalone](https://github.com/astral-sh/python-build-standalone) | PSF, et MPL-2.0 pour l’assemblage |
| curl_cffi, lxml, Flask, Werkzeug et les autres bibliothèques de `desktop/recherche/requirements.txt` | Celle de chaque paquet, livrée avec lui |
| happy-dom, compilé avec [Deno](https://deno.com) | MIT |

Le client Mac joue « Glass » par le lecteur système de macOS. Ce son appartient à Apple, sous la licence de macOS. Aucun fichier audio Apple n’est redistribué. Les dossiers, les onglets, le parapheur et le tableau sont créés par le code de Bureau.
