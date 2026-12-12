import { describe, expect, it } from "vitest";
import { type ClientEvent, parseClientPayload } from "./index.ts";

const playerId = "3f2b8c1e-4a5d-4e6f-8a7b-9c0d1e2f3a4b";

const valid: Record<ClientEvent, unknown[]> = {
  "player:join": [{ sessionCode: "AB12CD", playerId, name: "Ripley" }],
  "minigame:result": [
    { minigameId: "porte-soute", success: true, attempts: 3 },
    { minigameId: "porte-soute", success: false, attempts: 1, payload: { code: "1234" } },
  ],
  "gm:speak": [
    { target: "all", text: "Alerte coque." },
    { target: { playerIds: [playerId] }, lineId: "intro-1" },
  ],
  "gm:notify": [{ target: "all", title: "Oxygène", body: "Niveau critique.", level: "alert" }],
  "gm:minigame": [{ target: { playerIds: [playerId] }, minigameId: "quiz", action: "unlock" }],
  "gm:session:create": [{}],
  "gm:session:open": [{ sessionCode: "AB12CD" }],
};

const invalid: Record<ClientEvent, [string, unknown][]> = {
  "player:join": [
    ["sans nom", { sessionCode: "AB12CD", playerId }],
    ["nom vide", { sessionCode: "AB12CD", playerId, name: "   " }],
    ["code trop court", { sessionCode: "AB1", playerId, name: "Ripley" }],
    ["playerId qui n'est pas un UUID", { sessionCode: "AB12CD", playerId: "42", name: "Ripley" }],
    ["champ inconnu", { sessionCode: "AB12CD", playerId, name: "Ripley", admin: true }],
  ],
  "minigame:result": [
    ["zéro tentative", { minigameId: "quiz", success: true, attempts: 0 }],
    ["tentatives non entières", { minigameId: "quiz", success: true, attempts: 1.5 }],
    ["success en texte", { minigameId: "quiz", success: "oui", attempts: 1 }],
    ["identifiant avec espace", { minigameId: "porte soute", success: true, attempts: 1 }],
  ],
  "gm:speak": [
    ["text et lineId à la fois", { target: "all", text: "Salut", lineId: "intro-1" }],
    ["ni text ni lineId", { target: "all" }],
    ["cible vide", { target: { playerIds: [] }, text: "Salut" }],
    ["cible inconnue", { target: "everyone", text: "Salut" }],
  ],
  "gm:notify": [
    ["niveau inconnu", { target: "all", title: "T", body: "B", level: "critical" }],
    ["titre trop long", { target: "all", title: "x".repeat(81), body: "B", level: "info" }],
  ],
  "gm:minigame": [["action inconnue", { target: "all", minigameId: "quiz", action: "reset" }]],
  "gm:session:create": [["champ inconnu", { code: "AB12CD" }]],
  "gm:session:open": [
    ["sans code", {}],
    ["code invalide", { sessionCode: "AB-12" }],
  ],
};

describe("parseClientPayload", () => {
  for (const [event, payloads] of Object.entries(valid)) {
    it.each(payloads)(`accepte un ${event} valide (%o)`, (payload) => {
      expect(parseClientPayload(event as ClientEvent, payload).success).toBe(true);
    });
  }

  for (const [event, cases] of Object.entries(invalid)) {
    it.each(cases)(`refuse un ${event} : %s`, (_, payload) => {
      expect(parseClientPayload(event as ClientEvent, payload).success).toBe(false);
    });
  }

  it.each([null, undefined, "texte", 42, []])(
    "refuse un payload qui n'est pas un objet (%o)",
    (payload) => {
      expect(parseClientPayload("player:join", payload).success).toBe(false);
    },
  );

  it("normalise le code de session saisi par le joueur", () => {
    const result = parseClientPayload("player:join", {
      sessionCode: " ab12cd ",
      playerId,
      name: "  Ripley ",
    });
    expect(result.success && result.data).toEqual({
      sessionCode: "AB12CD",
      playerId,
      name: "Ripley",
    });
  });
});
