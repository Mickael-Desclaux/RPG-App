import { randomInt } from "node:crypto";
import {
  JournalEntry,
  MinigameId,
  PlayerId,
  SessionCode,
  type SpeakEntry,
  type Target,
} from "@rpg/shared";
import { z } from "zod";

const Player = z.strictObject({
  id: PlayerId,
  name: z.string().min(1),
  joinedAt: z.iso.datetime(),
});

export const SessionState = z.strictObject({
  code: SessionCode,
  createdAt: z.iso.datetime(),
  players: z.array(Player),
  journal: z.array(JournalEntry),
  games: z.record(PlayerId, z.record(MinigameId, z.unknown())).default({}),
});

export type Player = z.infer<typeof Player>;
export type SessionState = z.infer<typeof SessionState>;

export const reaches = (target: Target, playerId: PlayerId) =>
  target === "all" || target.playerIds.includes(playerId);

export function sessionTarget(state: SessionState, target: Target): Target | undefined {
  if (target === "all") return target;
  const playerIds = [...new Set(target.playerIds)].filter((id) =>
    state.players.some((player) => player.id === id),
  );
  return playerIds.length > 0 ? { playerIds } : undefined;
}

export function record(state: SessionState, entry: JournalEntry): SessionState {
  return { ...state, journal: [...state.journal, entry] };
}

export function saveGame(
  state: SessionState,
  playerId: PlayerId,
  minigameId: MinigameId,
  game: unknown,
): SessionState {
  const saved = { ...state.games[playerId], [minigameId]: game };
  return { ...state, games: { ...state.games, [playerId]: saved } };
}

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
  return { code, createdAt: now.toISOString(), players: [], journal: [], games: {} };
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
