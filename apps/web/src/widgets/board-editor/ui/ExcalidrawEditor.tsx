"use client";

import {
  Button,
  CaptureUpdateAction,
  convertToExcalidrawElements,
  Excalidraw,
  viewportCoordsToSceneCoords,
} from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI, ExcalidrawProps } from "@excalidraw/excalidraw/types";
import { cn } from "cn";
import { useTheme } from "next-themes";
import {
  memo,
  type Ref,
  useCallback,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { connectExcalidrawRoom } from "../model/excalidraw-room";
import "@excalidraw/excalidraw/index.css";
import type { BoardConnectionStatus } from "../model/types";

function getInitialScene() {
  // Excalidraw applies its dark color filter to the scene when rendering.
  const viewBackgroundColor = getComputedStyle(document.documentElement)
    .getPropertyValue("--canvas-scene-bg")
    .trim();
  return viewBackgroundColor ? { appState: { viewBackgroundColor } } : null;
}

const ExcalidrawEditor = memo(function ExcalidrawEditor({
  boardId,
  editorRef,
  onConnectionChange,
}: {
  boardId: string;
  editorRef: Ref<{ retry: () => void }>;
  onConnectionChange: (status: BoardConnectionStatus) => void;
}) {
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const [canEdit, setCanEdit] = useState(false);
  const { resolvedTheme } = useTheme();
  const containerRef = useRef<HTMLDivElement>(null);
  const room = useRef<ReturnType<typeof connectExcalidrawRoom> | null>(null);
  const reportConnection = useEffectEvent(onConnectionChange);

  useImperativeHandle(editorRef, () => ({ retry: () => room.current?.retry() }), []);

  useEffect(() => {
    if (!api) return;
    const activeRoom = connectExcalidrawRoom(
      boardId,
      api,
      (status) => reportConnection(status),
      setCanEdit,
    );
    room.current = activeRoom;
    return () => {
      activeRoom.dispose();
      room.current = null;
    };
  }, [api, boardId]);

  useEffect(() => {
    const container = containerRef.current;
    if (!api || !container) return;

    const closeSearchOnBlur = (event: FocusEvent) => {
      if (event.relatedTarget instanceof Node && container.contains(event.relatedTarget)) return;

      const sidebar = api.getAppState().openSidebar;
      if (sidebar?.name === "default" && sidebar.tab === "search") {
        // Excalidraw's search listens on window until the search tab is unmounted.
        api.toggleSidebar({ name: sidebar.name, force: false });
      }
    };

    container.addEventListener("focusout", closeSearchOnBlur);
    return () => container.removeEventListener("focusout", closeSearchOnBlur);
  }, [api]);

  const onPointerUpdate = useCallback<NonNullable<ExcalidrawProps["onPointerUpdate"]>>((update) => {
    room.current?.onPointerUpdate(update);
  }, []);

  const addSticky = useCallback(() => {
    if (!api || !room.current?.canEdit()) return;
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
  }, [api]);

  const renderTopRightUI = useCallback(
    (isMobile: boolean) => (
      <Button
        aria-label="Добавить стикер"
        className={cn(
          "shrink-0 p-0! [--button-bg:var(--color-surface-low)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--focus-highlight-color) disabled:opacity-50",
          // Keep the custom button out of the narrow row of drawing tools.
          isMobile && "pointer-events-auto absolute top-16 left-0",
        )}
        disabled={!canEdit}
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
          className="stroke-sticky-yellow-stroke"
        >
          <path
            className="fill-sticky-yellow"
            d="M4.5 2.75h15a1.75 1.75 0 0 1 1.75 1.75v10l-6.75 6.75h-10a1.75 1.75 0 0 1-1.75-1.75v-15A1.75 1.75 0 0 1 4.5 2.75Z"
          />
          <path
            className="fill-sticky-yellow-fold"
            d="M14.5 21.25v-5a1.75 1.75 0 0 1 1.75-1.75h5Z"
          />
          <path d="M7 8h10M7 12h5" />
        </svg>
      </Button>
    ),
    [canEdit, addSticky],
  );

  return (
    <div ref={containerRef} className="absolute inset-0">
      <Excalidraw
        excalidrawAPI={setApi}
        initialData={getInitialScene}
        langCode="ru-RU"
        theme={resolvedTheme === "dark" ? "dark" : "light"}
        handleKeyboardGlobally={false}
        onPointerUpdate={onPointerUpdate}
        viewModeEnabled={!canEdit}
        renderTopRightUI={renderTopRightUI}
      />
    </div>
  );
});

export default ExcalidrawEditor;
