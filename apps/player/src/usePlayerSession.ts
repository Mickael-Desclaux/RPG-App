import type {
  AiSpeak,
  JoinRejected,
  MinigameId,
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

async function encryptGuess(guess: string, publicKey: string): Promise<string> {
  const algorithm = { name: "RSA-OAEP", hash: "SHA-256" };
  const key = await crypto.subtle.importKey(
    "spki",
    Uint8Array.from(atob(publicKey), (byte) => byte.charCodeAt(0)),
    algorithm,
    false,
    ["encrypt"],
  );
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(guess));
  const encrypted = await crypto.subtle.encrypt(algorithm, key, digest);
  return btoa(String.fromCharCode(...new Uint8Array(encrypted)));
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
    const updateMinigame = (id: MinigameId, title?: string, codePrompt?: string) => {
      setPhase((current) => {
        if (current.kind !== "joined") return current;
        const { state } = current;
        const games = new Set(state.unlockedMinigames);
        const codePrompts = { ...state.codePrompts };
        if (codePrompt !== undefined) codePrompts[id] = codePrompt;
        else delete codePrompts[id];
        const minigameTitles = { ...state.minigameTitles };
        if (title === undefined) {
          games.delete(id);
          delete minigameTitles[id];
        } else {
          games.add(id);
          minigameTitles[id] = title;
        }
        return {
          kind: "joined",
          state: { ...state, unlockedMinigames: [...games], minigameTitles, codePrompts },
        };
      });
    };
    socket.on("minigame:unlock", ({ minigameId, title, codePrompt }) =>
      updateMinigame(minigameId, title, codePrompt),
    );
    socket.on("minigame:lock", ({ minigameId }) => updateMinigame(minigameId));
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

  async function submitCode(id: MinigameId, guess: string) {
    const socket = socketRef.current;
    const connection = socket?.id;
    if (phase.kind !== "joined" || !socket?.connected || !connection) throw new Error();
    const { codePublicKey, sessionCode } = phase.state;
    const encryptedGuess = await encryptGuess(guess, codePublicKey);
    if (socket.id !== connection) throw new Error();
    const result = await socket
      .timeout(5000)
      .emitWithAck("minigame:result", { minigameId: id, encryptedGuess });
    if ("rejected" in result) throw new Error();
    setPhase((current) => {
      if (
        current.kind !== "joined" ||
        current.state.sessionCode !== sessionCode ||
        socket.id !== connection
      )
        return current;
      const { state } = current;
      return {
        kind: "joined",
        state: { ...state, codeResults: { ...state.codeResults, [id]: result } },
      };
    });
  }

  const link: Link = socketUp ? "connected" : networkUp ? "server-unreachable" : "no-network";

  return { phase, link, alerts, transmissions, join, leave, dismiss, submitCode };
}
