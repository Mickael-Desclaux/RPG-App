import type {
  AiSpeak,
  JoinRejected,
  Notify,
  PlayerSessionState,
  PlayerToServerEvents,
  ServerToClientEvents,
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

const PLAYER_ID_KEY = "rpg-player-id";
const SEAT_KEY = "rpg-seat";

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
  const [online, setOnline] = useState(false);
  const [alerts, setAlerts] = useState<Notify[]>([]);
  const [line, setLine] = useState<AiSpeak | null>(null);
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
      setOnline(true);
      emitJoin();
    });
    socket.on("disconnect", () => setOnline(false));
    socket.on("session:state", (state) => {
      const seat = { sessionCode: state.sessionCode, name: state.player.name };
      seatRef.current = seat;
      localStorage.setItem(SEAT_KEY, JSON.stringify(seat));
      setPhase({ kind: "joined", state });
    });
    socket.on("notify", (notify) => {
      setAlerts((current) => [...current, notify]);
      signal(notify.level);
    });
    socket.on("ai:speak", setLine);
    socket.on("join:rejected", ({ reason }) => {
      seatRef.current = null;
      localStorage.removeItem(SEAT_KEY);
      setPhase({ kind: "form", error: rejections[reason] });
    });
    const reconnectWhenVisible = () => {
      if (document.visibilityState === "visible" && !socket.connected)
        socket.disconnect().connect();
    };
    document.addEventListener("visibilitychange", reconnectWhenVisible);
    return () => {
      document.removeEventListener("visibilitychange", reconnectWhenVisible);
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
    setLine(null);
    localStorage.removeItem(SEAT_KEY);
    setPhase({ kind: "form", error: null });
    socketRef.current?.disconnect().connect();
  }, []);

  return { phase, online, alerts, line, join, leave, dismiss };
}
