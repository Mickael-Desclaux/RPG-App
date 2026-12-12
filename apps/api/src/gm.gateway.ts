import { createHash, timingSafeEqual } from "node:crypto";
import { Inject } from "@nestjs/common";
import {
  ConnectedSocket,
  MessageBody,
  type OnGatewayConnection,
  type OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from "@nestjs/websockets";
import {
  GM_NAMESPACE,
  GM_UNAUTHORIZED,
  GmAuth,
  type GmToServerEvents,
  parseClientPayload,
  type ServerToGmEvents,
  type SessionCode,
  type SessionSnapshot,
} from "@rpg/shared";
import type { Namespace, Socket } from "socket.io";
import { CONFIG, type Config } from "./config";
import { Presence } from "./presence";
import { createSession, newSessionCode } from "./session";
import { SessionStore } from "./session-store";

export type GmNamespace = Namespace<GmToServerEvents, ServerToGmEvents>;
type GmSocket = Socket<GmToServerEvents, ServerToGmEvents>;

const digest = (value: string) => createHash("sha256").update(value).digest();

export function isGmPassword(auth: unknown, expected: string): boolean {
  const parsed = GmAuth.safeParse(auth);
  return parsed.success && timingSafeEqual(digest(parsed.data.password), digest(expected));
}

@WebSocketGateway({ namespace: GM_NAMESPACE, serveClient: false })
export class GmGateway implements OnGatewayInit<GmNamespace>, OnGatewayConnection<GmSocket> {
  @WebSocketServer() namespace!: GmNamespace;

  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly store: SessionStore,
    private readonly presence: Presence,
  ) {}

  afterInit(namespace: GmNamespace) {
    namespace.use((socket, next) =>
      isGmPassword(socket.handshake.auth, this.config.gmPassword)
        ? next()
        : next(new Error(GM_UNAUTHORIZED)),
    );
  }

  handleConnection(socket: GmSocket) {
    socket.emit("session:list", this.list());
  }

  @SubscribeMessage("gm:session:create")
  create(@ConnectedSocket() socket: GmSocket, @MessageBody() payload: unknown) {
    if (!parseClientPayload("gm:session:create", payload).success) return;
    const code = newSessionCode((candidate) => this.store.get(candidate) !== undefined);
    this.store.save(createSession(code, new Date()));
    this.namespace.emit("session:list", this.list());
    this.watch(socket, code);
  }

  @SubscribeMessage("gm:session:open")
  open(@ConnectedSocket() socket: GmSocket, @MessageBody() payload: unknown) {
    const parsed = parseClientPayload("gm:session:open", payload);
    if (parsed.success && this.store.get(parsed.data.sessionCode)) {
      this.watch(socket, parsed.data.sessionCode);
    }
  }

  publish(code: SessionCode) {
    const snapshot = this.snapshot(code);
    if (snapshot) this.namespace.to(code).emit("session:snapshot", snapshot);
    this.namespace.emit("session:list", this.list());
  }

  private watch(socket: GmSocket, code: SessionCode) {
    for (const room of socket.rooms) if (room !== socket.id) socket.leave(room);
    socket.join(code);
    const snapshot = this.snapshot(code);
    if (snapshot) socket.emit("session:snapshot", snapshot);
  }

  private list() {
    const sessions = this.store
      .list()
      .map(({ code, createdAt, players }) => ({ code, createdAt, players: players.length }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { sessions };
  }

  private snapshot(code: SessionCode): SessionSnapshot | undefined {
    const state = this.store.get(code);
    if (!state) return undefined;
    const players = state.players.map(({ id, name }) => ({
      id,
      name,
      connected: this.presence.isConnected(code, id),
    }));
    return { code, players };
  }
}
