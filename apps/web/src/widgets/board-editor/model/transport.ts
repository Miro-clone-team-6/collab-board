import { io, type Socket } from "socket.io-client";
import type { PatchAck, ScenePatch, SceneState, ServerMessage } from "./types";

const RESPONSE_TIMEOUT = 5_000;

type TransportOptions = {
  onMessage: (message: ServerMessage) => void;
  onReconnect: () => void;
};

type ServerEvents = {
  snapshot: (scene: SceneState) => void;
  patch: (patch: SceneState) => void;
};

type ClientEvents = {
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
  let snapshotTimer: ReturnType<typeof setTimeout> | undefined;

  function reconnect() {
    socket.disconnect().connect();
  }

  function clearPendingTransport() {
    clearTimeout(snapshotTimer);
    // Socket.IO может буферизовать emit при истёкшем heartbeat до события disconnect.
    // Удаляем пакеты до очистки ACK в Socket.IO и до повторной отправки буфера.
    socket.sendBuffer.length = 0;
  }

  function handleConnectionLoss() {
    clearPendingTransport();
    options.onReconnect();
  }

  socket.on("connect", () => {
    snapshotTimer = setTimeout(reconnect, RESPONSE_TIMEOUT);
  });
  socket.on("connect_error", handleConnectionLoss);
  socket.on("disconnect", handleConnectionLoss);
  socket.on("snapshot", (data) => {
    clearTimeout(snapshotTimer);
    options.onMessage({ event: "snapshot", data });
  });
  socket.on("patch", (data) => options.onMessage({ event: "patch", data }));

  function send(patch: ScenePatch): void {
    if (!socket.connected) return;

    socket.timeout(RESPONSE_TIMEOUT).emit("patch", patch, (error, ack) => {
      if (!socket.connected) return;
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
    isOpen: () => socket.connected,
    send,
    dispose() {
      clearPendingTransport();
      socket.removeAllListeners();
      socket.disconnect();
    },
  };
}
