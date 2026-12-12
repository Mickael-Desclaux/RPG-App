import { createHash, timingSafeEqual } from "node:crypto";
import { Inject } from "@nestjs/common";
import { type OnGatewayInit, WebSocketGateway, WebSocketServer } from "@nestjs/websockets";
import {
  GM_NAMESPACE,
  GM_UNAUTHORIZED,
  GmAuth,
  type GmToServerEvents,
  type ServerToGmEvents,
} from "@rpg/shared";
import type { Namespace } from "socket.io";
import { CONFIG, type Config } from "./config";

export type GmNamespace = Namespace<GmToServerEvents, ServerToGmEvents>;

const digest = (value: string) => createHash("sha256").update(value).digest();

export function isGmPassword(auth: unknown, expected: string): boolean {
  const parsed = GmAuth.safeParse(auth);
  return parsed.success && timingSafeEqual(digest(parsed.data.password), digest(expected));
}

@WebSocketGateway({ namespace: GM_NAMESPACE, serveClient: false })
export class GmGateway implements OnGatewayInit<GmNamespace> {
  @WebSocketServer() namespace!: GmNamespace;

  constructor(@Inject(CONFIG) private readonly config: Config) {}

  afterInit(namespace: GmNamespace) {
    namespace.use((socket, next) =>
      isGmPassword(socket.handshake.auth, this.config.gmPassword)
        ? next()
        : next(new Error(GM_UNAUTHORIZED)),
    );
  }
}
