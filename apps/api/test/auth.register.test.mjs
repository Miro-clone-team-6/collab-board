import assert from "node:assert/strict";
import { test } from "node:test";
import { Prisma } from "../dist/generated/prisma/client.js";
import { startAuthApp } from "./auth-app.mjs";

const USER_ID = "0f1d2c3b-4a59-4687-9c0d-1e2f3a4b5c6d";
const CREATED_AT = new Date("2026-12-02T10:00:00.000Z");

function createPrismaStub(failure) {
  const written = { users: [] };
  const calls = { creates: 0 };

  return {
    written,
    calls,
    user: {
      create: async ({ data }) => {
        calls.creates += 1;
        if (failure) throw failure;

        const user = { id: USER_ID, avatarUrl: null, createdAt: CREATED_AT, ...data };
        written.users.push(user);
        return user;
      },
    },
  };
}

test("user registration", async (t) => {
  await t.test("creates a user and never returns the password", async (t) => {
    const prisma = createPrismaStub();
    const request = await startAuthApp(t, prisma);

    const { status, body } = await request("POST", "/auth/register", {
      body: { email: "Anya@Example.COM", name: "  Аня  ", password: "correct-horse-battery" },
    });

    assert.equal(status, 201);
    assert.deepEqual(body, {
      id: USER_ID,
      email: "anya@example.com",
      name: "Аня",
      avatarUrl: null,
      createdAt: "2026-12-02T10:00:00.000Z",
    });

    const [user] = prisma.written.users;
    assert.equal(user.email, "anya@example.com", "email приводится к нижнему регистру");
    assert.equal(user.name, "Аня", "пробелы в имени обрезаются");
    assert.notEqual(user.passwordHash, "correct-horse-battery");
    assert.match(user.passwordHash, /^\$argon2id\$/);
  });

  await t.test("taken email answers 409 with a public error code", async (t) => {
    const uniqueViolation = new Prisma.PrismaClientKnownRequestError(
      'Unique constraint failed on the fields: ("email")',
      { code: "P2002", clientVersion: "7.10.1", meta: { target: ["email"] } },
    );
    const request = await startAuthApp(t, createPrismaStub(uniqueViolation));

    const { status, body } = await request("POST", "/auth/register", {
      body: { email: "taken@example.com", name: "Аня", password: "correct-horse-battery" },
    });

    assert.equal(status, 409);
    assert.deepEqual(body, {
      statusCode: 409,
      error: "EMAIL_ALREADY_TAKEN",
      message: "Email is already taken",
    });
  });

  await t.test("invalid body answers 400 and writes nothing", async (t) => {
    const prisma = createPrismaStub();
    const request = await startAuthApp(t, prisma);

    const { status } = await request("POST", "/auth/register", {
      body: { email: "not-an-email", name: "", password: "short" },
    });

    assert.equal(status, 400);
    assert.equal(prisma.calls.creates, 0, "до БД запрос не доходит");
    assert.deepEqual(prisma.written.users, []);
  });
});
