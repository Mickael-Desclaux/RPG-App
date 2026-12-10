import { existsSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";
import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig } from "./config";

describe("loadConfig", () => {
  it("applique les valeurs par défaut", () => {
    const config = loadConfig({ GM_PASSWORD: "secret" });
    expect(config).toMatchObject({ port: 3000, gmPassword: "secret" });
    expect(isAbsolute(config.dataDir)).toBe(true);
    expect(config.dataDir.endsWith("/data")).toBe(true);
    expect(existsSync(join(dirname(config.dataDir), "pnpm-workspace.yaml"))).toBe(true);
  });

  it("lit PORT et résout DATA_DIR depuis la racine du repo", () => {
    const config = loadConfig({ GM_PASSWORD: "secret", PORT: "8080", DATA_DIR: "tmp/donnees" });
    expect(config.port).toBe(8080);
    expect(existsSync(join(config.dataDir, "../../pnpm-workspace.yaml"))).toBe(true);
  });

  it("refuse un GM_PASSWORD manquant en nommant la variable", () => {
    expect(() => loadConfig({})).toThrow(ConfigError);
    expect(() => loadConfig({})).toThrow(/GM_PASSWORD/);
  });

  it.each(["abc", "0", "70000", "80.5"])("refuse PORT=%s", (port) => {
    expect(() => loadConfig({ GM_PASSWORD: "secret", PORT: port })).toThrow(/PORT/);
  });

  it("nomme chaque variable invalide", () => {
    expect(() => loadConfig({ PORT: "abc" })).toThrow(
      /PORT[\s\S]*GM_PASSWORD|GM_PASSWORD[\s\S]*PORT/,
    );
  });
});
