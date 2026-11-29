import { z } from "zod";

import { AnswerSchema, SettingsSchema, type DoniRequest } from "@/api/schemas";
import {
  NetworkError,
  type HttpMethod,
  type RequestBody,
  type Transport,
  type TransportRequest,
  type TransportResponse,
  type UploadFile,
} from "@/api/transport";

import type { Db, MockDb, MockUser } from "./db";
import { makeTestRequest, seedRequests, SEED_SIZE } from "./seed";

export const MOCK_CODE = "1234";
export const ACCESS_TTL_SEC = 60;
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 дней
/** Сколько ещё принимаем старый refresh-токен после ротации (гонка фоновой задачи и приложения). */
export const REFRESH_GRACE_MS = 30_000;

/** «Загрузка» файла на сервер: копируем его в хранилище мока. */
export type UploadFolder = "documents" | "voice-notes";
export interface MockFiles {
  save(file: UploadFile, folder: UploadFolder): Promise<{ uri: string }>;
}

/** Всё, от чего зависит сервер, передаётся снаружи — так его легко тестировать. */
export type MockServerDeps = {
  db: Db;
  files: MockFiles;
  isOnline: () => Promise<boolean>;
  delay: () => Promise<void>;
  now: () => number;
  randomId: () => string;
  random: () => number;
};

type Ctx = {
  /** Email владельца access-токена (пусто для /auth/*). */
  email: string;
  /** Параметры пути, например { id: "1" } для /requests/:id. */
  params: Record<string, string>;
  body: RequestBody | undefined;
};

type Route = {
  method: HttpMethod;
  pattern: string;
  /** Нужен ли Bearer-токен. */
  auth: boolean;
  handle: (ctx: Ctx) => Promise<TransportResponse>;
};

const ok = (data: unknown, status = 200): TransportResponse => ({ status, data });
const fail = (status: number, message: string): TransportResponse => ({ status, data: { message } });

const EmailBody = z.object({ email: z.email() });
const VerifyBody = z.object({ email: z.email(), code: z.string() });
const RefreshBody = z.object({ refreshToken: z.string() });
const AnswerBody = z.object({ answer: AnswerSchema });
/** Длительность приходит строкой из формы; запись в приложении ограничена 60 с (+1 с на округление). */
const DurationField = z.coerce.number().positive().max(61);
export const MAX_VOICE_SEC = 60;

/** Достаёт и проверяет JSON-тело. null — тело не того формата (→ 400). */
function jsonBody<T>(body: RequestBody | undefined, schema: z.ZodType<T>): T | null {
  if (body?.kind !== "json") return null;
  const result = schema.safeParse(body.data);
  return result.success ? result.data : null;
}

export function createMockServer(deps: MockServerDeps): Transport {
  const { db, files, now, randomId, random } = deps;

  function issueTokens(state: MockDb, email: string) {
    const accessToken = `at_${randomId()}`;
    const refreshToken = `rt_${randomId()}`;
    state.accessTokens[accessToken] = { email, expiresAt: now() + ACCESS_TTL_SEC * 1000 };
    state.refreshTokens[refreshToken] = { email, expiresAt: now() + REFRESH_TTL_MS };
    return { accessToken, refreshToken, expiresIn: ACCESS_TTL_SEC };
  }

  /** Чистим истёкшие токены, чтобы файл базы не рос бесконечно. */
  function pruneTokens(state: MockDb) {
    const t = now();
    for (const [token, record] of Object.entries(state.accessTokens)) {
      if (record.expiresAt < t) delete state.accessTokens[token];
    }
    for (const [token, record] of Object.entries(state.refreshTokens)) {
      const graceOver = record.rotatedAt !== undefined && t - record.rotatedAt > REFRESH_GRACE_MS;
      if (record.expiresAt < t || graceOver) delete state.refreshTokens[token];
    }
  }

  function ensureUser(state: MockDb, email: string): MockUser {
    const existing = state.users[email];
    if (existing) return existing;
    const user: MockUser = {
      email,
      requests: seedRequests(now()),
      documents: [],
      voiceNotes: [],
      nextRequestId: SEED_SIZE + 1,
      answerCounter: 0,
      failEveryFifthAnswer: false,
    };
    state.users[email] = user;
    return user;
  }

  /** Обработчик, которому нужен текущий пользователь; выполняется в транзакции базы. */
  function withUser(fn: (user: MockUser, ctx: Ctx) => TransportResponse) {
    return (ctx: Ctx) => db.transaction((state) => fn(ensureUser(state, ctx.email), ctx));
  }

  function findRequest(user: MockUser, id: string | undefined): DoniRequest | undefined {
    return user.requests.find((request) => request.id === id);
  }

  const routes: Route[] = [
    // ---------- Авторизация ----------
    {
      method: "POST",
      pattern: "/auth/request-code",
      auth: false,
      handle: async ({ body }) => {
        if (!jsonBody(body, EmailBody)) return fail(400, "Введите корректный email");
        return ok({ ok: true });
      },
    },
    {
      method: "POST",
      pattern: "/auth/verify",
      auth: false,
      handle: async ({ body }) => {
        const data = jsonBody(body, VerifyBody);
        if (!data) return fail(400, "Введите email и код");
        if (data.code.trim() !== MOCK_CODE) return fail(400, "Неверный код. В демо-версии код всегда 1234");
        const email = data.email.trim().toLowerCase();
        return db.transaction((state) => {
          pruneTokens(state);
          ensureUser(state, email);
          return ok(issueTokens(state, email));
        });
      },
    },
    {
      method: "POST",
      pattern: "/auth/refresh",
      auth: false,
      handle: async ({ body }) => {
        const data = jsonBody(body, RefreshBody);
        if (!data) return fail(400, "refreshToken обязателен");
        return db.transaction((state) => {
          pruneTokens(state);
          const record = state.refreshTokens[data.refreshToken];
          if (!record) return fail(401, "Refresh-токен недействителен");
          // Ротация: старый токен помечаем заменённым (он ещё живёт REFRESH_GRACE_MS), выдаём новую пару.
          record.rotatedAt ??= now();
          return ok(issueTokens(state, record.email));
        });
      },
    },

    // ---------- Запросы Doni ----------
    {
      method: "GET",
      pattern: "/requests",
      auth: true,
      // Новые сверху: id — растущие числа в строках.
      handle: withUser((user) => ok([...user.requests].sort((a, b) => Number(b.id) - Number(a.id)))),
    },
    {
      method: "POST",
      pattern: "/requests/test",
      auth: true,
      handle: withUser((user) => {
        const request = makeTestRequest(String(user.nextRequestId), now(), random);
        user.nextRequestId += 1;
        user.requests.push(request);
        return ok(request, 201);
      }),
    },
    {
      method: "GET",
      pattern: "/requests/:id",
      auth: true,
      handle: withUser((user, { params }) => {
        const request = findRequest(user, params.id);
        return request ? ok(request) : fail(404, "Запрос не найден");
      }),
    },
    {
      method: "POST",
      pattern: "/requests/:id/answer",
      auth: true,
      handle: withUser((user, { params, body }) => {
        const data = jsonBody(body, AnswerBody);
        if (!data) return fail(400, 'answer должен быть "yes" или "no"');
        const request = findRequest(user, params.id);
        if (!request) return fail(404, "Запрос не найден");

        // Флаг из настроек: каждый 5-й ответ → 500, статус НЕ меняется (проверка отката в UI).
        if (user.failEveryFifthAnswer) {
          user.answerCounter += 1;
          if (user.answerCounter % 5 === 0) return fail(500, "Внутренняя ошибка сервера (тестовый флаг)");
        }

        const status = data.answer === "yes" ? "accepted" : "declined";
        // Повторный такой же ответ (например, из пуша и из приложения) — не ошибка.
        if (request.status !== "pending" && request.status !== status) {
          return fail(409, "На этот запрос уже ответили");
        }
        request.status = status;
        return ok(request);
      }),
    },

    // ---------- Документы ----------
    {
      method: "GET",
      pattern: "/documents",
      auth: true,
      handle: withUser((user) => ok([...user.documents].reverse())),
    },
    {
      method: "POST",
      pattern: "/documents",
      auth: true,
      handle: async (ctx) => {
        if (ctx.body?.kind !== "multipart") return fail(400, "Ожидается multipart с полем file");
        // Файл копируем ДО транзакции, чтобы не держать очередь базы на время копирования.
        const stored = await files.save(ctx.body.file, "documents");
        return withUser((user) => {
          const document = { id: randomId(), uri: stored.uri, createdAt: new Date(now()).toISOString() };
          user.documents.push(document);
          return ok(document, 201);
        })(ctx);
      },
    },

    // ---------- Голосовые заметки ----------
    {
      method: "GET",
      pattern: "/voice-notes",
      auth: true,
      handle: withUser((user) => ok([...user.voiceNotes].reverse())),
    },
    {
      method: "POST",
      pattern: "/voice-notes",
      auth: true,
      handle: async (ctx) => {
        if (ctx.body?.kind !== "multipart") return fail(400, "Ожидается multipart с полем file");
        const duration = DurationField.safeParse(ctx.body.fields?.durationSec);
        if (!duration.success) return fail(400, `Длительность должна быть от 1 до ${MAX_VOICE_SEC} секунд`);
        const stored = await files.save(ctx.body.file, "voice-notes");
        return withUser((user) => {
          const note = {
            id: randomId(),
            durationSec: Math.round(duration.data),
            uri: stored.uri,
            createdAt: new Date(now()).toISOString(),
          };
          user.voiceNotes.push(note);
          return ok(note, 201);
        })(ctx);
      },
    },

    // ---------- Настройки (флаг ошибок) ----------
    {
      method: "GET",
      pattern: "/settings",
      auth: true,
      handle: withUser((user) => ok({ failEveryFifthAnswer: user.failEveryFifthAnswer })),
    },
    {
      method: "PUT",
      pattern: "/settings",
      auth: true,
      handle: withUser((user, { body }) => {
        const data = jsonBody(body, SettingsSchema);
        if (!data) return fail(400, "Некорректные настройки");
        if (data.failEveryFifthAnswer !== user.failEveryFifthAnswer) user.answerCounter = 0;
        user.failEveryFifthAnswer = data.failEveryFifthAnswer;
        return ok({ failEveryFifthAnswer: user.failEveryFifthAnswer });
      }),
    },
  ];

  /** Ищет маршрут: "/requests/7/answer" совпадает с "/requests/:id/answer", params = { id: "7" }. */
  function match(method: HttpMethod, path: string) {
    const segments = (path.split("?")[0] ?? "").split("/").filter(Boolean);
    for (const route of routes) {
      if (route.method !== method) continue;
      const parts = route.pattern.split("/").filter(Boolean);
      if (parts.length !== segments.length) continue;
      const params: Record<string, string> = {};
      const matched = parts.every((part, index) => {
        const segment = segments[index];
        if (segment === undefined) return false;
        if (part.startsWith(":")) {
          params[part.slice(1)] = decodeURIComponent(segment);
          return true;
        }
        return part === segment;
      });
      if (matched) return { route, params };
    }
    return null;
  }

  /** Bearer-токен → email владельца, или null (нет токена / неизвестен / истёк). */
  async function authenticate(request: TransportRequest): Promise<string | null> {
    const header = request.headers.Authorization ?? request.headers.authorization;
    const token = header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : null;
    if (!token) return null;
    const record = await db.transaction((state) => state.accessTokens[token] ?? null);
    if (!record || record.expiresAt <= now()) return null;
    return record.email;
  }

  return {
    async send(request) {
      // Мок живёт в приложении, но ведёт себя как удалённый сервер: без сети запрос не доходит.
      if (!(await deps.isOnline())) throw new NetworkError();
      await deps.delay();

      const found = match(request.method, request.path);
      if (!found) return fail(404, `Нет такого метода: ${request.method} ${request.path}`);

      let email = "";
      if (found.route.auth) {
        const owner = await authenticate(request);
        if (!owner) return fail(401, "Access-токен отсутствует или истёк");
        email = owner;
      }

      try {
        return await found.route.handle({ email, params: found.params, body: request.body });
      } catch (error) {
        return fail(500, error instanceof Error ? error.message : "Внутренняя ошибка сервера");
      }
    },
  };
}
