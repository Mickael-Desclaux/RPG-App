import { z } from "zod";
import { defineGame } from "./define";

const text = z.string().trim().min(1);

export const keypad = defineGame("keypad", {
  config: z.strictObject({ prompt: text, code: text }),
  state: z.strictObject({ attempts: z.int().nonnegative(), unlocked: z.boolean() }),
  init: () => ({ attempts: 0, unlocked: false }),
  play(config, state, { guess }) {
    if (state.unlocked) return { state, summary: `Code « ${guess} » saisi, accès déjà ouvert` };
    const attempts = state.attempts + 1;
    const unlocked = guess === config.code;
    const verdict = unlocked ? "accepté" : "refusé";
    return {
      state: { attempts, unlocked },
      summary: `Code « ${guess} » ${verdict} (essai ${attempts})`,
    };
  },
  view: ({ prompt }, { attempts, unlocked }) => ({ prompt, attempts, unlocked }),
});
