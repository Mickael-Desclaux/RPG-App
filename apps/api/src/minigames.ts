import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Minigame, type MinigameId } from "@rpg/shared";

export const MINIGAMES = Symbol("Minigames");
export type MinigameRegistry = ReadonlyMap<MinigameId, Minigame>;

export class MinigamesFileError extends Error {}

export function loadMinigames(dir: string): MinigameRegistry {
  let files: string[];
  try {
    files = readdirSync(dir)
      .filter((name) => name.endsWith(".json"))
      .sort();
  } catch {
    throw new MinigamesFileError(`Dossier de mini-jeux illisible : ${dir}`);
  }

  const games = new Map<MinigameId, Minigame>();
  for (const file of files) {
    const path = join(dir, file);
    let json: unknown;
    try {
      json = JSON.parse(readFileSync(path, "utf8"));
    } catch {
      throw new MinigamesFileError(`Fichier de mini-jeu illisible ou JSON invalide : ${path}`);
    }

    const parsed = Minigame.safeParse(json);
    if (!parsed.success) {
      const fields = parsed.error.issues.map(
        ({ path, message }) => `${path.join(".")}: ${message}`,
      );
      throw new MinigamesFileError(`${path} : ${fields.join(", ")}`);
    }
    const game = parsed.data;
    if (games.has(game.id)) {
      throw new MinigamesFileError(`${path} : identifiant de mini-jeu en double « ${game.id} »`);
    }
    games.set(game.id, game);
  }
  return games;
}
