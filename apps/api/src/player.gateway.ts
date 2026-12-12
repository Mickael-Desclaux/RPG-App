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
import type { DefaultEventsMap, Socket } from "socket.io";
import { GmGateway } from "./gm.gateway";
import { Presence } from "./presence";
import { joinPlayer } from "./session";
import { SessionStore } from "./session-store";

type Seat = { code: SessionCode; playerId: PlayerId };
type PlayerSocket = Socket<
  PlayerToServerEvents,
  ServerToClientEvents,
  DefaultEventsMap,
  { seat?: Seat }
>;

@WebSocketGateway({ serveClient: false })
export class PlayerGateway implements OnGatewayDisconnect<PlayerSocket> {
  constructor(
    private readonly store: SessionStore,
    private readonly presence: Presence,
    private readonly gm: GmGateway,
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
    socket.join(code);
    this.presence.connect(code, playerId, socket.id);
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
    this.presence.disconnect(seat.code, seat.playerId, socket.id);
    this.gm.publish(seat.code);
  }
}
