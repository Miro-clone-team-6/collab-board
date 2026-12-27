import {
  type BoardId,
  BoardJoinAckSchema,
  type BoardPatch,
  BoardPatchAckSchema,
  BoardPatchBroadcastSchema,
  type BoardSnapshot,
  type BoardSyncClientEvents,
  BoardSyncConnectErrorSchema,
  type BoardSyncServerEvents,
} from "@packages/contracts";
import { io, type Socket } from "socket.io-client";
import {
  type AccessSession,
  getAccessSession,
  subscribeAccessSession,
} from "@/shared/api/access-token";
import { refreshSession } from "@/shared/api/refresh-session";
import type { JoinFailure, ServerMessage } from "./types";

const RESPONSE_TIMEOUT = 5_000;
const REJOIN_DELAY = 250;

type TransportOptions = {
  boardId: BoardId;
  onMessage: (message: ServerMessage) => void;
  onReconnect: () => void;
  onJoinRejected: (
    reason: JoinFailure | "unauthorized" | "refresh-failed" | "edit-forbidden",
  ) => void;
};

function confirmsPatch(patch: BoardPatch, data: BoardSnapshot): boolean {
  const submitted = new Map(
    patch.changes.map(({ element, baseRevision }) => [element.id, baseRevision]),
  );
  const fileIds = Object.keys(patch.files);
  return (
    data.elements.length === submitted.size &&
    data.elements.every(({ element, revision }) => {
      const base = submitted.get(element.id);
      // Неизменившийся элемент сохраняет базовую ревизию.
      return base !== undefined && (base === null || revision >= base);
    }) &&
    Object.keys(data.files).length === fileIds.length &&
    Object.entries(patch.files).every(([id, sent]) => {
      const file = data.files[id];
      return file?.mimeType === sent.mimeType && file.dataURL === sent.dataURL;
    })
  );
}

export function createTransport(options: TransportOptions) {
  const { generation } = getAccessSession();
  let attemptedSession: AccessSession | undefined;
  let expiredAttempt: AccessSession | undefined;
  let refreshing = false;
  let refreshedBeforeJoin = false;
  let stopped = false;
  const socket: Socket<BoardSyncServerEvents, BoardSyncClientEvents> = io({
    path: "/board-sync",
    // Next.js перенаправляет URL с конечным слешем до обработки WebSocket Upgrade.
    addTrailingSlash: false,
    transports: ["websocket"],
    autoConnect: false,
    forceNew: true,
    timeout: RESPONSE_TIMEOUT,
    auth(callback) {
      const session = getAccessSession();
      if (!canConnect()) {
        disconnect();
        return;
      }
      attemptedSession = session;
      callback({ accessToken: session.accessToken });
    },
  });
  let connection = 0;
  let joined = false;
  let rejoinDelay = REJOIN_DELAY;
  let rejoinTimer: ReturnType<typeof setTimeout> | undefined;

  function canConnect() {
    const session = getAccessSession();
    return (
      !stopped &&
      session.generation === generation &&
      !session.loggingOut &&
      session.accessToken !== null
    );
  }

  function clearPendingTransport() {
    connection++;
    joined = false;
    // Socket.IO может буферизовать emit при истёкшем heartbeat до события disconnect.
    // Удаляем пакеты до очистки ACK в Socket.IO и до повторной отправки буфера.
    socket.sendBuffer.length = 0;
  }

  function handleConnectionLoss() {
    clearPendingTransport();
    options.onReconnect();
  }

  function disconnect() {
    clearTimeout(rejoinTimer);
    rejoinTimer = undefined;
    clearPendingTransport();
    socket.disconnect();
  }

  function rejectConnection(reason: JoinFailure | "unauthorized" | "edit-forbidden") {
    if (reason !== "capacity") stopped = true;
    disconnect();
    options.onJoinRejected(reason);
  }

  function reconnect() {
    if (!canConnect() || refreshing) return;
    disconnect();
    options.onReconnect();
    rejoinTimer = setTimeout(() => {
      rejoinTimer = undefined;
      if (canConnect()) socket.connect();
    }, rejoinDelay);
    rejoinDelay = Math.min(rejoinDelay * 2, RESPONSE_TIMEOUT);
  }

  async function recoverSession(attempt: AccessSession) {
    if (refreshing || !canConnect()) return;
    refreshing = true;
    disconnect();
    options.onReconnect();
    const recovery = connection;

    try {
      const refreshed = await refreshSession(attempt);
      if (recovery !== connection || !canConnect()) return;
      if (!refreshed) {
        rejectConnection("unauthorized");
        return;
      }

      expiredAttempt = undefined;
      refreshedBeforeJoin = true;
      socket.connect();
    } catch {
      if (recovery === connection && canConnect()) options.onJoinRejected("refresh-failed");
    } finally {
      refreshing = false;
    }
  }

  function connect() {
    if (!canConnect()) return;
    if (expiredAttempt) void recoverSession(expiredAttempt);
    else socket.connect();
  }

  function isCurrentConnection(attempt: number) {
    return socket.connected && attempt === connection;
  }

  function isOpen() {
    return socket.connected && joined;
  }

  socket.on("connect", () => {
    if (!canConnect()) {
      disconnect();
      return;
    }
    const attempt = ++connection;
    const { boardId } = options;
    socket.timeout(RESPONSE_TIMEOUT).emit("board.join", { boardId }, (error, ack) => {
      if (!isCurrentConnection(attempt)) return;
      const parsed = error ? undefined : BoardJoinAckSchema.safeParse(ack);
      if (!parsed?.success || (parsed.data.ok && parsed.data.boardId !== boardId)) {
        reconnect();
        return;
      }
      if (!parsed.data.ok) {
        if (parsed.data.reason === "internal" || parsed.data.reason === "busy") {
          reconnect();
          return;
        }
        rejectConnection(parsed.data.reason);
        return;
      }

      joined = true;
      refreshedBeforeJoin = false;
      rejoinDelay = REJOIN_DELAY;
      options.onMessage({ event: "snapshot", role: parsed.data.role, data: parsed.data.snapshot });
    });
  });
  socket.on("connect_error", (error) => {
    if (!canConnect()) return;
    const parsed = BoardSyncConnectErrorSchema.safeParse(error.data);
    if (!parsed.success) {
      if (socket.active) handleConnectionLoss();
      else rejectConnection("internal");
      return;
    }

    if (parsed.data.code === "internal") {
      reconnect();
    } else if (
      parsed.data.code === "expired" &&
      attemptedSession &&
      (!refreshedBeforeJoin ||
        (attemptedSession.expiresAt !== null && Date.now() >= attemptedSession.expiresAt))
    ) {
      expiredAttempt = attemptedSession;
      void recoverSession(expiredAttempt);
    } else {
      rejectConnection("unauthorized");
    }
  });
  socket.on("disconnect", (reason) => {
    if (!canConnect()) return;
    if (reason === "io server disconnect") reconnect();
    else if (reason !== "io client disconnect") handleConnectionLoss();
  });
  socket.on("patch", (data) => {
    if (!isOpen()) return;
    const parsed = BoardPatchBroadcastSchema.safeParse(data);
    if (parsed.success) options.onMessage({ event: "patch", data: parsed.data });
    else reconnect();
  });

  const unsubscribe = subscribeAccessSession((session, previous) => {
    if (stopped) return;
    if (session.generation !== generation) {
      rejectConnection("unauthorized");
    } else if (session.loggingOut && !previous.loggingOut) {
      disconnect();
      options.onReconnect();
    } else if (!session.loggingOut && previous.loggingOut) {
      connect();
    }
  });

  function send(patch: BoardPatch): boolean {
    if (!isOpen()) return false;

    const attempt = connection;
    socket.timeout(RESPONSE_TIMEOUT).emit("patch", patch, (error, ack) => {
      if (!isCurrentConnection(attempt)) return;
      const parsed = error ? undefined : BoardPatchAckSchema.safeParse(ack);
      if (!parsed?.success) {
        reconnect();
        return;
      }

      const result = parsed.data;
      if (result.ok) {
        if (confirmsPatch(patch, result.data)) {
          options.onMessage({ event: "patch", data: result.data, own: true });
        } else reconnect();
      } else if (result.reason === "conflict") {
        options.onMessage({ event: "conflict", data: { elements: result.elements } });
      } else if (result.reason === "forbidden") {
        rejectConnection("edit-forbidden");
      } else if (
        result.reason === "internal" ||
        result.reason === "not-joined" ||
        result.reason === "busy"
      ) {
        reconnect();
      } else if (result.reason === "file-conflict") {
        options.onMessage({
          event: "rejected",
          reason: result.reason,
          patch,
          canonicalFiles: result.files,
        });
      } else {
        options.onMessage({ event: "rejected", reason: result.reason, patch });
      }
    });
    return true;
  }

  return {
    connect,
    isOpen,
    send,
    dispose() {
      stopped = true;
      unsubscribe();
      socket.removeAllListeners();
      disconnect();
    },
  };
}
