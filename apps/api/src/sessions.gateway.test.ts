import "reflect-metadata";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type INestApplication, Logger } from "@nestjs/common";
import {
  type AiSpeak,
  GM_NAMESPACE,
  type GmToServerEvents,
  type Notify,
  type PlayerSessionState,
  type PlayerToServerEvents,
  type ServerToClientEvents,
  type ServerToGmEvents,
  type SessionSnapshot,
} from "@rpg/shared";
import { io, type Socket } from "socket.io-client";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app.module";

type GmClient = Socket<ServerToGmEvents, GmToServerEvents>;
type PlayerClient = Socket<ServerToClientEvents, PlayerToServerEvents>;

const password = "mot-de-passe-mj";
const ripley = "3f2b8c1e-4a5d-4e6f-8a7b-9c0d1e2f3a4b";
const hicks = "9b8a7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
const welcome = "Bienvenue à bord du Vanguard.";

const sockets: Socket[] = [];
const apps: INestApplication[] = [];
const dirs: string[] = [];

beforeAll(() => Logger.overrideLogger(false));

afterEach(async () => {
  for (const socket of sockets.splice(0)) socket.disconnect();
  for (const app of apps.splice(0)) await app.close();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

async function start(dataDir = mkdtempSync(join(tmpdir(), "rpg-sessions-"))) {
  if (!dirs.includes(dataDir)) dirs.push(dataDir);
  const fronts = { player: join(dataDir, "player"), gm: join(dataDir, "gm") };
  const lines = join(dataDir, "lines");
  mkdirSync(lines, { recursive: true });
  writeFileSync(join(lines, "mission.md"), `# Mission\n## Arrivée\n### accueil\n${welcome}\n`);
  const games = join(dataDir, "minigames");
  mkdirSync(games, { recursive: true });
  const keypad = (id: string, title: string, prompt: string, code: string) =>
    writeFileSync(
      join(games, `${id}.json`),
      JSON.stringify({ id, title, game: "keypad", config: { prompt, code } }),
    );
  keypad("porte-soute", "Porte de la soute", "Code ?", "0123");
  keypad("radar", "Radar", "Fréquence ?", "7");
  const app = await createApp({ port: 0, gmPassword: password, dataDir }, fronts, lines, games);
  apps.push(app);
  await app.listen(0);
  const url = (await app.getUrl()).replace("[::1]", "localhost");
  return { app, url, dataDir };
}

function connect<S extends Socket>(url: string, auth?: object): Promise<S> {
  const socket = io(url, { ...(auth && { auth }), transports: ["websocket"], reconnection: false });
  sockets.push(socket);
  return new Promise((done, fail) => {
    socket.once("connect", () => done(socket as S));
    socket.once("connect_error", fail);
  });
}

const gm = (url: string) => connect<GmClient>(url + GM_NAMESPACE, { password });
const player = (url: string) => connect<PlayerClient>(url);

function nextSnapshot(client: GmClient, accept: (snapshot: SessionSnapshot) => boolean) {
  return new Promise<SessionSnapshot>((done) => {
    const listener = (snapshot: SessionSnapshot) => {
      if (!accept(snapshot)) return;
      client.off("session:snapshot", listener);
      done(snapshot);
    };
    client.on("session:snapshot", listener);
  });
}

async function createSession(mj: GmClient) {
  const created = nextSnapshot(mj, () => true);
  mj.emit("gm:session:create", {});
  return (await created).code;
}

const keypad = (attempts: number, unlocked: boolean) => ({
  prompt: "Code ?",
  attempts,
  unlocked,
});

const porte = (attempts = 0, unlocked = false) => ({
  id: "porte-soute",
  title: "Porte de la soute",
  game: "keypad",
  view: keypad(attempts, unlocked),
});

function play(tab: PlayerClient, input: unknown, minigameId = "porte-soute") {
  return tab.timeout(2000).emitWithAck("minigame:play", { minigameId, input });
}

function rejoin(tab: PlayerClient, sessionCode: string, playerId = ripley, name = "Ripley") {
  const state = new Promise<PlayerSessionState>((done) => tab.once("session:state", done));
  tab.emit("player:join", { sessionCode, playerId, name });
  return state;
}

const presence = (snapshot: SessionSnapshot) =>
  snapshot.players.map(({ name, connected }) => [name, connected]);

describe("sessions et présence", () => {
  it("crée une session avec un code et l'ajoute à la liste", async () => {
    const { url } = await start();
    const mj = await gm(url);
    const listed = new Promise<string[]>((done) =>
      mj.on("session:list", ({ sessions }) => {
        if (sessions.length > 0) done(sessions.map((session) => session.code));
      }),
    );
    const code = await createSession(mj);
    expect(code).toMatch(/^[A-Z0-9]{6}$/);
    expect(await listed).toEqual([code]);
  });

  it("affiche un joueur connecté puis déconnecté quand il ferme l'onglet", async () => {
    const { url } = await start();
    const mj = await gm(url);
    const code = await createSession(mj);

    const tab = await player(url);
    const joined = nextSnapshot(mj, (s) => s.players.length === 1);
    tab.emit("player:join", { sessionCode: code, playerId: ripley, name: "Ripley" });
    expect(presence(await joined)).toEqual([["Ripley", true]]);

    const left = nextSnapshot(mj, (s) => s.players[0]?.connected === false);
    tab.disconnect();
    expect(presence(await left)).toEqual([["Ripley", false]]);
  });

  it("garde le joueur connecté tant qu'un de ses onglets reste ouvert", async () => {
    const { url } = await start();
    const mj = await gm(url);
    const code = await createSession(mj);
    const join = { sessionCode: code, playerId: ripley, name: "Ripley" };

    const [first, second] = [await player(url), await player(url)];
    const both = nextSnapshot(mj, (s) => s.players[0]?.connected === true);
    first.emit("player:join", join);
    await both;
    const secondJoined = nextSnapshot(mj, () => true);
    second.emit("player:join", join);
    await secondJoined;

    const afterFirst = nextSnapshot(mj, () => true);
    first.disconnect();
    expect(presence(await afterFirst)).toEqual([["Ripley", true]]);

    const afterSecond = nextSnapshot(mj, () => true);
    second.disconnect();
    expect(presence(await afterSecond)).toEqual([["Ripley", false]]);
  });

  it("refuse un code de session inconnu ou un payload invalide", async () => {
    const { url } = await start();
    const tab = await player(url);
    const rejection = () =>
      new Promise((done) => tab.once("join:rejected", ({ reason }) => done(reason)));

    const unknown = rejection();
    tab.emit("player:join", { sessionCode: "ZZZZZZ", playerId: ripley, name: "Ripley" });
    expect(await unknown).toBe("unknown-session");

    const invalid = rejection();
    tab.emit("player:join", { sessionCode: "ZZZZZZ", playerId: "42", name: "Ripley" });
    expect(await invalid).toBe("invalid");
  });

  it("garde les joueurs d'une session rouverte après redémarrage", async () => {
    const first = await start();
    const mj = await gm(first.url);
    const code = await createSession(mj);
    for (const [playerId, name] of [
      [ripley, "Ripley"],
      [hicks, "Hicks"],
    ] as const) {
      const tab = await player(first.url);
      const joined = nextSnapshot(mj, (s) => s.players.some((p) => p.id === playerId));
      tab.emit("player:join", { sessionCode: code, playerId, name });
      await joined;
    }
    for (const socket of sockets.splice(0)) socket.disconnect();
    await apps.splice(0)[0]?.close();

    const second = await start(first.dataDir);
    const reopened = await gm(second.url);
    const snapshot = nextSnapshot(reopened, () => true);
    reopened.emit("gm:session:open", { sessionCode: code });
    expect(presence(await snapshot)).toEqual([
      ["Ripley", false],
      ["Hicks", false],
    ]);
  });

  it("envoie au joueur son état courant quand il rejoint", async () => {
    const { url } = await start();
    const code = await createSession(await gm(url));
    const tab = await player(url);
    const state = new Promise<PlayerSessionState>((done) => tab.once("session:state", done));
    tab.emit("player:join", {
      sessionCode: code.toLowerCase(),
      playerId: ripley,
      name: " Ripley ",
    });
    expect(await state).toEqual({
      sessionCode: code,
      player: { id: ripley, name: "Ripley" },
      minigames: [],
      recentLines: [],
    });
  });

  it("rend à chaque joueur les mini-jeux et répliques qui le visent", async () => {
    const dataDir = mkdtempSync(join(tmpdir(), "rpg-sessions-"));
    const at = "2026-12-12T20:10:00.000Z";
    const toHicks = { playerIds: [hicks] };
    mkdirSync(join(dataDir, "sessions"));
    writeFileSync(
      join(dataDir, "sessions", "AB12CD.json"),
      JSON.stringify({
        code: "AB12CD",
        createdAt: at,
        players: [{ id: ripley, name: "Ripley", joinedAt: at }],
        journal: [
          { kind: "minigame", at, target: "all", minigameId: "porte-soute", action: "unlock" },
          { kind: "minigame", at, target: toHicks, minigameId: "radar", action: "unlock" },
          { kind: "minigame", at, target: "all", minigameId: "fantome", action: "unlock" },
          {
            kind: "speak",
            id: "m1",
            at,
            target: "all",
            text: "Bienvenue à bord.",
            lineId: "intro",
          },
          { kind: "speak", id: "m2", at, target: toHicks, text: "Hicks, au rapport." },
          { kind: "notify", id: "n1", at, target: "all", title: "T", body: "B", level: "info" },
        ],
      }),
    );
    const { url } = await start(dataDir);
    const stateOf = async (tab: PlayerClient, playerId: string, name: string) => {
      const { minigames, recentLines } = await rejoin(tab, "AB12CD", playerId, name);
      return { minigames: minigames.map(({ id }) => id), recentLines };
    };
    const tab = await player(url);
    expect(await stateOf(tab, ripley, "Ripley")).toEqual({
      minigames: ["porte-soute"],
      recentLines: [{ id: "m1", text: "Bienvenue à bord." }],
    });
    expect(await play(tab, { guess: "0123" }, "fantome")).toEqual({ rejected: true });
    expect(await stateOf(await player(url), hicks, "Hicks")).toEqual({
      minigames: ["porte-soute", "radar"],
      recentLines: [
        { id: "m1", text: "Bienvenue à bord." },
        { id: "m2", text: "Hicks, au rapport." },
      ],
    });
  });
});

describe("actions MJ → joueurs", () => {
  async function table() {
    const started = await start();
    const mj = await gm(started.url);
    const code = await createSession(mj);
    const seat = async (playerId: string, name: string) => {
      const tab = await player(started.url);
      const state = new Promise((done) => tab.once("session:state", done));
      tab.emit("player:join", { sessionCode: code, playerId, name });
      await state;
      const received: Notify[] = [];
      tab.on("notify", (notify) => received.push(notify));
      const spoken: AiSpeak[] = [];
      tab.on("ai:speak", (line) => spoken.push(line));
      return { tab, received, spoken };
    };
    return {
      ...started,
      mj,
      code,
      ripley: await seat(ripley, "Ripley"),
      hicks: await seat(hicks, "Hicks"),
    };
  }

  const journaled = (mj: GmClient, count: number) =>
    nextSnapshot(mj, (s) => s.journal.length === count);

  const message = (title: string, target: "all" | { playerIds: string[] } = "all") =>
    ({ target, title, body: `Corps de ${title}`, level: "warning" }) as const;

  it("applique les verrous par joueur et retrouve leur état à la reconnexion", async () => {
    const { mj, url, code, ripley: r, hicks: h } = await table();
    const target = { playerIds: [ripley] };
    const game = { minigameId: "porte-soute", target };
    const hicksEvents: string[] = [];
    h.tab.on("minigame:unlock", ({ minigameId }) => hicksEvents.push(minigameId));

    const opened = new Promise((done) => r.tab.once("minigame:unlock", done));
    mj.emit("gm:minigame", { ...game, minigameId: "inconnu", action: "unlock" });
    mj.emit("gm:minigame", { ...game, action: "unlock" });
    expect(await opened).toEqual({
      minigameId: game.minigameId,
      title: "Porte de la soute",
      game: "keypad",
      view: keypad(0, false),
    });

    expect((await rejoin(h.tab, code, hicks, "Hicks")).minigames).toEqual([]);
    expect(hicksEvents).toEqual([]);
    r.tab.disconnect();
    const back = await player(url);
    expect((await rejoin(back, code)).minigames).toEqual([porte()]);

    const locked = new Promise((done) => back.once("minigame:lock", done));
    const logged = journaled(mj, 2);
    mj.emit("gm:minigame", { ...game, action: "lock" });
    expect(await locked).toEqual({ minigameId: game.minigameId });
    expect((await logged).journal).toEqual(
      ["unlock", "lock"].map((action) => ({
        kind: "minigame",
        at: expect.any(String),
        ...game,
        action,
      })),
    );
    expect(await play(back, { guess: "0123" })).toEqual({ rejected: true });
    back.disconnect();
    expect((await rejoin(await player(url), code)).minigames).toEqual([]);
  });

  it("joue au clavier du joueur autorisé et garde sa progression après redémarrage", async () => {
    const { mj, url, code, dataDir, ripley: r, hicks: h } = await table();
    expect(await play(r.tab, { guess: "0123" })).toEqual({ rejected: true });
    const opened = new Promise((done) => r.tab.once("minigame:unlock", done));
    mj.emit("gm:minigame", {
      target: { playerIds: [ripley] },
      minigameId: "porte-soute",
      action: "unlock",
    });
    await opened;

    expect(await play(await player(url), { guess: "0123" })).toEqual({ rejected: true });
    expect(await play(h.tab, { guess: "0123" })).toEqual({ rejected: true });
    expect(await play(r.tab, { guess: 123 })).toEqual({ rejected: true });
    expect(await play(r.tab, {})).toEqual({ rejected: true });
    expect(await play(r.tab, { guess: "123" })).toEqual({ view: keypad(1, false) });
    expect(await play(r.tab, { guess: "0123" })).toEqual({ view: keypad(2, true) });
    expect(await play(r.tab, { guess: "999" })).toEqual({ view: keypad(2, true) });

    for (const socket of sockets.splice(0)) socket.disconnect();
    await apps.splice(0)[0]?.close();
    const second = await start(dataDir);
    expect((await rejoin(await player(second.url), code)).minigames).toEqual([porte(2, true)]);
  });

  it("inscrit au journal MJ chaque partie acceptée, sans les refus", async () => {
    const { mj, ripley: r } = await table();
    const target = { playerIds: [ripley] };
    const opened = journaled(mj, 1);
    mj.emit("gm:minigame", { target, minigameId: "porte-soute", action: "unlock" });
    await opened;
    await play(r.tab, { guess: 123 });
    const logged = journaled(mj, 3);
    await play(r.tab, { guess: "123" });
    await play(r.tab, { guess: "0123" });
    const plays = (await logged).journal.slice(1);
    expect(plays).toEqual(
      ["Code « 123 » refusé (essai 1)", "Code « 0123 » accepté (essai 2)"].map((summary) => ({
        kind: "minigame-play",
        at: expect.any(String),
        playerId: ripley,
        minigameId: "porte-soute",
        summary,
      })),
    );
  });

  it("débloque pour tous avec la progression propre à chaque joueur", async () => {
    const { mj, ripley: r, hicks: h } = await table();
    const unlocked = (tab: PlayerClient) =>
      new Promise((done) => tab.once("minigame:unlock", ({ view }) => done(view)));
    const opened = unlocked(r.tab);
    mj.emit("gm:minigame", {
      target: { playerIds: [ripley] },
      minigameId: "porte-soute",
      action: "unlock",
    });
    await opened;
    await play(r.tab, { guess: "999" });

    const views = [unlocked(r.tab), unlocked(h.tab)];
    mj.emit("gm:minigame", { target: "all", minigameId: "porte-soute", action: "unlock" });
    expect(await Promise.all(views)).toEqual([keypad(1, false), keypad(0, false)]);
  });

  it("n'envoie qu'au joueur ciblé, puis à tous", async () => {
    const { mj, ripley: r, hicks: h } = await table();

    const first = journaled(mj, 1);
    mj.emit("gm:notify", message("Pour Hicks", { playerIds: [hicks] }));
    await first;
    const second = journaled(mj, 2);
    mj.emit("gm:notify", message("Pour tous"));
    await second;
    await new Promise((done) => setTimeout(done, 50));

    expect(h.received.map((n) => n.title)).toEqual(["Pour Hicks", "Pour tous"]);
    expect(r.received.map((n) => n.title)).toEqual(["Pour tous"]);
    expect(h.received[0]).toEqual({
      id: expect.any(String),
      title: "Pour Hicks",
      body: "Corps de Pour Hicks",
      level: "warning",
    });
  });

  it("inscrit l'envoi au journal et le conserve après redémarrage", async () => {
    const { mj, code, dataDir } = await table();
    const logged = journaled(mj, 1);
    mj.emit("gm:notify", message("Alerte coque", { playerIds: [ripley] }));
    const [entry] = (await logged).journal;
    expect(entry).toEqual({
      kind: "notify",
      id: expect.any(String),
      at: expect.any(String),
      target: { playerIds: [ripley] },
      title: "Alerte coque",
      body: "Corps de Alerte coque",
      level: "warning",
    });

    for (const socket of sockets.splice(0)) socket.disconnect();
    await apps.splice(0)[0]?.close();
    const second = await start(dataDir);
    const reopened = await gm(second.url);
    const snapshot = nextSnapshot(reopened, () => true);
    reopened.emit("gm:session:open", { sessionCode: code });
    expect((await snapshot).journal).toEqual([entry]);
  });

  it("ignore un titre vide, une cible hors session ou l'absence de session ouverte", async () => {
    const { url, mj, ripley: r } = await table();
    const idle = await gm(url);
    idle.emit("gm:notify", message("Sans session"));
    mj.emit("gm:notify", { ...message("Titre vide"), title: " " });
    mj.emit(
      "gm:notify",
      message("Fantôme", { playerIds: ["0e1d2c3b-4a59-4687-9a6b-5c4d3e2f1a0b"] }),
    );
    const logged = journaled(mj, 1);
    mj.emit("gm:notify", message("Valide"));
    expect((await logged).journal.map((e) => e.kind === "notify" && e.title)).toEqual(["Valide"]);
    await new Promise((done) => setTimeout(done, 50));
    expect(r.received.map((n) => n.title)).toEqual(["Valide"]);
  });

  it("fait parler l'IA au joueur ciblé, puis à tous", async () => {
    const { mj, ripley: r, hicks: h } = await table();

    const first = journaled(mj, 1);
    mj.emit("gm:speak", { target: { playerIds: [hicks] }, text: "Hicks, au rapport." });
    await first;
    const second = journaled(mj, 2);
    mj.emit("gm:speak", { target: "all", text: "Bienvenue à bord." });
    await second;
    await new Promise((done) => setTimeout(done, 50));

    expect(h.spoken).toEqual([
      { id: expect.any(String), text: "Hicks, au rapport." },
      { id: expect.any(String), text: "Bienvenue à bord." },
    ]);
    expect(r.spoken.map((line) => line.text)).toEqual(["Bienvenue à bord."]);
  });

  it("inscrit la réplique au journal", async () => {
    const { mj } = await table();
    const logged = journaled(mj, 1);
    mj.emit("gm:speak", { target: { playerIds: [ripley] }, text: "Ripley, ici Mère." });
    expect((await logged).journal).toEqual([
      {
        kind: "speak",
        id: expect.any(String),
        at: expect.any(String),
        target: { playerIds: [ripley] },
        text: "Ripley, ici Mère.",
      },
    ]);
  });

  it("dit la réplique de la bibliothèque au joueur ciblé et l'inscrit au journal", async () => {
    const { mj, ripley: r, hicks: h } = await table();
    const logged = journaled(mj, 1);
    mj.emit("gm:speak", { target: { playerIds: [hicks] }, lineId: "accueil" });
    expect((await logged).journal).toEqual([
      {
        kind: "speak",
        id: expect.any(String),
        at: expect.any(String),
        target: { playerIds: [hicks] },
        text: welcome,
        lineId: "accueil",
      },
    ]);
    await new Promise((done) => setTimeout(done, 50));
    expect(h.spoken).toEqual([{ id: expect.any(String), text: welcome }]);
    expect(r.spoken).toEqual([]);
  });

  it("ignore une réplique absente de la bibliothèque", async () => {
    const { mj, ripley: r } = await table();
    mj.emit("gm:speak", { target: "all", lineId: "inconnue" });
    const logged = journaled(mj, 1);
    mj.emit("gm:speak", { target: "all", text: "Texte libre" });
    expect((await logged).journal.map((e) => e.kind === "speak" && e.text)).toEqual([
      "Texte libre",
    ]);
    await new Promise((done) => setTimeout(done, 50));
    expect(r.spoken.map((line) => line.text)).toEqual(["Texte libre"]);
  });

  it("rend au joueur hors ligne la réplique envoyée en son absence", async () => {
    const { url, mj, code, ripley: r } = await table();
    const left = nextSnapshot(mj, (s) => s.players[0]?.connected === false);
    r.tab.disconnect();
    await left;
    const logged = journaled(mj, 1);
    mj.emit("gm:speak", { target: { playerIds: [ripley] }, lineId: "accueil" });
    await logged;

    const tab = await player(url);
    const state = new Promise<PlayerSessionState>((done) => tab.once("session:state", done));
    tab.emit("player:join", { sessionCode: code, playerId: ripley, name: "Ripley" });
    expect((await state).recentLines).toEqual([{ id: expect.any(String), text: welcome }]);
  });
});
