import "reflect-metadata";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type INestApplication, Logger } from "@nestjs/common";
import {
  GM_NAMESPACE,
  GM_UNAUTHORIZED,
  type GmToServerEvents,
  type LinesLibrary,
  type ServerToGmEvents,
} from "@rpg/shared";
import { io, type Socket } from "socket.io-client";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app.module";
import { GmGateway, isGmPassword } from "./gm.gateway";

const dataDir = mkdtempSync(join(tmpdir(), "rpg-gm-"));
const config = { port: 0, gmPassword: "mot-de-passe-mj", dataDir };
const fronts = { player: join(dataDir, "player"), gm: join(dataDir, "gm") };
const linesDir = join(dataDir, "lines");
const notify = {
  target: "all",
  title: "Oxygène",
  body: "Niveau critique.",
  level: "alert",
} as const;

type GmClient = Socket<ServerToGmEvents, GmToServerEvents>;

describe("namespace MJ", () => {
  let app: INestApplication;
  let url: string;
  const received: string[] = [];
  const clients: GmClient[] = [];

  beforeAll(async () => {
    Logger.overrideLogger(false);
    mkdirSync(linesDir);
    writeFileSync(join(linesDir, "mission.md"), "# Mission\n## Arrivée\n### accueil\nBienvenue.\n");
    app = await createApp(config, fronts, linesDir);
    await app.listen(0);
    url = (await app.getUrl()).replace("[::1]", "localhost");
    app
      .get(GmGateway)
      .namespace.on("connection", (socket) => socket.onAny((event) => received.push(event)));
  });

  afterEach(() => {
    for (const client of clients.splice(0)) client.disconnect();
    received.length = 0;
  });

  afterAll(async () => {
    await app.close();
    rmSync(dataDir, { recursive: true, force: true });
  });

  function open(auth?: object) {
    const client: GmClient = io(url + GM_NAMESPACE, {
      ...(auth && { auth }),
      transports: ["websocket"],
      reconnection: false,
    });
    clients.push(client);
    return client;
  }

  function connect(auth?: object) {
    const client = open(auth);
    return new Promise<{ client: GmClient; error: Error | null }>((done) => {
      client.once("connect", () => done({ client, error: null }));
      client.once("connect_error", (error) => done({ client, error }));
    });
  }

  const settle = () => new Promise((wait) => setTimeout(wait, 200));

  it.each([
    ["sans mot de passe", undefined],
    ["avec un mauvais mot de passe", { password: "faux" }],
    ["avec un mot de passe qui n'est pas un texte", { password: 42 }],
  ])("refuse la connexion %s", async (_, auth) => {
    const { client, error } = await connect(auth);
    expect(error?.message).toBe(GM_UNAUTHORIZED);
    expect(client.connected).toBe(false);
  });

  it("refuse un gm:notify sans authentification", async () => {
    const { client } = await connect({ password: "faux" });
    client.emit("gm:notify", notify);
    await settle();
    expect(received).toEqual([]);
  });

  it("accepte la MJ avec le bon mot de passe et reçoit ses événements", async () => {
    const { client, error } = await connect({ password: config.gmPassword });
    expect(error).toBeNull();
    client.emit("gm:notify", notify);
    await settle();
    expect(received).toEqual(["gm:notify"]);
  });

  it("envoie la bibliothèque de répliques à la MJ authentifiée", async () => {
    const client = open({ password: config.gmPassword });
    const library = await new Promise<LinesLibrary>((done) => client.once("lines:library", done));
    expect(library).toEqual({
      scenarios: [
        {
          id: "mission",
          title: "Mission",
          scenes: [{ title: "Arrivée", lines: [{ id: "accueil", text: "Bienvenue." }] }],
        },
      ],
    });
  });
});

describe("isGmPassword", () => {
  it.each([
    [{ password: "secret" }, true],
    [{ password: "secret " }, false],
    [{ password: "" }, false],
    [{}, false],
    [null, false],
    ["secret", false],
  ])("%o → %s", (auth, expected) => {
    expect(isGmPassword(auth, "secret")).toBe(expected);
  });
});
