import { z } from "zod";
import { BoardTitleSchema } from "./board-title";

export const CopyBoardRequestSchema = z.preprocess(
  (value) => (value === undefined || value === null ? {} : value),
  z.strictObject({
    title: BoardTitleSchema.optional(),
  }),
);

export type CopyBoardRequest = z.infer<typeof CopyBoardRequestSchema>;
