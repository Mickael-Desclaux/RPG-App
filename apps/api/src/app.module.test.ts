import "reflect-metadata";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type INestApplication, Logger } from "@nestjs/common";
import { SessionCode } from "@rpg/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app.module";
import { SessionFileError, SessionStore } from "./session-store";

const config = { port: 0, gmPassword: "secret", dataDir: mkdtempSync(join(tmpdir(), "rpg-data-")) };

afterAll(() => rmSync(config.dataDir, { recursive: true, force: true }));

async function listen(app: INestApplication) {
  await app.listen(0);
  return app.getUrl();
}

describe("service des fronts", () => {
  const root = mkdtempSync(join(tmpdir(), "rpg-fronts-"));
  const fronts = { player: join(root, "player"), gm: join(root, "gm") };
  let app: INestApplication;
  let url: string;

  beforeAll(async () => {
    Logger.overrideLogger(false);
    for (const [name, dir] of Object.entries(fronts)) {
      mkdirSync(join(dir, "assets"), { recursive: true });
      writeFileSync(join(dir, "index.html"), `<title>${name}</title>`);
      writeFileSync(join(dir, "assets", `${name}.js`), `// ${name}`);
    }
    app = await createApp(config, fronts);
    url = await listen(app);
  });

  afterAll(async () => {
    await app.close();
    rmSync(root, { recursive: true, force: true });
  });

  const get = (path: string) => fetch(url + path);

  it.each([
    ["/", "player"],
    ["/une/route", "player"],
    ["/gm", "gm"],
    ["/gm/", "gm"],
    ["/gm/une/route", "gm"],
  ])("%s sert l'index de %s", async (path, name) => {
    const response = await get(path);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/text\/html/);
    expect(await response.text()).toBe(`<title>${name}</title>`);
  });

  it.each([
    ["/assets/player.js", "// player"],
    ["/gm/assets/gm.js", "// gm"],
  ])("%s sert le fichier", async (path, body) => {
    const response = await get(path);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/javascript/);
    expect(await response.text()).toBe(body);
  });

  it("laisse /api à l'API", async () => {
    expect(await (await get("/api/health")).json()).toEqual({ status: "ok" });
    const missing = await get("/api/inconnu");
    expect(missing.status).toBe(404);
    expect(await missing.json()).toMatchObject({ statusCode: 404 });
  });

  it("laisse /socket.io à Socket.IO", async () => {
    const response = await get("/socket.io/");
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ code: 0, message: "Transport unknown" });
  });
});

describe("sans build des fronts", () => {
  it("démarre et répond 404 sur /", async () => {
    const root = mkdtempSync(join(tmpdir(), "rpg-fronts-"));
    const app = await createApp(config, { player: join(root, "player"), gm: join(root, "gm") });
    const url = await listen(app);
    try {
      expect((await fetch(`${url}/`)).status).toBe(404);
      expect((await fetch(`${url}/gm/`)).status).toBe(404);
      expect((await fetch(`${url}/api/health`)).status).toBe(200);
    } finally {
      await app.close();
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("sessions au démarrage", () => {
  const session = {
    code: "AB12CD",
    createdAt: "2026-12-12T20:00:00.000Z",
    players: [],
    journal: [],
  };

  function dataDirWith(content: string) {
    const dataDir = mkdtempSync(join(tmpdir(), "rpg-data-"));
    mkdirSync(join(dataDir, "sessions"));
    writeFileSync(join(dataDir, "sessions", "AB12CD.json"), content);
    return dataDir;
  }

  it("recharge les sessions de data/sessions", async () => {
    const dataDir = dataDirWith(JSON.stringify(session));
    const fronts = { player: join(dataDir, "player"), gm: join(dataDir, "gm") };
    const app = await createApp({ ...config, dataDir }, fronts);
    try {
      expect(app.get(SessionStore).get(SessionCode.parse("AB12CD"))).toEqual({
        ...session,
        games: {},
      });
    } finally {
      await app.close();
      rmSync(dataDir, { recursive: true, force: true });
    }
  });

  it("refuse de démarrer sur un fichier de session corrompu", async () => {
    const dataDir = dataDirWith('{"code":');
    const fronts = { player: join(dataDir, "player"), gm: join(dataDir, "gm") };
    try {
      await expect(createApp({ ...config, dataDir }, fronts)).rejects.toThrow(SessionFileError);
    } finally {
      rmSync(dataDir, { recursive: true, force: true });
    }
  });
});
