import type { GameKey } from "@rpg/shared";
import type { GameModule } from "./define";
import { keypad } from "./keypad";

export const serverGames: { [K in GameKey]: GameModule<K> } = { keypad };
