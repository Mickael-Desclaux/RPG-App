import { z } from "zod";

export const keypad = {
  input: z.strictObject({ guess: z.string().trim().min(1).max(64) }),
  view: z.object({
    prompt: z.string(),
    attempts: z.int().nonnegative(),
    unlocked: z.boolean(),
  }),
};
