import type {
  AiSpeak,
  JoinRejected,
  MinigameId,
  Notify,
  PlayerSessionState,
  PlayerToServerEvents,
  ServerToClientEvents,
  UnlockedMinigame,
} from "@rpg/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { signal } from "./signal";

type PlayerSocket = Socket<ServerToClientEvents, PlayerToServerEvents>;

export type Seat = { sessionCode: string; name: string };

export type Phase =
  | { kind: "form"; error: string | null }
  | { kind: "joining"; seat: Seat }
  | { kind: "joined"; state: PlayerSessionState };

export type Transmissions = { log: AiSpeak[]; play: boolean };

export type Link = "connected" | "no-network" | "server-unreachable";

const PLAYER_ID_KEY = "rpg-player-id";
const SEAT_KEY = "rpg-seat";
const LAST_LINE_KEY = "rpg-last-line";
const LOG_SIZE = 10;
const silent: Transmissions = { log: [], play: false };

const rejections: Record<JoinRejected["reason"], string> = {
  "unknown-session": "Aucune session avec ce code. Vérifie le code donné par la MJ.",
  invalid: "Code ou nom invalide.",
};

function playerId(): string {
  const stored = localStorage.getItem(PLAYER_ID_KEY);
  if (stored) return stored;
  const created = crypto.randomUUID();
  localStorage.setItem(PLAYER_ID_KEY, created);
  return created;
}

export function rememberHeard(line: AiSpeak) {
  localStorage.setItem(LAST_LINE_KEY, line.id);
}

function onReturn(current: Transmissions, recentLines: AiSpeak[]): Transmissions {
  const newest = recentLines.at(-1);
  if (newest?.id === current.log.at(-1)?.id) return current;
  return { log: recentLines, play: !!newest && newest.id !== localStorage.getItem(LAST_LINE_KEY) };
}

function storedSeat(): Seat | null {
  try {
    const seat = JSON.parse(localStorage.getItem(SEAT_KEY) ?? "null");
    return typeof seat?.sessionCode === "string" && typeof seat?.name === "string" ? seat : null;
  } catch {
    return null;
  }
}

export function usePlayerSession() {
  const [phase, setPhase] = useState<Phase>(() => {
    const seat = storedSeat();
    return seat ? { kind: "joining", seat } : { kind: "form", error: null };
  });
  const [socketUp, setSocketUp] = useState(false);
  const [networkUp, setNetworkUp] = useState(() => navigator.onLine);
  const [alerts, setAlerts] = useState<Notify[]>([]);
  const [transmissions, setTransmissions] = useState<Transmissions>(silent);
  const seatRef = useRef(phase.kind === "joining" ? phase.seat : null);
  const socketRef = useRef<PlayerSocket | null>(null);

  const emitJoin = useCallback(() => {
    const socket = socketRef.current;
    const seat = seatRef.current;
    if (socket?.connected && seat) socket.emit("player:join", { ...seat, playerId: playerId() });
  }, []);

  useEffect(() => {
    const socket: PlayerSocket = io();
    socketRef.current = socket;
    socket.on("connect", () => {
      setSocketUp(true);
      emitJoin();
    });
    socket.on("disconnect", () => setSocketUp(false));
    socket.on("session:state", (state) => {
      const seat = { sessionCode: state.sessionCode, name: state.player.name };
      seatRef.current = seat;
      localStorage.setItem(SEAT_KEY, JSON.stringify(seat));
      setPhase({ kind: "joined", state });
      setTransmissions((current) => onReturn(current, state.recentLines));
    });
    const updateMinigames = (update: (minigames: UnlockedMinigame[]) => UnlockedMinigame[]) =>
      setPhase((current) =>
        current.kind === "joined"
          ? {
              kind: "joined",
              state: { ...current.state, minigames: update(current.state.minigames) },
            }
          : current,
      );
    socket.on("minigame:unlock", ({ minigameId, ...screen }) => {
      const unlocked = { id: minigameId, ...screen };
      updateMinigames((minigames) =>
        minigames.some(({ id }) => id === minigameId)
          ? minigames.map((minigame) => (minigame.id === minigameId ? unlocked : minigame))
          : [...minigames, unlocked],
      );
    });
    socket.on("minigame:lock", ({ minigameId }) =>
      updateMinigames((minigames) => minigames.filter(({ id }) => id !== minigameId)),
    );
    socket.on("notify", (notify) => {
      setAlerts((current) => [...current, notify]);
      signal(notify.level);
    });
    socket.on("ai:speak", (line) =>
      setTransmissions((current) => ({ log: [...current.log, line].slice(-LOG_SIZE), play: true })),
    );
    socket.on("join:rejected", ({ reason }) => {
      seatRef.current = null;
      localStorage.removeItem(SEAT_KEY);
      setPhase({ kind: "form", error: rejections[reason] });
    });
    const reconnectNow = () => {
      if (!socket.connected) socket.disconnect().connect();
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") reconnectNow();
    };
    const onOnline = () => {
      setNetworkUp(true);
      reconnectNow();
    };
    const onOffline = () => setNetworkUp(false);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [emitJoin]);

  const join = useCallback(
    (seat: Seat) => {
      seatRef.current = seat;
      setPhase({ kind: "joining", seat });
      emitJoin();
    },
    [emitJoin],
  );

  const dismiss = useCallback(
    (id: Notify["id"]) => setAlerts((current) => current.filter((alert) => alert.id !== id)),
    [],
  );

  const leave = useCallback(() => {
    seatRef.current = null;
    setAlerts([]);
    setTransmissions(silent);
    localStorage.removeItem(SEAT_KEY);
    setPhase({ kind: "form", error: null });
    socketRef.current?.disconnect().connect();
  }, []);

  async function play(id: MinigameId, input: unknown) {
    const socket = socketRef.current;
    const connection = socket?.id;
    if (phase.kind !== "joined" || !socket?.connected || !connection) throw new Error();
    const { sessionCode } = phase.state;
    const reply = await socket
      .timeout(5000)
      .emitWithAck("minigame:play", { minigameId: id, input });
    if ("rejected" in reply) throw new Error();
    setPhase((current) => {
      if (
        current.kind !== "joined" ||
        current.state.sessionCode !== sessionCode ||
        socket.id !== connection
      )
        return current;
      const minigames = current.state.minigames.map((minigame) =>
        minigame.id === id ? ({ ...minigame, view: reply.view } as UnlockedMinigame) : minigame,
      );
      return { kind: "joined", state: { ...current.state, minigames } };
    });
  }

  const link: Link = socketUp ? "connected" : networkUp ? "server-unreachable" : "no-network";

  return { phase, link, alerts, transmissions, join, leave, dismiss, play };
}
