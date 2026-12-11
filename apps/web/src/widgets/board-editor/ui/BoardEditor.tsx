"use client";

import dynamic from "next/dynamic";
import { type KeyboardEvent, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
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
  return <BoardEditorWorkspace key={boardId} boardId={boardId} />;
}

function BoardEditorWorkspace({ boardId }: { boardId: string }) {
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
  const commentsTrigger = useRef<HTMLButtonElement>(null);
  const commentsCloseButton = useRef<HTMLButtonElement>(null);

  function closeComments() {
    setCommentsOpen(false);
    commentsTrigger.current?.focus();
  }

  function handleCommentsKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (
      event.key === "Escape" &&
      !event.defaultPrevented &&
      !event.nativeEvent.isComposing &&
      showComments
    ) {
      event.preventDefault();
      event.stopPropagation();
      closeComments();
    }
  }

  useLayoutEffect(() => {
    if (canvasBlocked) commentsCloseButton.current?.focus();
  }, [canvasBlocked]);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background text-foreground">
      <BoardEditorHeader
        connection={connection}
        onRetry={() => editor.current?.retry()}
        commentsOpen={showComments}
        commentsTrigger={commentsTrigger}
        onCommentsKeyDown={handleCommentsKeyDown}
        onToggleComments={() => {
          if (showComments) closeComments();
          else setCommentsOpen(true);
        }}
      />
      <main className="relative isolate flex min-h-0 flex-1">
        <section
          inert={canvasBlocked}
          aria-label="Холст доски"
          className="relative isolate min-w-0 flex-1 bg-canvas-bg"
        >
          <ExcalidrawEditor
            boardId={boardId}
            onConnectionChange={setConnection}
            editorRef={editor}
          />
        </section>
        {canvasBlocked && (
          <button
            type="button"
            aria-label="Закрыть панель комментариев"
            tabIndex={-1}
            className="absolute inset-0 z-10 bg-black/40 md:hidden"
            onClick={closeComments}
          />
        )}
        <BoardCommentsPanel
          open={commentsOpen}
          closeButton={commentsCloseButton}
          onClose={closeComments}
          onCloseKeyDown={handleCommentsKeyDown}
        />
      </main>
    </div>
  );
}
