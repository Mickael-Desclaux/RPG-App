import { type JournalEntry, PlayerId } from "@rpg/shared";
import { describe, expect, it } from "vitest";
import {
  joinPlayer,
  newSessionCode,
  recentLines,
  SessionState,
  unlockedMinigames,
} from "./session";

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
      minigame("unlock", "all", "radar"),
      minigame("lock", { playerIds: [hicks] }),
    ]);
    expect(unlockedMinigames(state, player(ripley))).toEqual(["porte-soute", "radar"]);
    expect(unlockedMinigames(state, player(hicks))).toEqual(["radar"]);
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

describe("joinPlayer", () => {
  const now = new Date("2026-12-12T21:00:00.000Z");

  it("ajoute un nouveau joueur à la fin", () => {
    const state = joinPlayer(session([]), { id: player(ripley), name: "Ripley" }, now);
    const next = joinPlayer(state, { id: player(hicks), name: "Hicks" }, now);
    expect(next.players.map((p) => p.name)).toEqual(["Ripley", "Hicks"]);
    expect(next.players[1]?.joinedAt).toBe(now.toISOString());
  });

  it("renomme un joueur connu sans changer sa place ni sa date d'arrivée", () => {
    const state = joinPlayer(session([]), { id: player(ripley), name: "Ripley" }, now);
    const later = new Date("2026-12-12T22:00:00.000Z");
    const renamed = joinPlayer(state, { id: player(ripley), name: "Ellen" }, later);
    expect(renamed.players).toEqual([{ id: ripley, name: "Ellen", joinedAt: now.toISOString() }]);
  });

  it("rend le même état si rien ne change", () => {
    const state = joinPlayer(session([]), { id: player(ripley), name: "Ripley" }, now);
    expect(joinPlayer(state, { id: player(ripley), name: "Ripley" }, now)).toBe(state);
  });
});

describe("newSessionCode", () => {
  it("produit un code valide sans caractères ambigus", () => {
    for (let i = 0; i < 200; i++)
      expect(newSessionCode(() => false)).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
  });

  it("évite les codes déjà pris", () => {
    const taken = new Set([newSessionCode(() => false)]);
    let calls = 0;
    const code = newSessionCode((candidate) => calls++ === 0 || taken.has(candidate));
    expect(taken.has(code)).toBe(false);
    expect(calls).toBeGreaterThan(1);
  });
});
