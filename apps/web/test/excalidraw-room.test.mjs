import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { BOARD_SYNC_MAX_MESSAGE_BYTES } from "@packages/contracts";

const editor = new URL("../src/widgets/board-editor/model/", import.meta.url);
const transportKey = Symbol.for("collab-board.test.createTransport");
const transportMock = `export const createTransport = (options) =>
  globalThis[Symbol.for("collab-board.test.createTransport")](options);`;
const excalidrawMock = `
  export const CaptureUpdateAction = { NEVER: "NEVER" };
  export function newElementWith(element, updates) {
    return { ...element, ...updates, version: element.version + 1 };
  }
`;

// Use the actual room, revision and file state with an editor API and a transport we can drive.
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.startsWith(editor.href)) {
      if (specifier === "./transport" || specifier === "@excalidraw/excalidraw") {
        const source = specifier === "./transport" ? transportMock : excalidrawMock;
        return { url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true };
      }
      if (specifier.startsWith("./")) return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});
const { connectExcalidrawRoom } = await import(new URL("excalidraw-room.ts", editor).href);
hooks.deregister();

const sticker = {
  id: "sticker",
  type: "rectangle",
  isDeleted: false,
  version: 1,
  versionNonce: 0,
  x: 0,
  y: 0,
  width: 20,
  height: 20,
  angle: 0,
  groupIds: [],
};
const image = { ...sticker, id: "image", type: "image", fileId: "file", scale: [1, 1] };
const file = {
  id: "file",
  dataURL: "data:image/png;base64,AAAA",
  mimeType: "image/png",
  created: 0,
};
const files = { [file.id]: file };

function setup(t, initial = [], initialRole = "owner", normalize = (elements) => elements) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let options;
  let onChange;
  let scene = [];
  let localFiles = {};
  const addFiles = t.mock.fn((received) => {
    for (const file of received) localFiles[file.id] ??= file;
  });
  const api = {
    addFiles,
    getFiles: () => localFiles,
    getSceneElementsIncludingDeleted: () => scene,
    updateScene({ elements }) {
      scene = normalize(elements);
      onChange();
    },
    onChange(callback) {
      onChange = callback;
      return () => {};
    },
    history: { clear() {} },
  };
  const sent = [];
  const statuses = [];
  const transport = {
    open: true,
    connect() {},
    isOpen: () => transport.open,
    send(patch) {
      if (!transport.open) return false;
      sent.push(patch);
      return true;
    },
    dispose() {},
  };
  globalThis[transportKey] = (callbacks) => {
    options = callbacks;
    return transport;
  };
  const permissions = [];
  const room = connectExcalidrawRoom(
    "room",
    api,
    (status) => statuses.push(status),
    (allowed) => permissions.push(allowed),
  );
  delete globalThis[transportKey];
  t.after(room.dispose);

  function snapshot(elements, files = {}, role = "owner") {
    options.onMessage({ event: "snapshot", role, data: { elements, files } });
  }
  if (initialRole) snapshot(initial, {}, initialRole);
  return {
    addFiles,
    sent,
    statuses,
    permissions,
    canEdit: room.canEdit,
    snapshot,
    transport,
    getScene: () => scene,
    getFiles: () => localFiles,
    retry: room.retry,
    reconnect: options.onReconnect,
    receive: options.onMessage,
    edit(elements, nextFiles = localFiles) {
      scene = elements;
      localFiles = nextFiles;
      onChange();
    },
    tick: (ms = 60) => t.mock.timers.tick(ms),
  };
}

for (const role of ["owner", "editor"]) {
  test(`only a confirmed ${role} can start editing and sending patches`, (t) => {
    const room = setup(t, [], null);
    assert.equal(room.canEdit(), false);
    room.edit([image], { ...files });
    room.tick();
    assert.deepEqual(room.sent, []);

    room.snapshot([], {}, role);
    assert.equal(room.canEdit(), true);
    assert.equal(room.permissions.at(-1), true);
    room.edit([image], { ...files });
    room.tick();
    assert.deepEqual(room.sent, [{ changes: [{ element: image, baseRevision: null }], files }]);
  });
}

test("viewer receives snapshot and patches without sending element or file-only edits", (t) => {
  const room = setup(t, [{ element: image, revision: 1 }], "viewer");
  assert.equal(room.canEdit(), false);
  assert.equal(room.permissions.at(-1), false);
  assert.deepEqual(room.getScene(), [image]);
  room.edit([image], { ...files });
  room.tick();
  room.edit([image, sticker]);
  room.retry();
  room.tick();
  assert.deepEqual(room.sent, []);

  const incoming = { ...image, x: 100, version: 2 };
  room.receive({ event: "patch", data: { elements: [{ element: incoming, revision: 2 }], files } });
  assert.deepEqual(room.getScene(), [incoming]);
  assert.equal(room.statuses.at(-1), "view-only");
});

test("downgrade parks pending edits and files while the viewer sees the current server scene", (t) => {
  const room = setup(t, [{ element: sticker, revision: 1 }], "editor");
  const draft = { ...sticker, x: 20, version: 2, versionNonce: 1 };
  room.edit([draft, image], { ...files });
  room.tick();
  assert.equal(room.sent.length, 1);
  room.reconnect();
  assert.equal(room.permissions.at(-1), false);
  room.snapshot([{ element: sticker, revision: 1 }], {}, "viewer");
  assert.equal(room.statuses.at(-1), "view-only-drafts");
  assert.deepEqual(room.getScene(), [sticker]);
  room.retry();
  room.tick();
  assert.equal(room.sent.length, 1);

  const incoming = { ...sticker, x: 100, version: 2, versionNonce: 2 };
  room.receive({
    event: "patch",
    data: { elements: [{ element: incoming, revision: 2 }], files: {} },
  });
  assert.deepEqual(room.getScene(), [incoming]);
  room.reconnect();
  room.snapshot([{ element: incoming, revision: 2 }], {}, "editor");
  room.tick();
  assert.equal(room.sent.length, 1);
  assert.deepEqual(room.getScene(), [image, draft]);
  assert.deepEqual(room.getFiles()[file.id], file);

  room.retry();
  room.tick();
  assert.deepEqual(room.sent[1], { changes: [{ element: image, baseRevision: null }], files });
});

test("a missing file on a confirmed image stays local through a viewer downgrade", (t) => {
  const entries = [{ element: image, revision: 1 }];
  const room = setup(t, entries, "editor");
  room.edit([image], { ...files });
  room.reconnect();
  room.snapshot(entries, {}, "viewer");
  room.tick();
  assert.equal(room.statuses.at(-1), "view-only-drafts");
  assert.deepEqual(room.sent, []);

  room.reconnect();
  room.snapshot(entries, {}, "editor");
  room.tick();
  assert.deepEqual(room.sent, []);
  room.retry();
  room.tick();
  assert.deepEqual(room.sent, [{ changes: [], files }]);
});

test("restored sticker and file drafts wait for Retry after Excalidraw normalizes their indices", (t) => {
  const normalize = (elements) => {
    const indices = new Set();
    return elements.map((element) => {
      if (indices.has(element.index)) {
        return {
          ...element,
          index: `${element.index}V`,
          version: element.version + 1,
          versionNonce: element.versionNonce + 1,
        };
      }
      indices.add(element.index);
      return element;
    });
  };
  const room = setup(t, [], "editor", normalize);
  const linked = { ...sticker, index: "a1", boundElements: [{ id: "label", type: "text" }] };
  const label = {
    ...sticker,
    id: "label",
    type: "text",
    index: "a2",
    containerId: linked.id,
    text: "Draft",
    fontSize: 20,
    fontFamily: 5,
    lineHeight: 1.25,
  };
  const photo = { ...image, index: "a3" };
  const remote = { ...sticker, id: "remote", index: linked.index };
  const anotherRemote = { ...sticker, id: "z-remote", index: label.index };
  const entries = [
    { element: remote, revision: 1 },
    { element: anotherRemote, revision: 1 },
  ];
  room.edit([linked, label, photo], { ...files });
  room.reconnect();
  room.snapshot([], {}, "viewer");
  room.receive({ event: "patch", data: { elements: entries, files: {} } });
  room.reconnect();
  room.snapshot(entries, {}, "editor");
  assert.equal(room.getScene().find(({ id }) => id === linked.id).index, "a1V");
  assert.equal(room.getScene().find(({ id }) => id === anotherRemote.id).index, "a2V");
  room.tick();
  assert.deepEqual(room.sent, []);

  const updatedLabel = { ...label, text: "Updated draft", version: 2 };
  const separate = { ...sticker, id: "separate", index: "a4" };
  room.edit([
    ...room.getScene().map((element) => (element.id === label.id ? updatedLabel : element)),
    separate,
  ]);
  room.tick();
  assert.deepEqual(room.sent, [
    { changes: [{ element: separate, baseRevision: null }], files: {} },
  ]);
  room.receive({
    event: "patch",
    own: true,
    data: { elements: [{ element: separate, revision: 2 }], files: {} },
  });
  room.tick();
  assert.equal(room.sent.length, 1);
  assert.equal(room.statuses.at(-1), "interrupted");

  room.retry();
  room.tick();
  assert.deepEqual(
    room.sent[1].changes.map(({ element }) => element),
    [room.getScene().find(({ id }) => id === linked.id), updatedLabel],
  );
  room.receive({
    event: "patch",
    own: true,
    data: {
      elements: room.sent[1].changes.map(({ element }) => ({ element, revision: 3 })),
      files: {},
    },
  });
  room.tick();
  assert.deepEqual(room.sent[2], { changes: [{ element: photo, baseRevision: null }], files });
});

test("a permanent file rejection stops retries while later edits and corrected files can sync", (t) => {
  const room = setup(t, [{ element: image, revision: 1 }]);
  assert.equal(room.addFiles.mock.callCount(), 0);
  room.edit([image], files);
  room.tick();
  assert.deepEqual(room.sent, [{ changes: [], files }]);

  room.receive({ event: "rejected", reason: "invalid", patch: room.sent[0] });
  room.tick();
  room.tick(5_000);
  assert.equal(room.sent.length, 1);
  assert.equal(room.statuses.at(-1), "invalid");

  room.edit([image, sticker], files);
  room.tick();
  assert.deepEqual(room.sent.at(-1), {
    changes: [{ element: sticker, baseRevision: null }],
    files: {},
  });
  room.receive({
    event: "patch",
    own: true,
    data: { elements: [{ element: sticker, revision: 2 }], files: {} },
  });
  room.tick();
  assert.equal(room.sent.length, 2);
  assert.equal(room.addFiles.mock.callCount(), 0);

  const corrected = { [file.id]: { ...file, dataURL: "data:image/png;base64,AAAB" } };
  room.edit(room.getScene(), corrected);
  room.tick();
  assert.deepEqual(room.sent.at(-1), { changes: [], files: corrected });
  room.receive({ event: "patch", own: true, data: { elements: [], files: corrected } });
  assert.equal(room.addFiles.mock.callCount(), 0);
  room.tick();
  assert.equal(room.sent.length, 3);
  assert.equal(room.statuses.at(-1), "connected");
});

test("invalid local file contents never go onto the wire or keep scheduling", (t) => {
  const room = setup(t, [{ element: image, revision: 1 }]);
  room.edit([image], { [file.id]: { ...file, dataURL: "https://example.com/image.png" } });
  room.tick();
  room.tick();
  assert.deepEqual(room.sent, []);
  assert.equal(room.statuses.at(-1), "invalid");
});

test("a deletion retry that could not be sent clears pending and recovers on snapshot", (t) => {
  const room = setup(t, [{ element: sticker, revision: 1 }]);
  const deleted = { ...sticker, isDeleted: true, version: 2 };
  room.edit([deleted]);
  room.tick();
  assert.equal(room.statuses.at(-1), "syncing");
  assert.equal(room.sent.length, 1);

  const moved = { ...sticker, version: 2, x: 100 };
  const latest = [{ element: moved, revision: 2 }];
  room.transport.open = false;
  room.receive({ event: "conflict", data: { elements: latest } });
  assert.equal(room.statuses.at(-1), "reconnecting");
  assert.equal(room.sent.length, 1);

  room.transport.open = true;
  room.snapshot(latest);
  room.edit([{ ...moved, version: 3, x: 200 }]);
  room.tick();
  assert.equal(room.sent.length, 2);
  assert.equal(room.sent.at(-1).changes[0].baseRevision, 2);
});

test("a bound sticker and text deletion is retried atomically with current revisions", (t) => {
  const linked = { ...sticker, boundElements: [{ id: "label", type: "text" }] };
  const label = {
    ...sticker,
    id: "label",
    type: "text",
    containerId: linked.id,
    text: "original",
    fontSize: 20,
    fontFamily: 5,
    lineHeight: 1.25,
  };
  const room = setup(t, [
    { element: linked, revision: 1 },
    { element: label, revision: 1 },
  ]);
  room.edit([linked, label].map((element) => ({ ...element, version: 2, isDeleted: true })));
  room.tick();
  assert.deepEqual(
    room.sent[0].changes.map(({ baseRevision }) => baseRevision),
    [1, 1],
  );

  const updatedLabel = { ...label, version: 2, text: "new text" };
  room.receive({
    event: "conflict",
    data: {
      elements: [
        { element: linked, revision: 1 },
        { element: updatedLabel, revision: 2 },
      ],
    },
  });
  const retry = room.sent[1].changes;
  assert.deepEqual(
    retry.map(({ baseRevision }) => baseRevision),
    [1, 2],
  );
  assert.equal(retry[1].element.text, "new text");
  assert.ok(retry.every(({ element }) => element.isDeleted));
  room.receive({
    event: "patch",
    own: true,
    data: { elements: retry.map(({ element }) => ({ element, revision: 3 })), files: {} },
  });
  room.tick();
  assert.equal(room.sent.length, 2);
  assert.equal(room.statuses.at(-1), "connected");
});

test("oversized local patches keep the draft without putting the room in syncing", (t) => {
  const room = setup(t);
  room.edit([{ ...sticker, text: "я".repeat(BOARD_SYNC_MAX_MESSAGE_BYTES / 2) }]);
  room.tick();
  room.tick();
  assert.deepEqual(room.sent, []);
  assert.equal(room.statuses.at(-1), "invalid");
  assert.equal(room.getScene()[0].id, sticker.id);
});

test("the same file can be retried after a quota refusal, and the draft remains visible", (t) => {
  const room = setup(t);
  room.edit([image], { ...files });
  room.tick();
  const rejected = room.sent[0];
  room.receive({ event: "rejected", reason: "limit", patch: rejected });
  room.tick(5_000);
  assert.equal(room.statuses.at(-1), "limit");
  assert.deepEqual(room.getScene(), [image]);
  assert.equal(room.sent.length, 1);
  room.retry();
  room.tick();
  assert.deepEqual(room.sent[1], rejected);
});

test("reconnect retains unconfirmed edits locally until an explicit retry", (t) => {
  const room = setup(t);
  room.edit([sticker]);
  room.tick();
  room.reconnect();
  room.snapshot([]);
  room.tick();
  assert.deepEqual(room.getScene(), [sticker]);
  assert.equal(room.statuses.at(-1), "interrupted");
  assert.equal(room.sent.length, 1);
  room.retry();
  room.tick();
  assert.equal(room.sent.length, 2);
});

test("reconnect keeps the local image and does not resend a confirmed change from the snapshot", (t) => {
  const room = setup(t);
  room.edit([sticker]);
  room.tick();
  assert.equal(room.sent.length, 1);

  // Сервер применил стикер, но ACK потерялся, а локальное изображение ещё не отправлено.
  room.edit([sticker, image], { ...files });
  room.reconnect();
  room.snapshot([{ element: sticker, revision: 1 }]);
  room.tick();
  assert.equal(room.sent.length, 1);
  assert.ok(room.getScene().some(({ id }) => id === image.id));
  assert.deepEqual(room.getFiles()[file.id], file);

  room.retry();
  room.tick();
  assert.deepEqual(room.sent[1], { changes: [{ element: image, baseRevision: null }], files });
});

test("a received file collision uses two distinct editor IDs and preserves both images", (t) => {
  const room = setup(t);
  room.edit([image], { ...files });
  room.tick();
  const rejected = room.sent[0];
  const canonical = { [file.id]: { ...file, dataURL: "data:image/png;base64,AAAC" } };
  const sharedImage = { ...image, id: "shared" };
  room.receive({
    event: "patch",
    data: { elements: [{ element: sharedImage, revision: 1 }], files: canonical },
  });
  const imageInRoom = (id) => room.getScene().find((element) => element.id === id);
  const bytesInRoom = (id) => room.getFiles()[imageInRoom(id).fileId].dataURL;
  assert.equal(bytesInRoom(image.id), file.dataURL);
  assert.equal(bytesInRoom(sharedImage.id), canonical[file.id].dataURL);
  assert.notEqual(imageInRoom(sharedImage.id).fileId, file.id);

  room.receive({
    event: "rejected",
    reason: "file-conflict",
    patch: rejected,
    canonicalFiles: canonical,
  });
  assert.equal(room.statuses.at(-1), "file-conflict");
  room.tick();
  assert.equal(room.sent.length, 1);

  room.retry();
  room.tick();
  const retry = room.sent[1];
  const updated = retry.changes[0].element;
  assert.notEqual(updated.fileId, file.id);
  assert.equal(retry.files[updated.fileId].dataURL, file.dataURL);
  const entries = [
    { element: sharedImage, revision: 1 },
    { element: updated, revision: 2 },
  ];
  room.receive({
    event: "patch",
    own: true,
    data: { elements: [entries[1]], files: retry.files },
  });
  room.reconnect();
  room.snapshot(entries, { ...canonical, ...retry.files });
  assert.equal(bytesInRoom(image.id), file.dataURL);
  assert.equal(bytesInRoom(sharedImage.id), canonical[file.id].dataURL);
  room.tick();
  assert.equal(room.sent.length, 2);
});
