import { type DynamicModule, Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { ServeStaticModule } from "@nestjs/serve-static";
import { CONFIG, type Config, type Fronts } from "./config";
import { HealthController } from "./health.controller";

const apiRoutes = ["/api/{*rest}", "/socket.io/{*rest}"];

@Module({ controllers: [HealthController] })
class AppModule {}

function appModule(config: Config, fronts: Fronts): DynamicModule {
  return {
    module: AppModule,
    global: true,
    imports: [
      ServeStaticModule.forRoot(
        { rootPath: fronts.gm, serveRoot: "/gm" },
        { rootPath: fronts.player, exclude: apiRoutes },
      ),
    ],
    providers: [{ provide: CONFIG, useValue: config }],
    exports: [CONFIG],
  };
}

export async function createApp(config: Config, fronts: Fronts) {
  const app = await NestFactory.create(appModule(config, fronts));
  app.setGlobalPrefix("api");
  return app;
}
