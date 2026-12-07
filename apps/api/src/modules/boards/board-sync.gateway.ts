import {
  Ack,
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
} from "@nestjs/websockets";
import {
  type BoardId,
  type BoardJoinAck,
  BoardJoinSchema,
  type BoardLeaveAck,
  BoardLeaveSchema,
  type BoardPatchAck,
  type BoardSyncClientEvents,
  type BoardSyncServerEvents,
} from "@packages/contracts";
import type { Socket } from "socket.io";
import { BoardSyncService } from "./board-sync.service.js";

const roomName = (boardId: BoardId) => `board:${boardId}`;

type BoardSocket = Socket<
  BoardSyncClientEvents,
  BoardSyncServerEvents,
  Record<never, never>,
  { boardId?: BoardId; changingBoard?: boolean }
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
    @Ack() ack?: (result: BoardJoinAck) => void,
  ): Promise<void> {
    const request = BoardJoinSchema.safeParse(data);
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
  ): Promise<BoardLeaveAck> {
    const request = BoardLeaveSchema.safeParse(data);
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
  updateScene(@MessageBody() data: unknown, @ConnectedSocket() sender: BoardSocket): BoardPatchAck {
    const { boardId, changingBoard } = sender.data;
    if (boardId === undefined || changingBoard) return { ok: false, elements: [] };

    const result = this.boardSync.applyPatch(boardId, data);
    if (result.ok) sender.to(roomName(boardId)).emit("patch", result.data);
    return result;
  }
}
