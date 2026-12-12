"use client";

import {
  Button,
  CaptureUpdateAction,
  convertToExcalidrawElements,
  Excalidraw,
  viewportCoordsToSceneCoords,
} from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { cn } from "cn";
import { useTheme } from "next-themes";
import { type Ref, useEffect, useImperativeHandle, useRef, useState } from "react";
import { connectExcalidrawRoom } from "../model/excalidraw-room";
import "@excalidraw/excalidraw/index.css";
import type { BoardConnectionStatus } from "../model/types";

function getInitialScene() {
  // Excalidraw applies its dark color filter to the scene when rendering.
  const viewBackgroundColor = getComputedStyle(document.documentElement)
    .getPropertyValue("--canvas-scene-bg")
    .trim();
  return { appState: { viewBackgroundColor } };
}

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
        initialData={getInitialScene}
        langCode="ru-RU"
        theme={resolvedTheme === "dark" ? "dark" : "light"}
        handleKeyboardGlobally={false}
        renderTopRightUI={(isMobile) => (
          <Button
            aria-label="Добавить стикер"
            className={cn(
              "shrink-0 p-0! [--button-bg:var(--color-surface-low)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--focus-highlight-color) disabled:opacity-50",
              // Keep the custom button out of the narrow row of drawing tools.
              isMobile && "pointer-events-auto absolute top-16 left-0",
            )}
            disabled={!api}
            onSelect={addSticky}
            title="Добавить стикер"
          >
            <svg
              aria-hidden="true"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="stroke-amber-700"
            >
              <path
                className="fill-sticky-yellow"
                d="M4.5 2.75h15a1.75 1.75 0 0 1 1.75 1.75v10l-6.75 6.75h-10a1.75 1.75 0 0 1-1.75-1.75v-15A1.75 1.75 0 0 1 4.5 2.75Z"
              />
              <path className="fill-amber-400" d="M14.5 21.25v-5a1.75 1.75 0 0 1 1.75-1.75h5Z" />
              <path d="M7 8h10M7 12h5" />
            </svg>
          </Button>
        )}
      />
    </div>
  );
}
