import { createSecureSessionStore } from "@/auth/secureSessionStore";
import { mockServer } from "@/mock";

import { createApiClient } from "./client";

type Listener = () => void;
const sessionExpiredListeners = new Set<Listener>();

/** Подписка на «сессия истекла» — стор авторизации разлогинит пользователя. */
export function onSessionExpired(listener: Listener): () => void {
  sessionExpiredListeners.add(listener);
  return () => sessionExpiredListeners.delete(listener);
}

export const sessionStore = createSecureSessionStore();

/**
 * Единственный API-клиент приложения. Транспорт — мок внутри приложения;
 * для настоящего бэкенда достаточно подставить сюда Transport поверх fetch.
 */
export const apiClient = createApiClient({
  transport: mockServer,
  sessionStore,
  onSessionExpired: () => sessionExpiredListeners.forEach((listener) => listener()),
});
