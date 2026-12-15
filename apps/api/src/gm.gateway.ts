import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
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
  type LineId,
  type LinesLibrary,
  type MessageId,
  type NotifyEntry,
  parseClientPayload,
  type ServerToGmEvents,
  type SessionCode,
  type SessionSnapshot,
  type SpeakEntry,
  type Target,
} from "@rpg/shared";
import type { DefaultEventsMap, Namespace, Socket } from "socket.io";
import { CONFIG, type Config } from "./config";
import { LINES } from "./lines";
import { MINIGAMES, type MinigameRegistry } from "./minigames";
import type { PlayerNamespace } from "./player.gateway";
import { Presence } from "./presence";
import { playerRoom, targetRooms } from "./rooms";
import { createSession, newSessionCode, record, sessionTarget } from "./session";
import { SessionStore } from "./session-store";

export type GmNamespace = Namespace<GmToServerEvents, ServerToGmEvents>;
type GmSocket = Socket<
  GmToServerEvents,
  ServerToGmEvents,
  DefaultEventsMap,
  { code?: SessionCode }
>;

const digest = (value: string) => createHash("sha256").update(value).digest();

export function isGmPassword(auth: unknown, expected: string): boolean {
  const parsed = GmAuth.safeParse(auth);
  return parsed.success && timingSafeEqual(digest(parsed.data.password), digest(expected));
}

@WebSocketGateway({ namespace: GM_NAMESPACE, serveClient: false })
export class GmGateway implements OnGatewayInit<GmNamespace>, OnGatewayConnection<GmSocket> {
  @WebSocketServer() namespace!: GmNamespace;
  private readonly lineTexts: ReadonlyMap<LineId, string>;

  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly store: SessionStore,
    private readonly presence: Presence,
    @Inject(LINES) private readonly library: LinesLibrary,
    @Inject(MINIGAMES) private readonly minigames: MinigameRegistry,
  ) {
    this.lineTexts = new Map(
      library.scenarios.flatMap(({ scenes }) =>
        scenes.flatMap(({ lines }) => lines.map(({ id, text }) => [id, text] as const)),
      ),
    );
  }

  afterInit(namespace: GmNamespace) {
    namespace.use((socket, next) =>
      isGmPassword(socket.handshake.auth, this.config.gmPassword)
        ? next()
        : next(new Error(GM_UNAUTHORIZED)),
    );
  }

  handleConnection(socket: GmSocket) {
    socket.emit("session:list", this.list());
    socket.emit("lines:library", this.library);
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

  @SubscribeMessage("gm:notify")
  notify(@ConnectedSocket() socket: GmSocket, @MessageBody() payload: unknown) {
    const parsed = parseClientPayload("gm:notify", payload);
    if (!parsed.success) return;
    const scope = this.scope(socket, parsed.data.target);
    if (!scope) return;
    const { state, target } = scope;
    const { title, body, level } = parsed.data;
    const id = randomUUID() as MessageId;
    const entry: NotifyEntry = {
      kind: "notify",
      id,
      at: new Date().toISOString(),
      target,
      title,
      body,
      level,
    };
    this.store.save(record(state, entry));
    this.players().to(targetRooms(state.code, target)).emit("notify", { id, title, body, level });
    this.publish(state.code);
  }

  @SubscribeMessage("gm:speak")
  speak(@ConnectedSocket() socket: GmSocket, @MessageBody() payload: unknown) {
    const parsed = parseClientPayload("gm:speak", payload);
    if (!parsed.success) return;
    const { target: requested, ...source } = parsed.data;
    const text = "text" in source ? source.text : this.lineTexts.get(source.lineId);
    if (text === undefined) return;
    const scope = this.scope(socket, requested);
    if (!scope) return;
    const { state, target } = scope;
    const id = randomUUID() as MessageId;
    const at = new Date().toISOString();
    const entry: SpeakEntry = { kind: "speak", id, at, target, ...source, text };
    this.store.save(record(state, entry));
    this.players().to(targetRooms(state.code, target)).emit("ai:speak", { id, text });
    this.publish(state.code);
  }

  @SubscribeMessage("gm:minigame")
  minigame(@ConnectedSocket() socket: GmSocket, @MessageBody() payload: unknown) {
    const parsed = parseClientPayload("gm:minigame", payload);
    if (!parsed.success) return;
    const { target: requested, minigameId, action } = parsed.data;
    const game = this.minigames.get(minigameId);
    const scope = this.scope(socket, requested);
    if (!game || !scope) return;
    const { state, target } = scope;
    this.store.save(
      record(state, { kind: "minigame", at: new Date().toISOString(), target, minigameId, action }),
    );
    if (action === "unlock") {
      const playerIds = target === "all" ? state.players.map(({ id }) => id) : target.playerIds;
      for (const playerId of playerIds) {
        this.players()
          .to(playerRoom(state.code, playerId))
          .emit("minigame:unlock", {
            minigameId,
            title: game.title,
            ...game.screen(state.games[playerId]?.[minigameId]),
          });
      }
    } else this.players().to(targetRooms(state.code, target)).emit("minigame:lock", { minigameId });
    this.publish(state.code);
  }

  publish(code: SessionCode) {
    const snapshot = this.snapshot(code);
    if (snapshot) this.namespace.to(code).emit("session:snapshot", snapshot);
    this.namespace.emit("session:list", this.list());
  }

  private watch(socket: GmSocket, code: SessionCode) {
    for (const room of socket.rooms) if (room !== socket.id) socket.leave(room);
    socket.join(code);
    socket.data.code = code;
    const snapshot = this.snapshot(code);
    if (snapshot) socket.emit("session:snapshot", snapshot);
  }

  private scope(socket: GmSocket, requested: Target) {
    const state = socket.data.code && this.store.get(socket.data.code);
    const target = state && sessionTarget(state, requested);
    return state && target ? { state, target } : undefined;
  }

  private players(): PlayerNamespace {
    return this.namespace.server.of("/") as unknown as PlayerNamespace;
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
    return { code, players, journal: state.journal };
  }
}
