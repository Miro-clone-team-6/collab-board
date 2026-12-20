import { z } from "zod";

export const BoardTitleSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .refine((title) => !title.includes("\u0000"), "Title must not contain NUL")
  .refine((title) => !/[\uD800-\uDFFF]/u.test(title), "Title must contain valid Unicode");
