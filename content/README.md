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
