import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type GameKey, MinigameId } from "@rpg/shared";
import { z } from "zod";
import type { GameInstance } from "./games/define";
import { serverGames } from "./games/index";

export type Minigame = {
  [K in GameKey]: { id: MinigameId; title: string } & GameInstance<K>;
}[GameKey];

export const MINIGAMES = Symbol("Minigames");
export type MinigameRegistry = ReadonlyMap<MinigameId, Minigame>;

export class MinigamesFileError extends Error {}

const Envelope = z.strictObject({
  id: MinigameId,
  title: z.string().trim().min(1),
  game: z.literal(Object.keys(serverGames) as GameKey[]),
  config: z.unknown(),
});

const describe = (error: z.ZodError, prefix = "") =>
  error.issues.map(({ path, message }) => `${[prefix, ...path].join(".")}: ${message}`).join(", ");

export function loadMinigames(dir: string): MinigameRegistry {
  let files: string[];
  try {
    files = readdirSync(dir)
      .filter((name) => name.endsWith(".json"))
      .sort();
  } catch {
    throw new MinigamesFileError(`Dossier de mini-jeux illisible : ${dir}`);
  }

  const minigames = new Map<MinigameId, Minigame>();
  for (const file of files) {
    const path = join(dir, file);
    let json: unknown;
    try {
      json = JSON.parse(readFileSync(path, "utf8"));
    } catch {
      throw new MinigamesFileError(`Fichier de mini-jeu illisible ou JSON invalide : ${path}`);
    }

    const envelope = Envelope.safeParse(json);
    if (!envelope.success) throw new MinigamesFileError(`${path} : ${describe(envelope.error)}`);
    const { id, title, game, config } = envelope.data;
    const loaded = serverGames[game].load(config);
    if (!loaded.success) {
      throw new MinigamesFileError(`${path} : ${describe(loaded.error, "config")}`);
    }
    if (minigames.has(id)) {
      throw new MinigamesFileError(`${path} : identifiant de mini-jeu en double « ${id} »`);
    }
    minigames.set(id, { id, title, ...loaded.data });
  }
  return minigames;
}
