# Brief projet — App compagnon pour JDR science-fiction

## Contexte

Application compagnon pour un jeu de rôle sur table de **science-fiction dans un futur lointain**. La MJ (moi) pilote l'app en direct pendant les sessions depuis une console web ; les joueurs l'utilisent sur leur téléphone (Android et iPhone).

L'app est une **PWA** (installée via « Ajouter à l'écran d'accueil ») pour éviter les stores et le compte Apple Developer payant. Pas d'app native.

L'app **n'est pas déployée** : elle tourne sur **mon PC** (celui qui a le repo), allumé pendant chaque session. Objectif : zéro frais d'hébergement et zéro maintenance de serveur. Voir [Exécution locale](#exécution-locale).

## Fonctionnalités

### 1. « IA » de bord simulée

- Ce n'est **pas** une vraie IA : c'est la MJ qui contrôle tous les textes.
- La MJ déclenche depuis sa console : des répliques **pré-écrites** (bibliothèque de textes, rangées par scénario/scène) ;
- Le téléphone **lit le texte à voix haute** (haut-parleur) et l'affiche à l'écran (effet machine à écrire).
- Ciblage : tous les joueurs, un groupe, ou un seul joueur.
- V1 : Web Speech API (`speechSynthesis`), voix française. Plus tard : TTS serveur (Piper) + effet audio robotique (ffmpeg), fichiers audio servis par l'API.

### 2. Mini-jeux

- **Sur mesure** : chaque mini-jeu a sa propre interface, son design et ses règles. On les développe au fur et à mesure du scénario, codés en React (ou embarqués en iframe, voir l'étape 7).
- Leur issue n'est **pas forcément réussite ou échec** : un code à saisir, un ordinateur simulé qui répond selon ce que tape le joueur, un jeu de casino avec du hasard…
- Les règles et les secrets restent sur le serveur. Le téléphone n'envoie que les actions du joueur et ne reçoit que ce qu'il a le droit de voir. L'état de chaque partie est conservé par joueur.
- La MJ **débloque/verrouille** les mini-jeux depuis sa console et suit les parties en temps réel (chaque action du joueur, résumée par le jeu).

### 3. Prise de notes libre

- Notes personnelles de chaque joueur, texte libre.
- Stockage **local** (IndexedDB via Dexie), fonctionne hors ligne.
- Synchronisation serveur : hors scope V1.

### 4. Notifications déclenchées par la MJ

- **App ouverte** : événement Socket.IO → alerte in-app stylisée (son + vibration si dispo).
- **App en arrière-plan / fermée** : Web Push (`web-push` côté Nest, clés VAPID, Push API dans le service worker).

### 5. Console MJ

- App web séparée (desktop/tablette).
- Vue des joueurs connectés, bibliothèque de répliques, saisie libre, envoi de notifications, gestion des mini-jeux, journal des événements de la session.

## Stack

| Partie         | Techno                                                                  |
| -------------- | ----------------------------------------------------------------------- |
| Monorepo       | pnpm workspaces, TypeScript strict partout                              |
| App joueurs    | Vite + React + `vite-plugin-pwa`                                        |
| Console MJ     | Vite + React                                                            |
| Backend        | NestJS + `@nestjs/websockets` (Socket.IO)                               |
| Types partagés | package `shared` (événements, DTOs)                                     |
| Notes          | Dexie (IndexedDB)                                                       |
| Push           | `web-push`                                                              |
| Style          | CSS (variables, keyframes) — pas de framework UI lourd                  |
| Hébergement    | Local, sur le PC de la MJ — HTTPS via Tailscale Funnel (gratuit)        |
| Persistance    | Fichiers locaux (JSON ou SQLite) dans un dossier `data/` ignoré par git |

Je préfère garder le front et l'API bien séparés (pas de Next.js).

## Structure

```
jdr-app/
├── apps/
│   ├── player/    # PWA joueurs
│   ├── gm/        # console MJ
│   └── api/       # NestJS
└── packages/
    └── shared/    # types des événements Socket.IO, DTOs, constantes
```

## Exécution locale

### Principe

- Un **seul process** : l'API Nest sert aussi les builds statiques de `player` et `gm` (`@nestjs/serve-static`), par exemple `/` pour les joueurs et `/gm` pour la console. Le code front et API reste séparé ; seul le service des fichiers est commun.
- Une **seule origine** (même domaine, même port) → un seul certificat, pas de CORS, Socket.IO sur la même URL.
- Une commande pour lancer une session : `pnpm session` → build si besoin, démarre le serveur, affiche l'URL joueurs + un **QR code** dans le terminal.
- En développement, `pnpm dev` garde les serveurs Vite séparés (HMR), avec un proxy vers l'API.

### HTTPS sans déploiement

HTTPS reste obligatoire (service worker, installation PWA, Web Push). Un téléphone qui ouvre `http://192.168.x.x` n'est pas en « contexte sécurisé » : seul `localhost` est exempté, et seulement sur le PC lui-même.

**Choix retenu : Tailscale Funnel** (offre gratuite).

- `tailscale funnel 3000` expose le serveur local sur une URL **HTTPS fixe** du type `https://mon-pc.<tailnet>.ts.net`, avec un vrai certificat.
- Les joueurs **n'ont rien à installer** (hormis la PWA) : l'URL est publique, ça marche en Wi-Fi comme en 4G.
- L'URL est **stable d'une session à l'autre**. C'est indispensable : une PWA installée, ses notes (IndexedDB) et son abonnement push sont liés à l'origine. Si l'URL change, les joueurs doivent réinstaller l'app et perdent leurs notes.
- WebSocket supporté.
- Inconvénient : il faut une connexion internet, et le trafic passe par les relais Tailscale (latence légère, sans conséquence ici).

**Alternatives écartées :**

- _Certificat local (mkcert) + IP du réseau local_ : fonctionne hors ligne, mais il faut installer et approuver une autorité de certification sur **chaque téléphone** (fastidieux sur iOS), l'IP doit être fixe (bail DHCP réservé), et le push iOS dans ce cas n'est pas garanti.
- _Cloudflare Quick Tunnel_ (`trycloudflare.com`) : gratuit, mais l'URL change à chaque lancement → perte des installations et des notes.
- _Nom de domaine perso + Let's Encrypt (DNS-01) pointant sur l'IP locale_ : trafic 100 % local avec un vrai certificat, mais le domaine coûte environ 10 €/an. À garder en réserve si Funnel pose problème.

### Données persistées entre deux sessions

Le serveur s'arrête entre deux parties : tout ce qui doit survivre est écrit sur disque (dossier `data/`, hors git) ou versionné dans le repo.

| Donnée                                                  | Où                                                                                                  |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Bibliothèque de répliques, mini-jeux                    | Fichiers dans le repo (JSON/Markdown), versionnés                                                   |
| Clés VAPID                                              | `.env` (générées une fois et **jamais régénérées**, sinon tous les abonnements push sont invalidés) |
| Abonnements push des joueurs                            | `data/` (sinon il faut se réabonner à chaque partie)                                                |
| État de session (joueurs, mini-jeux débloqués, journal) | `data/`, pour reprendre après un redémarrage                                                        |
| Notes des joueurs                                       | Sur leur téléphone (IndexedDB), inchangé                                                            |

### Points d'attention

- Le PC doit rester allumé et **ne pas se mettre en veille** pendant la partie.
- Le **push en arrière-plan** n'arrive que si le serveur tourne : il sert pendant la session (téléphone verrouillé, app fermée), pas entre les sessions.
- Funnel rend l'URL publique : l'authentification MJ (mot de passe en variable d'environnement) protège la console, le code de session protège les rooms. Couper le Funnel à la fin de la partie.
- Les rooms et la reconnexion fonctionnent comme prévu ; seul l'hébergement change.

## Temps réel — premier jet du contrat d'événements

Tous les événements sont **typés dans `packages/shared`** (interfaces `ServerToClientEvents` / `ClientToServerEvents` de Socket.IO).

**Serveur → joueurs**

- `ai:speak` `{ id, text, voice?, audioUrl? }`
- `notify` `{ id, title, body, level: 'info' | 'warning' | 'alert' }`
- `minigame:unlock` / `minigame:lock` `{ minigameId }`

**Joueurs → serveur**

- `player:join` `{ sessionCode, playerId, name }`
- `minigame:result` `{ minigameId, success, attempts, payload? }`

**MJ → serveur**

- `gm:speak` `{ target, text | lineId }`
- `gm:notify` `{ target, title, body, level }`
- `gm:minigame` `{ target, minigameId, action: 'unlock' | 'lock' }`

`target` = `'all'` | `{ playerIds: string[] }`.

Règles :

- Une **room Socket.IO par session de jeu** (code de session).
- Le joueur a un `playerId` persistant (localStorage) pour **se reconnecter** sans perdre son état.
- Un joueur qui se reconnecte reçoit l'état courant (mini-jeux débloqués, dernières répliques).
- Authentification MJ simple (mot de passe/env var) — pas de système de comptes.

## Contraintes techniques à respecter

- **Audio iOS** : la synthèse vocale/lecture audio ne fonctionne qu'après une interaction utilisateur. Prévoir un écran de lancement « Initialiser la connexion » (cohérent avec le thème) dont le tap débloque l'audio.
- **Push iOS** : uniquement iOS 16.4+ et uniquement si la PWA est installée sur l'écran d'accueil. Prévoir un écran d'aide à l'installation.
- **HTTPS obligatoire** (service worker, push) → tester sur de vrais téléphones via l'URL Funnel, pas seulement sur `localhost` depuis le PC.
- Sur iOS, le WebSocket coupe quand l'app passe en arrière-plan → gérer la reconnexion proprement et compter sur le push pour ce cas.
- Les exports Godot doivent rester légers (servis depuis le PC via Funnel, potentiellement à plusieurs téléphones en même temps).

## Direction artistique

- SF futur lointain : interface de vaisseau/terminal, sobre et lisible avant tout (utilisée en pleine partie, parfois dans la pénombre).
- Fond sombre, couleurs néon limitées (1 couleur principale + 1 d'alerte).
- Typo : titres type Orbitron/Rajdhani, texte type Share Tech Mono.
- Effets : texte qui s'écrit, glitch léger, scanlines discrètes, visualisation d'onde quand l'IA parle.
- Respecter `prefers-reduced-motion`.

## Feuille de route

1. **Squelette** — monorepo, API Nest qui sert aussi les fronts, PWA installable sur un téléphone via l'URL Funnel, commande `pnpm session`.
2. **Temps réel de base** — rooms, join/reconnexion, bouton MJ → message affiché chez le joueur.
3. **IA qui parle** — `ai:speak`, écran d'initialisation audio, bibliothèque de répliques côté MJ.
4. **Notes** — Dexie, éditeur simple, hors ligne.
5. **Mini-jeux simples** — socle des mini-jeux sur mesure et premier jeu (code à saisir), déverrouillage par la MJ, suivi des parties.
6. **Notifications push** — abonnements, VAPID, envoi depuis la console MJ.
7. **Intégration Godot** — un mini-jeu exemple dans une iframe avec `postMessage`.
8. **Polish SF** — animations, sons, voix serveur (Piper).

Chaque étape doit être **utilisable en conditions réelles** (lancée avec `pnpm session`, testée sur un téléphone) avant de passer à la suivante.

## Hors scope (pour l'instant)

- Apps natives / stores.
- Déploiement sur un hébergeur (PaaS, VPS).
- Comptes utilisateurs, synchro des notes.
- Vraie IA générative.
