import { type GameInput, type GameKey, type GameView, games } from "@rpg/shared";
import type { z } from "zod";

export type ServerGame<K extends GameKey, C, S> = {
  config: z.ZodType<C>;
  state: z.ZodType<S>;
  init(config: C): S;
  play(
    config: C,
    state: S,
    input: GameInput<K>,
    random: () => number,
  ): { state: S; summary: string };
  view(config: C, state: S): GameView<K>;
};

export type GameInstance<K extends GameKey> = {
  screen(saved: unknown): { game: K; view: GameView<K> };
  play(
    saved: unknown,
    input: unknown,
    random: () => number,
  ): { state: unknown; summary: string; view: GameView<K> } | undefined;
};

export type GameModule<K extends GameKey> = {
  load(config: unknown): { success: true; data: GameInstance<K> } | z.ZodSafeParseError<unknown>;
};

const contracts: {
  [K in GameKey]: { input: z.ZodType<GameInput<K>>; view: z.ZodType<GameView<K>> };
} = games;

export function defineGame<K extends GameKey, C, S>(
  game: K,
  module: ServerGame<K, C, S>,
): GameModule<K> {
  const contract = contracts[game];
  const view = (config: C, state: S): GameView<K> =>
    contract.view.parse(module.view(config, state));
  return {
    load(source) {
      const configured = module.config.safeParse(source);
      if (!configured.success) return configured;
      const config = configured.data;
      const restore = (saved: unknown) =>
        saved === undefined ? module.init(config) : module.state.parse(saved);
      return {
        success: true,
        data: {
          screen: (saved) => ({ game, view: view(config, restore(saved)) }),
          play(saved, input, random) {
            const parsed = contract.input.safeParse(input);
            if (!parsed.success) return undefined;
            const played = module.play(config, restore(saved), parsed.data, random);
            return { ...played, view: view(config, played.state) };
          },
        },
      };
    },
  };
}
