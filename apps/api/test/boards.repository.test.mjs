import assert from "node:assert/strict";
import { test } from "node:test";
import { Prisma } from "../dist/generated/prisma/client.js";
import { BoardsRepository } from "../dist/modules/boards/boards.repository.js";

test("board writes translate only known timeout failures", async () => {
  for (const [code, meta, message, transient] of [
    ["P2010", { code: "55P03" }, "Lock unavailable", true],
    [
      "P2010",
      { driverAdapterError: { cause: { originalCode: "55P03" } } },
      "Lock unavailable",
      true,
    ],
    [
      "P2039",
      { driverAdapterError: { cause: { originalCode: "55P03" } } },
      "Lock unavailable",
      true,
    ],
    ["P2039", { driverAdapterError: { cause: { originalCode: "22P02" } } }, "Invalid input", false],
    ["P2024", {}, "Pool timeout", true],
    ["P1008", {}, "Operation timed out", true],
    ["P2028", { timeout: 8000 }, "Expired transaction", true],
    ["P2028", {}, "Unable to start a transaction in the given time", true],
    ["P2028", {}, "Transaction already closed", false],
    ["P2010", { code: "22P02" }, "Invalid input", false],
    ["P2003", {}, "Foreign key violation", false],
    ["P2025", {}, "Record not found", false],
  ]) {
    const error = new Prisma.PrismaClientKnownRequestError(message, {
      code,
      meta,
      clientVersion: "test",
    });
    const repository = new BoardsRepository({
      $transaction: async () => {
        throw error;
      },
    });
    await assert.rejects(
      repository.update("board", "user", () => assert.fail()),
      (actual) => {
        if (transient) {
          assert.equal(actual.code, "BOARD_BUSY");
          assert.equal(actual.cause, error);
        } else {
          assert.equal(actual, error);
        }
        return true;
      },
      code,
    );
  }
});
