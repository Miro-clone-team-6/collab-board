import {
  ConnectedSocket,
  MessageBody,
  type OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from "@nestjs/websockets";
import type { Server, Socket } from "socket.io";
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
type SceneState = { elements: VersionedElement[]; files: BoardFiles };
type ServerEvents = {
  snapshot: (scene: SceneState) => void;
  patch: (patch: SceneState) => void;
};
type PatchAck = { ok: true; data: SceneState } | { ok: false; elements: VersionedElement[] };
type ClientEvents = {
  patch: (data: unknown, ack: (result: PatchAck) => void) => void;
};
type BoardSocket = Socket<ClientEvents, ServerEvents>;

@WebSocketGateway({
  path: "/board-sync",
  transports: ["websocket"],
  // Временно для PoC сохраняем прежний лимит ws, пока файлы идут внутри patch.
  maxHttpBufferSize: 100 * 1024 * 1024,
})
export class BoardSyncGateway implements OnGatewayConnection {
  @WebSocketServer()
  server!: Server<ClientEvents, ServerEvents>;

  private readonly elements = new Map<string, VersionedElement>();
  private readonly files: BoardFiles = Object.create(null);
  private revision = 0;

  handleConnection(client: BoardSocket) {
    client.emit("snapshot", { elements: [...this.elements.values()], files: this.files });
  }

  @SubscribeMessage("patch")
  updateScene(@MessageBody() data: unknown, @ConnectedSocket() sender: BoardSocket): PatchAck {
    const result = patchSchema.safeParse(data);
    if (!result.success) {
      return { ok: false, elements: [] };
    }

    const { changes, files } = result.data;
    const ids = new Set(changes.map(({ element }) => element.id));
    // Пакет применяется атомарно, чтобы стикер и его подпись менялись вместе.
    if (
      ids.size !== changes.length ||
      changes.some(
        ({ element, baseRevision }) =>
          (this.elements.get(element.id)?.revision ?? null) !== baseRevision,
      )
    ) {
      const elements = [...ids].flatMap((id) => this.elements.get(id) ?? []);
      return { ok: false, elements };
    }

    const revision = ++this.revision;
    const elements = changes.map(({ element }) => {
      const entry = { element, revision };
      this.elements.set(element.id, entry);
      return entry;
    });
    Object.assign(this.files, files);
    const patch = { elements, files };
    this.server.except(sender.id).emit("patch", patch);
    return { ok: true, data: patch };
  }
}
