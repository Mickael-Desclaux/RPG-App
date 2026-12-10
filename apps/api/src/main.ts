import "reflect-metadata";
import { existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { NestFactory } from "@nestjs/core";
import { appModule } from "./app.module";
import { type Config, ConfigError, loadConfig, repoRoot } from "./config";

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
  const app = await NestFactory.create(appModule(config));
  app.setGlobalPrefix("api");
  await app.listen(config.port);
}

void bootstrap();
