import { z } from "zod";

export const PlayerId = z.uuid().brand<"PlayerId">();
export type PlayerId = z.infer<typeof PlayerId>;

export const SessionCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{6}$/)
  .brand<"SessionCode">();
export type SessionCode = z.infer<typeof SessionCode>;

export const ContentId = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

export const MinigameId = ContentId.brand<"MinigameId">();
export type MinigameId = z.infer<typeof MinigameId>;

const contentText = z.string().trim().min(1);
const minigame = { id: MinigameId, title: contentText };
const question = z
  .strictObject({
    prompt: contentText,
    choices: z.array(contentText).min(2),
    correctIndex: z.int().nonnegative(),
  })
  .refine((value) => value.correctIndex < value.choices.length, {
    path: ["correctIndex"],
    message: "La réponse doit désigner un choix de la question.",
  });

export const Minigame = z.discriminatedUnion("type", [
  z.strictObject({ ...minigame, type: z.literal("code"), prompt: contentText, code: contentText }),
  z.strictObject({ ...minigame, type: z.literal("quiz"), questions: z.array(question).min(1) }),
]);
export type Minigame = z.infer<typeof Minigame>;

export const LineId = ContentId.brand<"LineId">();
export type LineId = z.infer<typeof LineId>;

export type MessageId = string & z.$brand<"MessageId">;

export const Target = z.union([
  z.literal("all"),
  z.strictObject({ playerIds: z.array(PlayerId).min(1) }),
]);
export type Target = z.infer<typeof Target>;

export const NotifyLevel = z.enum(["info", "warning", "alert"]);
export type NotifyLevel = z.infer<typeof NotifyLevel>;

export const PlayerName = z.string().trim().min(1).max(32);

export const SpeakText = z.string().trim().min(1).max(2000);
const title = z.string().trim().min(1).max(80);

export type AiSpeak = {
  id: MessageId;
  text: string;
  voice?: string;
  audioUrl?: string;
};

export type Notify = {
  id: MessageId;
  title: string;
  body: string;
  level: NotifyLevel;
};

export type Line = { id: LineId; text: string };
export type Scene = { title: string; lines: Line[] };
export type Scenario = { id: string; title: string; scenes: Scene[] };
export type LinesLibrary = { scenarios: Scenario[] };

export type CodeResult = { success: boolean; attempts: number };
export type CodeReply = CodeResult | { rejected: true };

export type MinigameToggle = { minigameId: MinigameId };

const at = z.iso.datetime();
const messageId = z
  .string()
  .min(1)
  .transform((id) => id as MessageId);

export const SpeakEntry = z.strictObject({
  kind: z.literal("speak"),
  id: messageId,
  at,
  target: Target,
  text: z.string().min(1),
  lineId: LineId.optional(),
});
export type SpeakEntry = z.infer<typeof SpeakEntry>;

export const NotifyEntry = z.strictObject({
  kind: z.literal("notify"),
  id: messageId,
  at,
  target: Target,
  title: z.string().min(1),
  body: z.string().min(1),
  level: NotifyLevel,
});
export type NotifyEntry = z.infer<typeof NotifyEntry>;

export const JournalEntry = z.discriminatedUnion("kind", [
  SpeakEntry,
  NotifyEntry,
  z.strictObject({
    kind: z.literal("minigame"),
    at,
    target: Target,
    minigameId: MinigameId,
    action: z.enum(["unlock", "lock"]),
  }),
]);
export type JournalEntry = z.infer<typeof JournalEntry>;

export type ServerToClientEvents = {
  "ai:speak": (payload: AiSpeak) => void;
  notify: (payload: Notify) => void;
  "minigame:unlock": (payload: MinigameToggle & { title: string; codePrompt?: string }) => void;
  "minigame:lock": (payload: MinigameToggle) => void;
  "join:rejected": (payload: JoinRejected) => void;
  "session:state": (payload: PlayerSessionState) => void;
};

export type PlayerSessionState = {
  sessionCode: SessionCode;
  player: { id: PlayerId; name: string };
  unlockedMinigames: MinigameId[];
  minigameTitles: Partial<Record<MinigameId, string>>;
  codePublicKey: string;
  codePrompts: Partial<Record<MinigameId, string>>;
  codeResults: Partial<Record<MinigameId, CodeResult>>;
  recentLines: AiSpeak[];
};

export type JoinRejected = { reason: "invalid" | "unknown-session" };

export const clientEventSchemas = {
  "player:join": z.strictObject({
    sessionCode: SessionCode,
    playerId: PlayerId,
    name: PlayerName,
  }),
  "minigame:result": z.strictObject({
    minigameId: MinigameId,
    encryptedGuess: z.string().regex(/^[A-Za-z0-9+/]{342}==$/),
  }),
  "gm:speak": z.union([
    z.strictObject({ target: Target, text: SpeakText }),
    z.strictObject({ target: Target, lineId: LineId }),
  ]),
  "gm:notify": z.strictObject({
    target: Target,
    title,
    body: SpeakText,
    level: NotifyLevel,
  }),
  "gm:minigame": z.strictObject({
    target: Target,
    minigameId: MinigameId,
    action: z.enum(["unlock", "lock"]),
  }),
  "gm:session:create": z.strictObject({}),
  "gm:session:open": z.strictObject({ sessionCode: SessionCode }),
};

export type ClientEvent = keyof typeof clientEventSchemas;

export type ClientPayload<E extends ClientEvent> = z.output<(typeof clientEventSchemas)[E]>;

export type ClientToServerEvents = {
  [E in ClientEvent]: (
    payload: z.input<(typeof clientEventSchemas)[E]>,
    ...reply: E extends "minigame:result" ? [callback: (result: CodeReply) => void] : []
  ) => void;
};

export function parseClientPayload<E extends ClientEvent>(
  event: E,
  payload: unknown,
): z.ZodSafeParseResult<ClientPayload<E>> {
  return clientEventSchemas[event].safeParse(payload) as z.ZodSafeParseResult<ClientPayload<E>>;
}

type GmEvent = Extract<ClientEvent, `gm:${string}`>;

export type GmToServerEvents = Pick<ClientToServerEvents, GmEvent>;
export type PlayerToServerEvents = Omit<ClientToServerEvents, GmEvent>;
export type SessionSummary = { code: SessionCode; createdAt: string; players: number };

export type PlayerPresence = { id: PlayerId; name: string; connected: boolean };

export type SessionSnapshot = {
  code: SessionCode;
  players: PlayerPresence[];
  journal: JournalEntry[];
};

export type ServerToGmEvents = {
  "session:list": (payload: { sessions: SessionSummary[] }) => void;
  "session:snapshot": (payload: SessionSnapshot) => void;
  "lines:library": (payload: LinesLibrary) => void;
};

export const GM_NAMESPACE = "/gm";
export const GM_UNAUTHORIZED = "unauthorized";
export const GmAuth = z.object({ password: z.string() });
export type GmAuth = z.infer<typeof GmAuth>;
