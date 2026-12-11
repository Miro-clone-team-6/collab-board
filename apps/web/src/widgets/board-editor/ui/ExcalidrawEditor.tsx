"use client";

import {
  Button,
  CaptureUpdateAction,
  convertToExcalidrawElements,
  Excalidraw,
  viewportCoordsToSceneCoords,
} from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { StickyNote } from "lucide-react";
import { useTheme } from "next-themes";
import { type Ref, useEffect, useImperativeHandle, useRef, useState } from "react";
import { connectExcalidrawRoom } from "../model/excalidraw-room";
import "@excalidraw/excalidraw/index.css";
import type { BoardConnectionStatus } from "../model/types";

export default function ExcalidrawEditor({
  boardId,
  editorRef,
  onConnectionChange,
}: {
  boardId: string;
  editorRef: Ref<{ retry: () => void }>;
  onConnectionChange: (status: BoardConnectionStatus) => void;
}) {
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const { resolvedTheme } = useTheme();
  const room = useRef<ReturnType<typeof connectExcalidrawRoom> | null>(null);

  useImperativeHandle(editorRef, () => ({ retry: () => room.current?.retry() }), []);

  useEffect(() => {
    if (!api) return;
    const activeRoom = connectExcalidrawRoom(boardId, api, onConnectionChange);
    room.current = activeRoom;
    return () => {
      activeRoom.dispose();
      room.current = null;
    };
  }, [api, boardId, onConnectionChange]);

  function addSticky() {
    if (!api) return;
    const state = api.getAppState();
    const center = viewportCoordsToSceneCoords(
      { clientX: state.offsetLeft + state.width / 2, clientY: state.offsetTop + state.height / 2 },
      state,
    );
    const elements = convertToExcalidrawElements([
      {
        type: "rectangle",
        x: center.x - 100,
        y: center.y - 80,
        width: 200,
        height: 160,
        backgroundColor: "#ffec99",
        fillStyle: "solid",
        roughness: 0,
        label: { text: "Новый стикер", fontSize: 20 },
      },
    ]);
    api.updateScene({
      elements: [...api.getSceneElementsIncludingDeleted(), ...elements],
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    api.setActiveTool({ type: "selection" });
  }

  return (
    <div className="absolute inset-0">
      <Excalidraw
        excalidrawAPI={setApi}
        langCode="ru-RU"
        theme={resolvedTheme === "dark" ? "dark" : "light"}
        renderTopRightUI={() => (
          <Button
            aria-label="Добавить стикер"
            className="shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-highlight-color)] disabled:opacity-50"
            disabled={!api}
            onSelect={addSticky}
            style={{ padding: 0 }}
            title="Добавить стикер"
          >
            <StickyNote aria-hidden="true" />
          </Button>
        )}
      />
    </div>
  );
}
