import { PlayerId } from "@rpg/shared";
import { describe, expect, it } from "vitest";
import { type JournalEntry, recentLines, SessionState, unlockedMinigames } from "./session";

const ripley = "3f2b8c1e-4a5d-4e6f-8a7b-9c0d1e2f3a4b";
const hicks = "9b8a7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";

function session(journal: object[]): SessionState {
  return SessionState.parse({
    code: "AB12CD",
    createdAt: "2026-12-12T20:00:00.000Z",
    players: [],
    journal,
  });
}

const at = "2026-12-12T20:10:00.000Z";
const minigame = (action: "unlock" | "lock", target: unknown, minigameId = "porte-soute") => ({
  kind: "minigame",
  at,
  target,
  minigameId,
  action,
});
const speak = (id: string, target: unknown) => ({ kind: "speak", id, at, target, text: id });

const player = (id: string) => PlayerId.parse(id);

describe("unlockedMinigames", () => {
  it("suit le dernier unlock ou lock qui vise le joueur", () => {
    const state = session([
      minigame("unlock", "all"),
      minigame("unlock", "all", "quiz"),
      minigame("lock", { playerIds: [hicks] }),
    ]);
    expect(unlockedMinigames(state, player(ripley))).toEqual(["porte-soute", "quiz"]);
    expect(unlockedMinigames(state, player(hicks))).toEqual(["quiz"]);
  });

  it("ignore ce qui vise d'autres joueurs", () => {
    const state = session([minigame("unlock", { playerIds: [hicks] })]);
    expect(unlockedMinigames(state, player(ripley))).toEqual([]);
  });

  it("re-débloque après un verrouillage", () => {
    const state = session([
      minigame("unlock", "all"),
      minigame("lock", "all"),
      minigame("unlock", "all"),
    ]);
    expect(unlockedMinigames(state, player(ripley))).toEqual(["porte-soute"]);
  });
});

describe("recentLines", () => {
  const state = session([
    speak("un", "all"),
    { kind: "notify", id: "n", at, target: "all", title: "T", body: "B", level: "info" },
    speak("deux", { playerIds: [hicks] }),
    speak("trois", { playerIds: [ripley, hicks] }),
    speak("quatre", "all"),
  ]);
  const texts = (lines: JournalEntry[]) => lines.map((line) => line.kind === "speak" && line.text);

  it("rend les dernières répliques adressées au joueur, dans l'ordre", () => {
    expect(texts(recentLines(state, player(ripley), 10))).toEqual(["un", "trois", "quatre"]);
    expect(texts(recentLines(state, player(ripley), 2))).toEqual(["trois", "quatre"]);
  });

  it("rend une liste vide pour une limite nulle", () => {
    expect(recentLines(state, player(ripley), 0)).toEqual([]);
  });
});
