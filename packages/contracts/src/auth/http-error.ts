import { z } from "zod";

export const HttpErrorIssueSchema = z.looseObject({
  path: z.array(z.union([z.string(), z.number()])),
  message: z.string(),
});

export const HttpErrorBodySchema = z.object({
  statusCode: z.number().int(),
  message: z.union([z.string(), z.array(z.string())]),
  error: z.string().optional(),
  errors: z.array(HttpErrorIssueSchema).optional(),
});

export type HttpErrorIssue = z.infer<typeof HttpErrorIssueSchema>;
export type HttpErrorBody = z.infer<typeof HttpErrorBodySchema>;
