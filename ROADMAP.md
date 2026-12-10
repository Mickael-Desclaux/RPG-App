# Roadmap

Source de vérité : les [issues GitHub](https://github.com/Mickael-Desclaux/RPG-App/issues) et leurs [milestones](https://github.com/Mickael-Desclaux/RPG-App/milestones). Ce fichier est généré par `node scripts/roadmap.mjs`.

On avance un ticket par session, dans l'ordre. Chaque milestone doit être utilisable en conditions réelles (`pnpm session`, testé sur un téléphone) avant de passer au suivant.

## 1. Squelette

Monorepo, API Nest qui sert les fronts, PWA installable via l'URL Funnel, `pnpm session`.

- [#1](https://github.com/Mickael-Desclaux/RPG-App/issues/1) Monorepo pnpm + TypeScript strict + package shared
- [#2](https://github.com/Mickael-Desclaux/RPG-App/issues/2) API NestJS minimale + configuration (dépend de [#1](https://github.com/Mickael-Desclaux/RPG-App/issues/1))
- [#3](https://github.com/Mickael-Desclaux/RPG-App/issues/3) Apps player et gm (Vite + React) + `pnpm dev` (dépend de [#1](https://github.com/Mickael-Desclaux/RPG-App/issues/1), [#2](https://github.com/Mickael-Desclaux/RPG-App/issues/2))
- [#4](https://github.com/Mickael-Desclaux/RPG-App/issues/4) L'API sert les builds statiques (`/` joueurs, `/gm` console) (dépend de [#3](https://github.com/Mickael-Desclaux/RPG-App/issues/3))
- [#5](https://github.com/Mickael-Desclaux/RPG-App/issues/5) Commande `pnpm session` (build, démarrage, URL + QR code) (dépend de [#4](https://github.com/Mickael-Desclaux/RPG-App/issues/4))
- [#6](https://github.com/Mickael-Desclaux/RPG-App/issues/6) PWA joueurs installable + thème de base (dépend de [#4](https://github.com/Mickael-Desclaux/RPG-App/issues/4))
- [#7](https://github.com/Mickael-Desclaux/RPG-App/issues/7) Tailscale Funnel + installation réelle sur téléphones (dépend de [#5](https://github.com/Mickael-Desclaux/RPG-App/issues/5), [#6](https://github.com/Mickael-Desclaux/RPG-App/issues/6))

## 2. Temps réel de base

Rooms, join/reconnexion, bouton MJ → message affiché chez le joueur.

- [#8](https://github.com/Mickael-Desclaux/RPG-App/issues/8) Contrat d'événements Socket.IO typé dans `shared` (dépend de [#1](https://github.com/Mickael-Desclaux/RPG-App/issues/1))
- [#9](https://github.com/Mickael-Desclaux/RPG-App/issues/9) État de session persisté dans `data/` (dépend de [#2](https://github.com/Mickael-Desclaux/RPG-App/issues/2), [#8](https://github.com/Mickael-Desclaux/RPG-App/issues/8))
- [#10](https://github.com/Mickael-Desclaux/RPG-App/issues/10) Authentification MJ (mot de passe en env) (dépend de [#3](https://github.com/Mickael-Desclaux/RPG-App/issues/3), [#8](https://github.com/Mickael-Desclaux/RPG-App/issues/8))
- [#11](https://github.com/Mickael-Desclaux/RPG-App/issues/11) Création de session et joueurs connectés (console MJ) (dépend de [#9](https://github.com/Mickael-Desclaux/RPG-App/issues/9), [#10](https://github.com/Mickael-Desclaux/RPG-App/issues/10))
- [#12](https://github.com/Mickael-Desclaux/RPG-App/issues/12) Join joueur + reconnexion avec état courant (dépend de [#7](https://github.com/Mickael-Desclaux/RPG-App/issues/7), [#11](https://github.com/Mickael-Desclaux/RPG-App/issues/11))
- [#13](https://github.com/Mickael-Desclaux/RPG-App/issues/13) Notification in-app MJ → joueurs (ciblage + journal) (dépend de [#12](https://github.com/Mickael-Desclaux/RPG-App/issues/12))

## 3. IA qui parle

`ai:speak`, écran d'initialisation audio, bibliothèque de répliques côté MJ.

- [#14](https://github.com/Mickael-Desclaux/RPG-App/issues/14) Écran « Initialiser la connexion » (déblocage audio iOS) (dépend de [#12](https://github.com/Mickael-Desclaux/RPG-App/issues/12))
- [#15](https://github.com/Mickael-Desclaux/RPG-App/issues/15) Réception `ai:speak` : voix FR + machine à écrire + onde (dépend de [#8](https://github.com/Mickael-Desclaux/RPG-App/issues/8), [#14](https://github.com/Mickael-Desclaux/RPG-App/issues/14))
- [#16](https://github.com/Mickael-Desclaux/RPG-App/issues/16) Bibliothèque de répliques versionnée dans le repo (dépend de [#2](https://github.com/Mickael-Desclaux/RPG-App/issues/2), [#8](https://github.com/Mickael-Desclaux/RPG-App/issues/8))
- [#17](https://github.com/Mickael-Desclaux/RPG-App/issues/17) Console MJ : panneau IA (répliques, saisie libre, ciblage) (dépend de [#13](https://github.com/Mickael-Desclaux/RPG-App/issues/13), [#15](https://github.com/Mickael-Desclaux/RPG-App/issues/15), [#16](https://github.com/Mickael-Desclaux/RPG-App/issues/16))

## 4. Notes

Dexie, éditeur simple, hors ligne.

- [#18](https://github.com/Mickael-Desclaux/RPG-App/issues/18) Notes joueur : Dexie + éditeur simple (dépend de [#6](https://github.com/Mickael-Desclaux/RPG-App/issues/6))
- [#19](https://github.com/Mickael-Desclaux/RPG-App/issues/19) Mode hors ligne (app shell + notes) (dépend de [#18](https://github.com/Mickael-Desclaux/RPG-App/issues/18))

## 5. Mini-jeux simples

Codes et quiz, déverrouillage par la MJ, remontée des résultats.

- [#20](https://github.com/Mickael-Desclaux/RPG-App/issues/20) Modèle de mini-jeux + verrouillage par la MJ (dépend de [#9](https://github.com/Mickael-Desclaux/RPG-App/issues/9), [#13](https://github.com/Mickael-Desclaux/RPG-App/issues/13))
- [#21](https://github.com/Mickael-Desclaux/RPG-App/issues/21) Mini-jeu « code à saisir » (dépend de [#20](https://github.com/Mickael-Desclaux/RPG-App/issues/20))
- [#22](https://github.com/Mickael-Desclaux/RPG-App/issues/22) Mini-jeu quiz (dépend de [#20](https://github.com/Mickael-Desclaux/RPG-App/issues/20))
- [#23](https://github.com/Mickael-Desclaux/RPG-App/issues/23) Console MJ : panneau mini-jeux et résultats temps réel (dépend de [#21](https://github.com/Mickael-Desclaux/RPG-App/issues/21), [#22](https://github.com/Mickael-Desclaux/RPG-App/issues/22))

## 6. Notifications push

Abonnements, VAPID, envoi depuis la console MJ.

- [#24](https://github.com/Mickael-Desclaux/RPG-App/issues/24) Clés VAPID + stockage des abonnements push (dépend de [#9](https://github.com/Mickael-Desclaux/RPG-App/issues/9))
- [#25](https://github.com/Mickael-Desclaux/RPG-App/issues/25) Abonnement côté joueur + aide à l'installation iOS (dépend de [#7](https://github.com/Mickael-Desclaux/RPG-App/issues/7), [#24](https://github.com/Mickael-Desclaux/RPG-App/issues/24))
- [#26](https://github.com/Mickael-Desclaux/RPG-App/issues/26) Envoi push depuis la console MJ (dépend de [#13](https://github.com/Mickael-Desclaux/RPG-App/issues/13), [#25](https://github.com/Mickael-Desclaux/RPG-App/issues/25))

## 7. Intégration Godot

Un mini-jeu exemple dans une iframe avec `postMessage`.

- [#27](https://github.com/Mickael-Desclaux/RPG-App/issues/27) Hôte iframe + protocole `postMessage` typé (dépend de [#20](https://github.com/Mickael-Desclaux/RPG-App/issues/20))
- [#28](https://github.com/Mickael-Desclaux/RPG-App/issues/28) Mini-jeu Godot exemple (export web léger) (dépend de [#27](https://github.com/Mickael-Desclaux/RPG-App/issues/27))

## 8. Polish SF

Animations, sons, voix serveur (Piper).

- [#29](https://github.com/Mickael-Desclaux/RPG-App/issues/29) Effets SF : glitch, scanlines, sons d'interface (dépend de [#17](https://github.com/Mickael-Desclaux/RPG-App/issues/17))
- [#30](https://github.com/Mickael-Desclaux/RPG-App/issues/30) Voix serveur Piper + effet robotique ffmpeg (dépend de [#17](https://github.com/Mickael-Desclaux/RPG-App/issues/17))
