import type { z } from "zod";
import { keypad } from "./keypad.ts";

export const games = { keypad };

export type GameKey = keyof typeof games;
export type GameInput<K extends GameKey> = z.output<(typeof games)[K]["input"]>;
export type GameView<K extends GameKey> = z.output<(typeof games)[K]["view"]>;
export type GameScreen = { [K in GameKey]: { game: K; view: GameView<K> } }[GameKey];
