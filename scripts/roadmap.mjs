// Crée les milestones et les issues GitHub de la roadmap, puis écrit ROADMAP.md.
// Relançable : un milestone ou une issue dont le titre existe déjà n'est pas recréé.
// Usage : node scripts/roadmap.mjs [owner/repo]
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const repo = process.argv[2] ?? "Mickael-Desclaux/RPG-App";

const milestones = [
  [
    "1. Squelette",
    "Monorepo, API Nest qui sert les fronts, PWA installable via l'URL Funnel, `pnpm session`.",
  ],
  ["2. Temps réel de base", "Rooms, join/reconnexion, bouton MJ → message affiché chez le joueur."],
  [
    "3. IA qui parle",
    "`ai:speak`, écran d'initialisation audio, bibliothèque de répliques côté MJ.",
  ],
  ["4. Notes", "Dexie, éditeur simple, hors ligne."],
  [
    "5. Mini-jeux simples",
    "Socle des mini-jeux sur mesure (interface, design et règles propres à chaque jeu), déverrouillage par la MJ, suivi des parties.",
  ],
  ["6. Notifications push", "Abonnements, VAPID, envoi depuis la console MJ."],
  ["7. Intégration Godot", "Un mini-jeu exemple dans une iframe avec `postMessage`."],
  ["8. Polish SF", "Animations, sons, voix serveur (Piper)."],
];

const PHONE =
  "Testé sur un vrai téléphone (Android et iPhone) via l'URL Funnel, lancé avec `pnpm session`";

// m : index du milestone (1-based). deps : index des tickets dans cette liste (1-based).
const tickets = [
  // 1. Squelette
  {
    m: 1,
    title: "Monorepo pnpm + TypeScript strict + package shared",
    goal: "Poser le monorepo `apps/player`, `apps/gm`, `apps/api`, `packages/shared` avec pnpm workspaces et un `tsconfig` de base strict partagé.",
    scope: [
      "`package.json` racine, `pnpm-workspace.yaml`, `tsconfig.base.json`",
      "`packages/shared` avec un premier export",
      "Scripts racine `typecheck`, `lint`, `format`",
      "`.gitignore` (dont `data/`, `.env`), `.env.example`",
    ],
    result: "`pnpm install` puis `pnpm typecheck` passent sur un clone propre.",
    checks: [
      "`pnpm install && pnpm typecheck` vert",
      "Une erreur de type volontaire dans `shared` fait échouer `pnpm typecheck`",
    ],
  },
  {
    m: 1,
    deps: [1],
    title: "API NestJS minimale + configuration",
    goal: "Démarrer `apps/api` (NestJS) avec un endpoint de santé et une config lue depuis `.env`, validée au démarrage.",
    scope: [
      "`apps/api`",
      "`GET /api/health`",
      "Config typée : port, `GM_PASSWORD`, dossier `data/` (créé s'il manque)",
    ],
    result: "`pnpm --filter api dev` démarre et `/api/health` répond.",
    checks: [
      "`curl localhost:3000/api/health` renvoie 200",
      "Une variable obligatoire manquante fait échouer le démarrage avec un message clair",
    ],
  },
  {
    m: 1,
    deps: [1, 2],
    title: "Apps player et gm (Vite + React) + `pnpm dev`",
    goal: "Créer les deux fronts Vite + React et la commande `pnpm dev` qui lance API + deux serveurs Vite avec HMR et proxy vers l'API.",
    scope: [
      "`apps/player`, `apps/gm`",
      "Proxy Vite `/api` et `/socket.io` vers l'API",
      "Script `pnpm dev` racine",
    ],
    result: "Les deux fronts affichent l'état de `/api/health` reçu via le proxy.",
    checks: [
      "`pnpm dev` : player et gm s'ouvrent, HMR fonctionne",
      "Chaque front affiche « API OK »",
    ],
  },
  {
    m: 1,
    deps: [3],
    title: "L'API sert les builds statiques (`/` joueurs, `/gm` console)",
    goal: "Un seul process, une seule origine : Nest sert le build de `player` sur `/` et celui de `gm` sur `/gm` via `@nestjs/serve-static`, avec fallback SPA.",
    scope: [
      "`apps/api` (module serve-static)",
      "`base: '/gm/'` côté Vite gm",
      "Script `pnpm build`",
    ],
    result: "Après `pnpm build`, un seul port sert les deux fronts et l'API.",
    checks: [
      "`/`, `/gm`, `/gm/une/route` et `/api/health` répondent depuis le même port",
      "Rafraîchir une route profonde ne donne pas de 404",
    ],
  },
  {
    m: 1,
    deps: [4],
    title: "Commande `pnpm session` (build, démarrage, URL + QR code)",
    goal: "Une commande pour lancer une partie : build si les sources ont changé, démarre le serveur, affiche l'URL joueurs (Funnel) et un QR code dans le terminal.",
    scope: ["Script `scripts/session` (ou équivalent)", "Variable `PUBLIC_URL` dans `.env`"],
    result: "`pnpm session` affiche l'URL et un QR code scannable.",
    checks: [
      "Second lancement sans changement : pas de rebuild",
      "Le QR code scanné ouvre l'URL configurée",
    ],
  },
  {
    m: 1,
    deps: [4],
    title: "PWA joueurs installable + thème de base",
    goal: "Rendre `player` installable : `vite-plugin-pwa`, manifest, icônes, service worker. Poser les bases du thème (variables CSS, polices Orbitron/Rajdhani + Share Tech Mono, fond sombre).",
    scope: ["`apps/player` (config PWA, icônes, `theme.css`)"],
    result: "Lighthouse (ou DevTools) indique la PWA installable sur `localhost`.",
    checks: [
      "Manifest et service worker valides dans DevTools",
      "Polices servies localement (pas de dépendance à un CDN)",
    ],
  },
  {
    m: 1,
    deps: [5, 6],
    title: "Tailscale Funnel + installation réelle sur téléphones",
    goal: "Exposer `pnpm session` via `tailscale funnel` sur l'URL HTTPS fixe, documenter la procédure et valider l'installation de la PWA sur de vrais téléphones.",
    scope: [
      "`docs/session.md` : installer Tailscale, activer Funnel, lancer et couper une partie",
      "Prévention de la mise en veille du PC (documentée)",
    ],
    result: "La PWA est installée sur l'écran d'accueil d'un Android et d'un iPhone.",
    checks: [
      PHONE,
      "L'URL est identique après redémarrage du PC et de Tailscale",
      "L'app installée se lance en plein écran",
    ],
  },

  // 2. Temps réel de base
  {
    m: 2,
    deps: [1],
    title: "Contrat d'événements Socket.IO typé dans `shared`",
    goal: "Définir `ServerToClientEvents`, `ClientToServerEvents`, `Target` et les DTOs du brief dans `packages/shared`, avec des schémas de validation utilisés à la frontière du serveur.",
    scope: [
      "`packages/shared` (types + schémas)",
      "Identifiants typés (`PlayerId`, `SessionCode`…)",
    ],
    result:
      "API et fronts importent le même contrat ; un payload invalide est rejeté par le serveur.",
    checks: [
      "Test : payload valide accepté, payload invalide rejeté",
      "Changer un champ du contrat casse `pnpm typecheck` côté API et fronts",
    ],
  },
  {
    m: 2,
    deps: [2, 8],
    title: "État de session persisté dans `data/`",
    goal: "Modéliser l'état d'une session (code, joueurs, mini-jeux débloqués, dernières répliques, journal) et le persister sur disque avec écriture atomique, rechargé au démarrage.",
    scope: ["`apps/api` (module session, store fichier)"],
    result: "L'état survit à un redémarrage du serveur.",
    checks: [
      "Test : écrire, redémarrer le store, relire un état identique",
      "Un arrêt brutal pendant l'écriture ne corrompt pas le fichier",
    ],
  },
  {
    m: 2,
    deps: [3, 8],
    title: "Authentification MJ (mot de passe en env)",
    goal: "Protéger la console et les événements `gm:*` par le mot de passe de `GM_PASSWORD`. Pas de comptes.",
    scope: [
      "`apps/api` (auth au handshake Socket.IO + routes MJ)",
      "`apps/gm` (écran de connexion, mémorisation locale)",
    ],
    result:
      "Sans le mot de passe, la console ne se connecte pas et un client ne peut pas émettre `gm:*`.",
    checks: [
      "Test : `gm:notify` sans auth est refusé",
      "Mauvais mot de passe : message d'erreur dans la console MJ",
    ],
  },
  {
    m: 2,
    deps: [9, 10],
    title: "Création de session et joueurs connectés (console MJ)",
    goal: "La MJ crée ou rouvre une session (code affiché) et voit en direct la liste des joueurs avec leur statut connecté / déconnecté.",
    scope: [
      "`apps/api` (rooms par code de session, présence)",
      "`apps/gm` (panneau session + joueurs)",
    ],
    result: "Le code de session s'affiche ; la liste des joueurs se met à jour en temps réel.",
    checks: [
      "Un joueur qui se connecte puis ferme l'onglet passe à « déconnecté »",
      "La session rouverte après redémarrage garde ses joueurs",
    ],
  },
  {
    m: 2,
    deps: [7, 11],
    title: "Join joueur + reconnexion avec état courant",
    goal: "Écran joueur : code de session + nom. `playerId` persistant en localStorage. À la reconnexion, le joueur retrouve l'état courant sans ressaisir quoi que ce soit.",
    scope: [
      "`apps/player` (écran join, client Socket.IO, reconnexion sur `visibilitychange`)",
      "`apps/api` (`player:join`, envoi de l'état courant)",
    ],
    result:
      "Un joueur qui revient dans l'app après l'avoir mise en arrière-plan est reconnecté seul.",
    checks: [
      PHONE,
      "iPhone : app en arrière-plan 1 min puis retour → reconnecté, même joueur côté MJ",
      "Code de session invalide : message d'erreur clair",
    ],
  },
  {
    m: 2,
    deps: [12],
    title: "Notification in-app MJ → joueurs (ciblage + journal)",
    goal: "Premier flux de bout en bout : la MJ envoie `gm:notify` (tous, un groupe ou un joueur), le joueur reçoit `notify` en alerte in-app stylisée (son + vibration si dispo). Chaque envoi est inscrit au journal de session visible côté MJ.",
    scope: [
      "`apps/gm` (formulaire + sélecteur de cible + journal)",
      "`apps/api` (routage par cible, journal)",
      "`apps/player` (composant d'alerte, niveaux info/warning/alert)",
    ],
    result: "Bouton MJ → alerte sur le téléphone du ou des joueurs ciblés seulement.",
    checks: [
      PHONE,
      "Ciblage d'un seul joueur : les autres ne reçoivent rien",
      "Le journal liste l'envoi, et le conserve après redémarrage",
    ],
  },

  // 3. IA qui parle
  {
    m: 3,
    deps: [12],
    title: "Écran « Initialiser la connexion » (déblocage audio iOS)",
    goal: "Écran de lancement thématique dont le tap débloque l'audio (`speechSynthesis` + Web Audio) sur iOS avant toute réplique.",
    scope: ["`apps/player` (écran d'init, état « audio prêt »)"],
    result:
      "Après le tap, une réplique peut être lue sans autre interaction, y compris sur iPhone.",
    checks: [PHONE, "Sans le tap, l'app ne tente pas de parler (pas d'erreur silencieuse)"],
  },
  {
    m: 3,
    deps: [8, 14],
    title: "Réception `ai:speak` : voix FR + machine à écrire + onde",
    goal: "Le joueur reçoit `ai:speak`, lit le texte avec une voix française (`speechSynthesis`), l'affiche en effet machine à écrire avec une visualisation d'onde pendant la lecture. Respecte `prefers-reduced-motion`.",
    scope: ["`apps/player` (composant IA, choix de voix FR avec repli)"],
    result: "Un `ai:speak` envoyé à la main fait parler et écrire le téléphone.",
    checks: [
      PHONE,
      "Voix française sélectionnée sur Android et iPhone",
      "`prefers-reduced-motion` : texte affiché d'un coup, pas d'onde animée",
    ],
  },
  {
    m: 3,
    deps: [2, 8],
    title: "Bibliothèque de répliques versionnée dans le repo",
    goal: "Définir le format des répliques (rangées par scénario / scène) dans des fichiers du repo, les charger et les valider au démarrage de l'API, les exposer à la console MJ.",
    scope: ["`content/lines/` (format + exemple)", "`apps/api` (chargement, validation, endpoint)"],
    result: "La console MJ récupère l'arborescence scénario → scène → répliques.",
    checks: [
      "Un fichier de répliques invalide fait échouer le démarrage avec le fichier et la ligne en cause",
      "Test : chargement de l'exemple",
    ],
  },
  {
    m: 3,
    deps: [13, 15, 16],
    title: "Console MJ : panneau IA (répliques, saisie libre, ciblage)",
    goal: "La MJ parcourt la bibliothèque, déclenche une réplique ou un texte libre via `gm:speak` vers une cible. Un joueur qui se reconnecte reçoit les dernières répliques.",
    scope: [
      "`apps/gm` (panneau IA)",
      "`apps/api` (`gm:speak` → `ai:speak`, historique dans l'état de session)",
    ],
    result: "En pleine partie, la MJ fait parler l'IA sur les téléphones ciblés.",
    checks: [
      PHONE,
      "Réplique envoyée à un joueur hors ligne : il la voit à son retour",
      "Chaque réplique apparaît dans le journal",
    ],
  },

  // 4. Notes
  {
    m: 4,
    deps: [6],
    title: "Notes joueur : Dexie + éditeur simple",
    goal: "Notes personnelles en texte libre stockées en IndexedDB via Dexie : liste, création, édition avec sauvegarde auto, suppression.",
    scope: ["`apps/player` (store Dexie, écran notes)"],
    result: "Les notes survivent à la fermeture de l'app et au redémarrage du serveur.",
    checks: [
      PHONE,
      "Fermer l'app pendant la frappe ne perd pas le texte saisi",
      "Test : CRUD du store",
    ],
  },
  {
    m: 4,
    deps: [18],
    title: "Mode hors ligne (app shell + notes)",
    goal: "L'app s'ouvre et les notes restent utilisables sans réseau ; l'état « hors ligne » est affiché clairement.",
    scope: ["`apps/player` (précache du service worker, indicateur de connexion)"],
    result: "En mode avion, l'app installée s'ouvre et les notes sont éditables.",
    checks: [
      PHONE,
      "Mode avion : ouverture, lecture et édition des notes OK",
      "Retour du réseau : reconnexion automatique à la session",
    ],
  },

  // 5. Mini-jeux simples
  {
    m: 5,
    deps: [9, 13],
    title: "Modèle de mini-jeux + verrouillage par la MJ",
    goal: "Registre typé des mini-jeux (type `code`, type `quiz`) défini dans des fichiers du repo. État verrouillé / débloqué par joueur dans la session, piloté par `gm:minigame`, diffusé via `minigame:unlock` / `minigame:lock`.",
    scope: [
      "`content/minigames/`",
      "`packages/shared` (types de mini-jeux)",
      "`apps/api` (chargement, état, événements)",
      "`apps/player` (liste des mini-jeux débloqués)",
    ],
    result:
      "Un mini-jeu débloqué par la MJ apparaît chez le joueur ciblé, et disparaît quand elle le verrouille.",
    checks: ["Test : unlock / lock / reconnexion conserve l'état", PHONE],
  },
  {
    m: 5,
    deps: [20],
    title: "Socle des mini-jeux sur mesure + Porte de la soute",
    goal: "Chaque mini-jeu est sur mesure : son interface, son design et ses règles. Son issue n'est pas forcément réussite ou échec (terminal simulé, casino…). Le socle commun : un contrat par jeu dans `shared` (`input` envoyé par le joueur, `view` qu'il a le droit de voir), des règles et secrets côté serveur, un écran côté joueur, un état par joueur persisté et chaque action journalisée via `minigame:play`. Premier jeu : la Porte de la soute (code à saisir).",
    scope: [
      "`packages/shared` (registre des contrats de jeux, `minigame:play`)",
      "`apps/api` (modules de jeux, état par joueur dans `data/`, journal)",
      "`apps/player` (registre des écrans, écran du digicode)",
      "`content/minigames/`, `docs/mini-jeux.md`",
    ],
    result:
      "Bon code → accès ouvert ; mauvais code → refus et compteur de tentatives, conservé après redémarrage. Chaque saisie apparaît au journal de la MJ.",
    checks: [PHONE, "Le code attendu n'apparaît pas dans le réseau ni dans le bundle joueur"],
  },
  {
    m: 5,
    deps: [21],
    title: "Console MJ : panneau mini-jeux et parties en temps réel",
    goal: "La MJ débloque / verrouille chaque mini-jeu par cible et suit en direct ce que fait chaque joueur. Les mini-jeux sont sur mesure et leur issue n'est pas forcément réussite ou échec : le panneau affiche, par joueur, le résumé que chaque jeu produit à chaque action (`summary`) et l'état courant de la partie.",
    scope: [
      "`apps/gm` (panneau mini-jeux)",
      "`apps/api` (exposer à la MJ l'état des parties par joueur, déjà persisté depuis #21)",
    ],
    result:
      "Pendant qu'un joueur joue (saisie d'un code, commande sur un terminal simulé, mise au casino…), la MJ voit chaque action arriver avec son résumé.",
    checks: [
      PHONE,
      "Parties conservées après redémarrage du serveur",
      "Actions inscrites au journal",
    ],
  },

  // 6. Notifications push
  {
    m: 6,
    deps: [9],
    title: "Clés VAPID + stockage des abonnements push",
    goal: "Script de génération des clés VAPID qui refuse d'écraser des clés existantes. Endpoint d'abonnement push qui stocke les abonnements par joueur dans `data/`.",
    scope: ["`scripts/` (génération VAPID)", "`apps/api` (module push, `web-push`)"],
    result: "Les clés sont générées une fois ; les abonnements survivent aux redémarrages.",
    checks: [
      "Relancer le script quand `.env` contient déjà des clés : refus explicite",
      "Test : abonnement enregistré puis relu après redémarrage",
    ],
  },
  {
    m: 6,
    deps: [7, 23],
    title: "Abonnement côté joueur + aide à l'installation iOS",
    goal: "Demande de permission après un geste utilisateur, abonnement Push API dans le service worker, affichage des notifications reçues. Écran d'aide à l'installation pour iOS (16.4+, PWA installée obligatoire).",
    scope: ["`apps/player` (service worker push, écran permission, écran aide iOS)"],
    result:
      "Le joueur s'abonne en un tap ; sur iPhone non installé, l'aide explique comment installer.",
    checks: [
      PHONE,
      "Safari iOS hors écran d'accueil : écran d'aide affiché au lieu de la demande de permission",
    ],
  },
  {
    m: 6,
    deps: [13, 24],
    title: "Envoi push depuis la console MJ",
    goal: "`gm:notify` part en Socket.IO aux joueurs connectés et en Web Push aux joueurs en arrière-plan ou app fermée. Abonnements expirés nettoyés.",
    scope: [
      "`apps/api` (routage socket / push)",
      "`apps/gm` (statut de livraison dans le journal)",
    ],
    result: "Téléphone verrouillé, app fermée : la notification arrive.",
    checks: [
      PHONE,
      "iPhone verrouillé app fermée : notification reçue",
      "Android app fermée : notification reçue",
      "Un abonnement révoqué (410) est supprimé de `data/`",
    ],
  },

  // 7. Intégration Godot
  {
    m: 7,
    deps: [21],
    title: "Hôte iframe + protocole `postMessage` typé",
    goal: "Permettre à un mini-jeu sur mesure d'avoir pour interface une page embarquée (iframe), par exemple un export Godot. L'hôte côté joueur relaie le contrat des mini-jeux de #21 via un protocole `postMessage` typé dans `shared` : la page reçoit la `view`, envoie ses `input`, et la logique comme les secrets restent côté serveur. Vérification de l'origine.",
    scope: [
      "`packages/shared` (messages iframe)",
      "`apps/player` (composant hôte)",
      "Une page HTML factice pour tester le protocole",
    ],
    result:
      "La page factice envoie une action qui remonte jusqu'au journal de la console MJ, et affiche la `view` renvoyée.",
    checks: ["Un message d'une origine inattendue est ignoré", "Action visible côté MJ"],
  },
  {
    m: 7,
    deps: [26],
    title: "Mini-jeu Godot exemple (export web léger)",
    goal: "Un petit mini-jeu Godot exporté pour le web, servi par l'API, intégré via l'hôte iframe. Export sans threads pour éviter les en-têtes COOP/COEP, poids surveillé.",
    scope: [
      "`godot/` (projet source)",
      "Export dans les fichiers statiques servis",
      "`docs/godot.md` (procédure d'export)",
    ],
    result: "Le mini-jeu tourne sur téléphone et remonte son résultat à la MJ.",
    checks: [
      PHONE,
      "Poids de l'export mesuré et noté dans la PR",
      "Chargement simultané sur plusieurs téléphones acceptable",
    ],
  },

  // 8. Polish SF
  {
    m: 8,
    deps: [17],
    title: "Effets SF : glitch, scanlines, sons d'interface",
    goal: "Ajouter les effets de la direction artistique (glitch léger, scanlines discrètes, sons d'UI) en gardant la lisibilité dans la pénombre. Audit `prefers-reduced-motion`.",
    scope: ["`apps/player`, `apps/gm` (CSS, sons)"],
    result: "L'interface a l'ambiance terminal de vaisseau, reste lisible.",
    checks: [
      PHONE,
      "`prefers-reduced-motion` coupe toutes les animations non essentielles",
      "Lisible écran à luminosité minimale",
    ],
  },
  {
    m: 8,
    deps: [17],
    title: "Voix serveur Piper + effet robotique ffmpeg",
    goal: "Générer côté serveur l'audio des répliques avec Piper, appliquer un effet robotique avec ffmpeg, mettre en cache et servir via `audioUrl`. Repli sur `speechSynthesis` si indisponible.",
    scope: [
      "`apps/api` (génération, cache dans `data/`)",
      "`apps/player` (lecture de `audioUrl`)",
      "`docs/session.md` (installation Piper / ffmpeg)",
    ],
    result: "L'IA parle avec une voix robotique identique sur tous les téléphones.",
    checks: [
      PHONE,
      "Seconde lecture d'une même réplique servie depuis le cache",
      "Piper absent : repli sur la voix du téléphone sans erreur",
    ],
  },
];

const gh = (...args) => execFileSync("gh", args, { encoding: "utf8" }).trim();
const ghJson = (path) =>
  gh("api", "--paginate", path, "--jq", ".[]")
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l));

const existingMilestones = new Map(
  ghJson(`repos/${repo}/milestones?state=all&per_page=100`).map((m) => [m.title, m.number]),
);
const milestoneNumber = milestones.map(([title, description]) => {
  if (existingMilestones.has(title)) return existingMilestones.get(title);
  return JSON.parse(
    gh(
      "api",
      `repos/${repo}/milestones`,
      "-f",
      `title=${title}`,
      "-f",
      `description=${description}`,
    ),
  ).number;
});

// La liste de l'API peut avoir quelques secondes de retard sur les créations : ne pas relancer juste après.
const existingIssues = new Map();
for (const i of ghJson(`repos/${repo}/issues?state=all&per_page=100&direction=asc`)) {
  if (!i.pull_request && !existingIssues.has(i.title)) existingIssues.set(i.title, i.number);
}

const body = (t) =>
  [
    `## Objectif\n\n${t.goal}`,
    `## Périmètre\n\n${t.scope.map((s) => `- ${s}`).join("\n")}`,
    `## Résultat visible\n\n${t.result}`,
    `## Vérification\n\n${t.checks.map((c) => `- [ ] ${c}`).join("\n")}`,
    `## Dépend de\n\n${t.deps?.length ? t.deps.map((d) => `- #${tickets[d - 1].number}`).join("\n") : "Rien."}`,
  ].join("\n\n");

for (const t of tickets) {
  if (t.deps?.some((d) => d >= tickets.indexOf(t) + 1))
    throw new Error(`Dépendance vers un ticket postérieur : ${t.title}`);
  t.number =
    existingIssues.get(t.title) ??
    JSON.parse(
      gh(
        "api",
        `repos/${repo}/issues`,
        "-f",
        `title=${t.title}`,
        "-f",
        `body=${body(t)}`,
        "-F",
        `milestone=${milestoneNumber[t.m - 1]}`,
      ),
    ).number;
  console.log(`#${t.number} ${t.title}`);
}

const lines = [
  "# Roadmap",
  "",
  `Source de vérité : les [issues GitHub](https://github.com/${repo}/issues) et leurs [milestones](https://github.com/${repo}/milestones). Ce fichier est généré par \`node scripts/roadmap.mjs\`.`,
  "",
  "On avance un ticket par session, dans l'ordre. Chaque milestone doit être utilisable en conditions réelles (`pnpm session`, testé sur un téléphone) avant de passer au suivant.",
];
milestones.forEach(([title, description], i) => {
  lines.push("", `## ${title}`, "", description, "");
  for (const t of tickets.filter((t) => t.m === i + 1)) {
    const link = (n) => `[#${n}](https://github.com/${repo}/issues/${n})`;
    const deps = t.deps?.length
      ? ` (dépend de ${t.deps.map((d) => link(tickets[d - 1].number)).join(", ")})`
      : "";
    lines.push(`- ${link(t.number)} ${t.title}${deps}`);
  }
});
writeFileSync(new URL("../ROADMAP.md", import.meta.url), `${lines.join("\n")}\n`);
