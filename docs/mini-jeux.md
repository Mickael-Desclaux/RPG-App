# Ajouter un jeu

Un jeu est un module identifié par une clé (`keypad`). Les fichiers de `content/minigames/` y font référence par leur champ `game`. Un jeu s'écrit en trois fichiers, tous typés contre le même registre. Tant qu'un des trois manque, `pnpm typecheck` échoue et nomme la clé.

1. Écris le contrat public dans `packages/shared/src/games/<jeu>.ts`, puis ajoute-le au registre `games` de `packages/shared/src/games/index.ts`.
   - `input` : le schéma zod de ce que le joueur envoie.
   - `view` : le schéma zod de ce que le joueur a le droit de voir.

   Ce fichier part dans l'app joueur. N'y mets ni secret ni règle.
2. Écris les règles dans `apps/api/src/games/<jeu>.ts` avec `defineGame("<jeu>", { … })`, puis ajoute le module à `serverGames` dans `apps/api/src/games/index.ts`.
   - `config` : le schéma du champ `config` des fichiers de contenu. Il peut contenir des secrets.
   - `state` : le schéma de l'état d'un joueur, enregistré dans la session sous `data/`.
   - `init(config)` : l'état de départ.
   - `play(config, state, input, random)` : le nouvel état et `summary`, une ligne en français pour le journal de la MJ. Utilise `random()` plutôt que `Math.random()` pour le hasard, afin de pouvoir le tester.
   - `view(config, state)` : ce que voit le joueur. Le serveur filtre le résultat avec le schéma `view` partagé avant de l'envoyer.
3. Écris l'écran dans `apps/player/src/games/<Jeu>.tsx`, puis ajoute-le à `gameComponents` dans `apps/player/src/games/index.ts`. Le composant reçoit `title`, `view`, `connected` et `play(input)`. `play` renvoie une promesse rejetée si le serveur refuse la saisie.

Le serveur vérifie que le joueur a bien ce mini-jeu débloqué et que la saisie respecte `input`. Ensuite il enregistre le nouvel état et inscrit la partie au journal.
