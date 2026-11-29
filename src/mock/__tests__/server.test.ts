import { describe, expect, it } from "@jest/globals";

import { NetworkError, type Transport } from "@/api/transport";

import { createDb, createMemoryStorage, type MockStorage } from "../db";
import { ACCESS_TTL_SEC, createMockServer, REFRESH_GRACE_MS } from "../server";

type Tokens = { accessToken: string; refreshToken: string; expiresIn: number };

function setup(storage: MockStorage = createMemoryStorage()) {
  let now = 1_700_000_000_000;
  let online = true;
  let id = 0;
  const server = createMockServer({
    db: createDb(storage),
    files: { save: async (file) => ({ uri: `stored://${file.name}` }) },
    isOnline: async () => online,
    delay: async () => undefined,
    now: () => now,
    randomId: () => `id${++id}`,
    random: () => 0,
  });
  return {
    server,
    storage,
    advance: (ms: number) => {
      now += ms;
    },
    setOnline: (value: boolean) => {
      online = value;
    },
  };
}

const json = (data: unknown) => ({ kind: "json" as const, data });

async function signIn(server: Transport): Promise<Tokens> {
  const response = await server.send({
    method: "POST",
    path: "/auth/verify",
    headers: {},
    body: json({ email: "Test@Doni.app", code: "1234" }),
  });
  expect(response.status).toBe(200);
  return response.data as Tokens;
}

function authed(server: Transport, token: string, method: "GET" | "POST" | "PUT", path: string, data?: unknown) {
  return server.send({
    method,
    path,
    headers: { Authorization: `Bearer ${token}` },
    body: data === undefined ? undefined : json(data),
  });
}

describe("mock server", () => {
  it("принимает только код 1234", async () => {
    const { server } = setup();
    const wrong = await server.send({
      method: "POST",
      path: "/auth/verify",
      headers: {},
      body: json({ email: "a@b.co", code: "0000" }),
    });
    expect(wrong.status).toBe(400);
    expect((await signIn(server)).expiresIn).toBe(ACCESS_TTL_SEC);
  });

  it("создаёт запросы с id от 1 и отвечает 401 через 60 секунд", async () => {
    const { server, advance } = setup();
    const { accessToken } = await signIn(server);
    expect((await authed(server, accessToken, "GET", "/requests/1")).status).toBe(200);

    advance(ACCESS_TTL_SEC * 1000 + 1);
    expect((await authed(server, accessToken, "GET", "/requests")).status).toBe(401);
  });

  it("ротирует refresh-токен и ещё 30 секунд принимает старый", async () => {
    const { server, advance } = setup();
    const { refreshToken } = await signIn(server);
    const refresh = (token: string) =>
      server.send({ method: "POST", path: "/auth/refresh", headers: {}, body: json({ refreshToken: token }) });

    const first = await refresh(refreshToken);
    expect(first.status).toBe(200);
    expect((await refresh(refreshToken)).status).toBe(200); // гонка фоновой задачи и приложения

    advance(REFRESH_GRACE_MS + 1);
    expect((await refresh(refreshToken)).status).toBe(401);
    expect((await refresh((first.data as Tokens).refreshToken)).status).toBe(200);
  });

  it("с флагом отвечает 500 на каждый 5-й ответ и не меняет статус", async () => {
    const { server } = setup();
    const { accessToken } = await signIn(server);
    await authed(server, accessToken, "PUT", "/settings", { failEveryFifthAnswer: true });

    const statuses: number[] = [];
    for (let i = 0; i < 6; i += 1) {
      const created = await authed(server, accessToken, "POST", "/requests/test");
      const { id } = created.data as { id: string };
      const answer = await authed(server, accessToken, "POST", `/requests/${id}/answer`, { answer: "yes" });
      statuses.push(answer.status);
      if (answer.status === 500) {
        const after = await authed(server, accessToken, "GET", `/requests/${id}`);
        expect((after.data as { status: string }).status).toBe("pending");
      }
    }
    expect(statuses).toEqual([200, 200, 200, 200, 500, 200]);
  });

  it("без сети бросает NetworkError", async () => {
    const { server, setOnline } = setup();
    setOnline(false);
    await expect(signIn(server)).rejects.toBeInstanceOf(NetworkError);
  });

  it("сохраняет ответ в хранилище: другой экземпляр сервера его видит (фоновая задача → приложение)", async () => {
    const first = setup();
    const { accessToken } = await signIn(first.server);
    await authed(first.server, accessToken, "POST", "/requests/1/answer", { answer: "yes" });

    const second = setup(first.storage);
    const reread = await authed(second.server, accessToken, "GET", "/requests/1");
    expect((reread.data as { status: string }).status).toBe("accepted");
  });

  it("сохраняет документы", async () => {
    const { server } = setup();
    const { accessToken } = await signIn(server);
    const headers = { Authorization: `Bearer ${accessToken}` };
    const file = { uri: "file:///scan.jpg", name: "scan.jpg", type: "image/jpeg" };

    const doc = await server.send({ method: "POST", path: "/documents", headers, body: { kind: "multipart", file } });
    expect(doc.status).toBe(201);
    expect((await authed(server, accessToken, "GET", "/documents")).data).toHaveLength(1);
  });

  it("сохраняет голосовые заметки и проверяет длительность", async () => {
    const { server } = setup();
    const { accessToken } = await signIn(server);
    const headers = { Authorization: `Bearer ${accessToken}` };
    const file = { uri: "file:///note.m4a", name: "note.m4a", type: "audio/mp4" };
    const upload = (durationSec: string) =>
      server.send({
        method: "POST",
        path: "/voice-notes",
        headers,
        body: { kind: "multipart", file, fields: { durationSec } },
      });

    const note = await upload("12.4");
    expect(note.status).toBe(201);
    expect(note.data).toMatchObject({ durationSec: 12 });
    expect((await upload("90")).status).toBe(400);
    expect((await authed(server, accessToken, "GET", "/voice-notes")).data).toHaveLength(1);
  });
});
