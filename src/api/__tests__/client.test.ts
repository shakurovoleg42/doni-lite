import { describe, expect, it, jest } from "@jest/globals";

import { createMemorySessionStore, type Session } from "@/auth/session";

import { createApiClient } from "../client";
import { SessionExpiredError } from "../errors";
import { DoniRequestListSchema } from "../schemas";
import type { Transport, TransportRequest, TransportResponse } from "../transport";

const NOW = 1_000_000;

function session(overrides: Partial<Session> = {}): Session {
  return {
    email: "test@doni.app",
    accessToken: "old-access",
    refreshToken: "old-refresh",
    accessExpiresAt: NOW + 60_000,
    ...overrides,
  };
}

/** Фейковый сервер: принимает только актуальный access-токен и считает вызовы /auth/refresh. */
function fakeServer(options: { refreshStatus?: number } = {}) {
  let validAccess = "new-access";
  let refreshCalls = 0;
  const calls: TransportRequest[] = [];

  const transport: Transport = {
    async send(request): Promise<TransportResponse> {
      calls.push(request);
      await new Promise((resolve) => setTimeout(resolve, 5)); // имитация сети
      if (request.path === "/auth/refresh") {
        refreshCalls += 1;
        if (options.refreshStatus) return { status: options.refreshStatus, data: { message: "nope" } };
        validAccess = `new-access-${refreshCalls}`;
        return {
          status: 200,
          data: { accessToken: validAccess, refreshToken: `new-refresh-${refreshCalls}`, expiresIn: 60 },
        };
      }
      if (request.path === "/boom") return { status: 500, data: { message: "Internal" } };
      if (request.headers.Authorization !== `Bearer ${validAccess}`) return { status: 401, data: { message: "expired" } };
      return { status: 200, data: [] };
    },
  };

  return { transport, calls, refreshCount: () => refreshCalls };
}

const listRequests = { method: "GET" as const, path: "/requests", schema: DoniRequestListSchema };

describe("обновление токена в API-клиенте", () => {
  it("3 параллельных запроса получили 401 → refresh вызван ровно один раз", async () => {
    const server = fakeServer();
    const store = createMemorySessionStore(session());
    const client = createApiClient({ transport: server.transport, sessionStore: store, now: () => NOW });

    const results = await Promise.all([client.call(listRequests), client.call(listRequests), client.call(listRequests)]);

    expect(results).toEqual([[], [], []]);
    expect(server.refreshCount()).toBe(1);
    expect((await store.get())?.refreshToken).toBe("new-refresh-1");
  });

  it("токен вот-вот истечёт → обновляется заранее, до отправки запросов", async () => {
    const server = fakeServer();
    const store = createMemorySessionStore(session({ accessExpiresAt: NOW + 1_000 }));
    const client = createApiClient({ transport: server.transport, sessionStore: store, now: () => NOW });

    await Promise.all([client.call(listRequests), client.call(listRequests)]);

    expect(server.refreshCount()).toBe(1);
    expect(server.calls.filter((call) => call.headers.Authorization === "Bearer old-access")).toHaveLength(0);
  });

  it("refresh отклонён → сессия очищена, onSessionExpired вызван один раз", async () => {
    const server = fakeServer({ refreshStatus: 401 });
    const store = createMemorySessionStore(session());
    const onSessionExpired = jest.fn();
    const client = createApiClient({ transport: server.transport, sessionStore: store, onSessionExpired, now: () => NOW });

    const results = await Promise.allSettled([client.call(listRequests), client.call(listRequests)]);

    expect(results.every((r) => r.status === "rejected" && r.reason instanceof SessionExpiredError)).toBe(true);
    expect(server.refreshCount()).toBe(1);
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
    expect(await store.get()).toBeNull();
  });

  it("ошибка 500 не вызывает refresh", async () => {
    const server = fakeServer();
    const store = createMemorySessionStore(session({ accessToken: "new-access" }));
    const client = createApiClient({ transport: server.transport, sessionStore: store, now: () => NOW });

    await expect(client.call({ ...listRequests, path: "/boom" })).rejects.toMatchObject({ status: 500 });
    expect(server.refreshCount()).toBe(0);
  });
});
