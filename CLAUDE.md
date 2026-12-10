# RPG-App

Le brief complet est dans `docs/brief.md`. Le lire avant toute décision de conception.

## Déroulé d'une session de dev

1. Prendre le ticket suivant : l'issue ouverte au plus petit numéro (`gh issue list --state open --limit 1 --search "sort:created-asc"`), sauf si l'utilisateur en désigne un autre. Vérifier que les issues listées dans « Dépend de » sont fermées.
2. Créer une branche `ticket/<numéro>-<slug>`.
3. Implémenter uniquement le périmètre du ticket. Ce qui dépasse devient une nouvelle issue.
4. Cocher chaque case de « Vérification » avec la preuve (sortie de commande, capture). Les cases « Testé sur un vrai téléphone » demandent l'utilisateur : lui donner le scénario exact à dérouler.
5. Ouvrir une PR dont la description contient `Closes #<numéro>`.

## Règles

- TypeScript strict partout. Le contrat d'événements Socket.IO vit dans `packages/shared` ; les payloads entrants sont validés à la frontière du serveur.
- Rien de persistant hors de `data/` (ignoré par git) et des fichiers de contenu versionnés.
- Ne jamais régénérer les clés VAPID.
