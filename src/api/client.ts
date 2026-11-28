import type { z } from "zod";

import type { Session, SessionStore } from "@/auth/session";

import { ApiError, SessionExpiredError } from "./errors";
import { ErrorBodySchema, TokensSchema } from "./schemas";
import type { HttpMethod, RequestBody, Transport, TransportResponse } from "./transport";

/** Обновляем access-токен заранее, если до истечения осталось меньше этого. */
const REFRESH_LEEWAY_MS = 5_000;

type ClientOptions = {
  transport: Transport;
  sessionStore: SessionStore;
  /** Вызывается, когда refresh-токен отклонён и пользователя надо разлогинить. */
  onSessionExpired?: () => void;
  now?: () => number;
};

type CallOptions<T> = {
  method: HttpMethod;
  path: string;
  /** Схема ответа: данные проверяются, и наружу уходит уже типизированный объект. */
  schema: z.ZodType<T>;
  body?: RequestBody;
};

export type ApiClient = ReturnType<typeof createApiClient>;

export function createApiClient({ transport, sessionStore, onSessionExpired, now = Date.now }: ClientOptions) {
  /**
   * Single-flight: пока идёт обновление токена, все остальные запросы ждут ЭТОТ ЖЕ промис.
   * Поэтому /auth/refresh вызывается один раз, сколько бы запросов одновременно ни получили 401.
   */
  let refreshInFlight: Promise<Session> | null = null;

  /** 2xx → проверяем схемой; иначе бросаем ApiError с текстом от сервера. */
  function parse<T>(response: TransportResponse, schema: z.ZodType<T>): T {
    if (response.status >= 200 && response.status < 300) {
      const result = schema.safeParse(response.data);
      if (!result.success) throw new ApiError(response.status, "Сервер вернул данные в неожиданном формате");
      return result.data;
    }
    const body = ErrorBodySchema.safeParse(response.data);
    throw new ApiError(response.status, body.success ? body.data.message : `Ошибка ${response.status}`);
  }

  async function expireSession(): Promise<never> {
    await sessionStore.clear();
    onSessionExpired?.();
    throw new SessionExpiredError();
  }

  async function doRefresh(current: Session): Promise<Session> {
    const response = await transport.send({
      method: "POST",
      path: "/auth/refresh",
      headers: {},
      body: { kind: "json", data: { refreshToken: current.refreshToken } },
    });
    // Refresh отклонён — сессия мертва. А вот NetworkError пробрасываем как есть:
    // без интернета разлогинивать нельзя.
    if (response.status === 400 || response.status === 401) return expireSession();

    const tokens = parse(response, TokensSchema);
    const next: Session = {
      email: current.email,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      accessExpiresAt: now() + tokens.expiresIn * 1000,
    };
    await sessionStore.set(next);
    return next;
  }

  /**
   * Возвращает свежую сессию. `staleAccessToken` — токен, который не подошёл (401) или вот-вот истечёт.
   * Если в хранилище уже ДРУГОЙ живой токен — его обновил параллельный запрос, второй refresh не нужен.
   */
  async function refreshSession(staleAccessToken: string): Promise<Session> {
    if (refreshInFlight) return refreshInFlight;

    const current = await sessionStore.get();
    if (!current) return expireSession();
    if (current.accessToken !== staleAccessToken && current.accessExpiresAt - now() > REFRESH_LEEWAY_MS) {
      return current;
    }
    // Пока ждали sessionStore.get(), другой запрос мог уже начать refresh — проверяем ещё раз.
    if (refreshInFlight) return refreshInFlight;

    refreshInFlight = doRefresh(current).finally(() => {
      refreshInFlight = null;
    });
    return refreshInFlight;
  }

  /** Сессия с живым access-токеном: если он истекает — обновляем заранее (проактивно). */
  async function getValidSession(): Promise<Session> {
    if (refreshInFlight) return refreshInFlight;
    const session = await sessionStore.get();
    if (!session) return expireSession();
    if (session.accessExpiresAt - now() <= REFRESH_LEEWAY_MS) return refreshSession(session.accessToken);
    return session;
  }

  /** Запрос без авторизации (/auth/*). */
  async function publicCall<T>({ method, path, schema, body }: CallOptions<T>): Promise<T> {
    const response = await transport.send({ method, path, headers: {}, body });
    return parse(response, schema);
  }

  /** Запрос с Bearer-токеном: обновление токена незаметно для пользователя, один повтор после 401. */
  async function call<T>({ method, path, schema, body }: CallOptions<T>): Promise<T> {
    const send = (session: Session) =>
      transport.send({ method, path, headers: { Authorization: `Bearer ${session.accessToken}` }, body });

    let session = await getValidSession();
    let response = await send(session);

    if (response.status === 401) {
      session = await refreshSession(session.accessToken);
      response = await send(session);
      if (response.status === 401) return expireSession();
    }

    return parse(response, schema);
  }

  return { call, publicCall };
}
