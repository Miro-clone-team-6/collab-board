import { z } from "zod";

export const BoardElementSchema = z.looseObject({ id: z.string(), isDeleted: z.boolean() });

export const BoardFileSchema = z.object({
  id: z.string().min(1),
  // BinaryFileData in Excalidraw 0.18.1 accepts IMAGE_MIME_TYPES and MIME_TYPES.binary.
  mimeType: z.enum([
    "image/svg+xml",
    "image/png",
    "image/jpeg",
    "image/gif",
    "image/webp",
    "image/bmp",
    "image/x-icon",
    "image/avif",
    "image/jfif",
    "application/octet-stream",
  ]),
  dataURL: z.string(),
  created: z.number(),
  lastRetrieved: z.number().optional(),
  version: z.number().optional(),
});

export const BoardFilesSchema = z
  .record(z.string(), BoardFileSchema)
  .refine((files) => Object.entries(files).every(([key, file]) => file.id === key), {
    message: "File id must match its key",
  });

export const BoardRevisionSchema = z.int().positive();

export const BoardVersionedElementSchema = z.object({
  element: BoardElementSchema,
  revision: BoardRevisionSchema,
});

export const BoardChangeSchema = z.object({
  baseRevision: BoardRevisionSchema.nullable(),
  element: BoardElementSchema,
});

export const BoardPatchSchema = z.object({
  changes: z.array(BoardChangeSchema),
  files: BoardFilesSchema,
});

export const BoardSnapshotSchema = z.object({
  elements: z.array(BoardVersionedElementSchema),
  files: BoardFilesSchema,
});

export type BoardElement = z.infer<typeof BoardElementSchema>;
export type BoardFile = z.infer<typeof BoardFileSchema>;
export type BoardFiles = z.infer<typeof BoardFilesSchema>;
export type BoardRevision = z.infer<typeof BoardRevisionSchema>;
export type BoardVersionedElement = z.infer<typeof BoardVersionedElementSchema>;
export type BoardChange = z.infer<typeof BoardChangeSchema>;
export type BoardPatch = z.infer<typeof BoardPatchSchema>;
export type BoardSnapshot = z.infer<typeof BoardSnapshotSchema>;
