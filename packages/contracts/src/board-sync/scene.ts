import { z } from "zod";

export const BOARD_SYNC_MAX_MESSAGE_BYTES = 4 * 1024 * 1024;
export const BOARD_SYNC_MAX_FILE_LENGTH = 2 * 1024 * 1024;
export const BOARD_SYNC_MAX_ELEMENTS = 2_000;
export const BOARD_SYNC_MAX_FILES = 32;

const idSchema = z
  .string()
  .max(128)
  .refine((id) => id.trim().length > 0);

const MAX_ELEMENT_DEPTH = 24;
const MAX_ELEMENT_VALUES = 65_536;
const pairSchema = z.tuple([z.number(), z.number()]).readonly();

function hasBoundedValues(element: unknown): boolean {
  const pending = [{ value: element, depth: 0 }];
  let count = 1;
  while (pending.length > 0) {
    const entry = pending.pop();
    if (!entry || !entry.value || typeof entry.value !== "object") continue;
    const values: unknown[] = Object.values(entry.value);
    const depth = entry.depth + 1;
    count += values.length;
    if (depth > MAX_ELEMENT_DEPTH || count > MAX_ELEMENT_VALUES) return false;
    for (const value of values) pending.push({ value, depth });
  }
  return true;
}

export const BoardElementSchema = z
  .looseObject({
    id: idSchema,
    isDeleted: z.boolean(),
    type: z.enum([
      "selection",
      "rectangle",
      "diamond",
      "ellipse",
      "embeddable",
      "iframe",
      "image",
      "frame",
      "magicframe",
      "text",
      "line",
      "arrow",
      "freedraw",
    ]),
    index: z.string().nullable().optional(),
    containerId: idSchema.nullable().optional(),
    fileId: idSchema.nullable().optional(),
    groupIds: z.array(idSchema).readonly().optional(),
    boundElements: z
      .array(z.looseObject({ id: idSchema, type: z.enum(["arrow", "text"]) }))
      .readonly()
      .nullable()
      .optional(),
    x: z.number().optional(),
    y: z.number().optional(),
    width: z.number().nonnegative().optional(),
    height: z.number().nonnegative().optional(),
    angle: z.number().optional(),
    version: z.int().nonnegative().optional(),
    versionNonce: z.int().optional(),
    updated: z.int().nonnegative().optional(),
    points: z.array(pairSchema).readonly().optional(),
    pressures: z.array(z.number()).readonly().optional(),
    scale: pairSchema.optional(),
    text: z.string().optional(),
    fontSize: z.number().positive().optional(),
    fontFamily: z.int().positive().optional(),
    lineHeight: z.number().positive().optional(),
  })
  .refine(hasBoundedValues, { message: "Element contains too many or too deeply nested values" })
  .refine(
    (element) => {
      if (element.isDeleted) return true;
      if (
        element.x === undefined ||
        element.y === undefined ||
        element.width === undefined ||
        element.height === undefined ||
        element.angle === undefined ||
        element.groupIds === undefined ||
        element.version === undefined ||
        element.versionNonce === undefined
      )
        return false;

      switch (element.type) {
        case "arrow":
        case "line":
          return !!element.points?.length;
        case "freedraw":
          return !!element.points?.length && element.pressures !== undefined;
        case "image":
          return element.scale !== undefined && element.fileId !== undefined;
        case "text":
          return (
            element.text !== undefined &&
            element.fontSize !== undefined &&
            element.fontFamily !== undefined &&
            element.lineHeight !== undefined
          );
        default:
          return true;
      }
    },
    { message: "Element is missing fields required by the editor" },
  );

export const BoardFileSchema = z
  .object({
    id: idSchema,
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
    dataURL: z.string().max(BOARD_SYNC_MAX_FILE_LENGTH),
    created: z.int().nonnegative(),
    lastRetrieved: z.int().nonnegative().optional(),
    version: z.int().nonnegative().optional(),
  })
  .refine(
    ({ mimeType, dataURL }) => {
      const prefix = `data:${mimeType};base64,`;
      if (!dataURL.startsWith(prefix)) return false;
      const payload = dataURL.slice(prefix.length);
      return (
        payload.length > 0 && payload.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(payload)
      );
    },
    { path: ["dataURL"], message: "Expected a base64 data URL matching mimeType" },
  );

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

export const BoardVersionedElementsSchema = z
  .array(BoardVersionedElementSchema)
  .max(BOARD_SYNC_MAX_ELEMENTS)
  .refine((entries) => new Set(entries.map(({ element }) => element.id)).size === entries.length);

export const BoardChangeSchema = z.object({
  baseRevision: BoardRevisionSchema.nullable(),
  element: BoardElementSchema,
});

export const BoardPatchSchema = z
  .object({
    changes: z.array(BoardChangeSchema).max(BOARD_SYNC_MAX_ELEMENTS),
    files: BoardFilesSchema,
  })
  .refine(({ changes, files }) => changes.length > 0 || Object.keys(files).length > 0, {
    message: "Patch must contain changes or files",
  })
  .refine(
    ({ changes }) => new Set(changes.map(({ element }) => element.id)).size === changes.length,
    {
      path: ["changes"],
      message: "Patch must contain unique element IDs",
    },
  );

export const BoardSnapshotSchema = z.object({
  elements: BoardVersionedElementsSchema,
  files: BoardFilesSchema.refine((files) => Object.keys(files).length <= BOARD_SYNC_MAX_FILES),
});
export const BoardPatchBroadcastSchema = BoardSnapshotSchema.refine(
  ({ elements, files }) => elements.length > 0 || Object.keys(files).length > 0,
);

export type BoardElement = z.infer<typeof BoardElementSchema>;
export type BoardFile = z.infer<typeof BoardFileSchema>;
export type BoardFiles = z.infer<typeof BoardFilesSchema>;
export type BoardRevision = z.infer<typeof BoardRevisionSchema>;
export type BoardVersionedElement = z.infer<typeof BoardVersionedElementSchema>;
export type BoardChange = z.infer<typeof BoardChangeSchema>;
export type BoardPatch = z.infer<typeof BoardPatchSchema>;
export type BoardSnapshot = z.infer<typeof BoardSnapshotSchema>;
