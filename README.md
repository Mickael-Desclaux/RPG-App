# RPG-App

App compagnon pour un jeu de rôle de science-fiction. La MJ pilote l'app depuis une console web, les joueurs l'utilisent sur leur téléphone (PWA). Le serveur tourne sur le PC de la MJ et est exposé en HTTPS via Tailscale Funnel.

- [Brief](docs/brief.md) : fonctionnalités, stack, contraintes, direction artistique.
- [Roadmap](ROADMAP.md) : les tickets dans l'ordre, un par session.

## Démarrage

Prérequis : Node 22.18+ et pnpm via corepack (`corepack enable`).

```sh
pnpm install
pnpm typecheck
pnpm lint
pnpm test
```

En développement, `pnpm dev` lance l'API et les deux fronts avec rechargement à chaud :

- joueurs : http://localhost:5173
- console MJ : http://localhost:5174

Les fronts relaient `/api` et `/socket.io` vers l'API (port `PORT` du `.env`, 3000 par défaut).
