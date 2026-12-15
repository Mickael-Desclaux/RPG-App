import { createHash, generateKeyPairSync, privateDecrypt, timingSafeEqual } from "node:crypto";
import { Inject } from "@nestjs/common";
import {
  ConnectedSocket,
  MessageBody,
  type OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
} from "@nestjs/websockets";
import {
  type CodeReply,
  type CodeResult,
  type MinigameId,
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
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const codePublicKey = publicKey.export({ type: "spki", format: "der" }).toString("base64");

function playerState(
  state: SessionState,
  playerId: PlayerId,
  name: string,
  registry: MinigameRegistry,
  codeResults: Partial<Record<MinigameId, CodeResult>>,
) {
  const ids = unlockedMinigames(state, playerId);
  return {
    sessionCode: state.code,
    player: { id: playerId, name },
    unlockedMinigames: ids,
    minigameTitles: Object.fromEntries(ids.map((id) => [id, registry.get(id)?.title ?? id])),
    codePublicKey,
    codeResults,
    codePrompts: Object.fromEntries(
      ids.flatMap((id) => {
        const game = registry.get(id);
        return game?.type === "code" ? [[id, game.prompt]] : [];
      }),
    ),
    recentLines: recentLines(state, playerId, RECENT_LINES).map(({ id, text }) => ({ id, text })),
  };
}

@WebSocketGateway({ serveClient: false })
export class PlayerGateway implements OnGatewayDisconnect<PlayerSocket> {
  private readonly results = new Map<string, Partial<Record<MinigameId, CodeResult>>>();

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
    socket.emit(
      "session:state",
      playerState(
        joined,
        playerId,
        name,
        this.minigames,
        this.results.get(playerRoom(code, playerId)) ?? {},
      ),
    );
    this.gm.publish(code);
  }

  @SubscribeMessage("minigame:result")
  checkCode(@ConnectedSocket() socket: PlayerSocket, @MessageBody() payload: unknown): CodeReply {
    const seat = socket.data.seat;
    const parsed = parseClientPayload("minigame:result", payload);
    if (!seat || !parsed.success) return { rejected: true };
    const { minigameId, encryptedGuess } = parsed.data;
    const state = this.store.get(seat.code);
    const game = this.minigames.get(minigameId);
    if (
      game?.type !== "code" ||
      !state ||
      !unlockedMinigames(state, seat.playerId).includes(minigameId)
    ) {
      return { rejected: true };
    }

    let guess: Buffer;
    try {
      guess = privateDecrypt(
        { key: privateKey, oaepHash: "sha256" },
        Buffer.from(encryptedGuess, "base64"),
      );
    } catch {
      return { rejected: true };
    }
    const expected = createHash("sha256").update(game.code).digest();
    if (guess.length !== expected.length) return { rejected: true };
    const room = playerRoom(seat.code, seat.playerId);
    const results = this.results.get(room) ?? {};
    const previous = results[minigameId];
    if (previous?.success) return previous;
    const result = {
      success: timingSafeEqual(guess, expected),
      attempts: (previous?.attempts ?? 0) + 1,
    };
    this.results.set(room, { ...results, [minigameId]: result });
    return result;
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
