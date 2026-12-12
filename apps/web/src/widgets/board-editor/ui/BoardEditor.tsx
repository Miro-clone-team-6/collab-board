"use client";

import dynamic from "next/dynamic";
import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { BoardConnectionStatus } from "../model/types";
import { BoardCommentsPanel } from "./BoardCommentsPanel";
import { BoardEditorHeader } from "./BoardEditorHeader";

const ExcalidrawEditor = dynamic(() => import("./ExcalidrawEditor"), {
  ssr: false,
  loading: () => (
    <output className="block p-4 text-sm text-muted-foreground">Загрузка редактора…</output>
  ),
});

// Tailwind md starts at 48rem.
const mobileViewport = "(width < 48rem)";

function subscribeToViewport(onChange: () => void) {
  const query = window.matchMedia(mobileViewport);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function BoardEditor({ boardId }: { boardId: string }) {
  const [connection, setConnection] = useState<BoardConnectionStatus>("connecting");
  const [commentsOpen, setCommentsOpen] = useState<boolean>();
  const isMobile = useSyncExternalStore(
    subscribeToViewport,
    () => window.matchMedia(mobileViewport).matches,
    () => false,
  );
  const showComments = commentsOpen ?? !isMobile;
  const canvasBlocked = isMobile && showComments;

  const editor = useRef<{ retry: () => void }>(null);
  const canvas = useRef<HTMLElement>(null);
  const commentsTrigger = useRef<HTMLButtonElement>(null);
  const commentsCloseButton = useRef<HTMLButtonElement>(null);

  const closeComments = useCallback(() => {
    setCommentsOpen(false);
    commentsTrigger.current?.focus();
  }, []);

  useLayoutEffect(() => {
    if (canvasBlocked) commentsCloseButton.current?.focus();
  }, [canvasBlocked]);

  useLayoutEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (!canvas.current?.inert) return;

      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        closeComments();
        return;
      }

      // Excalidraw registers palette and search shortcuts on window in capture phase.
      const key = event.key.toLowerCase();
      if (
        (event.ctrlKey || event.metaKey) &&
        (key === "/" || key === "f" || (event.shiftKey && key === "p"))
      ) {
        event.stopImmediatePropagation();
      }
    }

    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [closeComments]);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background text-foreground">
      <BoardEditorHeader
        connection={connection}
        onRetry={() => editor.current?.retry()}
        commentsOpen={showComments}
        commentsTrigger={commentsTrigger}
        onToggleComments={() => {
          if (showComments) closeComments();
          else setCommentsOpen(true);
        }}
      />
      <main className="relative isolate flex min-h-0 flex-1">
        <section
          ref={canvas}
          inert={canvasBlocked}
          aria-label="Холст доски"
          className="relative min-w-0 flex-1 bg-canvas-bg"
        >
          <ExcalidrawEditor
            boardId={boardId}
            onConnectionChange={setConnection}
            editorRef={editor}
          />
        </section>
        <BoardCommentsPanel
          open={commentsOpen}
          closeButton={commentsCloseButton}
          onClose={closeComments}
        />
      </main>
    </div>
  );
}
