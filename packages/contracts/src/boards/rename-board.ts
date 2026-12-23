import { z } from "zod";
import { BoardTitleSchema } from "./board-title";

export const RenameBoardRequestSchema = z.strictObject({
  title: BoardTitleSchema,
});

export type RenameBoardRequest = z.infer<typeof RenameBoardRequestSchema>;
