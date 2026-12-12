# Lancer une partie

Les joueurs ouvrent l'app sur une URL HTTPS fixe donnée par Tailscale Funnel, du type `https://mon-pc.<tailnet>.ts.net`. Le serveur tourne sur ce PC, et Funnel le rend joignable depuis internet, en Wi-Fi comme en 4G.

L'URL doit rester la même d'une partie à l'autre. L'app installée sur les téléphones, les notes des joueurs et leurs abonnements aux notifications sont liés à cette URL. Si elle change, les joueurs doivent réinstaller l'app et perdent leurs notes.

## Installation, une seule fois

### 1. Installer Tailscale et se connecter

```sh
curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up
```

`tailscale up` affiche un lien. Ouvre-le et connecte-toi à ton compte Tailscale (l'offre gratuite suffit). Les joueurs n'ont pas besoin de compte.

Pour lancer `tailscale` sans `sudo` :

```sh
sudo tailscale set --operator=$USER
```

### 2. Garder le nom de la machine

L'URL est construite à partir du nom de la machine et du nom du tailnet. Pour qu'elle ne change jamais :

- Dans la [console d'administration](https://console.tailscale.com/admin/machines), ouvre le menu de cette machine et choisis **Disable key expiry**. Sinon la machine doit se reconnecter tous les 180 jours.
- Ne supprime pas la machine de la console et ne la renomme pas. Une machine réenregistrée peut recevoir un nom suffixé (`mon-pc-1`) et donc une autre URL.
- Ne change pas le nom du tailnet (**DNS** → **Tailnet name**) une fois que les joueurs ont installé l'app.

### 3. Activer Funnel

Le port est celui de `PORT` dans `.env`, 3000 par défaut. Remplace `3000` par ta valeur dans toutes les commandes.

```sh
tailscale funnel 3000
```

La première fois, Tailscale demande d'approuver Funnel dans le navigateur. Cette approbation active MagicDNS, les certificats HTTPS et l'autorisation Funnel du tailnet. La commande affiche ensuite :

```
Available on the internet:

https://mon-pc.<tailnet>.ts.net/
|-- proxy http://127.0.0.1:3000

Press Ctrl+C to exit.
```

Un nouveau nom peut mettre jusqu'à 10 minutes à être résolu sur internet. Coupe avec Ctrl-C.

### 4. Renseigner l'URL

Copie l'URL affichée dans `.env` :

```sh
PUBLIC_URL=https://mon-pc.<tailnet>.ts.net
```

`pnpm session` l'affiche en QR code pour les joueurs.

### 5. Empêcher la veille

Si le PC se met en veille, la partie s'arrête pour tout le monde. Sous GNOME, vérifie que la mise en veille automatique sur secteur est désactivée :

```sh
gsettings get org.gnome.settings-daemon.plugins.power sleep-inactive-ac-type
```

La réponse doit être `'nothing'`. Sinon, règle-la dans **Paramètres** → **Énergie** → **Suspension automatique**, ou avec :

```sh
gsettings set org.gnome.settings-daemon.plugins.power sleep-inactive-ac-type 'nothing'
```

Pour être tranquille quels que soient les réglages, lance la partie avec `systemd-inhibit` (voir plus bas). Il bloque la veille, la mise en veille sur inactivité et la fermeture du capot tant que la partie tourne, sans `sudo`.

## À chaque partie

Deux terminaux à la racine du repo.

Terminal 1, le serveur :

```sh
systemd-inhibit --what=sleep:idle:handle-lid-switch --who=RPG-App --why="Partie en cours" pnpm session
```

Terminal 2, l'exposition sur internet :

```sh
tailscale funnel 3000
```

Les joueurs scannent le QR code du terminal 1. La console MJ est à l'adresse affichée sous le QR code.

Avant que les joueurs arrivent, ouvre l'URL joueurs sur ton téléphone en 4G (Wi-Fi coupé) pour vérifier que tout répond.

## Fin de partie

1. Ctrl-C dans le terminal 2 : l'URL n'est plus joignable depuis internet.
2. Ctrl-C dans le terminal 1 : le serveur s'arrête et la veille redevient possible.

Coupe toujours Funnel en fin de partie. Tant qu'il tourne, l'URL est publique.

N'utilise pas `tailscale funnel --bg`. Ce mode continue en arrière-plan et reprend tout seul après un redémarrage du PC. Si tu l'as lancé par erreur :

```sh
tailscale funnel status
tailscale funnel reset
```

## Installer l'app sur un téléphone

Le téléphone ouvre l'URL joueurs, en scannant le QR code ou en la tapant.

- **Android (Chrome)** : menu ⋮ → **Installer l'application** (ou **Ajouter à l'écran d'accueil**).
- **iPhone (Safari)** : bouton Partager → **Sur l'écran d'accueil** → **Ajouter**. Il faut passer par Safari. Les notifications ne marcheront qu'à partir d'iOS 16.4 et uniquement depuis l'app installée.

L'app se lance ensuite depuis son icône, en plein écran, sans barre d'adresse.

## Dépannage

- **Le QR code pointe vers `localhost`** : `PUBLIC_URL` est vide ou contient `localhost` dans `.env`. Sur le téléphone, `localhost` désigne le téléphone lui-même. Mets l'URL affichée par `tailscale funnel`, du type `https://mon-pc.<tailnet>.ts.net`.
- **L'URL ne répond pas** : vérifie que `tailscale funnel 3000` tourne dans le terminal 2 et que le port est celui de `PORT`. `tailscale funnel status` ne montre que le mode `--bg` : il affiche « No serve config » même quand Funnel tourne au premier plan.
- **L'URL ne se résout pas juste après l'activation** : attends 10 minutes, le temps que le nom apparaisse sur internet.
- **`Access denied` en lançant `tailscale`** : relance `sudo tailscale set --operator=$USER`.
