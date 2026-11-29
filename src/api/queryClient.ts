import NetInfo from "@react-native-community/netinfo";
import { focusManager, onlineManager, QueryClient } from "@tanstack/react-query";
import { AppState } from "react-native";

import { ApiError, NetworkError, SessionExpiredError } from "./errors";

/** Ключи кэша в одном месте — чтобы не опечататься в строках по всему коду. */
export const queryKeys = {
  requests: {
    all: ["requests"] as const,
    list: () => ["requests", "list"] as const,
    detail: (id: string) => ["requests", "detail", id] as const,
  },
  documents: ["documents"] as const,
  voiceNotes: ["voice-notes"] as const,
  settings: ["settings"] as const,
};

/** Когда повторять упавший запрос. */
function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof SessionExpiredError) return false; // нужен вход, повтор не поможет
  if (error instanceof NetworkError) return false; // без сети сразу показываем ошибку и «Повторить»
  if (error instanceof ApiError && error.status < 500) return false; // 4xx — ошибка запроса
  return failureCount < 2; // 5xx — пробуем ещё 2 раза
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: shouldRetry,
      // По умолчанию без сети запрос «замирает» (paused) и крутит спиннер вечно.
      // 'always' — запрос выполняется и падает с NetworkError → экран показывает ошибку.
      networkMode: "always",
    },
    mutations: {
      retry: false,
      networkMode: "always",
    },
  },
});

/**
 * Связываем TanStack Query с Android:
 * - приложение вернулось из фона → активные запросы обновляются (требование ТЗ);
 * - появилась сеть → тоже обновляются.
 */
export function setupQueryLifecycle(): () => void {
  const appStateSub = AppState.addEventListener("change", (status) => {
    focusManager.setFocused(status === "active");
  });

  onlineManager.setEventListener((setOnline) =>
    NetInfo.addEventListener((state) => {
      setOnline(state.isConnected !== false);
    }),
  );

  return () => appStateSub.remove();
}
