import { resolve } from "node:path";
import { z } from "zod";

export const repoRoot = resolve(__dirname, "../../..");

export type Fronts = {
  readonly player: string;
  readonly gm: string;
};

export const fronts: Fronts = {
  player: resolve(repoRoot, "apps/player/dist"),
  gm: resolve(repoRoot, "apps/gm/dist"),
};

export const linesDir = resolve(repoRoot, "content/lines");
export const minigamesDir = resolve(repoRoot, "content/minigames");

export type Config = {
  readonly port: number;
  readonly gmPassword: string;
  readonly dataDir: string;
};

export const CONFIG = Symbol("Config");

export class ConfigError extends Error {}

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  GM_PASSWORD: z.string().min(1),
  DATA_DIR: z.string().min(1).default("data"),
});

type EnvVar = keyof typeof envSchema.shape;

const expected: Record<EnvVar, string> = {
  PORT: "doit être un entier entre 1 et 65535",
  GM_PASSWORD: "est obligatoire (mot de passe de la console MJ)",
  DATA_DIR: "ne doit pas être vide",
};

export function loadConfig(env: Record<string, string | undefined>): Config {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    const invalid = new Set(result.error.issues.map((issue) => issue.path[0] as EnvVar));
    const lines = [...invalid].map((name) => `  - ${name} ${expected[name]}`);
    throw new ConfigError(
      ["Configuration invalide (fichier .env à la racine du repo) :", ...lines].join("\n"),
    );
  }
  const { PORT, GM_PASSWORD, DATA_DIR } = result.data;
  return { port: PORT, gmPassword: GM_PASSWORD, dataDir: resolve(repoRoot, DATA_DIR) };
}
