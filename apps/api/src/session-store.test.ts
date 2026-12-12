import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { SessionCode } from "@rpg/shared";
import { afterEach, describe, expect, it } from "vitest";
import { SessionState } from "./session";
import { SessionFileError, SessionStore } from "./session-store";

const code = SessionCode.parse("AB12CD");
const ripley = "3f2b8c1e-4a5d-4e6f-8a7b-9c0d1e2f3a4b";

function state(journalLength: number): SessionState {
  return SessionState.parse({
    code: "AB12CD",
    createdAt: "2026-12-12T20:00:00.000Z",
    players: [{ id: ripley, name: "Ripley", joinedAt: "2026-12-12T20:01:00.000Z" }],
    journal: Array.from({ length: journalLength }, (_, i) => ({
      kind: "speak",
      id: `m${i}`,
      at: "2026-12-12T20:02:00.000Z",
      target: i % 2 ? "all" : { playerIds: [ripley] },
      text: `Réplique ${i}`,
      ...(i % 3 ? {} : { lineId: "intro" }),
    })),
  });
}

const dirs: string[] = [];
function dataDir() {
  const dir = mkdtempSync(join(tmpdir(), "rpg-sessions-"));
  dirs.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("SessionStore", () => {
  it("relit après redémarrage un état identique à celui écrit", () => {
    const dir = dataDir();
    const written = state(5);
    SessionStore.open(dir).save(written);
    expect(SessionStore.open(dir).get(code)).toEqual(written);
  });

  it("garde la dernière version écrite", () => {
    const dir = dataDir();
    const store = SessionStore.open(dir);
    store.save(state(1));
    store.save(state(3));
    expect(store.get(code)?.journal).toHaveLength(3);
    expect(SessionStore.open(dir).get(code)?.journal).toHaveLength(3);
  });

  it("démarre vide sans dossier de sessions", () => {
    expect(SessionStore.open(dataDir()).get(code)).toBeUndefined();
  });

  it("supprime un fichier temporaire laissé par un arrêt brutal", () => {
    const dir = dataDir();
    SessionStore.open(dir).save(state(2));
    writeFileSync(join(dir, "sessions", "AB12CD.json.tmp"), '{"code":"AB1');
    expect(SessionStore.open(dir).get(code)?.journal).toHaveLength(2);
    expect(readdirSync(join(dir, "sessions"))).toEqual(["AB12CD.json"]);
  });

  it.each([
    ["un JSON tronqué", '{"code":"AB12CD"', /AB12CD\.json n'est pas un JSON valide/],
    ["un JSON qui n'est pas une session", '{"code":"AB12CD"}', /AB12CD\.json ne décrit pas/],
  ])("refuse de démarrer sur %s en nommant le fichier", (_, content, message) => {
    const dir = dataDir();
    SessionStore.open(dir);
    writeFileSync(join(dir, "sessions", "AB12CD.json"), content);
    expect(() => SessionStore.open(dir)).toThrow(SessionFileError);
    expect(() => SessionStore.open(dir)).toThrow(message);
  });
});

describe("arrêt brutal pendant l'écriture", () => {
  const apiDir = resolve(__dirname, "..");
  const writer = `
    const { SessionState } = require("./src/session.ts");
    const { SessionStore } = require("./src/session-store.ts");
    const base = SessionState.parse(JSON.parse(require("node:fs").readFileSync(process.env.BASE_STATE, "utf8")));
    const store = SessionStore.open(process.env.DATA_DIR);
    for (let n = 1; ; n++) {
      store.save({ ...base, journal: base.journal.slice(0, n % base.journal.length + 1) });
      if (n === 1) process.stdout.write("ready\\n");
    }
  `;

  function killDuringWrites(dir: string, base: SessionState, delayMs: number) {
    const baseFile = join(dir, "base.json");
    writeFileSync(baseFile, JSON.stringify(base));
    return new Promise<void>((done, fail) => {
      const child = spawn(process.execPath, ["-r", "./swc-register.js", "-e", writer], {
        cwd: apiDir,
        env: { ...process.env, DATA_DIR: dir, BASE_STATE: baseFile },
        stdio: ["ignore", "pipe", "inherit"],
      });
      child.stdout.once("data", () => setTimeout(() => child.kill("SIGKILL"), delayMs));
      child.once("exit", (_, signal) =>
        signal === "SIGKILL" ? done() : fail(new Error(`writer exited without SIGKILL`)),
      );
    });
  }

  it("laisse toujours un fichier de session complet et valide", async () => {
    const base = state(20_000);
    for (let round = 0; round < 15; round++) {
      const dir = dataDir();
      await killDuringWrites(dir, base, 20 + Math.floor(Math.random() * 200));
      expect(existsSync(join(dir, "sessions", "AB12CD.json"))).toBe(true);
      const reloaded = SessionStore.open(dir).get(code);
      expect(reloaded?.players).toEqual(base.players);
      expect(reloaded?.journal).toEqual(base.journal.slice(0, reloaded?.journal.length));
    }
  }, 60_000);
});
