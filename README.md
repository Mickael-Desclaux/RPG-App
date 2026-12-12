# RPG-App

App compagnon pour un jeu de rôle de science-fiction. La MJ pilote l'app depuis une console web, les joueurs l'utilisent sur leur téléphone (PWA). Le serveur tourne sur le PC de la MJ et est exposé en HTTPS via Tailscale Funnel.

- [Brief](docs/brief.md) : fonctionnalités, stack, contraintes, direction artistique.
- [Roadmap](ROADMAP.md) : les tickets dans l'ordre, un par session.
- [Lancer une partie](docs/session.md) : Tailscale Funnel, veille du PC, installation sur les téléphones.

## Démarrage

Prérequis : Node 22.18+ et pnpm via corepack (`corepack enable`).

```sh
pnpm install
pnpm typecheck
pnpm lint
pnpm test
```

## Lancer une partie

```sh
pnpm session
```

La commande rebuild si les sources ont changé, démarre le serveur et affiche l'URL joueurs avec un QR code, puis l'URL de la console MJ. Ctrl-C arrête la partie. L'URL vient de `PUBLIC_URL` dans le `.env` (l'URL Tailscale Funnel) ; voir `.env.example`. La mise en place de Tailscale Funnel et le déroulé complet d'une partie sont dans [docs/session.md](docs/session.md).

## Développement

En développement, `pnpm dev` lance l'API et les deux fronts avec rechargement à chaud :

- joueurs : http://localhost:5173
- console MJ : http://localhost:5174/gm/

Les fronts relaient `/api` et `/socket.io` vers l'API (port `PORT` du `.env`, 3000 par défaut).

Pour tout servir sur le seul port de l'API, comme en session :

```sh
pnpm build
pnpm --filter @rpg/api start
```

- joueurs : http://localhost:3000/
- console MJ : http://localhost:3000/gm

Le port est `PORT` du `.env` (3000 par défaut). L'API sert `apps/player/dist` et `apps/gm/dist` ; sans build, `/` et `/gm` répondent 404.
