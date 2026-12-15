import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { loadMinigames } from "./minigames";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "rpg-games-"));
});
const porte = {
  id: "porte",
  title: "Porte",
  game: "keypad",
  config: { prompt: "Code ?", code: "0001" },
};

afterEach(() => rmSync(dir, { recursive: true, force: true }));

it("refuse un identifiant en double", () => {
  writeFileSync(join(dir, "a.json"), JSON.stringify(porte));
  writeFileSync(join(dir, "b.json"), JSON.stringify(porte));
  expect(() => loadMinigames(dir)).toThrow(/b.json.*porte/);
});

it("désigne le champ de configuration à corriger", () => {
  writeFileSync(join(dir, "mission.json"), JSON.stringify({ ...porte, config: { prompt: "?" } }));
  expect(() => loadMinigames(dir)).toThrow(/mission.json : config\.code/);
});

it.each([
  "{",
  JSON.stringify({ ...porte, game: "jeu" }),
  JSON.stringify({ ...porte, config: { prompt: "Code ?", code: " " } }),
  JSON.stringify({ ...porte, config: undefined }),
  JSON.stringify({ ...porte, code: "0001" }),
])("signale le fichier invalide pour %s", (source) => {
  writeFileSync(join(dir, "mission.json"), source);
  expect(() => loadMinigames(dir)).toThrow(/mission.json/);
});
