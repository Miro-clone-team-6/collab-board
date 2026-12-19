import { z } from "zod";
import { BoardTitleSchema } from "./board-title";

export const CreateBoardRequestSchema = z.strictObject({
  title: BoardTitleSchema,
});

export type CreateBoardRequest = z.infer<typeof CreateBoardRequestSchema>;
