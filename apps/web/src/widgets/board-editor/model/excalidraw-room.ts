import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type {
  BinaryFiles,
  Collaborator,
  ExcalidrawImperativeAPI,
  ExcalidrawProps,
  SocketId,
} from "@excalidraw/excalidraw/types";
import {
  BOARD_SYNC_MAX_MESSAGE_BYTES,
  type BoardAccessRole,
  type BoardFile,
  type BoardId,
  BoardPatchSchema,
  type BoardPresenceParticipant,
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
  setCanEdit: (allowed: boolean) => void,
) {
  let ready = false;
  let role: BoardAccessRole | undefined;
  let parkedDrafts: ExcalidrawElement[] = [];
  let sendTimer: ReturnType<typeof setTimeout> | undefined;
  let refusal: LocalRefusal | undefined;
  let presenceFrame: number | undefined;
  let latestParticipants: readonly BoardPresenceParticipant[] = [];
  let hasCollaborators = false;
  const blockedElements = new Map<string, ExcalidrawElement>();
  const blockedFiles = new Map<string, BoardFile>();
  const draftGroupsAwaitingRetry = new Set<string>();
  const normalizedElements = new Map<
    string,
    { requested: ExcalidrawElement; rendered: ExcalidrawElement }
  >();

  const fileSync = createFileSync(api);
  const revisionState = createRevisionState();

  const transport = createTransport({
    boardId,
    onMessage: applyMessage,
    onPresenceChange: scheduleCollaborators,
    onReconnect: handleReconnect,
    onJoinRejected: (reason) => {
      suspendEditing();
      if (reason === "refresh-failed" || reason === "edit-forbidden") setConnection(reason);
      else setConnection(reason === "capacity" ? "join-capacity" : "join-rejected");
    },
  });

  function canEdit() {
    return ready && (role === "owner" || role === "editor");
  }

  function applyCollaborators(collaborators: Map<SocketId, Collaborator>) {
    if (!hasCollaborators && collaborators.size === 0) return;
    hasCollaborators = collaborators.size > 0;
    api.updateScene({ collaborators });
  }

  function scheduleCollaborators(participants: readonly BoardPresenceParticipant[]) {
    if (!ready) return;
    latestParticipants = participants;
    if (presenceFrame !== undefined) return;
    presenceFrame = requestAnimationFrame(() => {
      presenceFrame = undefined;
      const collaborators = new Map<SocketId, Collaborator>();
      for (const { connectionId, userId, username, cursor } of latestParticipants) {
        collaborators.set(connectionId as SocketId, {
          id: userId,
          username,
          ...(cursor && { pointer: { ...cursor, tool: "pointer" } }),
        });
      }
      latestParticipants = [];
      applyCollaborators(collaborators);
    });
  }

  function clearCollaborators() {
    if (presenceFrame !== undefined) cancelAnimationFrame(presenceFrame);
    presenceFrame = undefined;
    latestParticipants = [];
    applyCollaborators(new Map());
  }

  const onPointerUpdate: NonNullable<ExcalidrawProps["onPointerUpdate"]> = ({
    pointer: { x, y },
  }) => {
    if (ready) transport.sendCursor({ x, y });
  };

  function matchesRendered(element: ExcalidrawElement, expected?: ExcalidrawElement) {
    if (sameElement(element, expected)) return true;
    const normalized = normalizedElements.get(element.id);
    return (
      normalized !== undefined &&
      sameElement(normalized.requested, expected) &&
      sameElement(element, normalized.rendered)
    );
  }

  // Черновики читаются с локальными ID файлов. Подстановка сетевых ID выполняется после
  // приёма канонических файлов, который может выявить коллизию.
  function readDrafts() {
    const expected = revisionState.expectedElements();
    return api.getSceneElementsIncludingDeleted().filter((element) => {
      const entry = expected.get(element.id);
      return !matchesRendered(element, entry && fileSync.toEditor(entry));
    });
  }

  function render(drafts: readonly ExcalidrawElement[] = []) {
    const expected = revisionState.expectedElements();
    for (const element of drafts) expected.set(element.id, element);

    const current = api.getSceneElementsIncludingDeleted();
    const byId = new Map(current.map((element) => [element.id, element]));
    const requested = [...expected.values()].sort(sortElements).map(fileSync.toEditor);
    const elements = requested.map((display) => {
      const existing = byId.get(display.id);
      return existing && matchesRendered(existing, display) ? existing : structuredClone(display);
    });
    if (
      elements.length !== current.length ||
      elements.some((element, i) => element !== current[i])
    ) {
      // Excalidraw может изменить индекс и версию переданного элемента прямо в updateScene.
      const beforeRender = new Map(requested.map((element) => [element.id, { ...element }]));
      api.updateScene({ elements, captureUpdate: CaptureUpdateAction.NEVER });
      normalizedElements.clear();
      for (const element of api.getSceneElementsIncludingDeleted()) {
        const source = beforeRender.get(element.id);
        if (source && !sameElement(element, source)) {
          normalizedElements.set(element.id, { requested: source, rendered: { ...element } });
        }
      }
    }
  }

  function isBlocked(element: ExcalidrawElement): boolean {
    return (
      draftGroupsAwaitingRetry.has(stickerId(element)) ||
      sameElement(element, blockedElements.get(element.id))
    );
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
    if (!canEdit()) return;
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
    if (!canEdit() || revisionState.hasPending() || sendTimer !== undefined) return;
    sendTimer = setTimeout(() => {
      sendTimer = undefined;
      if (!canEdit() || revisionState.hasPending() || !transport.isOpen()) return;
      const drafts = readDrafts().map(fileSync.toWire);
      const first = drafts.find((draft) => !isBlocked(draft));
      // Связанные изменения стикера и текста всегда отправляются одним пакетом.
      if (first) {
        const elements = drafts.filter((draft) => stickerId(draft) === stickerId(first));
        send(elements, fileSync.getFilesToSend(elements));
        return;
      }
      const confirmed = revisionState.getConfirmedElements();
      const waiting = Object.values(fileSync.getFilesToSend(confirmed));
      const heldFileIds = new Set(
        confirmed.flatMap((element) =>
          element.type === "image" && draftGroupsAwaitingRetry.has(element.id)
            ? [element.fileId]
            : [],
        ),
      );
      const file = waiting.find((file) => !heldFileIds.has(file.id) && !isBlockedFile(file));
      if (file) send([], { [file.id]: file });
      else if (refusal && drafts.length === 0 && waiting.length === 0) {
        refusal = undefined;
        blockedElements.clear();
        blockedFiles.clear();
        draftGroupsAwaitingRetry.clear();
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
      const local = role === "viewer" ? parkedDrafts : role ? readDrafts() : [];
      if (message.role === "viewer" && role && role !== "viewer") {
        // Сохраняем также изображения, у которых оставалось отправить только файл.
        const confirmed = revisionState.getConfirmedElements();
        const files = fileSync.getFilesToSend(confirmed);
        const draftIds = new Set(local.map(({ id }) => id));
        for (const element of confirmed) {
          if (
            element.type === "image" &&
            element.fileId &&
            files[element.fileId] &&
            !draftIds.has(element.id)
          ) {
            local.push(fileSync.toEditor(element));
          }
        }
      }
      fileSync.reset();
      fileSync.applyFiles(message.data.files);
      for (const id of Object.keys(message.data.files)) blockedFiles.delete(id);
      revisionState.applySnapshot(elements);

      const expected = revisionState.expectedElements();
      const localWire = local.map(fileSync.toWire);
      const keepLocalFiles = role === "viewer" || message.role === "viewer";
      const draftFiles = keepLocalFiles ? fileSync.getFilesToSend(localWire) : {};
      const drafts = localWire.filter(
        (draft) =>
          !sameElement(draft, expected.get(draft.id)) ||
          (draft.type === "image" && draft.fileId && draftFiles[draft.fileId]),
      );
      const hadSnapshot = role !== undefined;
      const restoresParkedDrafts = role === "viewer";

      role = message.role;
      ready = true;
      const editable = canEdit();
      render(editable ? drafts : []);
      if (hadSnapshot) api.history.clear();
      setCanEdit(editable);
      if (!editable) {
        // ID редактора сохраняют привязку к локальным файлам при сетевых коллизиях.
        parkedDrafts = drafts.map(fileSync.toEditor);
        setConnection(parkedDrafts.length ? "view-only-drafts" : "view-only");
        return;
      }
      parkedDrafts = [];
      for (const file of Object.values(draftFiles)) blockedFiles.set(file.id, file);
      if (drafts.length > 0) {
        const draftIds = new Set(drafts.map(({ id }) => id));
        const restored = api
          .getSceneElementsIncludingDeleted()
          .filter(({ id }) => draftIds.has(id))
          .map(fileSync.toWire);
        if (restoresParkedDrafts) {
          for (const element of restored) draftGroupsAwaitingRetry.add(stickerId(element));
        }
        markBlocked(restored, refusal ?? "interrupted");
      } else {
        const awaitingRetry = blockedFiles.size > 0 || draftGroupsAwaitingRetry.size > 0;
        setConnection(awaitingRetry && refusal ? refusal : "connected");
      }
      scheduleSend();
      return;
    }

    const local = canEdit() ? readDrafts() : [];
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

  function suspendEditing() {
    ready = false;
    setCanEdit(false);
    revisionState.clearPending();
    clearTimeout(sendTimer);
    sendTimer = undefined;
    clearCollaborators();
  }

  function handleReconnect() {
    suspendEditing();
    setConnection("reconnecting");
  }

  // Excalidraw может объединить обновление collaborators с локальной правкой.
  // Оставляем проверку черновиков и файлов для каждого onChange.
  const unsubscribe = api.onChange(scheduleSend);
  const unsubscribeFollow = api.onUserFollow(({ action }) => {
    // Встроенный список участников включает follow mode при клике на аватар.
    if (action === "FOLLOW") api.updateScene({ appState: { userToFollow: null } });
  });
  setCanEdit(false);
  transport.connect();
  return {
    canEdit,
    onPointerUpdate,
    retry() {
      if (!ready) {
        setConnection("connecting");
        transport.connect();
        return;
      }
      if (!canEdit()) return;
      blockedElements.clear();
      blockedFiles.clear();
      draftGroupsAwaitingRetry.clear();
      refusal = undefined;
      setConnection("connected");
      scheduleSend();
    },
    dispose() {
      ready = false;
      unsubscribe();
      unsubscribeFollow();
      clearTimeout(sendTimer);
      clearCollaborators();
      transport.dispose();
    },
  };
}
