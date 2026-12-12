import {
  closeSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import type { SessionCode } from "@rpg/shared";
import { SessionState } from "./session";

export class SessionFileError extends Error {}

function fsyncPath(path: string, flags: string) {
  const fd = openSync(path, flags);
  try {
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}

function writeFileAtomic(dir: string, name: string, data: string) {
  const path = join(dir, name);
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, data);
  fsyncPath(tmp, "r+");
  renameSync(tmp, path);
  fsyncPath(dir, "r");
}

function readSession(path: string): SessionState {
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    throw new SessionFileError(`${path} n'est pas un JSON valide : ${(error as Error).message}`);
  }
  const result = SessionState.safeParse(json);
  if (!result.success) {
    throw new SessionFileError(`${path} ne décrit pas une session : ${result.error.message}`);
  }
  return result.data;
}

export class SessionStore {
  private constructor(
    private readonly dir: string,
    private readonly sessions: Map<SessionCode, SessionState>,
  ) {}

  static open(dataDir: string): SessionStore {
    const dir = join(dataDir, "sessions");
    mkdirSync(dir, { recursive: true });
    const sessions = new Map<SessionCode, SessionState>();
    for (const name of readdirSync(dir)) {
      if (name.endsWith(".tmp")) rmSync(join(dir, name));
      else if (name.endsWith(".json")) {
        const state = readSession(join(dir, name));
        sessions.set(state.code, state);
      }
    }
    return new SessionStore(dir, sessions);
  }

  list(): SessionState[] {
    return [...this.sessions.values()];
  }

  get(code: SessionCode): SessionState | undefined {
    return this.sessions.get(code);
  }

  save(state: SessionState): void {
    writeFileAtomic(this.dir, `${state.code}.json`, JSON.stringify(state));
    this.sessions.set(state.code, state);
  }
}
