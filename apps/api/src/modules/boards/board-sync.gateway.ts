import {
  Ack,
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
} from "@nestjs/websockets";
import type { Socket } from "socket.io";
import { z } from "zod";
import { BoardSyncService, type PatchResult, type SceneState } from "./board-sync.service.js";

const boardRequest = z.object({ boardId: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/) });

const roomName = (boardId: string) => `board:${boardId}`;

type JoinAck = { ok: true; boardId: string; snapshot: SceneState } | { ok: false };
type LeaveAck = { ok: boolean };
type ServerEvents = { patch: (patch: SceneState) => void };
type ClientEvents = {
  "board.join": (data: unknown, ack: (result: JoinAck) => void) => void;
  "board.leave": (data: unknown, ack: (result: LeaveAck) => void) => void;
  patch: (data: unknown, ack: (result: PatchResult) => void) => void;
};
type BoardSocket = Socket<
  ClientEvents,
  ServerEvents,
  Record<never, never>,
  { boardId?: string; changingBoard?: boolean }
>;

@WebSocketGateway({
  path: "/board-sync",
  transports: ["websocket"],
  // Временно для PoC сохраняем прежний лимит ws, пока файлы идут внутри patch.
  maxHttpBufferSize: 100 * 1024 * 1024,
})
export class BoardSyncGateway {
  constructor(private readonly boardSync: BoardSyncService) {}

  @SubscribeMessage("board.join")
  async joinBoard(
    @MessageBody() data: unknown,
    @ConnectedSocket() client: BoardSocket,
    @Ack() ack?: (result: JoinAck) => void,
  ): Promise<void> {
    const request = boardRequest.safeParse(data);
    if (!request.success || client.data.changingBoard) {
      ack?.({ ok: false });
      return;
    }

    const { boardId } = request.data;
    client.data.changingBoard = true;
    try {
      const previousBoard = client.data.boardId;
      if (previousBoard !== boardId) {
        if (previousBoard !== undefined) {
          await client.leave(roomName(previousBoard));
          delete client.data.boardId;
        }
        if (!client.connected) return;
        await client.join(roomName(boardId));
      }
      if (!client.connected) return;
      client.data.boardId = boardId;
      // Снимок и ACK отправляются вместе, чтобы следующая правка пришла после снимка.
      ack?.({ ok: true, boardId, snapshot: this.boardSync.getSnapshot(boardId) });
    } finally {
      client.data.changingBoard = false;
    }
  }

  @SubscribeMessage("board.leave")
  async leaveBoard(
    @MessageBody() data: unknown,
    @ConnectedSocket() client: BoardSocket,
  ): Promise<LeaveAck> {
    const request = boardRequest.safeParse(data);
    const boardId = client.data.boardId;
    if (!request.success || request.data.boardId !== boardId || client.data.changingBoard) {
      return { ok: false };
    }

    client.data.changingBoard = true;
    try {
      await client.leave(roomName(boardId));
      delete client.data.boardId;
      return { ok: true };
    } finally {
      client.data.changingBoard = false;
    }
  }

  @SubscribeMessage("patch")
  updateScene(@MessageBody() data: unknown, @ConnectedSocket() sender: BoardSocket): PatchResult {
    const { boardId, changingBoard } = sender.data;
    if (boardId === undefined || changingBoard) return { ok: false, elements: [] };

    const result = this.boardSync.applyPatch(boardId, data);
    if (result.ok) sender.to(roomName(boardId)).emit("patch", result.data);
    return result;
  }
}
