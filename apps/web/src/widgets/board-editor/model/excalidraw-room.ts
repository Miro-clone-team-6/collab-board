import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { BinaryFiles, ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { BoardId } from "@packages/contracts";
import { sameElement, sortElements, stickerId } from "./elements";
import { createFileSync } from "./files";
import { createRevisionState } from "./revisions";
import { createTransport } from "./transport";
import type { BoardConnectionStatus, ServerMessage, VersionedElement } from "./types";

const SEND_INTERVAL = 60;

export function connectExcalidrawRoom(
  boardId: BoardId,
  api: ExcalidrawImperativeAPI,
  setConnection: (status: BoardConnectionStatus) => void,
) {
  let ready = false;
  let hasSnapshot = false;
  let sendTimer: ReturnType<typeof setTimeout> | undefined;

  const fileSync = createFileSync(api);
  const revisionState = createRevisionState();

  const transport = createTransport({
    boardId,
    onMessage: applyMessage,
    onReconnect: handleReconnect,
    onJoinRejected: () => setConnection("join-rejected"),
  });

  function readDrafts() {
    const expected = revisionState.expectedElements();
    return api
      .getSceneElementsIncludingDeleted()
      .filter((element) => !sameElement(element, expected.get(element.id)));
  }

  function render(drafts: readonly ExcalidrawElement[] = []) {
    const expected = revisionState.expectedElements();
    for (const element of drafts) expected.set(element.id, element);

    const current = api.getSceneElementsIncludingDeleted();
    const byId = new Map(current.map((element) => [element.id, element]));
    const elements = [...expected.values()].sort(sortElements).map((element) => {
      const existing = byId.get(element.id);
      return existing && sameElement(existing, element) ? existing : structuredClone(element);
    });
    if (
      elements.length !== current.length ||
      elements.some((element, i) => element !== current[i])
    ) {
      api.updateScene({ elements, captureUpdate: CaptureUpdateAction.NEVER });
    }
  }

  function send(
    elements: readonly ExcalidrawElement[],
    files: BinaryFiles,
    retriedDeletion = false,
  ) {
    const changes = revisionState.preparePatch(elements, retriedDeletion);

    setConnection("syncing");
    transport.send({ changes, files });
  }

  function scheduleSend() {
    if (!ready || revisionState.hasPending() || sendTimer !== undefined) return;
    sendTimer = setTimeout(() => {
      sendTimer = undefined;
      if (!ready || revisionState.hasPending() || !transport.isOpen()) return;
      const drafts = readDrafts();
      const first = drafts[0];
      // Конфликт одного стикера не должен откатывать изменения другого.
      const elements = first ? drafts.filter((draft) => stickerId(draft) === stickerId(first)) : [];
      const files = fileSync.getFilesToSend([...elements, ...revisionState.getConfirmedElements()]);
      if (elements.length || Object.keys(files).length) send(elements, files);
    }, SEND_INTERVAL);
  }

  function applyMessage(message: ServerMessage) {
    // Протокол сохраняет поля Excalidraw без преобразования; тип редактора нужен здесь.
    const elements = message.data.elements as VersionedElement[];
    if (message.event === "snapshot") {
      fileSync.reset();

      revisionState.applySnapshot(elements);

      fileSync.applyFiles(message.data.files);
      render();
      if (hasSnapshot) api.history.clear();

      hasSnapshot = true;
      ready = true;
      setConnection("connected");
      return;
    }

    const drafts = readDrafts();
    const own = message.event === "patch" && (message.own ?? false);
    const incomingIds = revisionState.applyIncomingElements(elements, own);

    if (message.event === "patch") {
      fileSync.applyFiles(message.data.files);
      if (own) {
        revisionState.clearPending();
        setConnection("connected");
      }
    }

    // Входящая правка может убрать локальный результат Undo до отказа сервера в удалении.
    revisionState.reconcileDeletionRetry(drafts, incomingIds, message.event === "conflict");

    // Если входящая правка затронула ожидающее отправки удаление, применяем его к новой версии.
    const remaining = revisionState.reconcileDrafts(drafts, incomingIds);

    if (message.event === "conflict") {
      const deletions = revisionState.rejectPendingPatch();

      if (deletions.length) send(deletions, {}, true);
      else setConnection("conflict");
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
  return () => {
    unsubscribe();
    clearTimeout(sendTimer);
    transport.dispose();
  };
}
