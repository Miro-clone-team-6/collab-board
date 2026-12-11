"use client";

import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import type { BoardConnectionStatus } from "../model/types";
import { BoardCommentsPanel } from "./BoardCommentsPanel";
import { BoardEditorHeader } from "./BoardEditorHeader";

const ExcalidrawEditor = dynamic(() => import("./ExcalidrawEditor"), {
  ssr: false,
  loading: () => (
    <output className="block p-4 text-sm text-muted-foreground">Загрузка редактора…</output>
  ),
});

export function BoardEditor({ boardId }: { boardId: string }) {
  const [connection, setConnection] = useState<BoardConnectionStatus>("connecting");
  const [desktopCommentsOpen, setDesktopCommentsOpen] = useState(true);
  const [mobileCommentsOpen, setMobileCommentsOpen] = useState(false);
  const editor = useRef<{ retry: () => void }>(null);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background text-foreground">
      <BoardEditorHeader
        connection={connection}
        onRetry={() => editor.current?.retry()}
        desktopCommentsOpen={desktopCommentsOpen}
        mobileCommentsOpen={mobileCommentsOpen}
        onToggleDesktopComments={() => setDesktopCommentsOpen((open) => !open)}
        onToggleMobileComments={() => setMobileCommentsOpen((open) => !open)}
      />
      <main className="relative isolate flex min-h-0 flex-1">
        <section aria-label="Холст доски" className="relative min-w-0 flex-1 bg-canvas-bg">
          <ExcalidrawEditor
            boardId={boardId}
            onConnectionChange={setConnection}
            editorRef={editor}
          />
        </section>
        <BoardCommentsPanel
          desktopOpen={desktopCommentsOpen}
          mobileOpen={mobileCommentsOpen}
          onClose={() => {
            setDesktopCommentsOpen(false);
            setMobileCommentsOpen(false);
          }}
        />
      </main>
    </div>
  );
}
