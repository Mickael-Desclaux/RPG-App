import { randomInt } from "node:crypto";
import {
  LineId,
  type MessageId,
  MinigameId,
  NotifyLevel,
  PlayerId,
  SessionCode,
  Target,
} from "@rpg/shared";
import { z } from "zod";

const at = z.iso.datetime();
const messageId = z
  .string()
  .min(1)
  .transform((id) => id as MessageId);

const Player = z.strictObject({ id: PlayerId, name: z.string().min(1), joinedAt: at });

const SpeakEntry = z.strictObject({
  kind: z.literal("speak"),
  id: messageId,
  at,
  target: Target,
  text: z.string().min(1),
  lineId: LineId.optional(),
});

const JournalEntry = z.discriminatedUnion("kind", [
  SpeakEntry,
  z.strictObject({
    kind: z.literal("notify"),
    id: messageId,
    at,
    target: Target,
    title: z.string().min(1),
    body: z.string().min(1),
    level: NotifyLevel,
  }),
  z.strictObject({
    kind: z.literal("minigame"),
    at,
    target: Target,
    minigameId: MinigameId,
    action: z.enum(["unlock", "lock"]),
  }),
]);

export const SessionState = z.strictObject({
  code: SessionCode,
  createdAt: at,
  players: z.array(Player),
  journal: z.array(JournalEntry),
});

export type Player = z.infer<typeof Player>;
export type SpeakEntry = z.infer<typeof SpeakEntry>;
export type JournalEntry = z.infer<typeof JournalEntry>;
export type SessionState = z.infer<typeof SessionState>;

const reaches = (target: Target, playerId: PlayerId) =>
  target === "all" || target.playerIds.includes(playerId);

export function unlockedMinigames(state: SessionState, playerId: PlayerId): MinigameId[] {
  const unlocked = new Set<MinigameId>();
  for (const entry of state.journal) {
    if (entry.kind !== "minigame" || !reaches(entry.target, playerId)) continue;
    if (entry.action === "unlock") unlocked.add(entry.minigameId);
    else unlocked.delete(entry.minigameId);
  }
  return [...unlocked];
}

export function recentLines(state: SessionState, playerId: PlayerId, limit: number): SpeakEntry[] {
  const lines = state.journal
    .filter((entry): entry is SpeakEntry => entry.kind === "speak")
    .filter((entry) => reaches(entry.target, playerId));
  return lines.slice(Math.max(0, lines.length - limit));
}

const codeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function newSessionCode(taken: (code: SessionCode) => boolean): SessionCode {
  for (;;) {
    const raw = Array.from({ length: 6 }, () => codeAlphabet[randomInt(codeAlphabet.length)]);
    const code = SessionCode.parse(raw.join(""));
    if (!taken(code)) return code;
  }
}

export function createSession(code: SessionCode, now: Date): SessionState {
  return { code, createdAt: now.toISOString(), players: [], journal: [] };
}

export function joinPlayer(
  state: SessionState,
  player: { id: PlayerId; name: string },
  now: Date,
): SessionState {
  const known = state.players.find((candidate) => candidate.id === player.id);
  if (known?.name === player.name) return state;
  const players = known
    ? state.players.map((candidate) =>
        candidate.id === player.id ? { ...candidate, name: player.name } : candidate,
      )
    : [...state.players, { ...player, joinedAt: now.toISOString() }];
  return { ...state, players };
}
