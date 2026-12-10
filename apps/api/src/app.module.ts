import { type DynamicModule, Module } from "@nestjs/common";
import { CONFIG, type Config } from "./config";
import { HealthController } from "./health.controller";

@Module({ controllers: [HealthController] })
class AppModule {}

export function appModule(config: Config): DynamicModule {
  return {
    module: AppModule,
    global: true,
    providers: [{ provide: CONFIG, useValue: config }],
    exports: [CONFIG],
  };
}
