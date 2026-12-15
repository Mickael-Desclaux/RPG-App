# Contenu de la partie

## Répliques de l'IA (`lines/`)

Un fichier Markdown par scénario. Le nom du fichier sert d'identifiant au scénario : minuscules, chiffres et tirets (`epave-du-vanguard.md`).

```markdown
# Épave du Vanguard

## Le réveil

### reveil-intro

Cycle de stase interrompu. Bonjour, équipage.

Vos constantes sont stables.
```

- `#` : titre du scénario, une seule fois, en première ligne.
- `##` : une scène. Chaque scène contient au moins une réplique.
- `###` : l'identifiant d'une réplique (minuscules, chiffres et tirets), unique dans tous les fichiers.
- Le texte de la réplique suit son identifiant. Les lignes qui se suivent forment un seul paragraphe. Une ligne vide commence un nouveau paragraphe. 2000 caractères au plus.

L'API vérifie les fichiers au démarrage. En cas d'erreur, elle refuse de démarrer et indique le fichier et la ligne à corriger.

## Mini-jeux (`minigames/`)

Un fichier JSON par mini-jeu. Chaque mini-jeu utilise un jeu, c'est-à-dire un module de code qui fixe son écran et ses règles. Le fichier choisit le jeu et le règle.

```json
{
  "id": "porte-soute",
  "title": "Porte de la soute",
  "game": "keypad",
  "config": { "prompt": "Saisissez le code du sas de fret.", "code": "0371" }
}
```

- `id` : l'identifiant que la MJ débloque (minuscules, chiffres et tirets), unique dans tous les fichiers.
- `title` : le titre affiché au joueur.
- `game` : le jeu utilisé. Il doit exister dans le code.
- `config` : les réglages propres à ce jeu. Ils restent sur le serveur. Le joueur ne voit que ce que le jeu choisit de lui montrer.

Jeux disponibles :

- `keypad` : un clavier à code. `prompt` est la consigne affichée, `code` la réponse attendue, que le joueur ne reçoit jamais. Le serveur compte les essais. Une fois le code trouvé, l'accès reste ouvert.

L'API vérifie les fichiers au démarrage. En cas d'erreur, elle refuse de démarrer et indique le fichier et le champ à corriger (par exemple `config.code`).

Pour créer un nouveau jeu, voir [Ajouter un jeu](../docs/mini-jeux.md).
