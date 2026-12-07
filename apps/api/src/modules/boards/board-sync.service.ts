import { Injectable } from "@nestjs/common";
import { z } from "zod";

const elementSchema = z.looseObject({ id: z.string(), isDeleted: z.boolean() });

const fileSchema = z.object({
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

const filesSchema = z
  .record(z.string(), fileSchema)
  .refine((files) => Object.entries(files).every(([key, file]) => file.id === key), {
    message: "File id must match its key",
  });

const patchSchema = z.object({
  changes: z.array(
    z.object({
      baseRevision: z.int().positive().nullable(),
      element: elementSchema,
    }),
  ),
  files: filesSchema,
});

type VersionedElement = { element: z.infer<typeof elementSchema>; revision: number };
type BoardFiles = z.infer<typeof filesSchema>;
export type SceneState = { elements: VersionedElement[]; files: BoardFiles };
export type PatchResult =
  | { ok: true; data: SceneState }
  | { ok: false; elements: VersionedElement[] };
type BoardState = { elements: Map<string, VersionedElement>; files: BoardFiles; revision: number };

@Injectable()
export class BoardSyncService {
  private readonly boards = new Map<string, BoardState>();

  private getBoard(boardId: string): BoardState {
    let board = this.boards.get(boardId);
    if (!board) {
      board = { elements: new Map(), files: Object.create(null), revision: 0 };
      this.boards.set(boardId, board);
    }
    return board;
  }

  getSnapshot(boardId: string): SceneState {
    const { elements, files } = this.getBoard(boardId);
    return { elements: [...elements.values()], files: { ...files } };
  }

  applyPatch(boardId: string, data: unknown): PatchResult {
    const result = patchSchema.safeParse(data);
    if (!result.success) {
      return { ok: false, elements: [] };
    }

    const board = this.getBoard(boardId);
    const { changes, files } = result.data;
    const ids = new Set(changes.map(({ element }) => element.id));
    // Пакет применяется атомарно, чтобы стикер и его подпись менялись вместе.
    if (
      ids.size !== changes.length ||
      changes.some(
        ({ element, baseRevision }) =>
          (board.elements.get(element.id)?.revision ?? null) !== baseRevision,
      )
    ) {
      const elements = [...ids].flatMap((id) => board.elements.get(id) ?? []);
      return { ok: false, elements };
    }

    const revision = ++board.revision;
    const elements = changes.map(({ element }) => {
      const entry = { element, revision };
      board.elements.set(element.id, entry);
      return entry;
    });
    Object.assign(board.files, files);
    return { ok: true, data: { elements, files } };
  }
}
