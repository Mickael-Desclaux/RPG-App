import { type DynamicModule, Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { ServeStaticModule } from "@nestjs/serve-static";
import type { LinesLibrary } from "@rpg/shared";
import { CONFIG, type Config, type Fronts, linesDir, minigamesDir } from "./config";
import { GmGateway } from "./gm.gateway";
import { HealthController } from "./health.controller";
import { LINES, loadLines } from "./lines";
import { loadMinigames, MINIGAMES, type MinigameRegistry } from "./minigames";
import { PlayerGateway } from "./player.gateway";
import { Presence } from "./presence";
import { SessionStore } from "./session-store";

const apiRoutes = ["/api/{*rest}", "/socket.io/{*rest}"];

@Module({ controllers: [HealthController] })
class AppModule {}

function appModule(
  config: Config,
  fronts: Fronts,
  sessions: SessionStore,
  library: LinesLibrary,
  minigames: MinigameRegistry,
): DynamicModule {
  return {
    module: AppModule,
    global: true,
    imports: [
      ServeStaticModule.forRoot(
        { rootPath: fronts.gm, serveRoot: "/gm" },
        { rootPath: fronts.player, exclude: apiRoutes },
      ),
    ],
    providers: [
      { provide: CONFIG, useValue: config },
      { provide: SessionStore, useValue: sessions },
      { provide: LINES, useValue: library },
      { provide: MINIGAMES, useValue: minigames },
      Presence,
      GmGateway,
      PlayerGateway,
    ],
    exports: [CONFIG, SessionStore],
  };
}

export async function createApp(
  config: Config,
  fronts: Fronts,
  lines = linesDir,
  minigames = minigamesDir,
) {
  const library = loadLines(lines);
  const games = loadMinigames(minigames);
  const sessions = SessionStore.open(config.dataDir);
  const app = await NestFactory.create(appModule(config, fronts, sessions, library, games));
  app.setGlobalPrefix("api");
  return app;
}
