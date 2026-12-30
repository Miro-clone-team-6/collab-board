import { Logger } from "@nestjs/common";
import {
  Ack,
  ConnectedSocket,
  MessageBody,
  type OnGatewayConnection,
  type OnGatewayDisconnect,
  type OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
} from "@nestjs/websockets";
import {
  BOARD_SYNC_MAX_MESSAGE_BYTES,
  type BoardAccessRole,
  type BoardId,
  type BoardJoinAck,
  BoardJoinSchema,
  type BoardLeaveAck,
  BoardLeaveSchema,
  type BoardPatchAck,
  BoardPresenceCursorSchema,
  type BoardPresenceParticipant,
  BoardSyncAuthSchema,
  type BoardSyncClientEvents,
  type BoardSyncConnectError,
  type BoardSyncServerEvents,
} from "@packages/contracts";
import type { Server, Socket } from "socket.io";
import { AccessTokenService } from "../auth/access-token.service.js";
import { BoardAccessService } from "./board-access.service.js";
import { BoardAccessChanges } from "./board-access-changes.js";
import { BoardSyncService } from "./board-sync.service.js";
import { BoardsRepository } from "./boards.repository.js";
import { BoardNotFoundError } from "./errors/board-not-found.error.js";

const MAX_JOIN_BURST = 8;
const JOIN_TOKEN_INTERVAL_MS = 1_000;
const CURSOR_INTERVAL_MS = 40;
const MAX_QUEUED_BYTES = 12 * 1024 * 1024;
const MAX_QUEUED_PACKETS = 64;
const MAX_TIMEOUT_MS = 2 ** 31 - 1;

const roomName = (boardId: BoardId) => `board:${boardId}`;

type BoardSocketData = {
  userId: string;
  username: string;
  expiresAt: number;
  board?: {
    id: BoardId;
    role: BoardAccessRole;
    cursor?: BoardPresenceParticipant["cursor"];
    lastCursorAt?: number;
  };
  changingBoard?: boolean;
  joinBudget?: { tokens: number; at: number };
};

type BoardSocket = Socket<
  BoardSyncClientEvents,
  BoardSyncServerEvents,
  Record<never, never>,
  BoardSocketData
>;

type BoardSyncServer = Server<
  BoardSyncClientEvents,
  BoardSyncServerEvents,
  Record<never, never>,
  BoardSocketData
>;

function connectionError(code: BoardSyncConnectError["code"]) {
  return Object.assign(new Error(code), { data: { code } });
}

@WebSocketGateway({
  path: "/board-sync",
  transports: ["websocket"],
  maxHttpBufferSize: BOARD_SYNC_MAX_MESSAGE_BYTES,
})
export class BoardSyncGateway
  implements OnGatewayInit<BoardSyncServer>, OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(BoardSyncGateway.name);

  constructor(
    private readonly boardSync: BoardSyncService,
    private readonly accessTokens: AccessTokenService,
    private readonly boards: BoardsRepository,
    private readonly access: BoardAccessService,
    private readonly accessChanges: BoardAccessChanges,
  ) {}

  afterInit(server: BoardSyncServer): void {
    this.accessChanges.onInvalidate((boardId, userId) => {
      const room = roomName(boardId);
      const { adapter, sockets } = server.sockets;
      const affected: { socket: BoardSocket; wasMember: boolean }[] = [];
      for (const id of adapter.rooms.get(room) ?? []) {
        const socket = sockets.get(id);
        if (socket && (userId === undefined || socket.data.userId === userId)) {
          // Снимаем членство всех затронутых сокетов до рассылки и отключения.
          affected.push({ socket, wasMember: this.clearMembership(socket, boardId) });
        }
      }

      let failure: { error: unknown } | undefined;
      for (const { socket, wasMember } of affected) {
        if (wasMember && userId !== undefined) this.notifyDeparture(socket, boardId);
        try {
          try {
            socket.leave(room);
          } finally {
            socket.disconnect(true);
          }
        } catch (error) {
          failure ??= { error };
        }
      }
      if (failure) throw failure.error;
    });

    server.use(async (client, next) => {
      const auth = BoardSyncAuthSchema.safeParse(client.handshake.auth);
      if (!auth.success) return next(connectionError("unauthorized"));

      try {
        const result = await this.accessTokens.authenticate(auth.data.accessToken);
        if (result.user === null) return next(connectionError(result.reason));

        const { expiresAt } = result;
        if (expiresAt === undefined || !Number.isFinite(expiresAt)) {
          return next(connectionError("unauthorized"));
        }
        if (expiresAt <= Date.now()) return next(connectionError("expired"));

        client.data.userId = result.user.id;
        client.data.username = result.user.name.trim() || result.user.id;
        client.data.expiresAt = expiresAt;
      } catch {
        this.logger.error("Board sync authentication failed");
        return next(connectionError("internal"));
      }

      next();
    });
  }

  handleConnection(client: BoardSocket): void {
    const connection = client.conn;
    let pendingBytes = 0;
    let pendingPackets = 0;
    let closing = false;
    connection.on("packetCreate", ({ data }) => {
      if (closing) return;

      pendingBytes += typeof data === "string" ? Buffer.byteLength(data) : 0;
      pendingPackets++;
      if (pendingBytes > MAX_QUEUED_BYTES || pendingPackets > MAX_QUEUED_PACKETS) {
        closing = true;
        queueMicrotask(() => connection.close(true));
      }
    });
    connection.on("flush", () => {
      pendingBytes = 0;
      pendingPackets = 0;
    });

    let expiryTimer: ReturnType<typeof setTimeout> | undefined;
    client.once("disconnect", () => clearTimeout(expiryTimer));
    const checkExpiry = () => {
      const now = Date.now();
      if (!this.isActive(client, now)) return;
      expiryTimer = setTimeout(checkExpiry, Math.min(client.data.expiresAt - now, MAX_TIMEOUT_MS));
      expiryTimer.unref();
    };
    checkExpiry();
  }

  handleDisconnect(client: BoardSocket): void {
    const { board } = client.data;
    if (board) this.releaseMembership(client, board.id);
  }

  private isActive(client: BoardSocket, now = Date.now()): boolean {
    if (!client.connected) return false;
    if (client.data.expiresAt > now) return true;
    client.disconnect(true);
    return false;
  }

  private clearMembership(client: BoardSocket, boardId: BoardId): boolean {
    if (client.data.board?.id !== boardId) return false;
    delete client.data.board;
    this.boardSync.releaseBoard(boardId);
    return true;
  }

  private releaseMembership(client: BoardSocket, boardId: BoardId): void {
    if (this.clearMembership(client, boardId)) this.notifyDeparture(client, boardId);
  }

  private *presencePeers(client: BoardSocket, boardId: BoardId): Iterable<BoardSocket> {
    const { adapter, sockets } = client.nsp;
    for (const id of adapter.rooms.get(roomName(boardId)) ?? []) {
      if (id === client.id) continue;
      const peer = sockets.get(id);
      if (peer?.connected && peer.data.board?.id === boardId && peer.data.expiresAt > Date.now()) {
        yield peer;
      }
    }
  }

  private participant(client: BoardSocket): BoardPresenceParticipant {
    const { userId, username, board } = client.data;
    return {
      connectionId: client.id,
      userId,
      username,
      ...(board?.cursor && { cursor: board.cursor }),
    };
  }

  private notifyPresence(
    client: BoardSocket,
    boardId: BoardId,
    send: (peer: BoardSocket) => void,
  ): void {
    for (const peer of this.presencePeers(client, boardId)) {
      try {
        send(peer);
      } catch (error) {
        this.logger.error("Board presence delivery failed", error);
      }
    }
  }

  private notifyDeparture(client: BoardSocket, boardId: BoardId): void {
    this.notifyPresence(client, boardId, (peer) => {
      peer.emit("board.presence.left", { boardId, connectionId: client.id });
    });
  }

  private takeJoinToken(client: BoardSocket): boolean {
    const now = performance.now();
    const budget = client.data.joinBudget ?? { at: now, tokens: MAX_JOIN_BURST };
    budget.tokens = Math.min(
      MAX_JOIN_BURST,
      budget.tokens + (now - budget.at) / JOIN_TOKEN_INTERVAL_MS,
    );
    budget.at = now;
    client.data.joinBudget = budget;
    if (budget.tokens < 1) return false;
    budget.tokens--;
    return true;
  }

  @SubscribeMessage("board.join")
  async joinBoard(
    @MessageBody() data: unknown,
    @ConnectedSocket() client: BoardSocket,
    @Ack() ack?: (result: BoardJoinAck) => void,
  ): Promise<void> {
    if (!this.isActive(client)) return;
    if (!this.takeJoinToken(client) || client.data.changingBoard) {
      ack?.({ ok: false, reason: "busy" });
      return;
    }
    const request = BoardJoinSchema.safeParse(data);
    if (!request.success) {
      ack?.({ ok: false, reason: "invalid" });
      return;
    }

    const { boardId } = request.data;
    const accessCheck = this.accessChanges.trackJoin(boardId);
    if (!accessCheck) {
      ack?.({ ok: false, reason: "busy" });
      return;
    }

    const previousBoard = client.data.board?.id;
    let reservation = false;
    client.data.changingBoard = true;
    try {
      const board = await this.boards.findActive(boardId, client.data.userId);
      if (!this.isActive(client)) return;
      if (!accessCheck.isCurrent()) {
        ack?.({ ok: false, reason: "busy" });
        return;
      }
      const role = this.access.requireAccess(board, client.data.userId, "read");

      if (previousBoard !== boardId) {
        if (!this.boardSync.retainBoard(boardId)) {
          ack?.({ ok: false, reason: "capacity" });
          return;
        }
        reservation = true;
        if (previousBoard !== undefined) {
          const leaving = client.leave(roomName(previousBoard));
          if (leaving) await leaving;
          this.releaseMembership(client, previousBoard);
        }
        if (!this.isActive(client)) return;
        if (!accessCheck.isCurrent()) {
          ack?.({ ok: false, reason: "busy" });
          return;
        }
        // Локальный адаптер вступает синхронно. Снимок и ACK следуют в том же такте.
        const joining = client.join(roomName(boardId));
        if (joining) await joining;
      }
      if (!this.isActive(client)) return;
      if (!accessCheck.isCurrent()) {
        if (reservation) await client.leave(roomName(boardId));
        ack?.({ ok: false, reason: "busy" });
        return;
      }
      const snapshot = this.boardSync.getSnapshot(boardId);
      if (!this.isActive(client)) return;
      const participants = Array.from(this.presencePeers(client, boardId), (peer) =>
        this.participant(peer),
      );
      const membership = client.data.board;
      if (membership?.id === boardId) membership.role = role;
      else client.data.board = { id: boardId, role };
      reservation = false;
      ack?.({ ok: true, boardId, role, snapshot, participants });
      if (previousBoard !== boardId) {
        const participant = this.participant(client);
        this.notifyPresence(client, boardId, (peer) => {
          peer.emit("board.presence.joined", { boardId, participant });
        });
      }
    } catch (error) {
      if (error instanceof BoardNotFoundError) {
        ack?.({ ok: false, reason: "not-found" });
        if (client.data.board?.id === boardId) client.disconnect(true);
        return;
      }
      this.logger.error("board.join failed", error);
      if (previousBoard !== undefined && !client.rooms.has(roomName(previousBoard))) {
        this.releaseMembership(client, previousBoard);
      }
      if (reservation && client.rooms.has(roomName(boardId))) {
        try {
          await client.leave(roomName(boardId));
        } catch (cleanupError) {
          this.logger.error("board.join room cleanup failed", cleanupError);
          ack?.({ ok: false, reason: "internal" });
          client.disconnect();
          return;
        }
      }
      ack?.({ ok: false, reason: "internal" });
    } finally {
      if (reservation) this.boardSync.releaseBoard(boardId);
      accessCheck.release();
      client.data.changingBoard = false;
    }
  }

  @SubscribeMessage("board.leave")
  async leaveBoard(
    @MessageBody() data: unknown,
    @ConnectedSocket() client: BoardSocket,
  ): Promise<BoardLeaveAck> {
    const request = BoardLeaveSchema.safeParse(data);
    const boardId = client.data.board?.id;
    if (!request.success || request.data.boardId !== boardId || client.data.changingBoard) {
      return { ok: false };
    }

    client.data.changingBoard = true;
    try {
      await client.leave(roomName(boardId));
      this.releaseMembership(client, boardId);
      return { ok: true };
    } catch (error) {
      this.logger.error("board.leave failed", error);
      if (!client.rooms.has(roomName(boardId))) this.releaseMembership(client, boardId);
      return { ok: false };
    } finally {
      client.data.changingBoard = false;
    }
  }

  @SubscribeMessage("board.presence.cursor")
  updateCursor(@MessageBody() data: unknown, @ConnectedSocket() sender: BoardSocket): void {
    const { board, changingBoard } = sender.data;
    if (!this.isActive(sender) || !board || changingBoard) return;

    const request = BoardPresenceCursorSchema.safeParse(data);
    if (!request.success || request.data.boardId !== board.id) return;
    if (!sender.rooms.has(roomName(board.id)) || !this.access.allows(board.role, "read")) return;
    if (this.accessChanges.isChanging(board.id)) return;

    const now = performance.now();
    const { lastCursorAt } = board;
    if (lastCursorAt !== undefined && now - lastCursorAt < CURSOR_INTERVAL_MS) return;

    const { x, y } = request.data;
    board.lastCursorAt = now;
    board.cursor = { x, y };
    const event = { boardId: board.id, connectionId: sender.id, x, y };
    this.notifyPresence(sender, board.id, (peer) => {
      peer.volatile.emit("board.presence.cursor", event);
    });
  }

  @SubscribeMessage("patch")
  updateScene(
    @MessageBody() data: unknown,
    @ConnectedSocket() sender: BoardSocket,
    @Ack() respond?: (result: BoardPatchAck) => void,
  ): void {
    if (!this.isActive(sender)) return;
    const { board, changingBoard } = sender.data;
    if (!board || changingBoard) {
      respond?.({ ok: false, reason: "not-joined" });
      return;
    }
    if (!this.access.allows(board.role, "edit")) {
      respond?.({ ok: false, reason: "forbidden" });
      return;
    }
    if (this.accessChanges.isChanging(board.id)) {
      respond?.({ ok: false, reason: "busy" });
      return;
    }

    try {
      const { ack, broadcast } = this.boardSync.applyPatch(board.id, data);
      if (broadcast) {
        const room = roomName(board.id);
        const { adapter, sockets } = sender.nsp;
        const now = Date.now();
        for (const id of adapter.rooms.get(room) ?? []) {
          const recipient = sockets.get(id);
          if (recipient && recipient !== sender) this.isActive(recipient, now);
        }
        sender.to(room).emit("patch", broadcast);
      }
      if (this.isActive(sender)) respond?.(ack);
    } catch (error) {
      this.logger.error("patch failed", error);
      respond?.({ ok: false, reason: "internal" });
    }
  }
}
