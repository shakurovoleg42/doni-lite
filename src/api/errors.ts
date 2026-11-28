import { NetworkError } from "./transport";

export { NetworkError };

/** Сервер ответил кодом ошибки (4xx/5xx). */
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/** Refresh-токен отклонён — нужен повторный вход. */
export class SessionExpiredError extends Error {
  constructor() {
    super("Сессия истекла, войдите снова");
    this.name = "SessionExpiredError";
  }
}

/** Текст ошибки для пользователя. */
export function errorMessage(error: unknown): string {
  if (error instanceof NetworkError) return "Нет интернета или сервер недоступен";
  if (error instanceof SessionExpiredError) return error.message;
  if (error instanceof ApiError) {
    if (error.status >= 500) return "Сервер временно недоступен, попробуйте ещё раз";
    return error.message;
  }
  if (error instanceof Error) return error.message;
  return "Что-то пошло не так";
}
