import { Inject } from "@nestjs/common";
import {
  ConnectedSocket,
  MessageBody,
  type OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
} from "@nestjs/websockets";
import {
  type PlayerId,
  type PlayerToServerEvents,
  parseClientPayload,
  type ServerToClientEvents,
  type SessionCode,
} from "@rpg/shared";
import type { DefaultEventsMap, Namespace, Socket } from "socket.io";
import { GmGateway } from "./gm.gateway";
import { MINIGAMES, type MinigameRegistry } from "./minigames";
import { Presence } from "./presence";
import { playerRoom } from "./rooms";
import { joinPlayer, recentLines, type SessionState, unlockedMinigames } from "./session";
import { SessionStore } from "./session-store";

type Seat = { code: SessionCode; playerId: PlayerId };
export type PlayerNamespace = Namespace<PlayerToServerEvents, ServerToClientEvents>;
type PlayerSocket = Socket<
  PlayerToServerEvents,
  ServerToClientEvents,
  DefaultEventsMap,
  { seat?: Seat }
>;

const RECENT_LINES = 10;

function playerState(
  state: SessionState,
  playerId: PlayerId,
  name: string,
  registry: MinigameRegistry,
) {
  const ids = unlockedMinigames(state, playerId);
  return {
    sessionCode: state.code,
    player: { id: playerId, name },
    unlockedMinigames: ids,
    minigameTitles: Object.fromEntries(ids.map((id) => [id, registry.get(id)?.title ?? id])),
    recentLines: recentLines(state, playerId, RECENT_LINES).map(({ id, text }) => ({ id, text })),
  };
}

@WebSocketGateway({ serveClient: false })
export class PlayerGateway implements OnGatewayDisconnect<PlayerSocket> {
  constructor(
    private readonly store: SessionStore,
    private readonly presence: Presence,
    private readonly gm: GmGateway,
    @Inject(MINIGAMES) private readonly minigames: MinigameRegistry,
  ) {}

  @SubscribeMessage("player:join")
  join(@ConnectedSocket() socket: PlayerSocket, @MessageBody() payload: unknown) {
    const parsed = parseClientPayload("player:join", payload);
    if (!parsed.success) return socket.emit("join:rejected", { reason: "invalid" });
    const { sessionCode: code, playerId, name } = parsed.data;
    const state = this.store.get(code);
    if (!state) return socket.emit("join:rejected", { reason: "unknown-session" });

    this.leave(socket);
    const joined = joinPlayer(state, { id: playerId, name }, new Date());
    if (joined !== state) this.store.save(joined);
    socket.data.seat = { code, playerId };
    socket.join([code, playerRoom(code, playerId)]);
    this.presence.connect(code, playerId, socket.id);
    socket.emit("session:state", playerState(joined, playerId, name, this.minigames));
    this.gm.publish(code);
  }

  handleDisconnect(socket: PlayerSocket) {
    this.leave(socket);
  }

  private leave(socket: PlayerSocket) {
    const seat = socket.data.seat;
    if (!seat) return;
    delete socket.data.seat;
    socket.leave(seat.code);
    socket.leave(playerRoom(seat.code, seat.playerId));
    this.presence.disconnect(seat.code, seat.playerId, socket.id);
    this.gm.publish(seat.code);
  }
}
