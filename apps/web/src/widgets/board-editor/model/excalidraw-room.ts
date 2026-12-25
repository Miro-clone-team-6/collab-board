import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { BinaryFiles, ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import {
  BOARD_SYNC_MAX_MESSAGE_BYTES,
  type BoardFile,
  type BoardId,
  BoardPatchSchema,
} from "@packages/contracts";
import { sameElement, sortElements, stickerId } from "./elements";
import { createFileSync } from "./files";
import { createRevisionState } from "./revisions";
import { createTransport } from "./transport";
import type { BoardConnectionStatus, LocalRefusal, ServerMessage, VersionedElement } from "./types";

const SEND_INTERVAL = 60;
// Оставляем место для заголовка пакета Socket.IO и номера ACK.
const MAX_PATCH_BYTES = BOARD_SYNC_MAX_MESSAGE_BYTES - 128;

export function connectExcalidrawRoom(
  boardId: BoardId,
  api: ExcalidrawImperativeAPI,
  setConnection: (status: BoardConnectionStatus) => void,
) {
  let ready = false;
  let hasSnapshot = false;
  let sendTimer: ReturnType<typeof setTimeout> | undefined;
  let refusal: LocalRefusal | undefined;
  const blockedElements = new Map<string, ExcalidrawElement>();
  const blockedFiles = new Map<string, BoardFile>();

  const fileSync = createFileSync(api);
  const revisionState = createRevisionState();

  const transport = createTransport({
    boardId,
    onMessage: applyMessage,
    onReconnect: handleReconnect,
    onJoinRejected: (reason) => {
      if (reason === "refresh-failed") setConnection(reason);
      else setConnection(reason === "capacity" ? "join-capacity" : "join-rejected");
    },
  });

  // Черновики читаются с локальными ID файлов. Подстановка сетевых ID выполняется после
  // приёма канонических файлов, который может выявить коллизию.
  function readDrafts() {
    const expected = revisionState.expectedElements();
    return api.getSceneElementsIncludingDeleted().filter((element) => {
      const entry = expected.get(element.id);
      return !sameElement(element, entry && fileSync.toEditor(entry));
    });
  }

  function render(drafts: readonly ExcalidrawElement[] = []) {
    const expected = revisionState.expectedElements();
    for (const element of drafts) expected.set(element.id, element);

    const current = api.getSceneElementsIncludingDeleted();
    const byId = new Map(current.map((element) => [element.id, element]));
    const elements = [...expected.values()].sort(sortElements).map((element) => {
      const display = fileSync.toEditor(element);
      const existing = byId.get(display.id);
      return existing && sameElement(existing, display) ? existing : structuredClone(display);
    });
    if (
      elements.length !== current.length ||
      elements.some((element, i) => element !== current[i])
    ) {
      api.updateScene({ elements, captureUpdate: CaptureUpdateAction.NEVER });
    }
  }

  function isBlocked(element: ExcalidrawElement): boolean {
    return sameElement(element, blockedElements.get(element.id));
  }

  function isBlockedFile(file: BoardFile): boolean {
    const blocked = blockedFiles.get(file.id);
    return (
      blocked?.dataURL === file.dataURL &&
      blocked.mimeType === file.mimeType &&
      blocked.created === file.created &&
      blocked.lastRetrieved === file.lastRetrieved &&
      blocked.version === file.version
    );
  }

  function markBlocked(elements: readonly ExcalidrawElement[], reason: LocalRefusal) {
    for (const element of elements) blockedElements.set(element.id, { ...element });
    refusal = reason;
    setConnection(reason);
  }

  function send(
    elements: readonly ExcalidrawElement[],
    files: BinaryFiles,
    retriedDeletion = false,
  ) {
    try {
      const patch = { changes: revisionState.preparePatch(elements, retriedDeletion), files };
      if (
        BoardPatchSchema.safeParse(patch).success &&
        new TextEncoder().encode(JSON.stringify(patch)).byteLength <= MAX_PATCH_BYTES
      ) {
        if (transport.send(patch)) setConnection("syncing");
        else handleReconnect();
        return;
      }
    } catch {
      // Сцена может содержать локальные данные, которые нельзя клонировать или сериализовать.
    }

    revisionState.clearPending();
    for (const file of Object.values(files)) blockedFiles.set(file.id, file);
    markBlocked(elements, "invalid");
    scheduleSend();
  }

  function scheduleSend() {
    if (!ready || revisionState.hasPending() || sendTimer !== undefined) return;
    sendTimer = setTimeout(() => {
      sendTimer = undefined;
      if (!ready || revisionState.hasPending() || !transport.isOpen()) return;
      const drafts = readDrafts().map(fileSync.toWire);
      const first = drafts.find((draft) => !isBlocked(draft));
      // Связанные изменения стикера и текста всегда отправляются одним пакетом.
      if (first) {
        const elements = drafts.filter((draft) => stickerId(draft) === stickerId(first));
        send(elements, fileSync.getFilesToSend(elements));
        return;
      }
      const waiting = Object.values(fileSync.getFilesToSend(revisionState.getConfirmedElements()));
      const file = waiting.find((file) => !isBlockedFile(file));
      if (file) send([], { [file.id]: file });
      else if (refusal && drafts.length === 0 && waiting.length === 0) {
        refusal = undefined;
        blockedElements.clear();
        blockedFiles.clear();
        setConnection("connected");
      }
    }, SEND_INTERVAL);
  }

  function rejectPatch(message: Extract<ServerMessage, { event: "rejected" }>) {
    revisionState.clearPending();
    const drafts = readDrafts();
    if (message.canonicalFiles) {
      // При file-only конфликте принятый ранее элемент должен показать канонический файл.
      // У локального изображения из отклонённого патча останется исходное содержимое.
      fileSync.applyFiles(message.canonicalFiles);
    }
    const ids = new Set(message.patch.changes.map(({ element }) => element.id));
    const remaining = drafts.map(fileSync.toWire);
    markBlocked(
      remaining.filter(({ id }) => ids.has(id)),
      message.reason,
    );
    if (!message.canonicalFiles) {
      for (const file of Object.values(message.patch.files)) blockedFiles.set(file.id, file);
    }
    render(remaining);
    scheduleSend();
  }

  function applyMessage(message: ServerMessage) {
    if (message.event === "rejected") {
      rejectPatch(message);
      return;
    }

    // Протокол сохраняет поля Excalidraw без преобразования; тип редактора нужен здесь.
    const elements = message.data.elements as VersionedElement[];
    if (message.event === "snapshot") {
      const local = hasSnapshot ? readDrafts() : [];
      fileSync.reset();
      fileSync.applyFiles(message.data.files);
      for (const id of Object.keys(message.data.files)) blockedFiles.delete(id);
      revisionState.applySnapshot(elements);

      const expected = revisionState.expectedElements();
      const drafts = local
        .map(fileSync.toWire)
        .filter((draft) => !sameElement(draft, expected.get(draft.id)));
      render(drafts);
      if (hasSnapshot) api.history.clear();

      hasSnapshot = true;
      ready = true;
      if (drafts.length > 0) markBlocked(drafts, refusal ?? "interrupted");
      else setConnection(blockedFiles.size > 0 && refusal ? refusal : "connected");
      scheduleSend();
      return;
    }

    const local = readDrafts();
    const own = message.event === "patch" && (message.own ?? false);
    if (message.event === "patch") {
      // Если входящий файл занял ID локального изображения в полёте, сохраняем
      // изображение с исходными байтами до исхода его ACK.
      const pendingImages = !own
        ? api
            .getSceneElementsIncludingDeleted()
            .filter(
              (element) => element.type === "image" && revisionState.isPendingElement(element.id),
            )
            .map((element) => ({ element, before: fileSync.toWire(element) }))
        : [];
      fileSync.applyFiles(message.data.files);
      for (const id of Object.keys(message.data.files)) blockedFiles.delete(id);
      for (const { element, before } of pendingImages) {
        if (!sameElement(before, fileSync.toWire(element))) local.push(element);
      }
    }

    const drafts = local.map(fileSync.toWire);
    const incomingIds = revisionState.applyIncomingElements(elements, own);
    if (own) {
      revisionState.clearPending();
      for (const { element } of elements) blockedElements.delete(element.id);
      setConnection(refusal ?? "connected");
    }

    revisionState.reconcileDeletionRetry(drafts, incomingIds, message.event === "conflict");
    const blocked = drafts.filter(isBlocked);
    const remaining = [
      ...revisionState.reconcileDrafts(
        drafts.filter((draft) => !isBlocked(draft)),
        incomingIds,
      ),
      ...blocked,
    ];

    if (message.event === "conflict") {
      const deletions = revisionState.rejectPendingPatch();
      if (deletions.length > 0) {
        render([...deletions, ...remaining]);
        send(deletions, {}, true);
        return;
      }
      setConnection("conflict");
    }

    render(remaining);
    scheduleSend();
  }

  function handleReconnect() {
    ready = false;
    revisionState.clearPending();
    clearTimeout(sendTimer);
    sendTimer = undefined;
    setConnection("reconnecting");
  }

  const unsubscribe = api.onChange(scheduleSend);
  transport.connect();
  return {
    retry() {
      if (!ready) {
        setConnection("connecting");
        transport.connect();
        return;
      }
      blockedElements.clear();
      blockedFiles.clear();
      refusal = undefined;
      setConnection("connected");
      scheduleSend();
    },
    dispose() {
      unsubscribe();
      clearTimeout(sendTimer);
      transport.dispose();
    },
  };
}
