import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { loadMinigames } from "./minigames";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "rpg-games-"));
});
const code = { id: "porte", type: "code", title: "Porte", prompt: "Code ?", code: "0001" };

afterEach(() => rmSync(dir, { recursive: true, force: true }));

it("refuse un identifiant en double", () => {
  writeFileSync(join(dir, "a.json"), JSON.stringify(code));
  writeFileSync(join(dir, "b.json"), JSON.stringify(code));
  expect(() => loadMinigames(dir)).toThrow(/b.json.*porte/);
});

it.each([
  "{",
  JSON.stringify({ ...code, code: " " }),
  JSON.stringify({ ...code, type: "jeu" }),
  JSON.stringify({
    id: "quiz",
    title: "Quiz",
    type: "quiz",
    questions: [{ prompt: "1 + 1 ?", choices: ["1", "2"], correctIndex: 2 }],
  }),
])("signale le fichier invalide pour %s", (source) => {
  writeFileSync(join(dir, "mission.json"), source);
  expect(() => loadMinigames(dir)).toThrow(/mission.json/);
});
