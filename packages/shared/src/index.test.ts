import { describe, expect, it } from "vitest";
import { type ClientEvent, parseClientPayload } from "./index.ts";

const playerId = "3f2b8c1e-4a5d-4e6f-8a7b-9c0d1e2f3a4b";
const encryptedGuess = btoa("\0".repeat(256));

const valid: Record<ClientEvent, unknown[]> = {
  "player:join": [{ sessionCode: "AB12CD", playerId, name: "Ripley" }],
  "minigame:result": [{ minigameId: "porte-soute", encryptedGuess }],
  "gm:speak": [
    { target: "all", text: "Alerte coque." },
    { target: { playerIds: [playerId] }, lineId: "intro-1" },
  ],
  "gm:notify": [{ target: "all", title: "Oxygène", body: "Niveau critique.", level: "alert" }],
  "gm:minigame": [{ target: { playerIds: [playerId] }, minigameId: "radar", action: "unlock" }],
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
    ["résultat déclaré par le joueur", { minigameId: "porte", success: true, attempts: 1 }],
    ["saisie en clair", { minigameId: "porte", encryptedGuess: "1234" }],
    ["identifiant avec espace", { minigameId: "porte soute", encryptedGuess }],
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
  "gm:minigame": [["action inconnue", { target: "all", minigameId: "radar", action: "reset" }]],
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
