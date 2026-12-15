import "reflect-metadata";
import { existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { createApp } from "./app.module";
import { type Config, ConfigError, fronts, loadConfig, repoRoot } from "./config";
import { LinesFileError } from "./lines";
import { MinigamesFileError } from "./minigames";
import { SessionFileError } from "./session-store";

function readConfig(): Config {
  const envFile = resolve(repoRoot, ".env");
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  try {
    return loadConfig(process.env);
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    console.error(error.message);
    process.exit(1);
  }
}

async function bootstrap() {
  const config = readConfig();
  mkdirSync(config.dataDir, { recursive: true });
  try {
    const app = await createApp(config, fronts);
    await app.listen(config.port);
  } catch (error) {
    if (
      !(
        error instanceof SessionFileError ||
        error instanceof LinesFileError ||
        error instanceof MinigamesFileError
      )
    )
      throw error;
    console.error(error.message);
    process.exit(1);
  }
}

void bootstrap();
