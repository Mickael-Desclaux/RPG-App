import type { PlayerId, SessionCode, Target } from "@rpg/shared";

export const playerRoom = (code: SessionCode, playerId: PlayerId) => `${code}:${playerId}`;

export const targetRooms = (code: SessionCode, target: Target) =>
  target === "all" ? [code] : target.playerIds.map((playerId) => playerRoom(code, playerId));
