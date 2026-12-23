import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type {
  BinaryFileData,
  BinaryFiles,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";
import type { BoardFile, BoardFiles } from "@packages/contracts";

function newFileId(): BinaryFileData["id"] {
  const random = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(random, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  ) as BinaryFileData["id"];
}

export function createFileSync(api: ExcalidrawImperativeAPI) {
  const knownFiles = new Set<string>();
  const canonicalFiles = new Map<string, BoardFile>();
  const wireToEditor = new Map<string, BinaryFileData["id"]>();
  const editorToWire = new Map<string, BinaryFileData["id"]>();

  function reset(): void {
    knownFiles.clear();
  }

  function applyFiles(files: BoardFiles): void {
    const local = api.getFiles();
    const added: BinaryFileData[] = [];
    // Excalidraw 0.18.1 не обновляет файл с существующим ID, включая кэш изображения.
    for (const file of Object.values(files) as BinaryFileData[]) {
      let editorId = wireToEditor.get(file.id) ?? file.id;
      const previous = canonicalFiles.get(file.id) ?? local[editorId];
      if (previous && (previous.mimeType !== file.mimeType || previous.dataURL !== file.dataURL)) {
        const newWireId = newFileId();
        wireToEditor.set(newWireId, editorId);
        editorToWire.set(editorId, newWireId);
        editorId = newFileId();
        wireToEditor.set(file.id, editorId);
        editorToWire.set(editorId, file.id);
      }
      if (!local[editorId]) added.push({ ...file, id: editorId });
      knownFiles.add(file.id);
      canonicalFiles.set(file.id, file);
    }
    if (added.length > 0) api.addFiles(added);
  }

  function remapImage(
    element: ExcalidrawElement,
    ids: ReadonlyMap<string, BinaryFileData["id"]>,
  ): ExcalidrawElement {
    if (element.type !== "image" || !element.fileId) return element;
    const fileId = ids.get(element.fileId);
    return fileId ? { ...element, fileId } : element;
  }

  function toWire(element: ExcalidrawElement): ExcalidrawElement {
    return remapImage(element, editorToWire);
  }

  function toEditor(element: ExcalidrawElement): ExcalidrawElement {
    return remapImage(element, wireToEditor);
  }

  function getFilesToSend(elements: readonly ExcalidrawElement[]): BinaryFiles {
    const local = api.getFiles();
    const files: BinaryFiles = Object.create(null);
    for (const element of elements) {
      if (
        element.type !== "image" ||
        element.isDeleted ||
        !element.fileId ||
        knownFiles.has(element.fileId)
      )
        continue;
      const file = local[wireToEditor.get(element.fileId) ?? element.fileId];
      if (file) files[element.fileId] = { ...file, id: element.fileId };
    }
    return { ...files };
  }

  return { reset, applyFiles, toWire, toEditor, getFilesToSend };
}
