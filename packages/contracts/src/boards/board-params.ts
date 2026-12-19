import { z } from "zod";

export const BoardParamsSchema = z.strictObject({
  id: z.uuid().toLowerCase(),
});

export type BoardParams = z.infer<typeof BoardParamsSchema>;
