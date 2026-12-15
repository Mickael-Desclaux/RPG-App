import type { GameInput, GameKey, GameView } from "@rpg/shared";
import type { ReactNode } from "react";
import { Keypad } from "./Keypad";

export type GameProps<K extends GameKey> = {
  title: string;
  view: GameView<K>;
  connected: boolean;
  play: (input: GameInput<K>) => Promise<void>;
};

export type GameComponent<K extends GameKey> = (props: GameProps<K>) => ReactNode;

export const gameComponents: { [K in GameKey]: GameComponent<K> } = {
  keypad: Keypad,
};
