import type { PlayerId, SessionCode } from "@rpg/shared";

export class Presence {
  private readonly sockets = new Map<SessionCode, Map<PlayerId, Set<string>>>();

  connect(code: SessionCode, playerId: PlayerId, socketId: string): void {
    const players = this.sockets.get(code) ?? new Map<PlayerId, Set<string>>();
    this.sockets.set(code, players);
    const sockets = players.get(playerId) ?? new Set<string>();
    players.set(playerId, sockets);
    sockets.add(socketId);
  }

  disconnect(code: SessionCode, playerId: PlayerId, socketId: string): void {
    const players = this.sockets.get(code);
    const sockets = players?.get(playerId);
    sockets?.delete(socketId);
    if (sockets?.size === 0) players?.delete(playerId);
    if (players?.size === 0) this.sockets.delete(code);
  }

  isConnected(code: SessionCode, playerId: PlayerId): boolean {
    return this.sockets.get(code)?.has(playerId) ?? false;
  }
}
