import { io, type Socket } from "socket.io-client";
import type { PatchAck, ScenePatch, SceneState, ServerMessage } from "./types";

const RESPONSE_TIMEOUT = 5_000;

type TransportOptions = {
  boardId: string;
  onMessage: (message: ServerMessage) => void;
  onReconnect: () => void;
  onJoinRejected: () => void;
};

type JoinAck = { ok: true; boardId: string; snapshot: SceneState } | { ok: false };
type ServerEvents = { patch: (patch: SceneState) => void };

type ClientEvents = {
  "board.join": (request: { boardId: string }, ack: (result: JoinAck) => void) => void;
  patch: (patch: ScenePatch, ack: (result: PatchAck) => void) => void;
};

export function createTransport(options: TransportOptions) {
  const { origin } = new URL(process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001");
  const socket: Socket<ServerEvents, ClientEvents> = io(origin, {
    path: "/board-sync",
    transports: ["websocket"],
    autoConnect: false,
    forceNew: true,
    timeout: RESPONSE_TIMEOUT,
  });
  let connection = 0;
  let joined = false;

  function reconnect() {
    socket.disconnect().connect();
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

  function isCurrentConnection(attempt: number) {
    return socket.connected && attempt === connection;
  }

  function isOpen() {
    return socket.connected && joined;
  }

  socket.on("connect", () => {
    const attempt = ++connection;
    const { boardId } = options;
    socket.timeout(RESPONSE_TIMEOUT).emit("board.join", { boardId }, (error, ack) => {
      if (!isCurrentConnection(attempt)) return;
      if (error) {
        reconnect();
        return;
      }
      if (!ack?.ok || ack.boardId !== boardId) {
        socket.disconnect();
        options.onJoinRejected();
        return;
      }

      options.onMessage({ event: "snapshot", data: ack.snapshot });
      joined = isCurrentConnection(attempt);
    });
  });
  socket.on("connect_error", handleConnectionLoss);
  socket.on("disconnect", handleConnectionLoss);
  socket.on("patch", (data) => {
    if (isOpen()) options.onMessage({ event: "patch", data });
  });

  function send(patch: ScenePatch): void {
    if (!isOpen()) return;

    const attempt = connection;
    socket.timeout(RESPONSE_TIMEOUT).emit("patch", patch, (error, ack) => {
      if (!isCurrentConnection(attempt)) return;
      if (error) {
        reconnect();
        return;
      }

      if (ack.ok) options.onMessage({ event: "patch", data: ack.data, own: true });
      else options.onMessage({ event: "conflict", data: { elements: ack.elements } });
    });
  }

  return {
    connect: () => socket.connect(),
    isOpen,
    send,
    dispose() {
      clearPendingTransport();
      socket.removeAllListeners();
      socket.disconnect();
    },
  };
}
